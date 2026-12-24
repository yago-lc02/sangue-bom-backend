import { randomInt } from 'node:crypto';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import {
  IDADE_MAXIMA, IDADE_MINIMA, MAIORIDADE, PESO_MINIMO_KG, PONTOS, URL_TERMO_AUTORIZACAO,
} from '../../config/constantes.js';
import { calcularIdade, deColunaDate, paraColunaDate } from '../../utils/datas.js';
import { campoDuplicado, erroDuplicidade, traduzirDuplicidade } from '../../utils/duplicidade.js';
import { ErroApp } from '../../utils/erros.js';
import { gerarHash } from '../../utils/senha.js';
import { obterAtivo } from '../agendamentos/agendamentos.service.js';
import { dadosElegibilidade, statusBiologico } from '../agendamentos/elegibilidade.js';
import { notificar } from '../notificacoes/notificacoes.service.js';

const JA_CADASTRADO = 'Já cadastrado no sistema.';

// RF014: primeiro nome + números (ex.: YAGO123, como na Figura 10).
export function gerarCodigoIndicacao(nome) {
  const primeiroNome = nome.trim().split(/\s+/)[0]
    .normalize('NFD').replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 20) || 'DOADOR';
  return `${primeiroNome}${randomInt(100, 100_000)}`;
}

const avisosDePeso = (peso) => (peso < PESO_MINIMO_KG
  ? [`O peso mínimo para doar é ${PESO_MINIMO_KG} kg. Você pode usar a plataforma, mas não poderá agendar enquanto estiver abaixo desse peso.`]
  : []);

function validarIdade(dataNascimento, cienciaMenorIdade) {
  const idade = calcularIdade(dataNascimento);
  if (idade < IDADE_MINIMA || idade > IDADE_MAXIMA) {
    throw new ErroApp(422, 'IDADE_NAO_PERMITIDA',
      `O cadastro é permitido para pessoas de ${IDADE_MINIMA} a ${IDADE_MAXIMA} anos.`,
      { campos: { dataNascimento: 'Idade fora da faixa permitida.' } });
  }
  // RF001-A2: menor de idade precisa confirmar a ciência antes de concluir.
  if (idade < MAIORIDADE && !cienciaMenorIdade) {
    throw new ErroApp(422, 'CIENCIA_MENOR_IDADE',
      'Doadores de 16 e 17 anos devem entregar, no atendimento presencial, o termo de autorização '
      + 'assinado pelo responsável legal, com documento. Confirme a ciência para concluir o cadastro.',
      { urlTermo: URL_TERMO_AUTORIZACAO });
  }
}

async function buscarPadrinho(codigoIndicacao) {
  if (!codigoIndicacao) return null;
  const padrinho = await prisma.cidadao.findFirst({ where: { codigoIndicacao, usuario: { ativo: true } } });
  if (!padrinho) {
    throw new ErroApp(422, 'CODIGO_INDICACAO_INVALIDO', 'Código de indicação não encontrado.',
      { campos: { codigoIndicacao: 'Confira o código ou deixe o campo em branco.' } });
  }
  return padrinho.Usuario_id;
}

// RF001
export async function cadastrar(dados) {
  validarIdade(dados.dataNascimento, dados.cienciaMenorIdade);

  const [mesmoEmail, mesmoCpf] = await Promise.all([
    prisma.usuario.findUnique({ where: { email: dados.email } }),
    prisma.cidadao.findUnique({ where: { cpf: dados.cpf } }),
  ]);
  if (mesmoEmail || mesmoCpf) {
    throw erroDuplicidade({
      ...(mesmoEmail && { email: JA_CADASTRADO }), ...(mesmoCpf && { cpf: JA_CADASTRADO }),
    });
  }

  const Padrinho_id = await buscarPadrinho(dados.codigoIndicacao);
  const rankingGeral = await prisma.ranking.findUniqueOrThrow({ where: { periodo: 'GERAL' } });
  const senha = await gerarHash(dados.senha);

  for (let tentativa = 1; ; tentativa += 1) {
    try {
      const usuario = await prisma.$transaction(async (tx) => {
        const novo = await tx.usuario.create({
          data: {
            nome: dados.nome,
            email: dados.email,
            senha,
            perfil: 'CIDADAO',
            aceiteTermosLgpd: true,
            dataAceite: new Date(),
            cidadao: {
              create: {
                cpf: dados.cpf,
                telefone: dados.telefone,
                dataNascimento: paraColunaDate(dados.dataNascimento),
                peso: dados.peso,
                generoBiologico: dados.generoBiologico,
                tipoSanguineo: dados.tipoSanguineo,
                aptoParaDoar: dados.peso >= PESO_MINIMO_KG,
                codigoIndicacao: gerarCodigoIndicacao(dados.nome),
                Padrinho_id,
                Ranking_id: rankingGeral.id,
              },
            },
          },
        });
        if (Padrinho_id) {
          await notificar(tx, Padrinho_id, 'Novo afilhado',
            `Alguém se cadastrou com o seu convite. Você ganha ${PONTOS.BONUS_PADRINHO} pontos a cada doação confirmada dele.`);
        }
        return novo;
      });
      return { id: usuario.id, avisos: avisosDePeso(dados.peso) };
    } catch (erro) {
      // Código de indicação sorteado já existe: sorteia outro.
      if (campoDuplicado(erro, 'codigoIndicacao') && tentativa < 10) continue;
      throw traduzirDuplicidade(erro);
    }
  }
}

