import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import {
  agendar, api, criarCidadao, criarHorario, criarInterno, dadosCidadao, doacoesPassadas, encerrar, entrar, preparar,
  prisma, SENHA, vagasDe,
} from './apoio.js';

before(preparar);
after(encerrar);

const ranking = async (sessao, periodo) => (await api.get('/api/ranking').query({ periodo }).set(sessao)).body;
const excluir = (sessao, senha = SENHA) => api.post('/api/conta/excluir').set(sessao).send({ senha });
const codigoDe = async (id) => (await prisma.cidadao.findUnique({ where: { Usuario_id: id } })).codigoIndicacao;

test('RF009: ordena por pontos, mascara terceiros e destaca o próprio nome', async () => {
  // Tira do topo os líderes criados em execuções anteriores (o banco de teste é reaproveitado).
  const antigos = { usuario: { nome: { in: ['Valdirene Campeã Teste', 'Wagner Vice Teste'] } } };
  await prisma.historicoDoacao.deleteMany({ where: { cidadao: antigos } });
  await prisma.cidadao.updateMany({ where: antigos, data: { pontosAcumulados: 0 } });

  const lider = await criarCidadao({ nome: 'Valdirene Campeã Teste' });
  const vice = await criarCidadao({ nome: 'Wagner Vice Teste' });
  await doacoesPassadas(lider.id, [0], { pontosGanhos: 9_000_000 });
  await doacoesPassadas(vice.id, [0], { pontosGanhos: 8_000_000 });
  for (const periodo of ['ANUAL', 'GERAL']) {
    const { classificacao } = await ranking(vice.sessao, periodo);
    const [primeiro, segundo] = classificacao;
    assert.deepEqual([primeiro.nome, primeiro.selo, primeiro.proprio], ['V***e', '1º Lugar', false]);
    assert.deepEqual([segundo.nome, segundo.selo, segundo.proprio], ['Wagner Vice Teste', '2º Lugar', true]);
    assert.ok(!JSON.stringify(classificacao).includes('Campeã'));
    assert.deepEqual(Object.keys(primeiro).sort(), ['doacoes', 'nome', 'pontos', 'posicao', 'proprio', 'selo']);
  }
});

test('RF009: o período filtra as doações e inclui o bônus de apadrinhamento', async () => {
  const padrinho = await criarCidadao();
  const afilhado = await criarCidadao({ codigoIndicacao: await codigoDe(padrinho.id) });
  await doacoesPassadas(afilhado.id, [0, 400]);
  await prisma.cidadao.update({ where: { Usuario_id: padrinho.id }, data: { pontosAcumulados: 100 } });
  const proprio = async (c, periodo) => (await ranking(c.sessao, periodo)).classificacao.find((l) => l.proprio);
  assert.equal((await proprio(padrinho, 'ANUAL')).pontos, 50);
  assert.equal((await proprio(padrinho, 'GERAL')).pontos, 100);
  assert.deepEqual([(await proprio(afilhado, 'ANUAL')).doacoes, (await proprio(afilhado, 'GERAL')).doacoes], [1, 2]);
});

test('RF009-A1: quem nunca doou aparece por último, com 0 pontos', async () => {
  const novato = await criarCidadao();
  const { classificacao } = await ranking(novato.sessao, 'GERAL');
  const ultimo = classificacao.at(-1);
  assert.equal(ultimo.proprio, true);
  assert.equal(ultimo.pontos, 0);
  assert.equal(ultimo.selo, null);
});

test('RF011: histórico próprio com litros, última doação e lista; vazio sem doações', async () => {
  const cidadao = await criarCidadao();
  const consultar = async () => (await api.get('/api/historico').set(cidadao.sessao)).body;
  assert.deepEqual(await consultar(), { totalLitros: 0, ultimaDoacao: null, doacoes: [] });
  await doacoesPassadas(cidadao.id, [100, 200]);
  const { totalLitros, ultimaDoacao, doacoes } = await consultar();
  assert.equal(totalLitros, 0.9);
  assert.equal(ultimaDoacao, doacoes[0].dataColeta);
  assert.equal(doacoes.length, 2);
});

