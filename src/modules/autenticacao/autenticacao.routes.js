import { Router } from 'express';
import { z } from 'zod';
import { autenticar } from '../../middlewares/autenticacao.js';
import { limiteCodigo, limiteEnvioCodigo, limiteLogin } from '../../middlewares/limites.js';
import { validar } from '../../middlewares/validar.js';
import { email, senhaNova } from '../../utils/campos.js';
import * as servico from './autenticacao.service.js';

const codigo = z.string({ error: 'Informe o código.' }).trim().regex(/^\d{6}$/, 'O código tem 6 dígitos.');

const esquemaLogin = z.object({
  email,
  senha: z.string({ error: 'Informe a senha.' }).min(1, 'Informe a senha.').max(200, 'Senha inválida.'),
  lembrar: z.boolean().default(false),
});

const esquemaRedefinir = z.object({
  email, codigo, novaSenha: senhaNova, confirmarSenha: z.string({ error: 'Confirme a nova senha.' }),
}).refine((d) => d.novaSenha === d.confirmarSenha, {
  path: ['confirmarSenha'], message: 'As senhas informadas não coincidem.', // RF004-A6
});

export const rotasAutenticacao = Router();

rotasAutenticacao.post('/login', limiteLogin, validar(esquemaLogin), async (req, res) => {
  res.json(await servico.entrar(req.dados));
});

rotasAutenticacao.get('/sessao', autenticar, async (req, res) => {
  res.json({ usuario: await servico.obterSessao(req.usuario.id) });
});

rotasAutenticacao.post('/recuperar-senha', limiteEnvioCodigo, validar(z.object({ email })), async (req, res) => {
  await servico.solicitarCodigo(req.dados);
  res.json({ mensagem: 'Código enviado para o e-mail informado.' });
});

rotasAutenticacao.post('/validar-codigo', limiteCodigo, validar(z.object({ email, codigo })), async (req, res) => {
  await servico.validarCodigo(req.dados);
  res.json({ mensagem: 'Código validado.' });
});

rotasAutenticacao.post('/redefinir-senha', limiteCodigo, validar(esquemaRedefinir), async (req, res) => {
  await servico.redefinirSenha(req.dados);
  res.json({ mensagem: 'Senha redefinida com sucesso. Entre com a nova senha.' });
});
