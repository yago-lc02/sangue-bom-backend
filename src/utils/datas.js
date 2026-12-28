import { FUSO_HORARIO } from '../config/constantes.js';

const formatador = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO_HORARIO, year: 'numeric', month: '2-digit', day: '2-digit',
});

// Dia civil em Rio Verde, no formato AAAA-MM-DD, para um instante qualquer.
export const diaLocal = (instante = new Date()) => formatador.format(instante);

// Colunas DATE do banco são lidas e gravadas como meia-noite UTC.
export const paraColunaDate = (dia) => new Date(`${dia}T00:00:00.000Z`);
export const deColunaDate = (data) => (data ? data.toISOString().slice(0, 10) : null);

export function somarDias(dia, quantidade) {
  const data = paraColunaDate(dia);
  data.setUTCDate(data.getUTCDate() + quantidade);
  return deColunaDate(data);
}

// Instante correspondente a um horário local de Rio Verde (UTC-3, sem horário de verão).
export const instanteLocal = (dia, hora) => new Date(`${dia}T${hora}:00.000-03:00`);

export function calcularIdade(nascimento, referencia = diaLocal()) {
  const [anoN, mesN, diaN] = nascimento.split('-').map(Number);
  const [anoR, mesR, diaR] = referencia.split('-').map(Number);
  const fezAniversario = mesR > mesN || (mesR === mesN && diaR >= diaN);
  return anoR - anoN - (fezAniversario ? 0 : 1);
}

export function diaValido(dia) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return false;
  const data = paraColunaDate(dia);
  return !Number.isNaN(data.getTime()) && deColunaDate(data) === dia;
}

export function somarAnos(dia, quantidade) {
  const data = paraColunaDate(dia);
  data.setUTCFullYear(data.getUTCFullYear() + quantidade);
  return deColunaDate(data);
}

export const diasEntre = (inicio, fim) => Math.round((paraColunaDate(fim) - paraColunaDate(inicio)) / 86_400_000);

export const formatarDia = (dia) => dia.split('-').reverse().join('/');

// Criado uma única vez: montar o formatador a cada horário deixava a grade lenta.
const formatadorHora = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO_HORARIO, hour: '2-digit', minute: '2-digit' });
export const formatarHora = (instante) => formatadorHora.format(instante);