test('RF013: orientações do cidadão e painel inicial', async () => {
  const cidadao = await criarCidadao();
  const enfermeiro = await criarInterno('ENFERMEIRO');
  const { body: guia } = await api.get('/api/orientacoes').set(cidadao.sessao);
  assert.ok(guia.preDoacao.length && guia.posDoacao.length && guia.resumo.length === 4);
  assert.equal((await api.get('/api/orientacoes').set(await entrar(enfermeiro.email))).status, 403);
  assert.equal((await api.get('/api/orientacoes')).status, 401);
  const { body } = await api.get('/api/cidadaos/painel').set(cidadao.sessao);
  assert.deepEqual([body.totalDoacoes, body.pontosImpacto, body.statusBiologico.apto, body.proximaDoacao], [0, 0, true, null]);
});

test('RF014: código, link de convite e total de indicados', async () => {
  const padrinho = await criarCidadao();
  const codigo = await codigoDe(padrinho.id);
  await criarCidadao({ codigoIndicacao: codigo });
  const { body } = await api.get('/api/cidadaos/indicacao').set(padrinho.sessao);
  assert.deepEqual(body, {
    codigoIndicacao: codigo, linkConvite: `http://localhost:5173/cadastrar?ref=${codigo}`, totalIndicados: 1,
  });
});

test('RF012-A1: senha incorreta não exclui a conta', async () => {
  const cidadao = await criarCidadao();
  const resposta = await excluir(cidadao.sessao, 'Errada123');
  assert.equal(resposta.body.erro.codigo, 'SENHA_INCORRETA');
  assert.equal((await api.get('/api/autenticacao/sessao').set(cidadao.sessao)).status, 200);
});

test('RF012: anonimiza o cidadão, revoga o acesso e preserva só os dados clínicos', async () => {
  const padrinho = await criarCidadao();
  const cidadao = await criarCidadao({ nome: 'Quitéria Sigilosa Teste', codigoIndicacao: await codigoDe(padrinho.id) });
  const afilhado = await criarCidadao({ codigoIndicacao: await codigoDe(cidadao.id) });
  await prisma.usuario.update({ where: { id: cidadao.id }, data: { fotoUrl: 'https://exemplo.com/foto.jpg' } });
  await api.post('/api/autenticacao/recuperar-senha').send({ email: cidadao.email });
  await doacoesPassadas(cidadao.id, [200]);
  const horario = await criarHorario(1);
  assert.equal((await agendar(cidadao.sessao, horario.id)).status, 201);
  const original = await prisma.cidadao.findUnique({ where: { Usuario_id: cidadao.id } });

  assert.equal((await excluir(cidadao.sessao)).status, 200);

  const depois = await prisma.usuario.findUnique({
    where: { id: cidadao.id },
    include: { autenticacao: true, notificacoes: true, cidadao: { include: { historico: true, selos: true, agendamentos: { include: { preTriagem: true } } } } },
  });
  const texto = JSON.stringify(depois);
  for (const dado of ['Quitéria', cidadao.email, cidadao.cpf, '64999990000', original.codigoIndicacao, 'foto.jpg']) {
    assert.ok(!texto.includes(dado), `restou: ${dado}`);
  }
  assert.equal(depois.ativo, false);
  assert.equal(depois.autenticacao, null);
  assert.equal(depois.notificacoes.length, 0);
  assert.equal(depois.cidadao.Padrinho_id, null);
  assert.match(depois.cidadao.dataNascimento.toISOString(), /-01-01T/);
  assert.equal((await prisma.cidadao.findUnique({ where: { Usuario_id: afilhado.id } })).Padrinho_id, null);
  // Preservados: coleta, tipagem e aptidão
  assert.equal(depois.cidadao.historico[0].volumeML, 450);
  assert.equal(depois.cidadao.tipoSanguineo, 'O_POSITIVO');
  assert.equal(depois.cidadao.agendamentos[0].preTriagem.aptoTriagem, true);
  // Vaga devolvida e acesso revogado
  assert.equal(depois.cidadao.agendamentos[0].statusAgendamento, 'CANCELADO');
  assert.equal(await vagasDe(horario.id), 1);
  assert.equal((await api.get('/api/autenticacao/sessao').set(cidadao.sessao)).status, 401);
  assert.equal((await api.post('/api/autenticacao/login').send({ email: cidadao.email, senha: SENHA })).status, 401);
  // Fora do ranking e com e-mail e CPF livres para novo cadastro
  assert.ok(!(await ranking(padrinho.sessao, 'GERAL')).classificacao.some((l) => l.nome === 'U***o'));
  assert.equal((await api.post('/api/cidadaos').send(dadosCidadao({ email: cidadao.email, cpf: cidadao.cpf }))).status, 201);
});

