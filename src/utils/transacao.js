import { prisma } from '../config/prisma.js';

// P2034: conflito de escrita ou deadlock; 40P01: deadlock detectado em consulta SQL direta.
const conflitoTemporario = (erro) => erro.code === 'P2034' || erro.meta?.code === '40P01';

// Executa em transação ACID e repete se o PostgreSQL a desfizer por disputa entre requisições.
export async function executarTransacao(operacao) {
  for (let tentativa = 1; ; tentativa += 1) {
    try {
      return await prisma.$transaction(operacao, { maxWait: 4000 });
    } catch (erro) {
      if (!conflitoTemporario(erro) || tentativa === 3) throw erro;
    }
  }
}

// Faz requisições simultâneas do mesmo cidadão esperarem a vez.
export const travarCidadao = (tx, id) =>
  tx.$queryRaw`SELECT "Usuario_id" FROM "Cidadao" WHERE "Usuario_id" = ${id} FOR UPDATE`;
