import { paraColunaDate, somarDias } from './datas.js';

// Feriados de data fixa (MM-DD).
const NACIONAIS = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
const MUNICIPAIS = ['01-20', '08-05']; // Rio Verde - GO: Dia de São Sebastião e aniversário da cidade

// Domingo de Páscoa (algoritmo de Meeus/Butcher), base para a Sexta-feira Santa.
export function pascoa(ano) {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const soma = h + l - 7 * m + 114;
  return `${ano}-${String(Math.floor(soma / 31)).padStart(2, '0')}-${String((soma % 31) + 1).padStart(2, '0')}`;
}

export const ehFeriado = (dia) =>
  NACIONAIS.includes(dia.slice(5)) || MUNICIPAIS.includes(dia.slice(5))
  || dia === somarDias(pascoa(Number(dia.slice(0, 4))), -2);

// Dias em que a unidade atende: segunda a sexta, exceto feriados.
export function diaDeAtendimento(dia) {
  const semana = paraColunaDate(dia).getUTCDay();
  return semana !== 0 && semana !== 6 && !ehFeriado(dia);
}
