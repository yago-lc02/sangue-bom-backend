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

// RF007 - grade de atendimento: horários oferecidos no portal atual da Hemogo (consulta em 28/12/2026)
export const GRADE = {
  diasAFrente: 90,
  vagasPorHorario: 4,
  horarios: `
    08:10 08:20 08:30 08:40 08:50 09:00 09:10 09:20 09:30 09:40 09:50 10:00 10:10 10:20 10:30 10:40 10:50
    11:00 11:10 11:20 11:30 11:40 11:50 12:00 12:10 12:20 12:30 12:40 12:50 13:00 13:20 13:40 13:50
    14:00 14:10 14:20 14:30 14:40 14:50 15:00 15:10 15:20 15:30 15:40 15:50 16:00 16:10 16:20 16:30 16:40 16:50
    17:00 17:10 17:20 17:25 17:30 17:35 17:40 17:45 17:50 17:55`.trim().split(/\s+/),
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
