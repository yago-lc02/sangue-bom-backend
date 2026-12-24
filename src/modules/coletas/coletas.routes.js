import { Router } from 'express';
import { z } from 'zod';
import { LIMITES_ESTOQUE, TIPOS_DOACAO, VOLUME_ML } from '../../config/constantes.js';
import { autenticar, autorizar } from '../../middlewares/autenticacao.js';
import { validar } from '../../middlewares/validar.js';
import * as servico from './coletas.service.js';

const MENSAGEM_VOLUME = `Informe um volume entre ${VOLUME_ML.minimo} e ${VOLUME_ML.maximo} mL.`;

const esquemaIdentificar = z.object({
  codigo: z.string({ error: 'Informe o código ou CPF.' }).trim().min(1, 'Informe o código ou CPF.').max(255),
});

const esquemaColeta = z.object({
  agendamentoId: z.int({ error: 'Agendamento inválido.' }).positive().max(2147483647),
  volumeML: z.int({ error: MENSAGEM_VOLUME }).min(VOLUME_ML.minimo, MENSAGEM_VOLUME).max(VOLUME_ML.maximo, MENSAGEM_VOLUME),
  tipoDoacao: z.enum(TIPOS_DOACAO, { error: 'Selecione o tipo de doação.' }),
  tipoSanguineo: z.enum(Object.keys(LIMITES_ESTOQUE), { error: 'Selecione o tipo sanguíneo.' }).optional(),
});

export const rotasColetas = Router();
rotasColetas.use(autenticar, autorizar('ENFERMEIRO'));

// POST para o CPF não aparecer no endereço nem em registros de acesso.
rotasColetas.post('/identificar', validar(esquemaIdentificar), async (req, res) => {
  res.json({ mensagem: 'QR Code válido. Informe os dados da coleta.', ...(await servico.identificar(req.dados.codigo)) });
});

rotasColetas.post('/', validar(esquemaColeta), async (req, res) => {
  const coleta = await servico.confirmar(req.dados, req.usuario.id);
  res.status(201).json({ mensagem: 'Coleta registrada e estoque atualizado com sucesso!', coleta });
});

rotasColetas.get('/recentes', async (req, res) => {
  res.json({ coletas: await servico.listarRecentes() });
});
