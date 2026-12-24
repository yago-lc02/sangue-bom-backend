import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import {
  api, criarCidadao, cpfUnico, dadosCidadao, emailUnico, encerrar, nascidoHa, preparar, prisma,
} from './apoio.js';

before(preparar);
after(encerrar);
const cadastrar = (dados) => api.post('/api/cidadaos').send(dados);

test('RF001: cadastra o cidadão com hash bcrypt, aceite LGPD e código de indicação', async () => {
  const dados = dadosCidadao();
  const resposta = await cadastrar(dados);
  assert.equal(resposta.status, 201);
  const salvo = await prisma.usuario.findUnique({ where: { email: dados.email }, include: { cidadao: true } });
  assert.equal(salvo.perfil, 'CIDADAO');
  assert.match(salvo.senha, /^\$2b\$/);
  assert.ok(salvo.aceiteTermosLgpd && salvo.dataAceite);
  assert.match(salvo.cidadao.codigoIndicacao, /^MARIA\d{3,5}$/);
  assert.equal(salvo.cidadao.dataNascimento.toISOString().slice(0, 10), dados.dataNascimento);
});

test('RN020: não é possível se cadastrar como perfil interno', async () => {
  const dados = dadosCidadao({ perfil: 'ADMINISTRADOR' });
  assert.equal((await cadastrar(dados)).status, 201);
  assert.equal((await prisma.usuario.findUnique({ where: { email: dados.email } })).perfil, 'CIDADAO');
});

test('RF001-A1: recusa e-mail e CPF duplicados, indicando os campos', async () => {
  const dados = dadosCidadao();
  await cadastrar(dados);
  const ambos = await cadastrar({ ...dados, email: dados.email.toUpperCase() });
  assert.equal(ambos.status, 409);
  assert.deepEqual(Object.keys(ambos.body.erro.campos), ['email', 'cpf']);
  const soCpf = await cadastrar({ ...dados, email: emailUnico() });
  assert.deepEqual(Object.keys(soCpf.body.erro.campos), ['cpf']);
});

test('RF001: envios simultâneos iguais geram um único cadastro', async () => {
  const dados = dadosCidadao();
  const status = (await Promise.all([1, 2, 3].map(() => cadastrar(dados)))).map((r) => r.status).sort();
  assert.deepEqual(status, [201, 409, 409]);
});

test('RN012: limites de idade (15 e 70 recusados; 18 e 69 aceitos)', async () => {
  const status = async (dataNascimento) => (await cadastrar(dadosCidadao({ dataNascimento }))).status;
  assert.equal(await status(nascidoHa(16, 1)), 422); // faz 16 amanhã
  assert.equal(await status(nascidoHa(70)), 422); // faz 70 hoje
  assert.equal(await status(nascidoHa(18)), 201);
  assert.equal(await status(nascidoHa(70, 1)), 201); // ainda tem 69
});

test('RF001-A2: 16 e 17 anos exigem ciência e recebem o termo em PDF', async () => {
  const dados = dadosCidadao({ dataNascimento: nascidoHa(16) });
  const semCiencia = await cadastrar(dados);
  assert.equal(semCiencia.status, 422);
  assert.equal(semCiencia.body.erro.codigo, 'CIENCIA_MENOR_IDADE');
  const termo = await api.get(semCiencia.body.erro.urlTermo);
  assert.equal(termo.status, 200);
  assert.match(termo.headers['content-type'], /pdf/);
  assert.equal((await cadastrar({ ...dados, cienciaMenorIdade: true })).status, 201);
});

test('RF001/RF014: vincula o padrinho pelo código e recusa código inexistente', async () => {
  const padrinho = await criarCidadao();
  const { codigoIndicacao } = await prisma.cidadao.findUnique({ where: { Usuario_id: padrinho.id } });
  const afilhado = await criarCidadao({ codigoIndicacao: codigoIndicacao.toLowerCase() });
  assert.equal((await prisma.cidadao.findUnique({ where: { Usuario_id: afilhado.id } })).Padrinho_id, padrinho.id);

  const invalido = await cadastrar(dadosCidadao({ codigoIndicacao: 'NAOEXISTE1' }));
  assert.equal(invalido.body.erro.codigo, 'CODIGO_INDICACAO_INVALIDO');
});

test('RF001: valida cada campo e exige o aceite da LGPD', async () => {
  const resposta = await cadastrar(dadosCidadao({
    nome: 'Maria', cpf: '111.111.111-11', email: 'x', senha: 'curta', telefone: '123',
    dataNascimento: '2000-02-31', peso: 'abc', generoBiologico: '', tipoSanguineo: 'Z', aceiteTermosLgpd: false,
  }));
  assert.equal(resposta.status, 400);
  assert.deepEqual(Object.keys(resposta.body.erro.campos).sort(), [
    'aceiteTermosLgpd', 'cpf', 'dataNascimento', 'email', 'generoBiologico', 'nome', 'peso', 'senha',
    'telefone', 'tipoSanguineo',
  ]);
});

test('RN003: abaixo de 50 kg cadastra com aviso e fica inapto', async () => {
  const resposta = await cadastrar(dadosCidadao({ peso: 49.9 }));
  assert.equal(resposta.status, 201);
  assert.equal(resposta.body.avisos.length, 1);
  assert.equal((await prisma.cidadao.findUnique({ where: { Usuario_id: resposta.body.id } })).aptoParaDoar, false);
});

test('RF001: atualiza o perfil sem alterar CPF, nascimento e gênero', async () => {
  const cidadao = await criarCidadao();
  const editado = {
    nome: 'Maria Souza', email: emailUnico(), telefone: '6433330000', peso: 70, tipoSanguineo: 'A_NEGATIVO',
    cpf: cpfUnico(), dataNascimento: '1960-01-01', generoBiologico: 'MASCULINO', pontosAcumulados: 9999,
  };
  const { status, body } = await api.put('/api/cidadaos/perfil').set(cidadao.sessao).send(editado);
  assert.equal(status, 200);
  assert.equal(body.perfil.nome, 'Maria Souza');
  assert.equal(body.perfil.tipoSanguineo, 'A_NEGATIVO');
  assert.equal(body.perfil.cpf, cidadao.cpf);
  assert.equal(body.perfil.dataNascimento, cidadao.dataNascimento);
  assert.equal(body.perfil.generoBiologico, 'FEMININO');
  assert.equal(body.perfil.pontosAcumulados, 0);
});

test('RF001: tipo sanguíneo fica travado após doação confirmada', async () => {
  const cidadao = await criarCidadao();
  await prisma.historicoDoacao.create({
    data: {
      dataColeta: new Date(), unidadeAtendimento: 'Teste', tipoSanguineo: 'O_POSITIVO',
      tipoDoacao: 'Sangue Total', volumeML: 450, pontosGanhos: 200, Cidadao_Usuario_id: cidadao.id,
    },
  });
  const { body } = await api.put('/api/cidadaos/perfil').set(cidadao.sessao).send({
    nome: cidadao.nome, email: cidadao.email, telefone: cidadao.telefone, peso: 65, tipoSanguineo: 'A_POSITIVO',
  });
  assert.equal(body.erro.codigo, 'TIPO_SANGUINEO_BLOQUEADO');
});
