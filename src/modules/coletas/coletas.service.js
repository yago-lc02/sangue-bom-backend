import { prisma } from '../../config/prisma.js';
import { MAIORIDADE, pontosPorTipo, PONTOS, ROTULO_TIPO_SANGUINEO, UNIDADE } from '../../config/constantes.js';
import { calcularIdade, deColunaDate, diaLocal, diasEntre, paraColunaDate } from '../../utils/datas.js';
import { ErroApp } from '../../utils/erros.js';
import { abreviarNome } from '../../utils/nomes.js';
import { executarTransacao, travarCidadao } from '../../utils/transacao.js';
import { avaliarCidadao, dadosElegibilidade, statusBiologico } from '../agendamentos/elegibilidade.js';
import { notificar } from '../notificacoes/notificacoes.service.js';
import { gravarVolume, travarEstoque } from '../estoque/estoque.service.js';

const naoLocalizado = () =>
  new ErroApp(404, 'CODIGO_INVALIDO', 'Agendamento não localizado ou código inválido.'); // RF008-A1
const jaUtilizado = () =>
  new ErroApp(409, 'QR_CODE_UTILIZADO', 'O atendimento para este agendamento já foi realizado anteriormente.'); // RF008-A2

const CPF = /^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/;

async function localizarQrCode(entrada) {
  const include = { agendamento: true };
  if (!CPF.test(entrada)) {
    return prisma.qRCode.findUnique({ where: { codigo: entrada.toUpperCase() }, include });
  }
  // Pelo CPF: primeiro o agendamento ainda não utilizado, depois o já atendido.
  return prisma.qRCode.findFirst({
    where: {
      dataExpiracao: { gt: new Date() },
      agendamento: { statusAgendamento: { not: 'CANCELADO' }, cidadao: { cpf: entrada.replace(/\D/g, '') } },
    },
    include, orderBy: [{ utilizado: 'asc' }, { dataExpiracao: 'asc' }],
  });
}

// RF008 passos 3 a 5
export async function identificar(entrada) {
  const qrCode = await localizarQrCode(entrada);
  if (qrCode?.utilizado) throw jaUtilizado();
  if (!qrCode || qrCode.dataExpiracao <= new Date() || qrCode.agendamento.statusAgendamento !== 'AGENDADO') {
    throw naoLocalizado();
  }

  const cidadao = await prisma.cidadao.findUniqueOrThrow({
    where: { Usuario_id: qrCode.agendamento.Cidadao_Usuario_id },
    include: {
      ...dadosElegibilidade,
      usuario: true,
      padrinho: { include: { usuario: true } },
      selos: { include: { selo: true }, orderBy: { selo: { criterioDoacoes: 'desc' } }, take: 1 },
    },
  });
  const idade = calcularIdade(deColunaDate(cidadao.dataNascimento));
  const dataUltimaDoacao = deColunaDate(cidadao.dataUltimaDoacao);
  return {
    agendamento: { id: qrCode.agendamento.id, codigo: qrCode.codigo, dataHora: qrCode.agendamento.dataHora },
    doador: {
      nome: cidadao.usuario.nome,
      fotoUrl: cidadao.usuario.fotoUrl,
      idade,
      exigeTermoResponsavel: idade < MAIORIDADE,
      tipoSanguineo: cidadao.tipoSanguineo,
      statusAptidao: statusBiologico(cidadao),
      dataUltimaDoacao,
      diasDesdeUltimaDoacao: dataUltimaDoacao && diasEntre(dataUltimaDoacao, diaLocal()),
      selo: cidadao.selos[0]?.selo.nomeSelo ?? null,
      padrinho: cidadao.padrinho?.usuario.nome ?? null,
    },
  };
}

