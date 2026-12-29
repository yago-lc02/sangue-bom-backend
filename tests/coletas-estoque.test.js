// Coleta e estoque ficam no mesmo arquivo: os testes de um arquivo rodam em sequência
// e todos compartilham as mesmas 8 linhas de estoque.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import {
  agendar, api, criarCidadao, criarHorario, criarInterno, dia, doacoesPassadas, encerrar, entrar, preparar, prisma, vagasDe,
} from './apoio.js';

let enfermeiro;
let sessao;
before(async () => {
  await preparar();
  enfermeiro = await criarInterno('ENFERMEIRO');
  sessao = await entrar(enfermeiro.email);
});
after(encerrar);

const definirEstoque = (tipo, volumeLitros) => api.put(`/api/estoque/${tipo}`).set(sessao).send({ volumeLitros });
const lerEstoque = async (tipo) => (await api.get('/api/estoque').set(sessao)).body.estoque.find((e) => e.tipoSanguineo === tipo);
const identificar = (codigo) => api.post('/api/coletas/identificar').set(sessao).send({ codigo });
const coletar = (agendamentoId, extra = {}) => api.post('/api/coletas').set(sessao)
  .send({ agendamentoId, volumeML: 450, tipoDoacao: 'Sangue Total', ...extra });
const avisos = async (s) => (await api.get('/api/notificacoes').set(s)).body.notificacoes;
const ler = (id) => prisma.cidadao.findUnique({ where: { Usuario_id: id }, include: { historico: true, selos: true } });

async function comAgendamento(alteracoes = {}) {
  const cidadao = await criarCidadao({ generoBiologico: 'MASCULINO', tipoSanguineo: 'A_POSITIVO', ...alteracoes });
  const horario = await criarHorario(2);
  const { agendamento } = (await agendar(cidadao.sessao, horario.id)).body;
  return { ...cidadao, agendamento, horario };
}

test('RF008: confirma a coleta e atualiza tudo, incluindo o bônus do padrinho', async () => {
  await definirEstoque('A_POSITIVO', 385);
  const padrinho = await criarCidadao();
  const { codigoIndicacao } = await ler(padrinho.id);
  const doador = await comAgendamento({ codigoIndicacao });

  const { body: tela } = await identificar(doador.agendamento.codigo.toLowerCase());
  assert.equal(tela.doador.nome, doador.nome);
  assert.equal(tela.doador.padrinho, padrinho.nome);
  assert.equal(tela.doador.statusAptidao.apto, true);
  assert.equal(tela.doador.cpf, undefined);

  const { status, body } = await coletar(doador.agendamento.id);
  assert.equal(status, 201);
  assert.deepEqual(body.coleta, {
    pontosGanhos: 200, bonusCritico: 0, bonusPadrinho: 50, selosConquistados: ['Doador Prestativo'],
    estoque: { tipoSanguineo: 'A_POSITIVO', volumeLitros: 385.45, nivelNecessidade: 'ESTAVEL' },
  });

  const depois = await ler(doador.id);
  assert.equal(depois.pontosAcumulados, 200);
  assert.equal(depois.historico.length, 1);
  assert.equal(depois.historico[0].statusDoacao, 'CONFIRMADA');
  assert.equal(depois.dataUltimaDoacao.toISOString().slice(0, 10), dia());
  assert.equal((await ler(padrinho.id)).pontosAcumulados, 50);
  const agendamento = await prisma.agendamento.findUnique({ where: { id: doador.agendamento.id }, include: { qrCode: true } });
  assert.equal(agendamento.statusAgendamento, 'CONCLUIDO');
  assert.equal(agendamento.qrCode.utilizado, true);
  assert.equal(agendamento.qrCode.Enfermeiro_Usuario_id, enfermeiro.id);

  // Cada envolvido recebe o próprio aviso, sem o nome de terceiros.
  const doDoador = await avisos(doador.sessao);
  assert.deepEqual(doDoador.map((n) => n.titulo), ['Doação confirmada', 'Doação agendada']);
  assert.match(doDoador[0].mensagem, /ganhou 200 pontos\. Novo selo: Doador Prestativo\./);
  const doPadrinho = await avisos(padrinho.sessao);
  assert.deepEqual(doPadrinho.map((n) => n.titulo), ['Bônus de indicação', 'Novo afilhado']);
  assert.match(doPadrinho[0].mensagem, /ganhou 50 pontos/);
  const [doEnfermeiro] = await avisos(sessao);
  assert.equal(doEnfermeiro.titulo, 'Doação validada');
  assert.match(doEnfermeiro.mensagem, /Sangue Total, 450 mL, tipo A\+/);
  assert.ok(![...doPadrinho, doEnfermeiro].some((n) => n.mensagem.includes(doador.nome)));
});

