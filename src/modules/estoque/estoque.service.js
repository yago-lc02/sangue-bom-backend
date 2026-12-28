import { prisma } from '../../config/prisma.js';
import { LIMITES_ESTOQUE, MINUTOS_ENTRE_ALERTAS, ROTULO_TIPO_SANGUINEO } from '../../config/constantes.js';
import { ErroApp } from '../../utils/erros.js';
import { executarTransacao } from '../../utils/transacao.js';
import { dadosElegibilidade, statusBiologico } from '../agendamentos/elegibilidade.js';
import { notificar } from '../notificacoes/notificacoes.service.js';
import { calcularNivel } from './nivel.js';

const arredondar = (litros) => Math.round(litros * 100) / 100;

// Cria os tipos que ainda não existem (sistema recém-instalado) e trava a linha do tipo pedido.
export async function travarEstoque(tx, tipoSanguineo, idEnfermeiro) {
  await garantirTipos(tx, idEnfermeiro);
  await tx.$queryRaw`SELECT id FROM "EstoqueSanguineo" WHERE "tipoSanguineo"::text = ${tipoSanguineo} FOR UPDATE`;
  return tx.estoqueSanguineo.findUniqueOrThrow({ where: { tipoSanguineo } });
}

function garantirTipos(db, idEnfermeiro) {
  return db.estoqueSanguineo.createMany({
    data: Object.keys(LIMITES_ESTOQUE).map((tipoSanguineo) => ({
      tipoSanguineo, volumeLitros: 0, nivelNecessidade: calcularNivel(tipoSanguineo, 0),
      dataAtualizacao: new Date(), Enfermeiro_Usuario_id: idEnfermeiro,
    })),
    skipDuplicates: true,
  });
}

export function gravarVolume(tx, tipoSanguineo, litros, idEnfermeiro) {
  const volumeLitros = arredondar(litros);
  return tx.estoqueSanguineo.update({
    where: { tipoSanguineo },
    data: {
      volumeLitros,
      nivelNecessidade: calcularNivel(tipoSanguineo, volumeLitros),
      Enfermeiro_Usuario_id: idEnfermeiro,
    },
  });
}

const paraResposta = ({ tipoSanguineo, volumeLitros, nivelNecessidade, dataAtualizacao }) => ({
  tipoSanguineo, volumeLitros, nivelNecessidade, dataAtualizacao,
});

// RF010 passos 2 e 6: painel e quantidade de doadores elegíveis dos tipos em escassez.
export async function listar(idEnfermeiro) {
  await garantirTipos(prisma, idEnfermeiro);
  const estoque = await prisma.estoqueSanguineo.findMany({ orderBy: { id: 'asc' } });
  const emEscassez = estoque.filter((e) => e.nivelNecessidade !== 'ESTAVEL').map((e) => e.tipoSanguineo);
  const doadores = await prisma.cidadao.findMany({
    where: { tipoSanguineo: { in: emEscassez }, usuario: { ativo: true } }, include: dadosElegibilidade,
  });
  return estoque.map((e) => ({
    ...paraResposta(e),
    limites: LIMITES_ESTOQUE[e.tipoSanguineo],
    ...(emEscassez.includes(e.tipoSanguineo) && {
      doadoresElegiveis: doadores
        .filter((d) => d.tipoSanguineo === e.tipoSanguineo && statusBiologico(d).apto).length,
    }),
  }));
}

export async function ajustarVolume(tipoSanguineo, volumeLitros, idEnfermeiro) {
  return executarTransacao(async (tx) => {
    await travarEstoque(tx, tipoSanguineo, idEnfermeiro);
    const estoque = paraResposta(await gravarVolume(tx, tipoSanguineo, volumeLitros, idEnfermeiro));
    await notificar(tx, idEnfermeiro, 'Estoque atualizado',
      `Volume de ${ROTULO_TIPO_SANGUINEO[tipoSanguineo]} ajustado para ${estoque.volumeLitros.toLocaleString('pt-BR')} L.`);
    return estoque;
  });
}

// RF010 passos 7 e 8: convoca todos os cidadãos ativos.
export async function emitirAlerta(tipoSanguineo, idEnfermeiro) {
  return executarTransacao(async (tx) => {
    const estoque = await travarEstoque(tx, tipoSanguineo, idEnfermeiro);
    if (estoque.nivelNecessidade === 'ESTAVEL') {
      throw new ErroApp(422, 'ESTOQUE_ESTAVEL', 'O alerta só pode ser emitido para tipos em nível Crítico ou de Alerta.');
    }
    const recente = await tx.notificacao.findFirst({
      where: {
        EstoqueSanguineo_id: estoque.id,
        dataEnvio: { gt: new Date(Date.now() - MINUTOS_ENTRE_ALERTAS * 60_000) },
      },
    });
    const rotulo = ROTULO_TIPO_SANGUINEO[tipoSanguineo];
    if (recente) {
      throw new ErroApp(409, 'ALERTA_RECENTE',
        `Já foi emitido um alerta para ${rotulo} na última hora. Aguarde para enviar outro.`);
    }
    const cidadaos = await tx.cidadao.findMany({
      where: { usuario: { ativo: true } }, select: { Usuario_id: true },
    });
    const nivel = estoque.nivelNecessidade === 'CRITICO' ? 'crítico' : 'de alerta';
    const { count } = await tx.notificacao.createMany({
      data: cidadaos.map(({ Usuario_id }) => ({
        titulo: `Precisamos de sangue ${rotulo}`,
        mensagem: `O estoque de ${rotulo} está em nível ${nivel} no Hemocentro de Rio Verde. `
          + 'Se você está apto, agende sua doação. Se não puder doar agora, convide alguém.',
        Usuario_id,
        EstoqueSanguineo_id: estoque.id,
      })),
    });
    await notificar(tx, idEnfermeiro, 'Alerta enviado', `${count} doadores foram convocados para doar sangue ${rotulo}.`);
    return count;
  });
}
