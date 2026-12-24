import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';
import { caixaDeTeste } from '../src/utils/email.js';
import { api, criarCidadao, criarInterno, emailUnico, encerrar, preparar, prisma, SENHA } from './apoio.js';

before(preparar);
after(encerrar);

const login = (email, senha = SENHA, extra = {}) => api.post('/api/autenticacao/login').send({ email, senha, ...extra });
const sessao = (token) => api.get('/api/autenticacao/sessao').set('Authorization', `Bearer ${token}`);
const pedirCodigo = async (email) => {
  const resposta = await api.post('/api/autenticacao/recuperar-senha').send({ email });
  assert.equal(resposta.status, 200);
  return caixaDeTeste.findLast((m) => m.para === email).texto.match(/\d{6}/)[0];
};
const errado = (codigo) => (codigo === '000000' ? '111111' : '000000');

test('RF004: os três perfis entram e recebem o próprio perfil', async () => {
  const cidadao = await criarCidadao();
  const enfermeiro = await criarInterno('ENFERMEIRO');
  const admin = await criarInterno('ADMINISTRADOR');
  for (const [email, perfil] of [[cidadao.email, 'CIDADAO'], [enfermeiro.email, 'ENFERMEIRO'], [admin.email, 'ADMINISTRADOR']]) {
    const { body } = await login(email);
    assert.equal(body.usuario.perfil, perfil);
    assert.equal(body.usuario.senha, undefined);
    assert.equal((await sessao(body.token)).body.usuario.email, email);
  }
});

test('RF004-A1: mesma mensagem para senha errada, e-mail inexistente e conta inativa', async () => {
  const ativo = await criarInterno('ENFERMEIRO');
  const inativo = await criarInterno('ENFERMEIRO', { ativo: false });
  const respostas = await Promise.all([login(ativo.email, 'Errada123'), login(emailUnico()), login(inativo.email)]);
  assert.deepEqual(respostas.map((r) => r.status), [401, 401, 401]);
  assert.equal(new Set(respostas.map((r) => r.body.erro.mensagem)).size, 1);
});

test('RNF009: recusa token ausente, adulterado, expirado, de outra chave ou sem assinatura', async () => {
  const admin = await criarInterno('ADMINISTRADOR');
  const { token } = (await login(admin.email)).body;
  const { sub, perfil, imp } = jwt.decode(token);
  const falsos = [
    `${token.slice(0, -3)}abc`,
    jwt.sign({ sub, perfil, imp }, 'outra-chave'),
    jwt.sign({ sub, perfil, imp }, process.env.JWT_SECRET, { expiresIn: -1 }),
    jwt.sign({ sub, perfil, imp }, '', { algorithm: 'none' }),
  ];
  for (const falso of falsos) assert.equal((await sessao(falso)).status, 401);
  assert.equal((await api.get('/api/autenticacao/sessao')).status, 401);
});

test('RF004: "Lembrar-me" prolonga a sessão', async () => {
  const { email } = await criarInterno('ADMINISTRADOR');
  const duracao = async (lembrar) => {
    const { exp, iat } = jwt.decode((await login(email, SENHA, { lembrar })).body.token);
    return (exp - iat) / 3600;
  };
  assert.equal(await duracao(false), 8);
  assert.equal(await duracao(true), 168);
});

test('RF004-A3: recupera a senha, derruba sessões antigas e usa o código uma só vez', async () => {
  const { email } = await criarInterno('ENFERMEIRO');
  const { token } = (await login(email)).body;
  const codigo = await pedirCodigo(email);
  const usuario = await prisma.usuario.findUnique({ where: { email }, include: { autenticacao: true } });
  assert.notEqual(usuario.autenticacao.tokenRecuperacao, codigo); // guardado como hash

  assert.equal((await api.post('/api/autenticacao/validar-codigo').send({ email, codigo })).status, 200);
  const nova = { email, codigo, novaSenha: 'NovaSenha99', confirmarSenha: 'NovaSenha99' };
  const status = (await Promise.all([1, 2].map(() => api.post('/api/autenticacao/redefinir-senha').send(nova)))).map((r) => r.status);
  assert.deepEqual(status.sort(), [200, 400]);
  assert.equal((await login(email)).status, 401);
  assert.equal((await login(email, 'NovaSenha99')).status, 200);
  assert.equal((await sessao(token)).status, 401);
});

test('RF004-A4: avisa quando o e-mail não é localizado', async () => {
  const resposta = await api.post('/api/autenticacao/recuperar-senha').send({ email: emailUnico() });
  assert.equal(resposta.status, 404);
  assert.equal(resposta.body.erro.codigo, 'EMAIL_NAO_LOCALIZADO');
});

test('RF004-A5: recusa código incorreto e expirado', async () => {
  const { email, id } = await criarInterno('ENFERMEIRO');
  const codigo = await pedirCodigo(email);
  const validar = (c) => api.post('/api/autenticacao/validar-codigo').send({ email, codigo: c });
  assert.equal((await validar(errado(codigo))).body.erro.codigo, 'CODIGO_INVALIDO');
  await prisma.autenticacao.update({ where: { Usuario_id: id }, data: { expiracaoToken: new Date(Date.now() - 1000) } });
  assert.equal((await validar(codigo)).body.erro.codigo, 'CODIGO_INVALIDO');
});

test('RF004-A6: recusa senhas divergentes', async () => {
  const { body } = await api.post('/api/autenticacao/redefinir-senha')
    .send({ email: emailUnico(), codigo: '123456', novaSenha: 'NovaSenha99', confirmarSenha: 'Diferente99' });
  assert.deepEqual(Object.keys(body.erro.campos), ['confirmarSenha']);
});

test('RNF009: bloqueia força bruta no login e no código de recuperação', async () => {
  const { email } = await criarInterno('ENFERMEIRO');
  const codigo = await pedirCodigo(email);
  for (let i = 0; i < 10; i += 1) {
    assert.equal((await login(email, 'Errada123')).status, 401);
    assert.equal((await api.post('/api/autenticacao/validar-codigo').send({ email, codigo: errado(codigo) })).status, 400);
  }
  assert.equal((await login(email)).status, 429);
  assert.equal((await api.post('/api/autenticacao/validar-codigo').send({ email, codigo })).status, 429);
});

test('Nginx: o bloqueio de login vale para o endereço real do visitante, não para o do proxy', async () => {
  const { email } = await criarInterno('ENFERMEIRO');
  const de = (ip, senha) => api.post('/api/autenticacao/login').set('X-Forwarded-For', ip).send({ email, senha });
  for (let i = 0; i < 10; i += 1) assert.equal((await de('203.0.113.7', 'Errada123')).status, 401);
  assert.equal((await de('203.0.113.7', SENHA)).status, 429); // quem errou fica bloqueado
  assert.equal((await de('198.51.100.9', SENHA)).status, 200); // o dono da conta, em outro lugar, entra
});

test('API: JSON malformado e rota inexistente têm resposta padronizada', async () => {
  const malformado = await api.post('/api/autenticacao/login').set('Content-Type', 'application/json').send('{x');
  assert.equal(malformado.status, 400);
  assert.equal((await api.get('/api/nao-existe')).body.erro.codigo, 'ROTA_NAO_ENCONTRADA');
});
