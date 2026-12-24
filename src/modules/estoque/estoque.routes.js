import { Router } from 'express';
import { z } from 'zod';
import { LIMITES_ESTOQUE } from '../../config/constantes.js';
import { autenticar, autorizar } from '../../middlewares/autenticacao.js';
import { validar } from '../../middlewares/validar.js';
import * as servico from './estoque.service.js';

const tipo = z.object({ tipoSanguineo: z.enum(Object.keys(LIMITES_ESTOQUE), { error: 'Tipo sanguíneo inválido.' }) });
const volume = z.object({
  volumeLitros: z.number({ error: 'Informe o volume em litros.' })
    .min(0, 'O volume não pode ser negativo.').max(100000, 'Informe um volume válido.'),
});

export const rotasEstoque = Router();
rotasEstoque.use(autenticar, autorizar('ENFERMEIRO'));

rotasEstoque.get('/', async (req, res) => {
  res.json({ estoque: await servico.listar(req.usuario.id) });
});

rotasEstoque.put('/:tipoSanguineo', validar(tipo, 'params'), validar(volume), async (req, res) => {
  const estoque = await servico.ajustarVolume(req.dados.tipoSanguineo, req.dados.volumeLitros, req.usuario.id);
  res.json({ mensagem: 'Volume atualizado com sucesso.', estoque });
});

rotasEstoque.post('/:tipoSanguineo/alerta', validar(tipo, 'params'), async (req, res) => {
  const total = await servico.emitirAlerta(req.dados.tipoSanguineo, req.usuario.id);
  res.status(201).json({ mensagem: `Alerta enviado para ${total} doadores cadastrados.`, total });
});
