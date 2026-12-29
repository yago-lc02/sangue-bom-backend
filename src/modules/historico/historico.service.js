import { prisma } from '../../config/prisma.js';
import { DOMINIO_ANONIMIZADO, pontosPorTipo } from '../../config/constantes.js';

// RF011
export async function consultarProprio(idCidadao) {
  const doacoes = await prisma.historicoDoacao.findMany({
    where: { Cidadao_Usuario_id: idCidadao, statusDoacao: 'CONFIRMADA' }, orderBy: { dataColeta: 'desc' },
  });
  return {
    totalLitros: doacoes.reduce((total, d) => total + d.volumeML, 0) / 1000,
    ultimaDoacao: doacoes[0]?.dataColeta ?? null,
    doacoes: doacoes.map(({ Cidadao_Usuario_id, ...doacao }) => ({
      ...doacao, bonusCritico: doacao.pontosGanhos - pontosPorTipo(doacao.tipoDoacao),
    })),
  };
}

// RF012 passo 6: registros clínicos sem titular identificável, para controle sanitário.
export async function consultarAnonimizados({ pagina, porPagina }) {
  const where = { cidadao: { usuario: { ativo: false, email: { endsWith: DOMINIO_ANONIMIZADO } } } };
  const [total, doacoes, aptas, inaptas] = await prisma.$transaction([
    prisma.historicoDoacao.count({ where }),
    prisma.historicoDoacao.findMany({
      where, orderBy: { dataColeta: 'desc' }, skip: (pagina - 1) * porPagina, take: porPagina,
      select: { dataColeta: true, tipoSanguineo: true, tipoDoacao: true, volumeML: true, statusDoacao: true },
    }),
    prisma.preTriagem.count({ where: { aptoTriagem: true, agendamento: where } }),
    prisma.preTriagem.count({ where: { aptoTriagem: false, agendamento: where } }),
  ]);
  return {
    doacoes, total, pagina, totalPaginas: Math.max(1, Math.ceil(total / porPagina)), preTriagens: { aptas, inaptas },
  };
}
