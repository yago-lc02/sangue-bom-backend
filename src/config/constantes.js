// Valores de regra de negócio definidos no DERS, reunidos em um só lugar.

export const UNIDADE = 'Hemocentro Regional de Rio Verde';
export const FUSO_HORARIO = 'America/Sao_Paulo';

// RN001 / RN012
export const IDADE_MINIMA = 16;
export const IDADE_MAXIMA = 69;
export const MAIORIDADE = 18;

// RN003
export const PESO_MINIMO_KG = 50;

export const URL_TERMO_AUTORIZACAO = '/documentos/termo-autorizacao.pdf';

// RF004
export const VALIDADE_CODIGO_MINUTOS = 15;
export const SESSAO_PADRAO = '8h';
export const SESSAO_LEMBRAR = '7d';

// RF007 - grade de atendimento: de 15 em 15 minutos, das 08:00 às 17:45
export const GRADE = {
  diasAFrente: 90,
  vagasPorHorario: 4,
  horarios: Array.from({ length: 40 }, (_, i) => {
    const minutos = 8 * 60 + i * 15;
    return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
  }),
};

// Domínio reservado (RFC 2606) que identifica contas anonimizadas (RF012).
export const DOMINIO_ANONIMIZADO = '@anonimizado.invalid';

export const PERIODOS_RANKING = ['ANUAL', 'GERAL'];

// RF009 - selos por quantidade de doações confirmadas
export const SELOS = [
  { nomeSelo: 'Doador Prestativo', descricao: 'Realizou a primeira doação confirmada.', criterioDoacoes: 1 },
  { nomeSelo: 'Doador Responsável', descricao: 'Alcançou 8 doações confirmadas.', criterioDoacoes: 8 },
  { nomeSelo: 'Curandeiro', descricao: 'Alcançou 10 doações confirmadas.', criterioDoacoes: 10 },
];

// Quadro 1 - pontuação
export const PONTOS = { SANGUE: 200, PLAQUETAS: 300, BONUS_CRITICO: 100, BONUS_PADRINHO: 50 };
export const pontosPorTipo = (tipoDoacao) => (tipoDoacao === 'Plaquetas' ? PONTOS.PLAQUETAS : PONTOS.SANGUE);

// RF010 - limites em litros: até "critico" = CRITICO; a partir de "estavel" = ESTAVEL; entre os dois = ALERTA.
// Valores acadêmicos, coerentes com a Figura 12. Devem ser validados com o Hemocentro.
export const LIMITES_ESTOQUE = {
  O_NEGATIVO: { critico: 30, estavel: 60 },
  O_POSITIVO: { critico: 100, estavel: 200 },
  A_NEGATIVO: { critico: 10, estavel: 25 },
  A_POSITIVO: { critico: 80, estavel: 160 },
  B_NEGATIVO: { critico: 5, estavel: 15 },
  B_POSITIVO: { critico: 20, estavel: 40 },
  AB_NEGATIVO: { critico: 1, estavel: 3 },
  AB_POSITIVO: { critico: 5, estavel: 15 },
};

// RN001 - limite de idade para a primeira doação
export const IDADE_MAXIMA_PRIMEIRA_DOACAO = 60;

// RN002 / RN013
export const REGRAS_INTERVALO = {
  MASCULINO: { dias: 60, maximoAnual: 4 },
  FEMININO: { dias: 90, maximoAnual: 3 },
};

// Quadro 32
export const TIPOS_DOACAO = ['Sangue Total', 'Plaquetas', 'Plasma', 'Hemácias'];
export const VOLUME_ML = { minimo: 100, maximo: 700 };

export const ROTULO_TIPO_SANGUINEO = {
  A_POSITIVO: 'A+', A_NEGATIVO: 'A-', B_POSITIVO: 'B+', B_NEGATIVO: 'B-',
  AB_POSITIVO: 'AB+', AB_NEGATIVO: 'AB-', O_POSITIVO: 'O+', O_NEGATIVO: 'O-', NAO_SEI: 'Não sei',
};

// RF010 - tempo mínimo entre dois alertas do mesmo tipo sanguíneo (evita envio duplicado)
export const MINUTOS_ENTRE_ALERTAS = 60;
