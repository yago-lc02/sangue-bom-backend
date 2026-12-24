import { Router } from 'express';
import { z } from 'zod';
import { autenticar } from '../../middlewares/autenticacao.js';
import { limiteConfirmacaoSenha } from '../../middlewares/limites.js';
import { validar } from '../../middlewares/validar.js';
import { encerrarConta } from './conta.service.js';

const esquema = z.object({
  senha: z.string({ error: 'Informe sua senha atual.' }).min(1, 'Informe sua senha atual.').max(200, 'Senha inválida.'),
});

export const rotasConta = Router();

rotasConta.post('/excluir', autenticar, limiteConfirmacaoSenha, validar(esquema), async (req, res) => {
  await encerrarConta(req.usuario, req.dados.senha);
  res.json({ mensagem: 'Conta excluída e dados pessoais anonimizados com sucesso.' });
});
