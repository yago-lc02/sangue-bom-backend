// Popula o banco com dados FICTÍCIOS de demonstração. APAGA tudo o que existir antes.
import { garantirDadosBase } from '../src/config/dadosBase.js';
import { PONTOS, UNIDADE } from '../src/config/constantes.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/config/prisma.js';
import { gerarCodigoAtendimento } from '../src/modules/agendamentos/agendamentos.service.js';
import { garantirGrade } from '../src/modules/agendamentos/grade.service.js';
import { calcularNivel } from '../src/modules/estoque/nivel.js';
import { digitosVerificadores } from '../src/utils/cpf.js';
import { diaLocal, instanteLocal, paraColunaDate, somarDias } from '../src/utils/datas.js';
import { diaDeAtendimento } from '../src/utils/feriados.js';
import { gerarHash } from '../src/utils/senha.js';

if (env.NODE_ENV === 'production') {
  console.error('O seed apaga o banco e não pode ser executado em produção.');
  process.exit(1);
}

const SENHA_DEMONSTRACAO = 'SangueBom123';

const INTERNOS = [
  { nome: 'Davi Rocha Marques', email: 'admin@sanguebom.exemplo.com', perfil: 'ADMINISTRADOR', administrador: { departamento: 'Gestão de Sistemas' } },
  { nome: 'Marcos Klein Júnior', email: 'admin2@sanguebom.exemplo.com', perfil: 'ADMINISTRADOR', administrador: { departamento: 'Coordenação Administrativa' } },
  { nome: 'Eloá Souza Moura', email: 'enfermeira@sanguebom.exemplo.com', perfil: 'ENFERMEIRO', enfermeiro: { coren: 'Coren-GO 123.456', cargo: 'Enfermeira de Coleta' } },
  { nome: 'Joana Santos Honda', email: 'enfermeira2@sanguebom.exemplo.com', perfil: 'ENFERMEIRO', enfermeiro: { coren: 'Coren-GO 654.321', cargo: 'Enfermeira Triagista' } },
];

// doacoes: quantidade; ultima: dias desde a última; padrinho: código de indicação de quem convidou.
const DOADORES = [
  { nome: 'Lucas Andrade Silva', email: 'doador@sanguebom.exemplo.com', codigo: 'LUCAS123', genero: 'MASCULINO', tipo: 'A_POSITIVO', idade: 24, peso: 78, doacoes: 7, ultima: 93 },
  { nome: 'Marina Costa Dias', email: 'marina@sanguebom.exemplo.com', codigo: 'MARINA210', genero: 'FEMININO', tipo: 'O_NEGATIVO', idade: 35, peso: 64, doacoes: 10, ultima: 100 },
  { nome: 'Rodrigo Alves Nunes', email: 'rodrigo@sanguebom.exemplo.com', codigo: 'RODRIGO345', genero: 'MASCULINO', tipo: 'O_NEGATIVO', idade: 42, peso: 85, doacoes: 12, ultima: 20 },
  { nome: 'Larissa Prado Lima', email: 'larissa@sanguebom.exemplo.com', codigo: 'LARISSA478', genero: 'FEMININO', tipo: 'O_POSITIVO', idade: 29, peso: 58, doacoes: 8, ultima: 15 },
  { nome: 'Carlos Teixeira Ramos', email: 'carlos@sanguebom.exemplo.com', codigo: 'CARLOS592', genero: 'MASCULINO', tipo: 'B_POSITIVO', idade: 51, peso: 90, doacoes: 9, ultima: 65 },
  { nome: 'Fernanda Melo Castro', email: 'fernanda@sanguebom.exemplo.com', codigo: 'FERNANDA631', genero: 'FEMININO', tipo: 'A_NEGATIVO', idade: 38, peso: 70, doacoes: 3, ultima: 130, padrinho: 'LUCAS123' },
  { nome: 'Bruno Farias Pires', email: 'bruno@sanguebom.exemplo.com', codigo: 'BRUNO744', genero: 'MASCULINO', tipo: 'AB_POSITIVO', idade: 27, peso: 73, doacoes: 2, ultima: 10, padrinho: 'LUCAS123' },
  { nome: 'Camila Duarte Reis', email: 'camila@sanguebom.exemplo.com', codigo: 'CAMILA805', genero: 'FEMININO', tipo: 'B_NEGATIVO', idade: 22, peso: 55, doacoes: 1, ultima: 40, padrinho: 'LUCAS123' },
  { nome: 'Pedro Henrique Lopes', email: 'pedro@sanguebom.exemplo.com', codigo: 'PEDRO916', genero: 'MASCULINO', tipo: 'NAO_SEI', idade: 19, peso: 68, doacoes: 0, padrinho: 'LUCAS123' },
  { nome: 'Sofia Barros Leal', email: 'sofia.16anos@sanguebom.exemplo.com', codigo: 'SOFIA127', genero: 'FEMININO', tipo: 'O_POSITIVO', idade: 16, peso: 54, doacoes: 0, padrinho: 'LUCAS123' },
  { nome: 'Helena Vieira Campos', email: 'helena.48kg@sanguebom.exemplo.com', codigo: 'HELENA238', genero: 'FEMININO', tipo: 'A_POSITIVO', idade: 31, peso: 48, doacoes: 0, padrinho: 'MARINA210' },
  { nome: 'Antônio Moraes Pinto', email: 'antonio.63anos@sanguebom.exemplo.com', codigo: 'ANTONIO349', genero: 'MASCULINO', tipo: 'O_POSITIVO', idade: 63, peso: 80, doacoes: 0 },
  { nome: 'Gustavo Rezende Maia', email: 'gustavo.limite@sanguebom.exemplo.com', codigo: 'GUSTAVO451', genero: 'MASCULINO', tipo: 'A_POSITIVO', idade: 33, peso: 82, doacoes: 4, ultima: 62, intervalo: 65 },
];

