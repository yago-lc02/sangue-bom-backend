import { app } from './app.js';
import { garantirDadosBase } from './config/dadosBase.js';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { garantirGrade } from './modules/agendamentos/grade.service.js';

try {
  await garantirDadosBase(prisma);
  await garantirGrade(prisma);
} catch (erro) {
  console.error('Não foi possível preparar o banco. Ele está no ar e com as migrations aplicadas?');
  console.error(erro.message);
  process.exit(1);
}

// Mantém a grade sempre com 90 dias à frente, mesmo sem reiniciar a API.
setInterval(() => {
  garantirGrade(prisma).catch((erro) => console.error('Falha ao atualizar a grade:', erro.message));
}, 12 * 60 * 60 * 1000).unref();

const servidor = app.listen({ port: env.PORT, host: env.HOST }, (erro) => {
  if (erro) {
    console.error(`Não foi possível iniciar a API: ${erro.message}`);
    process.exit(1);
  }
  console.log(`API do Sangue Bom em http://localhost:${env.PORT}`);
});

for (const sinal of ['SIGINT', 'SIGTERM']) {
  process.on(sinal, () => servidor.close(() => prisma.$disconnect().finally(() => process.exit(0))));
}