test('RF012: registros desvinculados só para Enfermeiro e Administrador, sem identificadores', async () => {
  const cidadao = await criarCidadao();
  await doacoesPassadas(cidadao.id, [0]);
  await excluir(cidadao.sessao);
  const outro = await criarCidadao();
  assert.equal((await api.get('/api/historico/anonimizados').set(outro.sessao)).status, 403);
  for (const perfil of ['ENFERMEIRO', 'ADMINISTRADOR']) {
    const interno = await criarInterno(perfil);
    const { status, body } = await api.get('/api/historico/anonimizados').set(await entrar(interno.email));
    assert.equal(status, 200);
    assert.ok(body.total >= 1);
    assert.deepEqual(Object.keys(body.doacoes[0]).sort(), ['dataColeta', 'statusDoacao', 'tipoDoacao', 'tipoSanguineo', 'volumeML']);
  }
});

test('RF012: enfermeiro e administrador também encerram a conta, sem reativação', async () => {
  const admin = await criarInterno('ADMINISTRADOR');
  const sessaoAdmin = await entrar(admin.email);
  const enfermeiro = await criarInterno('ENFERMEIRO');
  assert.equal((await excluir(await entrar(enfermeiro.email))).status, 200);
  const { nome, email, ativo, enfermeiro: { coren } } = await prisma.usuario.findUnique({ where: { id: enfermeiro.id }, include: { enfermeiro: true } });
  assert.deepEqual([nome, ativo], ['Usuário Anonimizado', false]);
  assert.match(coren, /^ANON-/);
  assert.ok(!email.includes('teste-'));
  const reativar = await api.put(`/api/usuarios/${enfermeiro.id}`).set(sessaoAdmin).send({
    nome: 'Voltou Ativo', email: enfermeiro.email, perfil: 'ENFERMEIRO', coren: 'Coren-GO 777.888', cargo: 'X', ativo: true,
  });
  assert.equal(reativar.body.erro.codigo, 'CONTA_ANONIMIZADA');
  await criarInterno('ADMINISTRADOR'); // garante que não seja o último
  assert.equal((await excluir(sessaoAdmin)).status, 200);
});

test('Notificações: a mais recente vem primeiro, mesmo com uma data futura gravada antes', async () => {
  const { id, sessao } = await criarCidadao();
  const base = { Usuario_id: id, mensagem: 'Teste' };
  await prisma.notificacao.create({ data: { ...base, titulo: 'Antiga', dataEnvio: new Date(Date.now() + 90 * 86_400_000) } });
  await prisma.notificacao.create({ data: { ...base, titulo: 'Nova' } });
  const { notificacoes } = (await api.get('/api/notificacoes').set(sessao)).body;
  assert.deepEqual(notificacoes.map((n) => n.titulo).slice(0, 2), ['Nova', 'Antiga']);
});
