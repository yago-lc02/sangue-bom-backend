import assert from 'node:assert/strict';
import { test } from 'node:test';
import { avaliarElegibilidade } from '../src/modules/agendamentos/elegibilidade.js';
import { motivosInaptidao, montarPerguntas } from '../src/modules/agendamentos/preTriagem.js';
import { abreviarNome, mascararNome } from '../src/utils/nomes.js';

const pessoa = (alteracoes = {}) => ({
  dataNascimento: '1990-01-01', peso: 70, generoBiologico: 'MASCULINO', diasDoacoes: [], ...alteracoes,
});
const codigo = (dados, dia) => avaliarElegibilidade(pessoa(dados), dia)?.codigo ?? null;

test('RN002: homem libera exatamente no 60º dia', () => {
  const dados = { diasDoacoes: ['2026-10-01'] };
  const bloqueio = avaliarElegibilidade(pessoa(dados), '2026-11-29'); // 59 dias
  assert.equal(bloqueio.codigo, 'CARENCIA_BIOLOGICA');
  assert.equal(bloqueio.dataLiberacao, '2026-11-30');
  assert.equal(codigo(dados, '2026-11-30'), null);
});

test('RN002: mulher libera exatamente no 90º dia', () => {
  const dados = { generoBiologico: 'FEMININO', diasDoacoes: ['2026-10-01'] };
  assert.equal(codigo(dados, '2026-12-29'), 'CARENCIA_BIOLOGICA');
  assert.equal(codigo(dados, '2026-12-30'), null);
});

test('RN013: teto anual libera quando a doação mais antiga completa 12 meses', () => {
  const homem = { diasDoacoes: ['2026-01-10', '2026-04-01', '2026-06-15', '2026-09-01'] };
  const bloqueio = avaliarElegibilidade(pessoa(homem), '2026-12-01');
  assert.equal(bloqueio.codigo, 'LIMITE_ANUAL');
  assert.equal(bloqueio.dataLiberacao, '2027-01-10');
  assert.equal(codigo(homem, '2027-01-09'), 'LIMITE_ANUAL');
  assert.equal(codigo(homem, '2027-01-10'), null);

  const mulher = { generoBiologico: 'FEMININO', diasDoacoes: ['2026-01-10', '2026-04-20', '2026-08-01'] };
  assert.equal(codigo(mulher, '2026-12-01'), 'LIMITE_ANUAL');
  assert.equal(codigo({ ...mulher, diasDoacoes: mulher.diasDoacoes.slice(1) }, '2026-12-01'), null);
});

test('RF005: com os dois bloqueios, informa a data em que estará liberado de fato', () => {
  const bloqueio = avaliarElegibilidade(
    pessoa({ diasDoacoes: ['2026-01-10', '2026-04-01', '2026-06-15', '2026-12-01'] }), '2026-12-20',
  );
  assert.equal(bloqueio.dataLiberacao, '2027-01-30'); // carência vence depois do teto
  assert.equal(bloqueio.codigo, 'CARENCIA_BIOLOGICA');
});

test('RN001: faixa etária na data da doação e primeira doação até 60 anos', () => {
  assert.equal(codigo({ dataNascimento: '2010-12-21' }, '2026-12-20'), 'IDADE_NAO_PERMITIDA');
  assert.equal(codigo({ dataNascimento: '2010-12-21' }, '2026-12-21'), null);
  assert.equal(codigo({ dataNascimento: '1965-12-22' }, '2026-12-21'), null); // 60 anos
  assert.equal(codigo({ dataNascimento: '1965-12-21' }, '2026-12-21'), 'IDADE_PRIMEIRA_DOACAO'); // 61 anos
  assert.equal(codigo({ dataNascimento: '1965-12-21', diasDoacoes: ['2020-01-01'] }, '2026-12-21'), null);
  assert.equal(codigo({ dataNascimento: '1956-12-21', diasDoacoes: ['2020-01-01'] }, '2026-12-21'), 'IDADE_NAO_PERMITIDA');
});

test('RN003: peso mínimo de 50 kg', () => {
  assert.equal(codigo({ peso: 49.9 }, '2026-12-21'), 'PESO_INSUFICIENTE');
  assert.equal(codigo({ peso: 50 }, '2026-12-21'), null);
});

test('RF006: avaliação das respostas da pré-triagem', () => {
  const aptas = {
    jaDoouSangue: 'NAO', doadorMedula: 'NAO', diabetesNaoControlada: 'NAO',
    tatuagemPiercing12Meses: 'NAO', estaGravidaOuAmamentando: 'NAO',
  };
  assert.deepEqual(motivosInaptidao(aptas), []);
  for (const medula of ['SIM', 'NAO_SEI']) assert.deepEqual(motivosInaptidao({ ...aptas, doadorMedula: medula }), []);
  for (const campo of ['diabetesNaoControlada', 'tatuagemPiercing12Meses', 'estaGravidaOuAmamentando']) {
    for (const valor of ['SIM', 'NAO_SEI']) assert.equal(motivosInaptidao({ ...aptas, [campo]: valor }).length, 1);
  }
  assert.equal(motivosInaptidao({ ...aptas, jaDoouSangue: 'SIM' }).length, 1);
  assert.match(montarPerguntas('MASCULINO')[0].texto, /60 dias/);
  assert.match(montarPerguntas('FEMININO')[0].texto, /90 dias/);
});

test('RNF010: mascaramento e abreviação de nomes', () => {
  assert.equal(mascararNome('Marcos Klein'), 'M***s');
  assert.equal(mascararNome('Zé Silva'), 'Z***é');
  assert.equal(abreviarNome('Bruno Farias Pereira'), 'B. Pereira');
});
