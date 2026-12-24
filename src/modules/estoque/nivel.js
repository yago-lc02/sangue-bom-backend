import { LIMITES_ESTOQUE } from '../../config/constantes.js';

export function calcularNivel(tipoSanguineo, volumeLitros) {
  const { critico, alerta } = LIMITES_ESTOQUE[tipoSanguineo];
  if (volumeLitros <= critico) return 'CRITICO';
  return volumeLitros <= alerta ? 'ALERTA' : 'ESTAVEL';
}
