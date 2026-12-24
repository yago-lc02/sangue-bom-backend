import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import {
  api, corenUnico, criarCidadao, criarInterno, emailUnico, encerrar, entrar, preparar, prisma, SENHA,
} from './apoio.js';
import { criarPrimeiroAdministrador } from '../src/modules/usuarios/primeiroAdministrador.js';

let admin;
let sessao;
before(async () => {
  await preparar();
  admin = await criarInterno('ADMINISTRADOR');
  sessao = await entrar(admin.email);
});
after(encerrar);

const novoEnfermeiro = (alteracoes = {}) => ({
  nome: 'Ana Enfermeira', email: emailUnico(), senhaProvisoria: SENHA, perfil: 'ENFERMEIRO',
  coren: corenUnico(), cargo: 'Coleta', ativo: true, ...alteracoes,
});
const criar = (dados) => api.post('/api/usuarios').set(sessao).send(dados);

test('RN020: rotas administrativas exigem sessão e perfil Administrador', async () => {
  const cidadao = await criarCidadao();
  const enfermeiro = await criarInterno('ENFERMEIRO');
  const sessoes = [cidadao.sessao, await entrar(enfermeiro.email)];
  for (const [metodo, rota] of [['get', '/api/usuarios'], ['get', `/api/usuarios/${admin.id}`], ['post', '/api/usuarios'], ['put', `/api/usuarios/${admin.id}`]]) {
    assert.equal((await api[metodo](rota)).status, 401);
    for (const s of sessoes) assert.equal((await api[metodo](rota).set(s)).status, 403);
  }
  assert.equal((await api.get('/api/cidadaos/perfil').set(sessao)).status, 403);
});

test('RF002: cadastra enfermeiro, padroniza o Coren e libera o login', async () => {
  const dados = novoEnfermeiro({ coren: 'coren go 9' + String(Date.now()).slice(-6) });
  const { status, body } = await criar(dados);
  assert.equal(status, 201);
  assert.match(body.usuario.coren, /^Coren-GO \d\.\d{3}\.\d{3}$/);
  assert.equal(body.usuario.senha, undefined);
  assert.equal((await api.post('/api/autenticacao/login').send({ email: dados.email, senha: SENHA })).body.usuario.perfil, 'ENFERMEIRO');
});

test('RF002-A1: recusa Coren ou e-mail duplicado', async () => {
  const dados = novoEnfermeiro();
  await criar(dados);
  const repetido = await criar(dados);
  assert.equal(repetido.status, 409);
  assert.deepEqual(Object.keys(repetido.body.erro.campos), ['email', 'coren']);
});

test('RF003: cadastra administrador e exige departamento', async () => {
  const dados = { nome: 'Novo Admin', email: emailUnico(), senhaProvisoria: SENHA, perfil: 'ADMINISTRADOR' };
  const semDepartamento = await criar(dados);
  assert.deepEqual(Object.keys(semDepartamento.body.erro.campos), ['departamento']);
  assert.equal((await criar({ ...dados, departamento: 'RH' })).body.usuario.departamento, 'RH');
});

test('RF002: painel interno não cria cidadão e valida o Coren', async () => {
  assert.equal((await criar(novoEnfermeiro({ perfil: 'CIDADAO' }))).status, 400);
  assert.ok((await criar(novoEnfermeiro({ coren: 'Coren-XX 12' }))).body.erro.campos.coren);
});

test('RF002: inativar o enfermeiro derruba a sessão aberta e o login', async () => {
  const dados = novoEnfermeiro();
  const { body } = await criar(dados);
  const sessaoEnfermeiro = await entrar(dados.email);
  const { senhaProvisoria, ...semSenha } = dados;
  const edicao = await api.put(`/api/usuarios/${body.usuario.id}`).set(sessao).send({ ...semSenha, ativo: false });
  assert.equal(edicao.body.usuario.ativo, false);
  assert.equal((await api.get('/api/autenticacao/sessao').set(sessaoEnfermeiro)).status, 401);
  assert.equal((await api.post('/api/autenticacao/login').send({ email: dados.email, senha: senhaProvisoria })).status, 401);
});

test('RF003: administrador não inativa a si mesmo, não troca perfil e não edita cidadão', async () => {
  const eu = { nome: admin.nome, email: admin.email, perfil: 'ADMINISTRADOR', departamento: 'TI', ativo: false };
  assert.equal((await api.put(`/api/usuarios/${admin.id}`).set(sessao).send(eu)).body.erro.codigo, 'AUTOINATIVACAO');
  const { body } = await criar(novoEnfermeiro());
  assert.equal((await api.put(`/api/usuarios/${body.usuario.id}`).set(sessao).send({ ...eu, email: emailUnico() })).body.erro.codigo, 'PERFIL_IMUTAVEL');
  const cidadao = await criarCidadao();
  assert.equal((await api.put(`/api/usuarios/${cidadao.id}`).set(sessao).send(eu)).body.erro.codigo, 'SOMENTE_LEITURA');
});

test('Administração Geral: filtra, busca, pagina e não expõe dados sensíveis', async () => {
  const cidadao = await criarCidadao({ nome: 'Zuleica Única Busca' });
  const { body } = await api.get('/api/usuarios').set(sessao).query({ busca: cidadao.email, perfil: 'CIDADAO' });
  assert.equal(body.total, 1);
  assert.deepEqual(Object.keys(body.usuarios[0]).sort(), ['ativo', 'dataCadastro', 'email', 'id', 'nome', 'perfil']);
  const pagina = await api.get('/api/usuarios').set(sessao).query({ porPagina: 1 });
  assert.equal(pagina.body.usuarios.length, 1);
  assert.equal(pagina.body.totalPaginas, pagina.body.total);
  assert.equal((await api.get('/api/usuarios/2000000000').set(sessao)).status, 404);
});

test('Notificações: o administrador recebe o registro das próprias ações, sem dados de terceiros', async () => {
  const outro = await criarInterno('ADMINISTRADOR');
  const sessaoOutro = await entrar(outro.email);
  const dados = novoEnfermeiro({ nome: 'Zuleica Nome Sigiloso' });
  const { body } = await api.post('/api/usuarios').set(sessaoOutro).send(dados);
  const { senhaProvisoria, ...semSenha } = dados;
  for (const ativo of [true, false, true]) {
    await api.put(`/api/usuarios/${body.usuario.id}`).set(sessaoOutro).send({ ...semSenha, ativo });
  }
  const { notificacoes } = (await api.get('/api/notificacoes').set(sessaoOutro)).body;
  assert.deepEqual(notificacoes.map((n) => n.titulo),
    ['Usuário reativado', 'Usuário inativado', 'Usuário atualizado', 'Usuário cadastrado']);
  assert.ok(!JSON.stringify(notificacoes).includes('Zuleica'));
  assert.equal((await api.get('/api/notificacoes').set(await entrar(dados.email))).body.naoLidas, 0);
  assert.equal((await api.get('/api/notificacoes')).status, 401);
});

test('RF003: o comando do primeiro administrador é recusado se já houver um ativo', async () => {
  const email = emailUnico();
  await assert.rejects(
    criarPrimeiroAdministrador(prisma, { nome: 'Outro Administrador', email, departamento: 'TI', senha: SENHA }),
    { codigo: 'ADMINISTRADOR_EXISTENTE' },
  );
  assert.equal(await prisma.usuario.count({ where: { email } }), 0);
});
