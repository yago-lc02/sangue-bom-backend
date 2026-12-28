import { PERIODOS_RANKING, SELOS } from './constantes.js';

// Registros de referência sem os quais o sistema não funciona. Pode rodar várias vezes,
// inclusive ao mesmo tempo (ON CONFLICT DO NOTHING).
export async function garantirDadosBase(prisma) {
  await prisma.ranking.createMany({
    data: PERIODOS_RANKING.map((periodo) => ({ periodo, dataAtualizacao: new Date() })), skipDuplicates: true,
  });
  // O período Mensal foi retirado do sistema.
  await prisma.ranking.deleteMany({ where: { periodo: { notIn: PERIODOS_RANKING }, cidadaos: { none: {} } } });
  await prisma.selo.createMany({ data: SELOS, skipDuplicates: true });
}