const ESTOQUE = { // litros, conforme a Figura 12
  O_NEGATIVO: 25, A_POSITIVO: 385, B_NEGATIVO: 20, AB_POSITIVO: 30,
  O_POSITIVO: 440, A_NEGATIVO: 20, B_POSITIVO: 75, AB_NEGATIVO: 5,
};

const hoje = diaLocal();

function recuarParaDiaUtil(dia) {
  return diaDeAtendimento(dia) ? dia : recuarParaDiaUtil(somarDias(dia, -1));
}

function montarDoacoes(doador) {
  const intervalo = doador.intervalo ?? (doador.genero === 'MASCULINO' ? 125 : 190);
  return Array.from({ length: doador.doacoes }, (_, i) => {
    const plaquetas = i % 4 === 2;
    const critico = doador.tipo === 'O_NEGATIVO' && i % 2 === 0;
    const dia = recuarParaDiaUtil(somarDias(hoje, -(doador.ultima + i * intervalo)));
    return {
      dataColeta: instanteLocal(dia, '09:30'),
      unidadeAtendimento: UNIDADE,
      tipoSanguineo: doador.tipo,
      tipoDoacao: plaquetas ? 'Plaquetas' : 'Sangue Total',
      volumeML: plaquetas ? 400 : 450,
      pontosGanhos: (plaquetas ? PONTOS.PLAQUETAS : PONTOS.SANGUE) + (critico ? PONTOS.BONUS_CRITICO : 0),
    };
  });
}

const cpfFicticio = (indice) => {
  const base = String(100200300 + indice * 7919);
  return base + digitosVerificadores(base);
};

await prisma.$executeRawUnsafe(`TRUNCATE "Usuario", "Ranking", "Selo", "HorarioAtendimento" RESTART IDENTITY CASCADE`);
await garantirDadosBase(prisma);
await garantirGrade(prisma);

const senha = await gerarHash(SENHA_DEMONSTRACAO);
let idEnfermeiro;
for (const { administrador, enfermeiro, ...dados } of INTERNOS) {
  const usuario = await prisma.usuario.create({
    data: {
      ...dados, senha,
      ...(administrador && { administrador: { create: administrador } }),
      ...(enfermeiro && { enfermeiro: { create: enfermeiro } }),
    },
  });
  if (enfermeiro) idEnfermeiro ??= usuario.id;
}

