import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { ErroApp } from '../utils/erros.js';
import { impressaoSenha } from '../utils/senha.js';

const sessaoInvalida = () =>
  new ErroApp(401, 'SESSAO_INVALIDA', 'Sua sessão expirou ou é inválida. Entre novamente.');

// RNF009: confere a assinatura do JWT e se a conta continua ativa no banco.
export async function autenticar(req, res, next) {
  const [esquema, token] = (req.headers.authorization ?? '').split(' ');
  if (esquema !== 'Bearer' || !token) throw sessaoInvalida();

  let conteudo;
  try {
    conteudo = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw sessaoInvalida();
  }

  const usuario = await prisma.usuario.findUnique({ where: { id: Number(conteudo.sub) } });
  if (!usuario?.ativo || conteudo.imp !== impressaoSenha(usuario.senha)) throw sessaoInvalida();

  req.usuario = { id: usuario.id, nome: usuario.nome, email: usuario.email, perfil: usuario.perfil };
  next();
}

// RN020: restringe a rota aos perfis informados (RBAC).
export const autorizar = (...perfis) => (req, res, next) => {
  if (!perfis.includes(req.usuario.perfil)) {
    throw new ErroApp(403, 'ACESSO_NEGADO', 'Seu perfil não tem permissão para acessar esta funcionalidade.');
  }
  next();
};
