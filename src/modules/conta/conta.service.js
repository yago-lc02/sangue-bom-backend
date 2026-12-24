import { randomBytes, randomUUID } from 'node:crypto';
import { prisma } from '../../config/prisma.js';
import { DOMINIO_ANONIMIZADO } from '../../config/constantes.js';
import { deColunaDate, paraColunaDate } from '../../utils/datas.js';
import { ErroApp } from '../../utils/erros.js';
import { conferirHash, gerarHash } from '../../utils/senha.js';
import { executarTransacao, travarCidadao } from '../../utils/transacao.js';
import { cancelarNaTransacao, filtroAtivo } from '../agendamentos/agendamentos.service.js';

// Valores sorteados: não derivam dos dados originais, então não há como revertê-los.
const aleatorio = (bytes) => randomBytes(bytes).toString('hex').toUpperCase();

async function anonimizarCidadao(tx, id) {
  await travarCidadao(tx, id);
  const ativos = await tx.agendamento.findMany({ where: { Cidadao_Usuario_id: id, ...filtroAtivo() } });
  for (const agendamento of ativos) await cancelarNaTransacao(tx, agendamento);

  const { dataNascimento } = await tx.cidadao.findUniqueOrThrow({ where: { Usuario_id: id } });
  await tx.cidadao.update({
    where: { Usuario_id: id },
    data: {
      cpf: `X${aleatorio(5)}`, // cabe nos 11 caracteres e nunca coincide com um CPF
      telefone: '00000000000',
      dataNascimento: paraColunaDate(`${deColunaDate(dataNascimento).slice(0, 4)}-01-01`), // só o ano, para estatística
      codigoIndicacao: null,
      Padrinho_id: null,
      pontosAcumulados: 0,
    },
  });
  await tx.cidadao.updateMany({ where: { Padrinho_id: id }, data: { Padrinho_id: null } });
  await tx.cidadao_Selo.deleteMany({ where: { Cidadao_Usuario_id: id } });
}

async function anonimizarAdministrador(tx, id) {
  // Trava os administradores ativos: dois encerramentos simultâneos não podem zerar o painel.
  const ativos = await tx.$queryRaw`
    SELECT id FROM "Usuario" WHERE perfil = 'ADMINISTRADOR' AND ativo ORDER BY id FOR UPDATE`;
  if (!ativos.some((admin) => admin.id !== id)) {
    throw new ErroApp(422, 'ULTIMO_ADMINISTRADOR',
      'Você é o único administrador ativo. Cadastre outro administrador antes de encerrar sua conta.');
  }
}

// RF012: Soft Delete + anonimização irreversível, preservando apenas os registros clínicos.
export async function encerrarConta({ id, perfil }, senhaInformada) {
  const { senha } = await prisma.usuario.findUniqueOrThrow({ where: { id } });
  if (!(await conferirHash(senhaInformada, senha))) {
    throw new ErroApp(422, 'SENHA_INCORRETA', 'Senha incorreta. A conta não foi excluída.',
      { campos: { senha: 'Senha incorreta.' } }); // RF012-A1
  }
  const senhaInutilizavel = await gerarHash(aleatorio(32));

  await executarTransacao(async (tx) => {
    if (perfil === 'CIDADAO') await anonimizarCidadao(tx, id);
    if (perfil === 'ADMINISTRADOR') await anonimizarAdministrador(tx, id);
    if (perfil === 'ENFERMEIRO') {
      await tx.enfermeiro.update({ where: { Usuario_id: id }, data: { coren: `ANON-${aleatorio(5)}` } });
    }
    await tx.notificacao.deleteMany({ where: { Usuario_id: id } });
    await tx.autenticacao.deleteMany({ where: { Usuario_id: id } });
    await tx.usuario.update({
      where: { id },
      data: {
        nome: 'Usuário Anonimizado',
        email: `${randomUUID()}${DOMINIO_ANONIMIZADO}`,
        senha: senhaInutilizavel,
        fotoUrl: null,
        ativo: false,
      },
    });
  });
}
