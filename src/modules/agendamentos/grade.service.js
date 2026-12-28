import { GRADE } from '../../config/constantes.js';
import { diaLocal, instanteLocal, somarDias } from '../../utils/datas.js';
import { diaDeAtendimento } from '../../utils/feriados.js';

export const horariosDoDia = (dia) =>
  (diaDeAtendimento(dia) ? GRADE.horarios.map((hora) => instanteLocal(dia, hora)) : []);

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
