import { LIMITES_ESTOQUE } from '../../config/constantes.js';

export function calcularNivel(tipoSanguineo, volumeLitros) {
  const { critico, estavel } = LIMITES_ESTOQUE[tipoSanguineo];
  if (volumeLitros <= critico) return 'CRITICO';
  return volumeLitros < estavel ? 'ALERTA' : 'ESTAVEL';
}