// RF008 passo 7: tudo acontece na mesma transação ACID. Se algo falhar, nada é gravado.
export async function confirmar({ agendamentoId, volumeML, tipoDoacao, tipoSanguineo }, idEnfermeiro) {
  return executarTransacao(async (tx) => {
    const agora = new Date();
    const hoje = diaLocal(agora);

    // 1. Invalida o QR Code. Em envios simultâneos, só um encontra "utilizado = false".
    const qr = await tx.qRCode.updateMany({
      where: { Agendamento_id: agendamentoId, utilizado: false, dataExpiracao: { gt: agora } },
      data: { utilizado: true, Enfermeiro_Usuario_id: idEnfermeiro },
    });
    if (qr.count === 0) {
      const existente = await tx.qRCode.findUnique({ where: { Agendamento_id: agendamentoId } });
      throw existente?.utilizado ? jaUtilizado() : naoLocalizado();
    }

    // 2. Conclui o agendamento (falha se o doador cancelou nesse meio-tempo).
    const conclusao = await tx.agendamento.updateMany({
      where: { id: agendamentoId, statusAgendamento: 'AGENDADO' }, data: { statusAgendamento: 'CONCLUIDO' },
    });
    if (conclusao.count === 0) throw naoLocalizado();
    const { Cidadao_Usuario_id: idCidadao } = await tx.agendamento.findUniqueOrThrow({ where: { id: agendamentoId } });

    // 3. Define o tipo sanguíneo: prevalece o informado pelo enfermeiro.
    const declarado = await tx.cidadao.findUniqueOrThrow({ where: { Usuario_id: idCidadao } });
    const tipo = tipoSanguineo ?? declarado.tipoSanguineo;
    if (tipo === 'NAO_SEI') {
      throw new ErroApp(422, 'TIPO_SANGUINEO_OBRIGATORIO', 'Informe o tipo sanguíneo do doador para registrar a coleta.',
        { campos: { tipoSanguineo: 'Selecione o tipo sanguíneo.' } });
    }

    // 4. RN017: o bônus considera o nível do estoque antes desta doação.
    const estoque = await travarEstoque(tx, tipo, idEnfermeiro);
    const bonusCritico = estoque.nivelNecessidade === 'CRITICO' ? PONTOS.BONUS_CRITICO : 0;

    // 5. Confere a elegibilidade na data real da coleta (RN002), não na data agendada.
    await travarCidadao(tx, idCidadao);
    const cidadao = await tx.cidadao.findUniqueOrThrow({
      where: { Usuario_id: idCidadao },
      include: { ...dadosElegibilidade, padrinho: { include: { usuario: true } } },
    });
    const bloqueio = avaliarCidadao(cidadao, hoje);
    if (bloqueio) {
      throw new ErroApp(422, bloqueio.codigo, bloqueio.mensagem, { dataLiberacao: bloqueio.dataLiberacao });
    }

    // 6. Histórico, estoque e pontuação do doador.
    const pontosDoacao = pontosPorTipo(tipoDoacao);
    const pontosGanhos = pontosDoacao + bonusCritico;
    await tx.historicoDoacao.create({
      data: {
        dataColeta: agora, unidadeAtendimento: UNIDADE, tipoSanguineo: tipo, tipoDoacao, volumeML,
        pontosGanhos, Cidadao_Usuario_id: idCidadao,
      },
    });
    const estoqueAtual = await gravarVolume(tx, tipo, estoque.volumeLitros + volumeML / 1000, idEnfermeiro);
    await tx.cidadao.update({
      where: { Usuario_id: idCidadao },
      data: {
        dataUltimaDoacao: paraColunaDate(hoje), tipoSanguineo: tipo, pontosAcumulados: { increment: pontosGanhos },
      },
    });

    // 7. RN022: bônus ao padrinho com conta ativa, em toda doação do afilhado.
    const temPadrinho = Boolean(cidadao.padrinho?.usuario.ativo);
    if (temPadrinho) {
      await tx.cidadao.update({
        where: { Usuario_id: cidadao.Padrinho_id }, data: { pontosAcumulados: { increment: PONTOS.BONUS_PADRINHO } },
      });
      await notificar(tx, cidadao.Padrinho_id, 'Bônus de indicação',
        `Um afilhado seu doou sangue e você ganhou ${PONTOS.BONUS_PADRINHO} pontos.`);
    }

    // 8. Selos conquistados e data de atualização do ranking.
    const totalDoacoes = cidadao.historico.length + 1;
    const selos = await tx.selo.findMany({ where: { criterioDoacoes: { lte: totalDoacoes } } });
    const novos = await tx.cidadao_Selo.createManyAndReturn({
      data: selos.map((selo) => ({ Cidadao_Usuario_id: idCidadao, Selo_id: selo.id })), skipDuplicates: true,
    });
    await tx.ranking.updateMany({ data: { dataAtualizacao: agora } });
    const selosConquistados = selos.filter((s) => novos.some((n) => n.Selo_id === s.id)).map((s) => s.nomeSelo);

    // 9. Avisos no sino do doador e do enfermeiro.
    await notificar(tx, idCidadao, 'Doação confirmada', [
      bonusCritico
        ? `Obrigado por doar! Você ganhou ${pontosGanhos} pontos: ${pontosDoacao} pela doação + ${bonusCritico} de bônus por estoque crítico.`
        : `Obrigado por doar! Você ganhou ${pontosGanhos} pontos.`,
      selosConquistados.length > 0 && `Novo selo: ${selosConquistados.join(', ')}.`,
    ].filter(Boolean).join(' '));
    await notificar(tx, idEnfermeiro, 'Doação validada',
      `${tipoDoacao}, ${volumeML} mL, tipo ${ROTULO_TIPO_SANGUINEO[tipo]}. Pontos e estoque atualizados.`);

    return {
      pontosGanhos,
      bonusCritico,
      bonusPadrinho: temPadrinho ? PONTOS.BONUS_PADRINHO : 0,
      selosConquistados,
      estoque: {
        tipoSanguineo: tipo,
        volumeLitros: estoqueAtual.volumeLitros,
        nivelNecessidade: estoqueAtual.nivelNecessidade,
      },
    };
  });
}

// "Validações Recentes" (Figura 9)
export async function listarRecentes() {
  const doacoes = await prisma.historicoDoacao.findMany({
    orderBy: [{ dataColeta: 'desc' }, { id: 'desc' }], take: 10, include: { cidadao: { include: { usuario: true } } },
  });
  return doacoes.map((d) => ({
    id: d.id,
    dataColeta: d.dataColeta,
    doador: d.cidadao.usuario.ativo ? abreviarNome(d.cidadao.usuario.nome) : 'Anonimizado',
    tipoDoacao: d.tipoDoacao,
    statusDoacao: d.statusDoacao,
    pontosGanhos: d.pontosGanhos,
  }));
}