const ranking = await prisma.ranking.findUniqueOrThrow({ where: { periodo: 'GERAL' } });
const selos = await prisma.selo.findMany();
const ids = {};

for (const [indice, doador] of DOADORES.entries()) {
  const doacoes = montarDoacoes(doador);
  const doacoesDosAfilhados = DOADORES
    .filter((outro) => outro.padrinho === doador.codigo)
    .reduce((total, outro) => total + outro.doacoes, 0);
  const pontos = doacoes.reduce((total, d) => total + d.pontosGanhos, 0)
    + doacoesDosAfilhados * PONTOS.BONUS_PADRINHO;
  const inicio = somarDias(hoje, -(doador.ultima ?? 5) - doador.doacoes * 200);

  const usuario = await prisma.usuario.create({
    data: {
      nome: doador.nome,
      email: doador.email,
      senha,
      perfil: 'CIDADAO',
      dataCadastro: instanteLocal(inicio, '10:00'),
      aceiteTermosLgpd: true,
      dataAceite: instanteLocal(inicio, '10:00'),
      cidadao: {
        create: {
          cpf: cpfFicticio(indice),
          telefone: `6499900${String(1000 + indice)}`,
          dataNascimento: paraColunaDate(somarDias(`${Number(hoje.slice(0, 4)) - doador.idade}${hoje.slice(4, 8)}01`, -60)),
          peso: doador.peso,
          generoBiologico: doador.genero,
          tipoSanguineo: doador.tipo,
          pontosAcumulados: pontos,
          aptoParaDoar: doador.peso >= 50,
          dataUltimaDoacao: doacoes[0] ? paraColunaDate(diaLocal(doacoes[0].dataColeta)) : null,
          codigoIndicacao: doador.codigo,
          Padrinho_id: ids[doador.padrinho] ?? null,
          Ranking_id: ranking.id,
          historico: { create: doacoes },
          selos: {
            create: selos.filter((s) => doacoes.length >= s.criterioDoacoes).map((s) => ({ Selo_id: s.id })),
          },
        },
      },
    },
  });
  ids[doador.codigo] = usuario.id;
}

for (const [tipoSanguineo, volumeLitros] of Object.entries(ESTOQUE)) {
  await prisma.estoqueSanguineo.create({
    data: {
      tipoSanguineo, volumeLitros,
      nivelNecessidade: calcularNivel(tipoSanguineo, volumeLitros),
      Enfermeiro_Usuario_id: idEnfermeiro,
    },
  });
}

// Agendamentos ativos nos próximos horários livres, cada um com pré-triagem e QR Code.
const proximos = await prisma.horarioAtendimento.findMany({
  where: { dataHora: { gt: new Date() } }, orderBy: { dataHora: 'asc' }, take: 3,
});
for (const [i, codigo] of ['LUCAS123', 'FERNANDA631', 'PEDRO916'].entries()) {
  const horario = proximos[i];
  const diaDoAtendimento = diaLocal(horario.dataHora);
  await prisma.$transaction([
    prisma.horarioAtendimento.update({ where: { id: horario.id }, data: { vagasDisponiveis: { decrement: 1 } } }),
    prisma.agendamento.create({
      data: {
        localAtendimento: UNIDADE,
        dataHora: horario.dataHora,
        Cidadao_Usuario_id: ids[codigo],
        HorarioAtendimento_id: horario.id,
        preTriagem: {
          create: {
            jaDoouSangue: 'NAO', doadorMedula: 'NAO_SEI', diabetesNaoControlada: 'NAO',
            tatuagemPiercing12Meses: 'NAO', estaGravidaOuAmamentando: 'NAO', aptoTriagem: true,
          },
        },
        qrCode: {
          create: {
            codigo: gerarCodigoAtendimento(),
            dataExpiracao: instanteLocal(somarDias(diaDoAtendimento, 1), '00:00'),
          },
        },
      },
    }),
  ]);
}

const resumo = {
  usuarios: await prisma.usuario.count(),
  doacoes: await prisma.historicoDoacao.count(),
  horarios: await prisma.horarioAtendimento.count(),
  agendamentos: await prisma.agendamento.count(),
};
console.log('Seed concluído:', resumo);
await prisma.$disconnect();
