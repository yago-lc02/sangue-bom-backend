import assert from 'node:assert/strict';
import { test } from 'node:test';
import { horariosDoDia } from '../src/modules/agendamentos/grade.service.js';
import { calcularNivel } from '../src/modules/estoque/nivel.js';
import { cpfValido } from '../src/utils/cpf.js';
import { calcularIdade, diaLocal, somarDias } from '../src/utils/datas.js';
import { diaDeAtendimento, ehFeriado, pascoa } from '../src/utils/feriados.js';

test('CPF: valida os dígitos verificadores', () => {
  assert.equal(cpfValido('52998224725'), true);
  assert.equal(cpfValido('52998224724'), false);
  assert.equal(cpfValido('00000000000'), false);
});

test('Datas: idade, soma de dias e fuso de Rio Verde', () => {
  assert.equal(calcularIdade('2008-12-22', '2026-12-21'), 17);
  assert.equal(calcularIdade('2008-12-21', '2026-12-21'), 18);
  assert.equal(calcularIdade('2008-02-29', '2024-02-28'), 15);
  assert.equal(somarDias('2026-12-21', 60), '2027-02-19');
  assert.equal(diaLocal(new Date('2026-12-22T02:30:00Z')), '2026-12-21');
});

test('RF007: grade do portal da Hemogo (61 horários em dia útil, nenhum no fim de semana)', () => {
  const horarios = horariosDoDia('2026-12-21'); // segunda-feira
  assert.equal(horarios.length, 61);
  assert.equal(new Set(horarios.map(Number)).size, 61);
  assert.equal(horarios[0].toISOString(), '2026-12-21T11:10:00.000Z');
  assert.equal(horarios.at(-1).toISOString(), '2026-12-21T20:55:00.000Z');
  assert.equal(horariosDoDia('2026-12-26').length + horariosDoDia('2026-12-27').length, 0);
});

test('RF010: níveis coerentes com a Figura 12', () => {
  assert.equal(calcularNivel('O_NEGATIVO', 25), 'CRITICO');
  assert.equal(calcularNivel('A_NEGATIVO', 20), 'ALERTA');
  assert.equal(calcularNivel('B_NEGATIVO', 20), 'ESTAVEL');
  assert.equal(calcularNivel('AB_NEGATIVO', 5), 'ESTAVEL');
});

test('RF007: feriados nacionais e de Rio Verde ficam fora da grade, inclusive a Sexta-feira Santa', () => {
  assert.deepEqual([2024, 2026, 2027, 2028].map(pascoa), ['2024-03-31', '2026-04-05', '2027-03-28', '2028-04-16']);
  for (const dia of ['2026-12-25', '2027-01-01', '2027-03-26', '2027-04-21', '2026-11-20', '2027-01-20', '2027-08-05']) {
    assert.ok(ehFeriado(dia), dia);
    assert.equal(horariosDoDia(dia).length, 0);
  }
  assert.ok(diaDeAtendimento('2026-12-23') && !diaDeAtendimento('2026-12-26'));
});
