import { randomInt } from 'node:crypto';
import { prisma } from '../../config/prisma.js';
import { GRADE, MAIORIDADE, UNIDADE, URL_TERMO_AUTORIZACAO } from '../../config/constantes.js';
import {
  calcularIdade, deColunaDate, diaLocal, formatarDia, formatarHora, instanteLocal, somarDias,
} from '../../utils/datas.js';
import { ehFeriado } from '../../utils/feriados.js';
import { notificar } from '../notificacoes/notificacoes.service.js';
import { ErroApp } from '../../utils/erros.js';
import { executarTransacao, travarCidadao } from '../../utils/transacao.js';
import { avaliarCidadao, dadosElegibilidade } from './elegibilidade.js';
import { montarPerguntas, motivosInaptidao } from './preTriagem.js';

const semVagas = () =>
  new ErroApp(409, 'SEM_VAGAS', 'Horário não possui vagas disponíveis. Escolha outro horário.');

// Sem caracteres que se confundem na digitação (0/O, 1/I/L). Ex.: SB-7KQ4-X9TM
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function gerarCodigoAtendimento() {
  const bloco = () => Array.from({ length: 4 }, () => ALFABETO[randomInt(ALFABETO.length)]).join('');
  return `SB-${bloco()}-${bloco()}`;
}

// Ativo: ainda não atendido nem cancelado e com o QR Code dentro da validade.
export const filtroAtivo = () => ({
  statusAgendamento: 'AGENDADO',
  qrCode: { is: { utilizado: false, dataExpiracao: { gt: new Date() } } },
});

const paraResposta = (agendamento) => ({
  id: agendamento.id,
  localAtendimento: agendamento.localAtendimento,
  dataHora: agendamento.dataHora,
  statusAgendamento: agendamento.statusAgendamento,
  codigo: agendamento.qrCode.codigo,
  dataExpiracao: agendamento.qrCode.dataExpiracao,
});

export async function listarHorarios(mes) {
  const [ano, numeroMes] = mes.split('-').map(Number);
  const proximoMes = numeroMes === 12 ? `${ano + 1}-01` : `${ano}-${String(numeroMes + 1).padStart(2, '0')}`;
  const inicio = instanteLocal(`${mes}-01`, '00:00');
  const agora = new Date();
  const horarios = await prisma.horarioAtendimento.findMany({
    where: { dataHora: { gte: inicio > agora ? inicio : agora, lt: instanteLocal(`${proximoMes}-01`, '00:00') } },
    orderBy: { dataHora: 'asc' },
  });
  return horarios.map(({ id, dataHora, vagasDisponiveis }) => ({
    id, dia: diaLocal(dataHora), hora: formatarHora(dataHora), dataHora, vagasDisponiveis,
  })).filter(({ dia, hora }) => !ehFeriado(dia) && GRADE.horarios.includes(hora)); // ignora sobras de grades antigas
}

export async function obterAtivo(idCidadao) {
  const agendamento = await prisma.agendamento.findFirst({
    where: { Cidadao_Usuario_id: idCidadao, ...filtroAtivo() },
    include: { qrCode: true }, orderBy: { dataHora: 'asc' },
  });
  return agendamento && paraResposta(agendamento);
}

// RF007 passo 6: vaga, agendamento único, idade, peso, intervalo, teto anual e ciência do menor.
async function verificarCondicoes(db, idCidadao, { horarioId, cienciaMenorIdade }) {
  const horario = await db.horarioAtendimento.findUnique({ where: { id: horarioId } });
  if (!horario || horario.dataHora <= new Date() || ehFeriado(diaLocal(horario.dataHora))) {
    throw new ErroApp(404, 'HORARIO_INDISPONIVEL', 'Horário não encontrado ou já encerrado. Escolha outro horário.');
  }
  if (horario.vagasDisponiveis <= 0) throw semVagas();

  const ativo = await db.agendamento.count({ where: { Cidadao_Usuario_id: idCidadao, ...filtroAtivo() } });
  if (ativo > 0) {
    throw new ErroApp(409, 'AGENDAMENTO_ATIVO',
      'Você já possui uma doação agendada. Cancele o agendamento atual para escolher outro horário.');
  }

  const cidadao = await db.cidadao.findFirstOrThrow({
    where: { Usuario_id: idCidadao, usuario: { ativo: true } }, include: dadosElegibilidade,
  });
  const dia = diaLocal(horario.dataHora);
  const bloqueio = avaliarCidadao(cidadao, dia);
  if (bloqueio) {
    throw new ErroApp(422, bloqueio.codigo, bloqueio.mensagem, { dataLiberacao: bloqueio.dataLiberacao });
  }

  const menorDeIdade = calcularIdade(deColunaDate(cidadao.dataNascimento), dia) < MAIORIDADE;
  if (menorDeIdade && !cienciaMenorIdade) { // RF007-A3
    throw new ErroApp(422, 'CIENCIA_MENOR_IDADE',
      'Doadores de 16 e 17 anos devem apresentar, no atendimento, o Termo de Autorização assinado pelo '
      + 'responsável legal e o documento de identificação. Confirme a ciência para continuar.',
      { urlTermo: URL_TERMO_AUTORIZACAO });
  }
  return { cidadao, horario };
}

