import { z } from 'zod';
import * as campos from '../../utils/campos.js';
import { traduzirDuplicidade } from '../../utils/duplicidade.js';
import { ErroApp } from '../../utils/erros.js';
import { gerarHash } from '../../utils/senha.js';

export const camposAdministrador = {
  nome: campos.nome, email: campos.email, departamento: campos.departamento, senha: campos.senhaNova,
};

// RF003: administradores são cadastrados por outro administrador. Com o banco vazio não existe nenhum,
// então o primeiro nasce por um comando no servidor. Havendo um ativo, a operação é recusada.
export async function garantirSemAdministrador(prisma) {
  if (await prisma.usuario.count({ where: { perfil: 'ADMINISTRADOR', ativo: true } })) {
    throw new ErroApp(409, 'ADMINISTRADOR_EXISTENTE',
      'Já existe um administrador ativo. Novos cadastros devem ser feitos por ele, em Administração Geral.');
  }
}

export async function criarPrimeiroAdministrador(prisma, dados) {
  const { nome, email, departamento, senha } = z.object(camposAdministrador).parse(dados);
  await garantirSemAdministrador(prisma);
  try {
    return await prisma.usuario.create({
      data: {
        nome, email, senha: await gerarHash(senha), perfil: 'ADMINISTRADOR',
        administrador: { create: { departamento } },
      },
    });
  } catch (erro) {
    throw traduzirDuplicidade(erro);
  }
}