test('RF008-A2: cliques simultâneos creditam uma única vez e o QR não é reutilizado', async () => {
  const doador = await comAgendamento();
  const antes = (await lerEstoque('A_POSITIVO')).volumeLitros;
  const status = (await Promise.all([1, 2, 3].map(() => coletar(doador.agendamento.id)))).map((r) => r.status);
  assert.deepEqual(status.sort(), [201, 409, 409]);
  const depois = await ler(doador.id);
  assert.equal(depois.pontosAcumulados, 200);
  assert.equal(depois.historico.length, 1);
  assert.equal((await avisos(doador.sessao)).filter((n) => n.titulo === 'Doação confirmada').length, 1);
  assert.equal((await lerEstoque('A_POSITIVO')).volumeLitros, Math.round((antes + 0.45) * 100) / 100);
  for (const entrada of [doador.agendamento.codigo, doador.cpf]) {
    assert.equal((await identificar(entrada)).body.erro.codigo, 'QR_CODE_UTILIZADO');
  }
});

test('Quadro 1: pontuação por tipo de doação, com e sem estoque crítico', async () => {
  const casos = [
    ['Sangue Total', 385, 200], ['Plasma', 385, 200], ['Hemácias', 385, 200], ['Plaquetas', 385, 300],
    ['Sangue Total', 80, 300], ['Plaquetas', 80, 400],
    ['Sangue Total', 81, 200], // nível de Alerta não gera bônus
  ];
  for (const [tipoDoacao, volume, pontos] of casos) {
    const doador = await comAgendamento();
    await definirEstoque('A_POSITIVO', volume);
    assert.equal((await coletar(doador.agendamento.id, { tipoDoacao })).body.coleta.pontosGanhos, pontos, `${tipoDoacao} com ${volume} L`);
  }
});

test('RN017: o doador vê quanto ganhou pela doação e quanto foi bônus', async () => {
  const lerAvisoEHistorico = async (volume) => {
    const doador = await comAgendamento();
    await definirEstoque('A_POSITIVO', volume);
    await coletar(doador.agendamento.id, { tipoDoacao: 'Plaquetas' });
    const { notificacoes } = (await api.get('/api/notificacoes').set(doador.sessao)).body;
    const { doacoes } = (await api.get('/api/historico').set(doador.sessao)).body;
    return [notificacoes.find((n) => n.titulo === 'Doação confirmada').mensagem, doacoes[0].bonusCritico];
  };
  const [comBonus, bonus] = await lerAvisoEHistorico(80);
  assert.match(comBonus, /Você ganhou 400 pontos: 300 pela doação \+ 100 de bônus por estoque crítico\./);
  assert.equal(bonus, 100);
  const [semBonus, nenhum] = await lerAvisoEHistorico(385);
  assert.match(semBonus, /Você ganhou 300 pontos\./);
  assert.equal(nenhum, 0);
});

