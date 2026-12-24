import {
  IDADE_MAXIMA, IDADE_MAXIMA_PRIMEIRA_DOACAO, IDADE_MINIMA, PESO_MINIMO_KG, REGRAS_INTERVALO,
} from '../../config/constantes.js';
import { calcularIdade, deColunaDate, diaLocal, formatarDia, somarAnos, somarDias } from '../../utils/datas.js';

const impedimento = (codigo, mensagem, dataLiberacao = null) => ({ codigo, mensagem, dataLiberacao });

// RF005 - regra pura, sem banco. Datas no formato AAAA-MM-DD.
// Devolve o impedimento na data desejada ou null quando a pessoa está apta.
export function avaliarElegibilidade({ dataNascimento, peso, generoBiologico, diasDoacoes }, dia) {
  const idade = calcularIdade(dataNascimento, dia);
  if (idade < IDADE_MINIMA || idade > IDADE_MAXIMA) {
    return impedimento('IDADE_NAO_PERMITIDA', `A doação é permitida de ${IDADE_MINIMA} a ${IDADE_MAXIMA} anos.`);
  }
  if (diasDoacoes.length === 0 && idade > IDADE_MAXIMA_PRIMEIRA_DOACAO) {
    return impedimento('IDADE_PRIMEIRA_DOACAO',
      `A primeira doação deve ocorrer até os ${IDADE_MAXIMA_PRIMEIRA_DOACAO} anos.`);
  }
  if (peso < PESO_MINIMO_KG) {
    return impedimento('PESO_INSUFICIENTE',
      `O peso mínimo para doar é ${PESO_MINIMO_KG} kg. Atualize seu perfil se o peso informado mudou.`);
  }

  const { dias, maximoAnual } = REGRAS_INTERVALO[generoBiologico];
  const doacoes = [...diasDoacoes].sort().reverse(); // da mais recente para a mais antiga
  const bloqueios = [];

  // A1: intervalo mínimo desde a última doação
  const fimCarencia = doacoes[0] && somarDias(doacoes[0], dias);
  if (fimCarencia && dia < fimCarencia) {
    bloqueios.push(impedimento('CARENCIA_BIOLOGICA',
      `É necessário aguardar ${dias} dias entre doações. Você estará apto a doar em ${formatarDia(fimCarencia)}.`,
      fimCarencia));
  }

  // A2: teto anual. Abre vaga quando a doação mais antiga do limite completa 12 meses.
  const fimTeto = doacoes[maximoAnual - 1] && somarAnos(doacoes[maximoAnual - 1], 1);
  if (fimTeto && dia < fimTeto) {
    bloqueios.push(impedimento('LIMITE_ANUAL',
      `Você atingiu o limite de ${maximoAnual} doações em 12 meses. Nova doação liberada em ${formatarDia(fimTeto)}.`,
      fimTeto));
  }

  // Havendo os dois bloqueios, vale a data mais distante: só nela a pessoa estará de fato liberada.
  return bloqueios.sort((a, b) => b.dataLiberacao.localeCompare(a.dataLiberacao))[0] ?? null;
}

// Relações que a consulta do cidadão precisa trazer para usar avaliarCidadao.
export const dadosElegibilidade = {
  historico: { where: { statusDoacao: 'CONFIRMADA' }, select: { dataColeta: true } },
};

export function avaliarCidadao(cidadao, dia = diaLocal()) {
  const diasDoacoes = cidadao.historico.map((h) => diaLocal(h.dataColeta));
  const ultima = deColunaDate(cidadao.dataUltimaDoacao);
  if (ultima && !diasDoacoes.includes(ultima)) diasDoacoes.push(ultima);
  return avaliarElegibilidade({
    dataNascimento: deColunaDate(cidadao.dataNascimento),
    peso: cidadao.peso,
    generoBiologico: cidadao.generoBiologico,
    diasDoacoes,
  }, dia);
}

// "Status Biológico" do painel e do atendimento: soma o resultado da última pré-triagem.
export function statusBiologico(cidadao) {
  const bloqueio = avaliarCidadao(cidadao);
  if (bloqueio) return { apto: false, ...bloqueio };
  if (!cidadao.aptoParaDoar) {
    return {
      apto: false,
      ...impedimento('INAPTO_PRE_TRIAGEM',
        'Sua última pré-triagem indicou inaptidão. Quando a condição mudar, responda novamente ao agendar.'),
    };
  }
  return { apto: true, codigo: null, mensagem: 'Apto para doar', dataLiberacao: null };
}
