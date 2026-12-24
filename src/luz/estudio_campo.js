// Campo de distancias en planta: R = distancia al borde de la placa de agua (+ dentro), G = distancia al muelle (+ fuera de él).
import * as THREE from 'three';
import { dentro } from '../nucleo/util.js';

let campo = null;
// Borde visto desde fuera: la placa sin los recortes interiores (paso inferior de la calle) que caen dentro de la tierra
export const siluetaPlaca = ({ placa, contorno }) => placa.filter(([x, z]) => !(dentro(contorno, x, z) && distancia(contorno, x, z) > 1));
const MARGEN = 320, PASO = 4;

export function distancia(p, x, z) {
  let m = 1e12;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const ax = p[j][0], az = p[j][1], bx = p[i][0] - ax, bz = p[i][1] - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1)));
    const dx = x - ax - bx * t, dz = z - az - bz * t; m = Math.min(m, dx * dx + dz * dz);
  }
  return Math.sqrt(m);
}
export function campoDistancias(datos) {
  if (campo) return campo;
  const { contorno } = datos, placa = siluetaPlaca(datos);
  const xs = placa.map(p => p[0]), zs = placa.map(p => p[1]);
  const x0 = Math.min(...xs) - MARGEN, z0 = Math.min(...zs) - MARGEN;
  const nx = Math.ceil((Math.max(...xs) + MARGEN - x0) / PASO), nz = Math.ceil((Math.max(...zs) + MARGEN - z0) / PASO);
  const d = new Uint16Array(nx * nz * 2), h = THREE.DataUtils.toHalfFloat;
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k += 2) {
    const x = x0 + (i + 0.5) * PASO, z = z0 + (j + 0.5) * PASO, enPlaca = dentro(placa, x, z);
    d[k] = h(distancia(placa, x, z) * (enPlaca ? 1 : -1));
    d[k + 1] = h(distancia(contorno, x, z) * (dentro(contorno, x, z) ? -1 : 1));
  }
  const t = new THREE.DataTexture(d, nx, nz, THREE.RGFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return campo = { textura: t, caja: new THREE.Vector4(x0, z0, nx * PASO, nz * PASO) };
}
