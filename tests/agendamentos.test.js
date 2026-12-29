import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { diaLocal, somarDias } from '../src/utils/datas.js';
import {
  agendar, api, criarCidadao, criarHorario, criarInterno, dia, doacoesPassadas, encerrar, entrar, nascidoHa,
  preparar, prisma, RESPOSTAS_APTAS, vagasDe,
} from './apoio.js';

before(preparar);
after(encerrar);

const homem = (alteracoes) => criarCidadao({ generoBiologico: 'MASCULINO', ...alteracoes });
const verificar = (sessao, horarioId, extra) =>
  api.post('/api/agendamentos/verificar').set(sessao).send({ horarioId, ...extra });

test('RF007: agenda, reserva a vaga e gera o QR Code válido até o fim do dia', async () => {
  const cidadao = await homem();
  const horario = await criarHorario(4);
  const { body: etapa } = await verificar(cidadao.sessao, horario.id);
  assert.equal(etapa.perguntas.length, 5);
  assert.equal(await vagasDe(horario.id), 4); // verificar não grava nada

  const { status, body } = await agendar(cidadao.sessao, horario.id);
  assert.equal(status, 201);
  assert.equal(body.agendamento.statusAgendamento, 'AGENDADO');
  assert.match(body.agendamento.codigo, /^SB-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  assert.equal(body.agendamento.dataExpiracao, `${somarDias(diaLocal(horario.dataHora), 1)}T03:00:00.000Z`);
  assert.equal(await vagasDe(horario.id), 3);
  const triagem = await prisma.preTriagem.findUnique({ where: { Agendamento_id: body.agendamento.id } });
  assert.equal(triagem.aptoTriagem, true);
  assert.equal((await api.get('/api/agendamentos/ativo').set(cidadao.sessao)).body.agendamento.codigo, body.agendamento.codigo);
});

test('RF007-A1: na disputa pela última vaga, só um doador consegue', async () => {
  const cidadaos = await Promise.all([1, 2, 3, 4].map(() => homem()));
  const horario = await criarHorario(1);
  const respostas = await Promise.all(cidadaos.map((c) => agendar(c.sessao, horario.id)));
  assert.deepEqual(respostas.map((r) => r.status).sort(), [201, 409, 409, 409]);
  assert.equal(await vagasDe(horario.id), 0);
});

test('RNF006: envios duplicados do mesmo doador geram um só agendamento', async () => {
  const cidadao = await homem();
  const [a, b] = await Promise.all([criarHorario(4), criarHorario(4)]);
  const respostas = await Promise.all([a.id, a.id, b.id].map((id) => agendar(cidadao.sessao, id)));
  assert.deepEqual(respostas.map((r) => r.status).sort(), [201, 409, 409]);
  assert.equal(await vagasDe(a.id) + await vagasDe(b.id), 7);
});

test('RF005-A1: bloqueia a carência no verificar e no agendar, com a data de liberação', async () => {
  const cidadao = await homem();
  await doacoesPassadas(cidadao.id, [50]);
  const horario = await criarHorario(1, 3); // 53 dias após a doação
  for (const resposta of [await verificar(cidadao.sessao, horario.id), await agendar(cidadao.sessao, horario.id)]) {
    assert.equal(resposta.status, 422);
    assert.equal(resposta.body.erro.codigo, 'CARENCIA_BIOLOGICA');
    assert.equal(resposta.body.erro.dataLiberacao, dia(10));
  }
  assert.equal((await agendar(cidadao.sessao, (await criarHorario(1, 10)).id)).status, 201);
});

test('RF005-A2: bloqueia o teto anual', async () => {
  const cidadao = await homem();
  await doacoesPassadas(cidadao.id, [70, 150, 230, 310]);
  const { body } = await agendar(cidadao.sessao, (await criarHorario()).id);
  assert.equal(body.erro.codigo, 'LIMITE_ANUAL');
});

test('RF006-A1: inaptidão é registrada, não ocupa vaga e mostra o motivo', async () => {
  const cidadao = await homem();
  const horario = await criarHorario(1);
  const reprovado = await agendar(cidadao.sessao, horario.id, {
    respostas: { ...RESPOSTAS_APTAS, tatuagemPiercing12Meses: 'SIM' },
  });
  assert.equal(reprovado.status, 422);
  assert.equal(reprovado.body.erro.codigo, 'INAPTO_PRE_TRIAGEM');
  assert.equal(reprovado.body.erro.motivos.length, 1);
  const [registro] = await prisma.agendamento.findMany({
    where: { Cidadao_Usuario_id: cidadao.id }, include: { preTriagem: true, qrCode: true },
  });
  assert.equal(registro.statusAgendamento, 'CANCELADO');
  assert.equal(registro.preTriagem.aptoTriagem, false);
  assert.equal(registro.qrCode, null);
  assert.equal(await vagasDe(horario.id), 1);
  const painel = async () => (await api.get('/api/cidadaos/painel').set(cidadao.sessao)).body.statusBiologico;
  assert.equal((await painel()).codigo, 'INAPTO_PRE_TRIAGEM');

  assert.equal((await agendar(cidadao.sessao, horario.id)).status, 201); // condição mudou
  assert.equal((await painel()).apto, true);
});

test('RF006: exige todas as respostas e a declaração de veracidade', async () => {
  const cidadao = await homem();
  const { status, body } = await agendar(cidadao.sessao, (await criarHorario()).id, {
    respostas: { ...RESPOSTAS_APTAS, jaDoouSangue: 'NAO_SEI', doadorMedula: undefined }, declaracaoVeracidade: false,
  });
  assert.equal(status, 400);
  assert.deepEqual(Object.keys(body.erro.campos).sort(),
    ['declaracaoVeracidade', 'respostas.doadorMedula', 'respostas.jaDoouSangue']);
});

test('RF007-A3: menor de idade precisa confirmar a ciência do termo', async () => {
  const menor = await homem({ dataNascimento: nascidoHa(17), cienciaMenorIdade: true });
  const horario = await criarHorario();
  const semCiencia = await verificar(menor.sessao, horario.id);
  assert.equal(semCiencia.body.erro.codigo, 'CIENCIA_MENOR_IDADE');
  assert.ok(semCiencia.body.erro.urlTermo);
  assert.equal((await agendar(menor.sessao, horario.id, { cienciaMenorIdade: true })).status, 201);
});

test('RN003: abaixo de 50 kg não agenda; ao atualizar o peso, libera', async () => {
  const cidadao = await homem({ peso: 48 });
  const horario = await criarHorario();
  assert.equal((await agendar(cidadao.sessao, horario.id)).body.erro.codigo, 'PESO_INSUFICIENTE');
  await api.put('/api/cidadaos/perfil').set(cidadao.sessao).send({ ...cidadao, sessao: undefined, peso: 52 });
  assert.equal((await api.get('/api/cidadaos/painel').set(cidadao.sessao)).body.statusBiologico.apto, true);
  assert.equal((await agendar(cidadao.sessao, horario.id)).status, 201);
});

test('RF007-A4: cancela uma só vez, devolve a vaga, notifica e permite reagendar', async () => {
  const cidadao = await homem();
  const intruso = await homem();
  const horario = await criarHorario(1);
  const { id } = (await agendar(cidadao.sessao, horario.id)).body.agendamento;
  const cancelar = (sessao) => api.post(`/api/agendamentos/${id}/cancelar`).set(sessao);

  assert.equal((await cancelar(intruso.sessao)).status, 404);
  const status = (await Promise.all([cancelar(cidadao.sessao), cancelar(cidadao.sessao)])).map((r) => r.status);
  assert.deepEqual(status.sort(), [200, 404]);
  assert.equal(await vagasDe(horario.id), 1);

  const ler = async () => (await api.get('/api/notificacoes').set(cidadao.sessao)).body;
  const { notificacoes, naoLidas } = await ler();
  assert.equal(notificacoes.filter((n) => n.titulo === 'Agendamento cancelado').length, 1);
  assert.ok(naoLidas >= 1);
  await api.post('/api/notificacoes/marcar-lidas').set(cidadao.sessao);
  assert.ok((await ler()).notificacoes.find((n) => n.titulo === 'Agendamento cancelado').lida);
  assert.equal((await agendar(cidadao.sessao, horario.id)).status, 201);
});

test('RF007: lista só horários futuros do mês e recusa horário passado ou inexistente', async () => {
  const cidadao = await homem();
  const passado = await criarHorario(1, -1);
  const sorteado = await criarHorario(2, 1);
  const foraDaGrade = await prisma.horarioAtendimento.update({ // 6h antes: madrugada, fora do atendimento
    where: { id: sorteado.id }, data: { dataHora: new Date(sorteado.dataHora.getTime() - 6 * 3_600_000) },
  });
  const dataHora = new Date(`${diaLocal(foraDaGrade.dataHora)}T11:10:00Z`); // 08:10
  const vagas = { vagasDisponiveis: 2, limiteMaximo: 2 };
  const futuro = await prisma.horarioAtendimento.upsert({ where: { dataHora }, update: vagas, create: { dataHora, ...vagas } });
  const { body } = await api.get('/api/agendamentos/horarios').query({ mes: diaLocal(futuro.dataHora).slice(0, 7) }).set(cidadao.sessao);
  assert.ok(body.horarios.some((h) => h.id === futuro.id && h.dia === diaLocal(futuro.dataHora) && h.vagasDisponiveis === 2));
  assert.ok(!body.horarios.some((h) => [passado.id, foraDaGrade.id].includes(h.id)));
  assert.equal((await agendar(cidadao.sessao, passado.id)).status, 404);
  assert.equal((await agendar(cidadao.sessao, 2147483647)).status, 404);
  assert.equal((await api.get('/api/agendamentos/horarios').query({ mes: '2026-13' }).set(cidadao.sessao)).status, 400);
});

test('RF007: horário em feriado não aparece nem pode ser reservado', async () => {
  const cidadao = await homem();
  const ano = Number(diaLocal().slice(0, 4)) + 1;
  const dataHora = new Date(`${ano}-12-25T12:00:00Z`);
  const natal = await prisma.horarioAtendimento.upsert({
    where: { dataHora }, update: {}, create: { dataHora, vagasDisponiveis: 4, limiteMaximo: 4 },
  });
  const { body } = await api.get('/api/agendamentos/horarios').query({ mes: `${ano}-12` }).set(cidadao.sessao);
  assert.ok(!body.horarios.some((h) => h.id === natal.id));
  assert.equal((await agendar(cidadao.sessao, natal.id)).status, 404);
});

test('RN020: agendamento é exclusivo do Cidadão', async () => {
  const enfermeiro = await criarInterno('ENFERMEIRO');
  assert.equal((await api.get('/api/agendamentos/ativo').set(await entrar(enfermeiro.email))).status, 403);
  assert.equal((await api.get('/api/agendamentos/ativo')).status, 401);
});
