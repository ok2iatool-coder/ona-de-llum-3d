// Edificios vecinos del muelle: acuario, Maremagnum, club náutico, restaurante, pérgolas y explanada con su terraza.
// Todo se modela con el Taller (una malla por material) para gastar muy pocas llamadas.
import { Taller, materiales } from './vecinos_piezas.js';
import { acuario } from './vecinos_acuario.js';
import { maremagnum } from './vecinos_maremagnum.js';
import { restaurante, club, jardin, explanada, alturaTerraza, PERGOLAS } from './vecinos_menores.js';
import { reflejable } from '../nucleo/util.js';

export async function crear(ctx) {
  const t = new Taller(ctx.calidad.nivel), mats = materiales(ctx);
  for (const f of [acuario, maremagnum, restaurante, club, jardin, explanada]) f(t);
  const grupo = t.mallas(mats);
  for (const m of grupo.children) {
    const k = m.name.slice(8), fino = k.endsWith('D');
    m.castShadow = !['cristal', 'agua', 'luz', 'mural', 'metalD'].includes(k); m.receiveShadow = !['cristal', 'luz'].includes(k);
    if (!fino && k !== 'cristal') reflejable(m);                // las barandillas y equipos no hacen falta en el agua
    if (k === 'cristal') m.renderOrder = 2;
  }
  return {
    grupo, alturaTerraza, pergolas: PERGOLAS.map(([planta, y]) => ({ planta, y })),
    actualizar() { const n = ctx.u.noche.value; mats.luz.emissiveIntensity = n * 3.2; mats.agua.emissiveIntensity = n * 0.02; },
  };
}
