import { Router } from 'express';
import { prisma } from '../../config/prisma.js';
import { autenticar } from '../../middlewares/autenticacao.js';

export const rotasNotificacoes = Router();
rotasNotificacoes.use(autenticar);

rotasNotificacoes.get('/', async (req, res) => {
  const where = { Usuario_id: req.usuario.id };
  const [notificacoes, naoLidas] = await prisma.$transaction([
    prisma.notificacao.findMany({
      where, orderBy: [{ dataEnvio: 'desc' }, { id: 'desc' }], take: 30,
      select: { id: true, titulo: true, mensagem: true, dataEnvio: true, lida: true },
    }),
    prisma.notificacao.count({ where: { ...where, lida: false } }),
  ]);
  res.json({ notificacoes, naoLidas });
});

rotasNotificacoes.post('/marcar-lidas', async (req, res) => {
  await prisma.notificacao.updateMany({ where: { Usuario_id: req.usuario.id, lida: false }, data: { lida: true } });
  res.json({ mensagem: 'Notificações marcadas como lidas.' });
});
