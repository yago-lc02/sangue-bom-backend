import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar } from '../../middlewares/autenticacao.js';
import { validar } from '../../middlewares/validar.js';
import * as servico from './historico.service.js';

const paginacao = z.object({
  pagina: z.coerce.number().int().min(1).max(100000).default(1),
  porPagina: z.coerce.number().int().min(1).max(50).default(10),
});

export const rotasHistorico = Router();
rotasHistorico.use(autenticar);

rotasHistorico.get('/', autorizar('CIDADAO'), async (req, res) => {
  res.json(await servico.consultarProprio(req.usuario.id));
});

rotasHistorico.get('/anonimizados', autorizar('ENFERMEIRO', 'ADMINISTRADOR'), validar(paginacao, 'query'), async (req, res) => {
  res.json(await servico.consultarAnonimizados(req.dados));
});
