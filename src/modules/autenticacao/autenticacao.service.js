import { randomInt } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { SESSAO_LEMBRAR, SESSAO_PADRAO, VALIDADE_CODIGO_MINUTOS } from '../../config/constantes.js';
import { enviarEmail } from '../../utils/email.js';
import { ErroApp } from '../../utils/erros.js';
import { conferirHash, gerarHash, impressaoSenha } from '../../utils/senha.js';
import { notificar } from '../notificacoes/notificacoes.service.js';

const dadosSessao = ({ id, nome, email, perfil, fotoUrl }) => ({ id, nome, email, perfil, fotoUrl });

const codigoInvalido = () =>
  new ErroApp(400, 'CODIGO_INVALIDO', 'Código de verificação inválido ou expirado. Tente novamente ou solicite o reenvio.');

export async function entrar({ email, senha, lembrar }) {
  const usuario = await prisma.usuario.findUnique({ where: { email } });
  const senhaCorreta = await conferirHash(senha, usuario?.senha);

  // RF004-A1: mesma mensagem para credencial incorreta e conta inativa.
  if (!usuario?.ativo || !senhaCorreta) {
    throw new ErroApp(401, 'CREDENCIAIS_INVALIDAS', 'E-mail ou senha incorretos, ou conta inativa.');
  }

  const token = jwt.sign(
    { perfil: usuario.perfil, imp: impressaoSenha(usuario.senha) },
    env.JWT_SECRET,
    { subject: String(usuario.id), expiresIn: lembrar ? SESSAO_LEMBRAR : SESSAO_PADRAO },
  );
  return { token, usuario: dadosSessao(usuario) };
}

export async function obterSessao(id) {
  return dadosSessao(await prisma.usuario.findUniqueOrThrow({ where: { id } }));
}

// RF004-A3, passos 3 e 4
export async function solicitarCodigo({ email }) {
  const usuario = await prisma.usuario.findUnique({ where: { email } });
  if (!usuario?.ativo) {
    throw new ErroApp(404, 'EMAIL_NAO_LOCALIZADO', 'E-mail não localizado. Confira o endereço informado.');
  }

  const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const dados = {
    email,
    tokenRecuperacao: await gerarHash(codigo),
    expiracaoToken: new Date(Date.now() + VALIDADE_CODIGO_MINUTOS * 60_000),
  };
  await prisma.autenticacao.upsert({
    where: { Usuario_id: usuario.id }, update: dados, create: { Usuario_id: usuario.id, ...dados },
  });

  try {
    await enviarEmail({
      para: email,
      assunto: 'Sangue Bom - Código de recuperação de senha',
      texto: `Seu código de verificação é ${codigo}. Ele vale por ${VALIDADE_CODIGO_MINUTOS} minutos.\n`
        + 'Se você não pediu a recuperação, ignore esta mensagem.',
    });
  } catch (erro) {
    console.error('Falha ao enviar e-mail:', erro.message);
    throw new ErroApp(503, 'FALHA_EMAIL', 'Não foi possível enviar o código agora. Tente novamente em instantes.');
  }
}

async function localizarCodigo({ email, codigo }) {
  const usuario = await prisma.usuario.findUnique({ where: { email }, include: { autenticacao: true } });
  const registro = usuario?.autenticacao;
  const vigente = usuario?.ativo && registro?.tokenRecuperacao && registro.expiracaoToken > new Date();
  if (!vigente || !(await conferirHash(codigo, registro.tokenRecuperacao))) throw codigoInvalido();
  return registro;
}

// RF004-A3, passos 6 e 7
export const validarCodigo = async (dados) => { await localizarCodigo(dados); };

// RF004-A3, passos 9 e 10
export async function redefinirSenha({ email, codigo, novaSenha }) {
  const registro = await localizarCodigo({ email, codigo });
  const senha = await gerarHash(novaSenha);

  await prisma.$transaction(async (tx) => {
    // Só uma requisição consegue consumir o código (uso único).
    const { count } = await tx.autenticacao.updateMany({
      where: { Usuario_id: registro.Usuario_id, tokenRecuperacao: registro.tokenRecuperacao },
      data: { tokenRecuperacao: null, expiracaoToken: null },
    });
    if (count === 0) throw codigoInvalido();
    await tx.usuario.update({ where: { id: registro.Usuario_id }, data: { senha } });
    await notificar(tx, registro.Usuario_id, 'Senha alterada', 'Sua senha foi redefinida. Se não foi você, redefina-a novamente.');
  });
}
