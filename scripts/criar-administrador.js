// Cria o primeiro administrador do sistema, uma única vez, direto no servidor.
// Uso: npm run admin:criar   (não apaga nem altera nenhum cadastro existente)
import readline from 'node:readline';
import { Writable } from 'node:stream';
import { prisma } from '../src/config/prisma.js';
import {
  camposAdministrador, criarPrimeiroAdministrador, garantirSemAdministrador,
} from '../src/modules/usuarios/primeiroAdministrador.js';

let oculto = false; // a senha não aparece na tela enquanto é digitada
const saida = new Writable({
  write(texto, codificacao, pronto) {
    if (!oculto) process.stdout.write(texto, codificacao);
    pronto();
  },
});
const terminal = readline.createInterface({ input: process.stdin, output: saida, terminal: process.stdin.isTTY });
const linhas = terminal[Symbol.asyncIterator]();
let encerrado = false; // Ctrl + C ou fim da entrada
terminal.on('close', () => { encerrado = true; });

async function ler(rotulo, esconder = false) {
  if (!encerrado) {
    terminal.setPrompt(`${rotulo}: `);
    terminal.prompt();
  }
  oculto = esconder;
  const { value, done } = await linhas.next();
  oculto = false;
  if (esconder) process.stdout.write('\n');
  if (done) throw new Error('Operação cancelada. Nada foi gravado.');
  return value;
}

// Repete a pergunta até a resposta ser válida.
async function perguntar(rotulo, campo, esconder) {
  for (;;) {
    const resultado = campo.safeParse(await ler(rotulo, esconder));
    if (resultado.success) return resultado.data;
    console.log(`  ${resultado.error.issues[0].message}`);
  }
}

async function perguntarSenha() {
  for (;;) {
    const senha = await perguntar('Senha (não aparece ao digitar)', camposAdministrador.senha, true);
    if (await ler('Repita a senha', true) === senha) return senha;
    console.log('  As senhas informadas não coincidem.');
  }
}

try {
  await garantirSemAdministrador(prisma);
  console.log('Cadastro do primeiro administrador do Sangue Bom\n');
  const { email } = await criarPrimeiroAdministrador(prisma, {
    nome: await perguntar('Nome completo', camposAdministrador.nome),
    email: await perguntar('E-mail', camposAdministrador.email),
    departamento: await perguntar('Departamento', camposAdministrador.departamento),
    senha: await perguntarSenha(),
  });
  console.log(`\nAdministrador criado. Entre no sistema com ${email}.`);
} catch (erro) {
  console.error(erro.message);
  process.exitCode = 1;
} finally {
  terminal.close();
  process.stdin.destroy(); // encerra o programa na hora, mesmo após Ctrl + C
  await prisma.$disconnect();
}
