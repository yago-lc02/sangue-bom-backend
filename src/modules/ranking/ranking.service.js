import { prisma } from '../../config/prisma.js';
import { PONTOS } from '../../config/constantes.js';
import { diaLocal, instanteLocal } from '../../utils/datas.js';
import { mascararNome } from '../../utils/nomes.js';

const POSICOES_EXIBIDAS = 20;

// Mensal: mês corrente. Anual: ano corrente. Geral: desde sempre.
function inicioDoPeriodo(periodo) {
  const hoje = diaLocal();
  if (periodo === 'MENSAL') return instanteLocal(`${hoje.slice(0, 7)}-01`, '00:00');
  if (periodo === 'ANUAL') return instanteLocal(`${hoje.slice(0, 4)}-01-01`, '00:00');
  return null;
}

function consultarClassificacao(inicio, idCidadao) {
  const desde = inicio ?? new Date(0);
  const geral = inicio === null;
  // No Geral vale o saldo gravado. Por período, soma as doações próprias e o bônus das doações dos afilhados.
  return prisma.$queryRaw`
    WITH proprias AS (
      SELECT "Cidadao_Usuario_id" AS id, COUNT(*)::int AS doacoes, SUM("pontosGanhos")::int AS pontos
      FROM "HistoricoDoacao" WHERE "statusDoacao" = 'CONFIRMADA' AND "dataColeta" >= ${desde} GROUP BY 1
    ), bonus AS (
      SELECT a."Padrinho_id" AS id, (COUNT(*) * ${PONTOS.BONUS_PADRINHO}::int)::int AS pontos
      FROM "HistoricoDoacao" h JOIN "Cidadao" a ON a."Usuario_id" = h."Cidadao_Usuario_id"
      WHERE a."Padrinho_id" IS NOT NULL AND h."statusDoacao" = 'CONFIRMADA' AND h."dataColeta" >= ${desde}
      GROUP BY 1
    ), pontuacao AS (
      SELECT u.id, u.nome, COALESCE(p.doacoes, 0) AS doacoes,
        CASE WHEN ${geral} THEN c."pontosAcumulados"
             ELSE COALESCE(p.pontos, 0) + COALESCE(b.pontos, 0) END AS pontos
      FROM "Cidadao" c JOIN "Usuario" u ON u.id = c."Usuario_id"
      LEFT JOIN proprias p ON p.id = u.id LEFT JOIN bonus b ON b.id = u.id
      WHERE u.ativo
    ), classificacao AS (
      -- RF009-A1: quem não tem doações vê a si mesmo na última posição.
      SELECT *, ROW_NUMBER() OVER (ORDER BY pontos DESC, doacoes DESC, id = ${idCidadao}, id)::int AS posicao
      FROM pontuacao
    )
    SELECT c.*, (
      SELECT s."nomeSelo" FROM "Cidadao_Selo" cs JOIN "Selo" s ON s.id = cs."Selo_id"
      WHERE cs."Cidadao_Usuario_id" = c.id ORDER BY s."criterioDoacoes" DESC LIMIT 1
    ) AS selo
    FROM classificacao c
    WHERE (c.pontos > 0 AND c.posicao <= ${POSICOES_EXIBIDAS}) OR c.id = ${idCidadao}
    ORDER BY c.posicao`;
}

// RF009
export async function obterRanking(periodo, idCidadao) {
  const [linhas, atualizacao] = await Promise.all([
    consultarClassificacao(inicioDoPeriodo(periodo), idCidadao),
    prisma.ranking.findUniqueOrThrow({ where: { periodo } }),
  ]);
  return {
    periodo,
    dataAtualizacao: atualizacao.dataAtualizacao,
    classificacao: linhas.map((linha) => {
      const proprio = linha.id === idCidadao;
      return {
        posicao: linha.posicao,
        // O nome completo de terceiros nunca sai da API.
        nome: proprio ? linha.nome : mascararNome(linha.nome),
        selo: linha.pontos > 0 && linha.posicao <= 3 ? `${linha.posicao}º Lugar` : linha.selo,
        doacoes: linha.doacoes,
        pontos: linha.pontos,
        proprio,
      };
    }),
  };
}
