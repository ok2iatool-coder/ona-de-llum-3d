// Utilidades compartidas por todos los módulos.
import * as THREE from 'three';

// Azar repetible: la maqueta sale siempre igual
export function azar(semilla = 1) {
  let a = semilla >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Lista plana de decímetros [x,z,x,z…] -> [[x,z],…] en metros
export const aMetros = p => { const o = []; for (let i = 0; i < p.length; i += 2) o.push([p[i] / 10, p[i + 1] / 10]); return o; };
export function dentro(p, x, z) {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
  return d;
}
// Polígono [x,z] (con huecos) -> geometría horizontal mirando hacia arriba, a la altura y
export function plano(contorno, y = 0, huecos = []) {
  const f = p => p.map(([x, z]) => new THREE.Vector2(x, -z));
  const g = new THREE.ShapeGeometry(Object.assign(new THREE.Shape(f(contorno)), { holes: huecos.map(h => new THREE.Path(f(h))) }));
  g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g;
}
// Marca un objeto (y sus hijos) para que se vea en el reflejo del agua
export const reflejable = o => { o.traverse(h => h.layers.enable(1)); return o; };
export const sombra = (o, da = true, recibe = true) => { o.traverse(h => { if (h.isMesh) { h.castShadow = da; h.receiveShadow = recibe; } }); return o; };
