import { Router } from 'express';
import { z } from 'zod';
import { PERIODOS_RANKING } from '../../config/constantes.js';
import { autenticar, autorizar } from '../../middlewares/autenticacao.js';
import { validar } from '../../middlewares/validar.js';
import { obterRanking } from './ranking.service.js';

const esquema = z.object({ periodo: z.enum(PERIODOS_RANKING, { error: 'Período inválido.' }).default('MENSAL') });

export const rotasRanking = Router();

rotasRanking.get('/', autenticar, autorizar('CIDADAO'), validar(esquema, 'query'), async (req, res) => {
  res.json(await obterRanking(req.dados.periodo, req.usuario.id));
});