// "Continuar para a Pré-triagem": aprova e devolve o questionário, sem gravar nada.
export async function verificar(idCidadao, dados) {
  const { cidadao } = await verificarCondicoes(prisma, idCidadao, dados);
  return { perguntas: montarPerguntas(cidadao.generoBiologico) };
}

const formatarQuando = (instante) => `${formatarDia(diaLocal(instante))} às ${formatarHora(instante)}`;

// "Concluir agendamento"
export async function agendar(idCidadao, { horarioId, cienciaMenorIdade, respostas }) {
  const motivos = motivosInaptidao(respostas);
  const apto = motivos.length === 0;

  const agendamento = await executarTransacao(async (tx) => {
    await travarCidadao(tx, idCidadao);
    const { horario } = await verificarCondicoes(tx, idCidadao, { horarioId, cienciaMenorIdade });

    if (apto) {
      // A condição e o decremento acontecem juntos: dois doadores nunca levam a mesma vaga.
      const { count } = await tx.horarioAtendimento.updateMany({
        where: { id: horarioId, vagasDisponiveis: { gt: 0 } }, data: { vagasDisponiveis: { decrement: 1 } },
      });
      if (count === 0) throw semVagas();
    }
    await tx.cidadao.update({ where: { Usuario_id: idCidadao }, data: { aptoParaDoar: apto } });

    if (apto) {
      await notificar(tx, idCidadao, 'Doação agendada',
        `Sua doação está marcada para ${formatarQuando(horario.dataHora)}. Leve um documento oficial com foto.`);
    }

    // RF006-A1: a reprovação também é registrada, com agendamento CANCELADO e sem ocupar vaga.
    return tx.agendamento.create({
      data: {
        localAtendimento: UNIDADE,
        dataHora: horario.dataHora,
        statusAgendamento: apto ? 'AGENDADO' : 'CANCELADO',
        Cidadao_Usuario_id: idCidadao,
        HorarioAtendimento_id: horarioId,
        preTriagem: { create: { ...respostas, aptoTriagem: apto } },
        ...(apto && {
          qrCode: {
            create: {
              codigo: gerarCodigoAtendimento(),
              dataExpiracao: instanteLocal(somarDias(diaLocal(horario.dataHora), 1), '00:00'),
            },
          },
        }),
      },
      include: { qrCode: true },
    });
  });

  if (!apto) {
    throw new ErroApp(422, 'INAPTO_PRE_TRIAGEM', 'Inaptidão temporária identificada na pré-triagem.', { motivos });
  }
  return paraResposta(agendamento);
}

// Usado no cancelamento pelo doador e no encerramento da conta (RF012).
export async function cancelarNaTransacao(tx, agendamento) {
  const { count } = await tx.agendamento.updateMany({
    where: { id: agendamento.id, statusAgendamento: 'AGENDADO' }, data: { statusAgendamento: 'CANCELADO' },
  });
  if (count === 0) return false;
  await tx.horarioAtendimento.update({
    where: { id: agendamento.HorarioAtendimento_id }, data: { vagasDisponiveis: { increment: 1 } },
  });
  return true;
}

// RF007-A4
export async function cancelar(idCidadao, id) {
  await executarTransacao(async (tx) => {
    const agendamento = await tx.agendamento.findFirst({
      where: { id, Cidadao_Usuario_id: idCidadao, ...filtroAtivo() },
    });
    if (!agendamento || !(await cancelarNaTransacao(tx, agendamento))) {
      throw new ErroApp(404, 'AGENDAMENTO_NAO_ENCONTRADO', 'Agendamento não encontrado ou já encerrado.');
    }
    await notificar(tx, idCidadao, 'Agendamento cancelado',
      `Sua doação de ${formatarQuando(agendamento.dataHora)} foi cancelada e a vaga foi liberada. Quando puder, agende uma nova data.`);
  });
}