export async function obterPerfil(id) {
  const { usuario, ...cidadao } = await prisma.cidadao.findUniqueOrThrow({
    where: { Usuario_id: id },
    include: { usuario: true, selos: { include: { selo: true } }, _count: { select: { historico: true } } },
  });
  return {
    id,
    nome: usuario.nome,
    email: usuario.email,
    fotoUrl: usuario.fotoUrl,
    dataCadastro: usuario.dataCadastro,
    cpf: cidadao.cpf,
    telefone: cidadao.telefone,
    dataNascimento: deColunaDate(cidadao.dataNascimento),
    idade: calcularIdade(deColunaDate(cidadao.dataNascimento)),
    peso: cidadao.peso,
    generoBiologico: cidadao.generoBiologico,
    tipoSanguineo: cidadao.tipoSanguineo,
    tipoSanguineoEditavel: cidadao._count.historico === 0,
    pontosAcumulados: cidadao.pontosAcumulados,
    aptoParaDoar: cidadao.aptoParaDoar,
    dataUltimaDoacao: deColunaDate(cidadao.dataUltimaDoacao),
    codigoIndicacao: cidadao.codigoIndicacao,
    selos: cidadao.selos.map(({ selo }) => ({ nomeSelo: selo.nomeSelo, descricao: selo.descricao })),
  };
}

// RF001: CPF, nascimento e gênero biológico são somente leitura (definem idade e intervalo).
export async function atualizarPerfil(id, dados) {
  const atual = await obterPerfil(id);

  if (dados.tipoSanguineo !== atual.tipoSanguineo && !atual.tipoSanguineoEditavel) {
    throw new ErroApp(422, 'TIPO_SANGUINEO_BLOQUEADO',
      'O tipo sanguíneo não pode ser alterado após uma doação confirmada.',
      { campos: { tipoSanguineo: 'Definido em doação confirmada.' } });
  }
  if (dados.email !== atual.email && (await prisma.usuario.findUnique({ where: { email: dados.email } }))) {
    throw erroDuplicidade({ email: JA_CADASTRADO });
  }

  try {
    await prisma.usuario.update({
      where: { id },
      data: {
        nome: dados.nome,
        email: dados.email,
        ...(dados.fotoUrl !== undefined && { fotoUrl: dados.fotoUrl }),
        cidadao: {
          update: {
            telefone: dados.telefone,
            peso: dados.peso,
            tipoSanguineo: dados.tipoSanguineo,
            // Só muda a aptidão quando o peso cruza o mínimo de 50 kg.
            ...((dados.peso >= PESO_MINIMO_KG) !== (atual.peso >= PESO_MINIMO_KG)
              && { aptoParaDoar: dados.peso >= PESO_MINIMO_KG }),
          },
        },
      },
    });
  } catch (erro) {
    throw traduzirDuplicidade(erro);
  }
  return { perfil: await obterPerfil(id), avisos: avisosDePeso(dados.peso) };
}

// RF013: cartões da tela "Início" e próxima doação com o QR Code.
export async function obterPainel(id) {
  const [cidadao, proximaDoacao] = await Promise.all([
    prisma.cidadao.findUniqueOrThrow({ where: { Usuario_id: id }, include: dadosElegibilidade }),
    obterAtivo(id),
  ]);
  return {
    totalDoacoes: cidadao.historico.length,
    pontosImpacto: cidadao.pontosAcumulados,
    statusBiologico: statusBiologico(cidadao),
    proximaDoacao,
  };
}

// RF014
export async function obterIndicacao(id) {
  const { codigoIndicacao, _count } = await prisma.cidadao.findUniqueOrThrow({
    where: { Usuario_id: id }, include: { _count: { select: { afilhados: true } } },
  });
  return {
    codigoIndicacao,
    linkConvite: `${env.origensPermitidas[0]}/cadastrar?ref=${encodeURIComponent(codigoIndicacao)}`,
    totalIndicados: _count.afilhados,
  };
}