test('RF008-A1: código inexistente, cancelado, expirado ou CPF sem agendamento', async () => {
  const doador = await comAgendamento();
  const semAgendamento = await criarCidadao();
  assert.equal((await identificar('SB-XXXX-XXXX')).status, 404);
  assert.equal((await identificar(semAgendamento.cpf)).status, 404);
  assert.equal((await identificar(doador.cpf)).status, 200);

  await prisma.qRCode.update({ where: { Agendamento_id: doador.agendamento.id }, data: { dataExpiracao: new Date(Date.now() - 1000) } });
  assert.equal((await identificar(doador.agendamento.codigo)).body.erro.mensagem, 'Agendamento não localizado ou código inválido.');
  assert.equal((await coletar(doador.agendamento.id)).status, 404);

  const cancelado = await comAgendamento();
  await api.post(`/api/agendamentos/${cancelado.agendamento.id}/cancelar`).set(cancelado.sessao);
  assert.equal((await identificar(cancelado.agendamento.codigo)).status, 404);
  assert.equal((await coletar(cancelado.agendamento.id)).status, 404);
  assert.equal((await ler(cancelado.id)).pontosAcumulados, 0);
});

test('RF008/RF007: cancelar e confirmar ao mesmo tempo nunca vale para os dois', async () => {
  for (let i = 0; i < 5; i += 1) {
    const doador = await comAgendamento();
    const [coleta, cancelamento] = await Promise.all([
      coletar(doador.agendamento.id), api.post(`/api/agendamentos/${doador.agendamento.id}/cancelar`).set(doador.sessao),
    ]);
    const { historico } = await ler(doador.id);
    assert.deepEqual([coleta.status, cancelamento.status].sort(), coleta.status === 201 ? [201, 404] : [200, 404]);
    assert.equal(historico.length, coleta.status === 201 ? 1 : 0);
    assert.equal(await vagasDe(doador.horario.id), coleta.status === 201 ? 1 : 2);
  }
});

test('ACID: se a coleta é recusada, nada fica gravado', async () => {
  const doador = await comAgendamento({ tipoSanguineo: 'NAO_SEI' });
  const semTipo = await coletar(doador.agendamento.id);
  assert.equal(semTipo.body.erro.codigo, 'TIPO_SANGUINEO_OBRIGATORIO');
  const agendamento = await prisma.agendamento.findUnique({ where: { id: doador.agendamento.id }, include: { qrCode: true } });
  assert.equal(agendamento.statusAgendamento, 'AGENDADO');
  assert.equal(agendamento.qrCode.utilizado, false);

  assert.equal((await coletar(doador.agendamento.id, { tipoSanguineo: 'B_NEGATIVO' })).status, 201);
  const depois = await ler(doador.id);
  assert.equal(depois.tipoSanguineo, 'B_NEGATIVO');
  assert.equal(depois.historico[0].tipoSanguineo, 'B_NEGATIVO');
});

test('RN002: a carência vale na data real da coleta', async () => {
  const doador = await comAgendamento();
  await doacoesPassadas(doador.id, [59]); // apto no dia agendado, mas não hoje
  const { body } = await identificar(doador.agendamento.codigo);
  assert.equal(body.doador.statusAptidao.codigo, 'CARENCIA_BIOLOGICA');
  assert.equal(body.doador.diasDesdeUltimaDoacao, 59);
  assert.equal((await coletar(doador.agendamento.id)).body.erro.codigo, 'CARENCIA_BIOLOGICA');
});

test('RF009: concede o selo de 8 doações e lista a validação recente com nome abreviado', async () => {
  const doador = await comAgendamento({ nome: 'Tadeu Prado Quintela' });
  await doacoesPassadas(doador.id, [400, 500, 600, 700, 800, 900, 1000]);
  const { body } = await coletar(doador.agendamento.id);
  assert.deepEqual(body.coleta.selosConquistados, ['Doador Prestativo', 'Doador Responsável']);
  const recentes = (await api.get('/api/coletas/recentes').set(sessao)).body.coletas;
  assert.equal(recentes[0].doador, 'T. Quintela');
});

