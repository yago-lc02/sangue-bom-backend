import { Router } from 'express';
import {
  IDADE_MAXIMA, IDADE_MAXIMA_PRIMEIRA_DOACAO, IDADE_MINIMA, PESO_MINIMO_KG, REGRAS_INTERVALO, URL_TERMO_AUTORIZACAO,
} from '../../config/constantes.js';
import { autenticar, autorizar } from '../../middlewares/autenticacao.js';

const { MASCULINO, FEMININO } = REGRAS_INTERVALO;

// RF013
const ORIENTACOES = {
  resumo: [
    'Estar em boas condições de saúde.',
    'Ter dormido pelo menos 6 horas nas últimas 24h.',
    'Estar alimentado. Evite alimentos gordurosos nas 3h anteriores.',
    'Apresentar documento original com foto.',
  ],
  requisitos: [
    `Ter entre ${IDADE_MINIMA} e ${IDADE_MAXIMA} anos (primeira doação até ${IDADE_MAXIMA_PRIMEIRA_DOACAO} anos).`,
    'Com 16 ou 17 anos, levar o termo de autorização assinado pelo responsável legal, com documento.',
    `Pesar no mínimo ${PESO_MINIMO_KG} kg.`,
    `Respeitar o intervalo entre doações: ${MASCULINO.dias} dias para homens (até ${MASCULINO.maximoAnual} por ano) `
      + `e ${FEMININO.dias} dias para mulheres (até ${FEMININO.maximoAnual} por ano).`,
  ],
  impedimentosTemporarios: [
    'Gestação e amamentação.',
    'Tatuagem ou piercing nos últimos 12 meses.',
    'Febre, gripe ou outra condição de saúde recente.',
    'Vacinação recente: o prazo varia conforme a vacina. Confirme com o Hemocentro.',
    'Diabetes não controlada.',
  ],
  preDoacao: [
    'Durma bem na noite anterior.',
    'Faça refeições leves e beba bastante água.',
    'Não consuma bebida alcoólica nas 12 horas anteriores.',
    'Chegue no horário agendado, com o QR Code e um documento oficial com foto.',
  ],
  posDoacao: [
    'Faça o lanche oferecido e permaneça na unidade pelo tempo indicado pela equipe.',
    'Beba bastante líquido ao longo do dia.',
    'Evite esforço físico e não carregue peso com o braço da coleta por 12 horas.',
    'Não fume por 2 horas e não consuma bebida alcoólica por 12 horas.',
    'Em caso de tontura, deite-se com as pernas elevadas. Se persistir, procure atendimento.',
  ],
  urlTermo: URL_TERMO_AUTORIZACAO,
};

export const rotasOrientacoes = Router();
rotasOrientacoes.get('/', autenticar, autorizar('CIDADAO'), (req, res) => res.json(ORIENTACOES));
