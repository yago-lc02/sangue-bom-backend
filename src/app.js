import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { rotaNaoEncontrada, tratarErros } from './middlewares/erros.js';
import { rotasAgendamentos } from './modules/agendamentos/agendamentos.routes.js';
import { rotasAutenticacao } from './modules/autenticacao/autenticacao.routes.js';
import { rotasCidadaos } from './modules/cidadaos/cidadaos.routes.js';
import { rotasColetas } from './modules/coletas/coletas.routes.js';
import { rotasConta } from './modules/conta/conta.routes.js';
import { rotasEstoque } from './modules/estoque/estoque.routes.js';
import { rotasHistorico } from './modules/historico/historico.routes.js';
import { rotasNotificacoes } from './modules/notificacoes/notificacoes.routes.js';
import { rotasOrientacoes } from './modules/orientacoes/orientacoes.routes.js';
import { rotasRanking } from './modules/ranking/ranking.routes.js';
import { rotasUsuarios } from './modules/usuarios/usuarios.routes.js';

export const app = express();

// Em produção, a API fica atrás do Nginx, na mesma máquina. Só dele (loopback) a API aceita o
// endereço real do visitante; de qualquer outra origem, o cabeçalho X-Forwarded-For é ignorado.
app.set('trust proxy', 'loopback');

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: env.origensPermitidas }));
app.use(express.json({ limit: '50kb' }));

// Dados pessoais e números que mudam a todo momento: o navegador nunca deve guardar cópia.
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use('/documentos', express.static(path.join(import.meta.dirname, '..', 'public')));

app.get('/', (req, res) => res.json({
  sistema: 'Sangue Bom - API',
  mensagem: 'A API está no ar. As telas ficam no projeto sangue-bom-frontend.',
}));
app.get('/api/saude', (req, res) => res.json({ status: 'ok' }));
app.use('/api/autenticacao', rotasAutenticacao);
app.use('/api/cidadaos', rotasCidadaos);
app.use('/api/usuarios', rotasUsuarios);
app.use('/api/agendamentos', rotasAgendamentos);
app.use('/api/coletas', rotasColetas);
app.use('/api/estoque', rotasEstoque);
app.use('/api/ranking', rotasRanking);
app.use('/api/historico', rotasHistorico);
app.use('/api/notificacoes', rotasNotificacoes);
app.use('/api/orientacoes', rotasOrientacoes);
app.use('/api/conta', rotasConta);

app.use(rotaNaoEncontrada);
app.use(tratarErros);
