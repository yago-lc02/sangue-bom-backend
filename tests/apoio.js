// Cada teste cria os próprios dados com e-mail e CPF únicos, então os arquivos podem rodar em paralelo.
import { randomInt, randomUUID } from 'node:crypto';
import request from 'supertest';
import { app } from '../src/app.js';
import { garantirDadosBase } from '../src/config/dadosBase.js';
import { prisma } from '../src/config/prisma.js';
import { digitosVerificadores } from '../src/utils/cpf.js';
import { diaLocal } from '../src/utils/datas.js';
import { ehFeriado } from '../src/utils/feriados.js';
import { gerarHash } from '../src/utils/senha.js';

export { prisma };
export const api = request(app);
export const SENHA = 'Senha1234';

export const emailUnico = () => `teste-${randomUUID()}@exemplo.com`;
export function cpfUnico() {
  const base = String(randomInt(100_000_000, 999_999_999));
  return base + digitosVerificadores(base);
}
export const corenUnico = () => {
  const n = String(randomInt(1_000_000, 9_999_999));
  return `Coren-GO ${n[0]}.${n.slice(1, 4)}.${n.slice(4)}`;
};

// Data de nascimento de quem completa a idade hoje (deslocamento em dias opcional).
export function nascidoHa(anos, dias = 0) {
  const hoje = diaLocal();
  const data = new Date(`${Number(hoje.slice(0, 4)) - anos}${hoje.slice(4)}T00:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

export const dadosCidadao = (alteracoes = {}) => ({
  nome: 'Maria da Silva',
  email: emailUnico(),
  senha: SENHA,
  cpf: cpfUnico(),
  telefone: '(64) 99999-0000',
  dataNascimento: nascidoHa(30),
  peso: 65,
  generoBiologico: 'FEMININO',
  tipoSanguineo: 'O_POSITIVO',
  aceiteTermosLgpd: true,
  ...alteracoes,
});

export async function criarInterno(perfil, alteracoes = {}) {
  return prisma.usuario.create({
    data: {
      nome: 'Pessoa Interna', email: emailUnico(), senha: await gerarHash(SENHA), perfil,
      ...(perfil === 'ENFERMEIRO'
        ? { enfermeiro: { create: { coren: corenUnico(), cargo: 'Coleta' } } }
        : { administrador: { create: { departamento: 'TI' } } }),
      ...alteracoes,
    },
  });
}

export async function entrar(email, senha = SENHA) {
  const { body } = await api.post('/api/autenticacao/login').send({ email, senha });
  return { Authorization: `Bearer ${body.token}` };
}

export async function criarCidadao(alteracoes) {
  const dados = dadosCidadao(alteracoes);
  const resposta = await api.post('/api/cidadaos').send(dados);
  if (resposta.status !== 201) throw new Error(JSON.stringify(resposta.body));
  return { ...dados, id: resposta.body.id, sessao: await entrar(dados.email) };
}

export const preparar = () => garantirDadosBase(prisma);
export const encerrar = () => prisma.$disconnect();

// Dia AAAA-MM-DD deslocado em relação a hoje.
export function dia(deslocamento = 0) {
  const data = new Date(`${diaLocal()}T00:00:00Z`);
  data.setUTCDate(data.getUTCDate() + deslocamento);
  return data.toISOString().slice(0, 10);
}

// Horário exclusivo do teste (segundos aleatórios evitam colisão com a restrição de unicidade).
// Se o dia pedido for feriado, usa o seguinte (ou o anterior, para datas passadas).
export const criarHorario = (vagas = 1, emDias = 3) => (ehFeriado(dia(emDias)) ? criarHorario(vagas, emDias + Math.sign(emDias)) : prisma.horarioAtendimento.create({
  data: {
    dataHora: new Date(new Date(`${dia(emDias)}T12:00:00Z`).getTime() + randomInt(0, 10_800_000)),
    vagasDisponiveis: vagas, limiteMaximo: vagas,
  },
}));

export const RESPOSTAS_APTAS = {
  jaDoouSangue: 'NAO', doadorMedula: 'NAO_SEI', diabetesNaoControlada: 'NAO',
  tatuagemPiercing12Meses: 'NAO', estaGravidaOuAmamentando: 'NAO',
};

export const agendar = (sessao, horarioId, extra = {}) => api.post('/api/agendamentos').set(sessao)
  .send({ horarioId, respostas: RESPOSTAS_APTAS, declaracaoVeracidade: true, ...extra });

// Registra doações antigas diretamente no banco (dias atrás).
export async function doacoesPassadas(idCidadao, diasAtras, alteracoes = {}) {
  await prisma.historicoDoacao.createMany({
    data: diasAtras.map((n) => ({
      dataColeta: new Date(`${dia(-n)}T13:00:00Z`), unidadeAtendimento: 'Teste', tipoSanguineo: 'O_POSITIVO',
      tipoDoacao: 'Sangue Total', volumeML: 450, pontosGanhos: 200, Cidadao_Usuario_id: idCidadao, ...alteracoes,
    })),
  });
  await prisma.cidadao.update({
    where: { Usuario_id: idCidadao },
    data: {
      dataUltimaDoacao: new Date(`${dia(-Math.min(...diasAtras))}T00:00:00Z`),
      pontosAcumulados: { increment: diasAtras.length * (alteracoes.pontosGanhos ?? 200) },
    },
  });
}

export const vagasDe = async (id) =>
  (await prisma.horarioAtendimento.findUnique({ where: { id } })).vagasDisponiveis;
