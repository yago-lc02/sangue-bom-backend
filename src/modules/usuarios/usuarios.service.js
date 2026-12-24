import { prisma } from '../../config/prisma.js';
import { DOMINIO_ANONIMIZADO } from '../../config/constantes.js';
import { erroDuplicidade, traduzirDuplicidade } from '../../utils/duplicidade.js';
import { ErroApp } from '../../utils/erros.js';
import { gerarHash } from '../../utils/senha.js';
import { notificar } from '../notificacoes/notificacoes.service.js';

const ROTULO_PERFIL = { ENFERMEIRO: 'Enfermeiro', ADMINISTRADOR: 'Administrador' };
const JA_CADASTRADO = 'Já cadastrado no sistema.';

// O Administrador não recebe CPF nem dados clínicos do cidadão (LGPD: mínimo necessário).
const paraResposta = (u) => ({
  id: u.id,
  nome: u.nome,
  email: u.email,
  perfil: u.perfil,
  ativo: u.ativo,
  dataCadastro: u.dataCadastro,
  ...(u.enfermeiro && { coren: u.enfermeiro.coren, cargo: u.enfermeiro.cargo }),
  ...(u.administrador && { departamento: u.administrador.departamento }),
});

const especializacao = { enfermeiro: true, administrador: true };

export async function listar({ perfil, busca, pagina, porPagina }) {
  const where = {
    ...(perfil && { perfil }),
    ...(busca && {
      OR: [
        { nome: { contains: busca, mode: 'insensitive' } },
        { email: { contains: busca, mode: 'insensitive' } },
      ],
    }),
  };
  const [total, usuarios] = await prisma.$transaction([
    prisma.usuario.count({ where }),
    prisma.usuario.findMany({
      where, include: especializacao, orderBy: [{ nome: 'asc' }, { id: 'asc' }],
      skip: (pagina - 1) * porPagina, take: porPagina,
    }),
  ]);
  return { usuarios: usuarios.map(paraResposta), total, pagina, totalPaginas: Math.max(1, Math.ceil(total / porPagina)) };
}

async function buscar(id) {
  const usuario = await prisma.usuario.findUnique({ where: { id }, include: especializacao });
  if (!usuario) throw new ErroApp(404, 'USUARIO_NAO_ENCONTRADO', 'Usuário não encontrado.');
  return usuario;
}

export const obter = async (id) => paraResposta(await buscar(id));

async function verificarDuplicidade({ email, coren }, idAtual = 0) {
  const [mesmoEmail, mesmoCoren] = await Promise.all([
    prisma.usuario.findFirst({ where: { email, id: { not: idAtual } } }),
    coren ? prisma.enfermeiro.findFirst({ where: { coren, Usuario_id: { not: idAtual } } }) : null,
  ]);
  if (mesmoEmail || mesmoCoren) {
    throw erroDuplicidade({
      ...(mesmoEmail && { email: JA_CADASTRADO }), ...(mesmoCoren && { coren: JA_CADASTRADO }),
    });
  }
}

const dadosEspecificos = (perfil, dados) => (perfil === 'ENFERMEIRO'
  ? { enfermeiro: { coren: dados.coren, cargo: dados.cargo } }
  : { administrador: { departamento: dados.departamento } });

// RF002 e RF003
export async function criar(dados, idAdministrador) {
  await verificarDuplicidade(dados);
  const [[relacao, valores]] = Object.entries(dadosEspecificos(dados.perfil, dados));
  try {
    const senha = await gerarHash(dados.senhaProvisoria);
    const usuario = await prisma.$transaction(async (tx) => {
      const salvo = await tx.usuario.create({
        data: {
          nome: dados.nome,
          email: dados.email,
          senha,
          perfil: dados.perfil,
          ativo: dados.ativo,
          [relacao]: { create: valores },
        },
        include: especializacao,
      });
      await notificar(tx, idAdministrador, 'Usuário cadastrado', `Conta de ${ROTULO_PERFIL[dados.perfil]} criada com sucesso.`);
      return salvo;
    });
    return paraResposta(usuario);
  } catch (erro) {
    throw traduzirDuplicidade(erro);
  }
}

export async function atualizar(id, dados, idAdministrador) {
  const atual = await buscar(id);
  if (atual.perfil === 'CIDADAO') {
    throw new ErroApp(403, 'SOMENTE_LEITURA', 'Os dados do cidadão só podem ser alterados pelo próprio titular.');
  }
  if (dados.perfil !== atual.perfil) {
    throw new ErroApp(422, 'PERFIL_IMUTAVEL', 'O perfil de acesso não pode ser alterado após o cadastro.');
  }
  if (atual.email.endsWith(DOMINIO_ANONIMIZADO)) {
    throw new ErroApp(422, 'CONTA_ANONIMIZADA', 'Conta encerrada e anonimizada. Não é possível alterá-la.');
  }
  if (id === idAdministrador && !dados.ativo) {
    throw new ErroApp(422, 'AUTOINATIVACAO', 'Você não pode inativar a própria conta.');
  }

  await verificarDuplicidade(dados, id);
  const [[relacao, valores]] = Object.entries(dadosEspecificos(atual.perfil, dados));
  try {
    const senha = dados.senhaProvisoria && await gerarHash(dados.senhaProvisoria);
    const usuario = await prisma.$transaction(async (tx) => {
      const salvo = await tx.usuario.update({
        where: { id },
        data: {
          nome: dados.nome,
          email: dados.email,
          ativo: dados.ativo,
          ...(senha && { senha }),
          [relacao]: { update: valores },
        },
        include: especializacao,
      });
      const [titulo, acao] = dados.ativo === atual.ativo ? ['Usuário atualizado', 'atualizada']
        : dados.ativo ? ['Usuário reativado', 'reativada'] : ['Usuário inativado', 'inativada'];
      await notificar(tx, idAdministrador, titulo, `Conta de ${ROTULO_PERFIL[atual.perfil]} ${acao} com sucesso.`);
      return salvo;
    });
    return paraResposta(usuario);
  } catch (erro) {
    throw traduzirDuplicidade(erro);
  }
}
