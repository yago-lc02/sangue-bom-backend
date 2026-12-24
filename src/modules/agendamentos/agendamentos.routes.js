import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar } from '../../middlewares/autenticacao.js';
import { validar } from '../../middlewares/validar.js';
import * as campos from '../../utils/campos.js';
import * as servico from './agendamentos.service.js';

const resposta = (opcoes = ['SIM', 'NAO', 'NAO_SEI']) => z.enum(opcoes, { error: 'Responda a esta pergunta.' });

const selecao = {
  horarioId: z.int({ error: 'Selecione um horário.' }).positive().max(2147483647),
  cienciaMenorIdade: z.boolean().default(false),
};

const esquemaAgendar = z.object({
  ...selecao,
  respostas: z.object({
    jaDoouSangue: resposta(['SIM', 'NAO']),
    doadorMedula: resposta(),
    diabetesNaoControlada: resposta(),
    tatuagemPiercing12Meses: resposta(),
    estaGravidaOuAmamentando: resposta(),
  }, { error: 'Responda ao questionário.' }),
  declaracaoVeracidade: z.literal(true, { error: 'Confirme a veracidade das informações.' }),
});

const esquemaMes = z.object({
  mes: z.string({ error: 'Informe o mês.' }).regex(/^20\d{2}-(0[1-9]|1[0-2])$/, 'Use o formato AAAA-MM.'),
});

export const rotasAgendamentos = Router();
rotasAgendamentos.use(autenticar, autorizar('CIDADAO'));

rotasAgendamentos.get('/horarios', validar(esquemaMes, 'query'), async (req, res) => {
  res.json({ horarios: await servico.listarHorarios(req.dados.mes) });
});

rotasAgendamentos.get('/ativo', async (req, res) => {
  res.json({ agendamento: await servico.obterAtivo(req.usuario.id) });
});

rotasAgendamentos.post('/verificar', validar(z.object(selecao)), async (req, res) => {
  res.json(await servico.verificar(req.usuario.id, req.dados));
});

rotasAgendamentos.post('/', validar(esquemaAgendar), async (req, res) => {
  const agendamento = await servico.agendar(req.usuario.id, req.dados);
  res.status(201).json({ mensagem: 'Agendamento e QR Code gerados com sucesso!', agendamento });
});

rotasAgendamentos.post('/:id/cancelar', validar(campos.id, 'params'), async (req, res) => {
  await servico.cancelar(req.usuario.id, req.dados.id);
  res.json({ mensagem: 'Agendamento cancelado. A vaga foi liberada.' });
});
