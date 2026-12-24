import { GRADE } from '../../config/constantes.js';
import { diaLocal, instanteLocal, somarDias } from '../../utils/datas.js';
import { diaDeAtendimento } from '../../utils/feriados.js';

const emMinutos = (hora) => {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
};
const emHora = (minutos) =>
  `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;

export function horariosDoDia(dia) {
  if (!diaDeAtendimento(dia)) return [];
  const horarios = [];
  for (let m = emMinutos(GRADE.primeiroHorario); m <= emMinutos(GRADE.ultimoHorario); m += GRADE.intervaloMinutos) {
    horarios.push(instanteLocal(dia, emHora(m)));
  }
  return horarios;
}

// Cria os horários que faltam; os existentes (com vagas já reservadas) não são tocados.
export async function garantirGrade(prisma) {
  const hoje = diaLocal();
  const data = [];
  for (let i = 0; i <= GRADE.diasAFrente; i += 1) {
    for (const dataHora of horariosDoDia(somarDias(hoje, i))) {
      data.push({ dataHora, vagasDisponiveis: GRADE.vagasPorHorario, limiteMaximo: GRADE.vagasPorHorario });
    }
  }
  const { count } = await prisma.horarioAtendimento.createMany({ data, skipDuplicates: true });
  return count;
}