test('RF008: valida volume e tipo de doação', async () => {
  const { body } = await coletar(1, { volumeML: 5000, tipoDoacao: 'Outro', tipoSanguineo: 'NAO_SEI' });
  assert.deepEqual(Object.keys(body.erro.campos).sort(), ['tipoDoacao', 'tipoSanguineo', 'volumeML']);
});

test('RF010: ajuste manual recalcula o nível e recusa valor negativo', async () => {
  for (const [volume, nivel] of [[30, 'CRITICO'], [30.01, 'ALERTA'], [59.99, 'ALERTA'], [60, 'ESTAVEL']]) {
    assert.equal((await definirEstoque('O_NEGATIVO', volume)).body.estoque.nivelNecessidade, nivel);
  }
  assert.equal((await definirEstoque('O_NEGATIVO', -1)).status, 400);
  assert.equal((await definirEstoque('NAO_SEI', 10)).status, 400);
  const resposta = await api.get('/api/estoque').set(sessao);
  assert.equal(resposta.body.estoque.length, 8);
  assert.deepEqual(resposta.body.estoque.find((e) => e.tipoSanguineo === 'O_NEGATIVO').limites, { critico: 30, estavel: 60 });
  assert.equal(resposta.headers['cache-control'], 'no-store'); // a tela sempre recebe o valor atual
});

test('RF010: conta elegíveis e notifica todos os cidadãos ativos, sem duplicar', async () => {
  await definirEstoque('AB_NEGATIVO', 1);
  const elegiveis = async () => (await lerEstoque('AB_NEGATIVO')).doadoresElegiveis;
  const antes = await elegiveis();
  const apto = await criarCidadao({ tipoSanguineo: 'AB_NEGATIVO' });
  const emCarencia = await criarCidadao({ tipoSanguineo: 'AB_NEGATIVO' });
  await doacoesPassadas(emCarencia.id, [10]);
  assert.equal(await elegiveis(), antes + 1);

  await prisma.notificacao.deleteMany({ where: { estoqueSanguineo: { tipoSanguineo: 'AB_NEGATIVO' } } });
  const alertar = (tipo) => api.post(`/api/estoque/${tipo}/alerta`).set(sessao);
  const status = (await Promise.all([alertar('AB_NEGATIVO'), alertar('AB_NEGATIVO')])).map((r) => r.status);
  assert.deepEqual(status.sort(), [201, 409]);
  for (const { sessao: s } of [apto, emCarencia]) {
    const { notificacoes } = (await api.get('/api/notificacoes').set(s)).body;
    assert.equal(notificacoes.filter((n) => n.titulo === 'Precisamos de sangue AB-').length, 1);
  }
  await definirEstoque('AB_NEGATIVO', 50);
  assert.equal((await alertar('AB_NEGATIVO')).body.erro.codigo, 'ESTOQUE_ESTAVEL');
});

test('RN020: coleta e estoque são exclusivos do Enfermeiro', async () => {
  const cidadao = await criarCidadao();
  const admin = await criarInterno('ADMINISTRADOR');
  for (const s of [cidadao.sessao, await entrar(admin.email)]) {
    for (const [metodo, rota] of [['get', '/api/estoque'], ['put', '/api/estoque/O_NEGATIVO'], ['post', '/api/estoque/O_NEGATIVO/alerta'],
      ['post', '/api/coletas'], ['post', '/api/coletas/identificar'], ['get', '/api/coletas/recentes']]) {
      assert.equal((await api[metodo](rota).set(s)).status, 403, rota);
    }
  }
});

test('Notificações: ajuste de estoque fica registrado para o enfermeiro', async () => {
  await definirEstoque('B_NEGATIVO', 1234.5);
  const [ultima] = await avisos(sessao);
  assert.equal(ultima.titulo, 'Estoque atualizado');
  assert.match(ultima.mensagem, /B- ajustado para 1\.234,5 L/);
});
