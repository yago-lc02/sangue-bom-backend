// Só para demonstração: recua as datas das doações até o doador ficar apto a doar hoje.
// Uso: npm run demo:liberar -- doador@sanguebom.exemplo.com
import { env } from '../src/config/env.js';
import { prisma } from '../src/config/prisma.js';
import { PESO_MINIMO_KG } from '../src/config/constantes.js';
import { avaliarElegibilidade } from '../src/modules/agendamentos/elegibilidade.js';
import { deColunaDate, diaLocal, paraColunaDate, somarDias } from '../src/utils/datas.js';

async function liberar(email) {
  if (env.NODE_ENV === 'production') return 'Este comando altera o histórico e não pode ser usado em produção.';
  if (!email) return 'Informe o e-mail. Exemplo: npm run demo:liberar -- doador@sanguebom.exemplo.com';
  const cidadao = await prisma.cidadao.findFirst({
    where: { usuario: { email: email.trim().toLowerCase(), ativo: true } }, include: { historico: true },
  });
  if (!cidadao) return `Doador ativo não encontrado: ${email}`;

  const dias = cidadao.historico.map((h) => diaLocal(h.dataColeta));
  const avaliar = (recuo) => avaliarElegibilidade({
    dataNascimento: deColunaDate(cidadao.dataNascimento),
    peso: cidadao.peso,
    generoBiologico: cidadao.generoBiologico,
    diasDoacoes: dias.map((dia) => somarDias(dia, -recuo)),
  }, diaLocal());

  let recuo = 0;
  while (avaliar(recuo)?.dataLiberacao) recuo += 1;
  const bloqueio = avaliar(recuo); // idade e peso não dependem das datas
  if (bloqueio) return `Não é possível liberar: ${bloqueio.mensagem}`;

  await prisma.$transaction([
    ...cidadao.historico.map((h) => prisma.historicoDoacao.update({
      where: { id: h.id }, data: { dataColeta: new Date(h.dataColeta.getTime() - recuo * 86_400_000) },
    })),
    prisma.cidadao.update({
      where: { Usuario_id: cidadao.Usuario_id },
      data: {
        aptoParaDoar: cidadao.peso >= PESO_MINIMO_KG,
        dataUltimaDoacao: dias.length ? paraColunaDate(somarDias(dias.sort().at(-1), -recuo)) : null,
      },
    }),
  ]);
  return `${email} está apto a doar. Datas das doações recuadas em ${recuo} dias.`;
}

console.log(await liberar(process.argv[2]));
await prisma.$disconnect();
