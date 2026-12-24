import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { ErroApp } from '../utils/erros.js';

const emailInformado = (req) => String(req.body?.email ?? '').trim().toLowerCase();

const criarLimite = (limite, chave, mensagem, somenteFalhas) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: limite,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: somenteFalhas,
    keyGenerator: chave,
    handler: (req, res, next) => next(new ErroApp(429, 'MUITAS_TENTATIVAS', mensagem)),
  });

export const limiteLogin = criarLimite(
  10,
  (req) => `${ipKeyGenerator(req.ip)}|${emailInformado(req)}`,
  'Muitas tentativas de acesso. Aguarde 15 minutos e tente novamente.',
  true,
);

// RF012: confirmação de senha para excluir a conta (usado depois de autenticar).
export const limiteConfirmacaoSenha = criarLimite(
  10, (req) => String(req.usuario.id), 'Muitas tentativas. Aguarde 15 minutos e tente novamente.', true,
);

export const limiteEnvioCodigo = criarLimite(
  5, emailInformado, 'Muitos códigos solicitados. Aguarde 15 minutos e tente novamente.', false,
);

// Chave por e-mail: impede testar os 6 dígitos por força bruta trocando de IP.
export const limiteCodigo = criarLimite(
  10, emailInformado, 'Muitas tentativas com código incorreto. Aguarde 15 minutos e tente novamente.', true,
);
