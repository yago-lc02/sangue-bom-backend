import { REGRAS_INTERVALO } from '../../config/constantes.js';

const COM_NAO_SEI = ['SIM', 'NAO', 'NAO_SEI'];

// RF006 / Quadro 26. O prazo da primeira pergunta segue a RN002: 60 dias (homens) ou 90 (mulheres).
export const montarPerguntas = (generoBiologico) => [
  { campo: 'jaDoouSangue', texto: `Doou sangue há menos de ${REGRAS_INTERVALO[generoBiologico].dias} dias?`, opcoes: ['SIM', 'NAO'] },
  { campo: 'doadorMedula', texto: 'É cadastrado como doador de medula óssea?', opcoes: COM_NAO_SEI },
  { campo: 'diabetesNaoControlada', texto: 'Possui diagnóstico de diabetes não controlada?', opcoes: COM_NAO_SEI },
  { campo: 'tatuagemPiercing12Meses', texto: 'Fez tatuagem ou piercing nos últimos 12 meses?', opcoes: COM_NAO_SEI },
  { campo: 'estaGravidaOuAmamentando', texto: 'Está grávida ou amamentando?', opcoes: COM_NAO_SEI },
];

const MOTIVOS = {
  jaDoouSangue: {
    SIM: 'Você informou uma doação recente. Aguarde o intervalo mínimo entre doações.',
  },
  diabetesNaoControlada: {
    SIM: 'Diabetes não controlada impede a doação. Procure acompanhamento médico.',
    NAO_SEI: 'Confirme com um profissional de saúde se você tem diabetes não controlada antes de agendar.',
  },
  tatuagemPiercing12Meses: {
    SIM: 'É necessário aguardar 12 meses após fazer tatuagem ou piercing.',
    NAO_SEI: 'Confirme há quanto tempo fez tatuagem ou piercing antes de agendar.',
  },
  estaGravidaOuAmamentando: {
    SIM: 'Gestação e amamentação impedem temporariamente a doação.',
    NAO_SEI: 'Confirme se há gestação antes de agendar.',
  },
  // doadorMedula é apenas informativo: nunca gera inaptidão.
};

export const motivosInaptidao = (respostas) =>
  Object.entries(MOTIVOS).map(([campo, motivos]) => motivos[respostas[campo]]).filter(Boolean);
