// Objetos que acompañan a las personas: bicicleta, perro, violonchelo, silla, micro, atril y carrito.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0);
// Todas las piezas comparten atributos: color y aAnim = (pivote y, pivote z, amplitud, desfase). Amplitud -1 = biela
function pieza(g, color, anim = [0, 0, 0, 0]) {
  g = g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()]);
  g.deleteAttribute('uv');
  const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3), b = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { a.set([c.r, c.g, c.b], i * 3); b.set(anim, i * 4); }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('aAnim', new THREE.BufferAttribute(b, 4)); return g;
}
function barra(a, b, r1, r2, seg, color, anim) {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r1, d.length(), seg, 1, seg < 5);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.normalize())); g.translate(...a.clone().add(b).multiplyScalar(0.5).toArray());
  return pieza(g, color, anim);
}
function bola(c, rx, ry, rz, color, giro = 0, seg = 7) {
  const g = new THREE.SphereGeometry(1, seg, 5); g.scale(rx, ry, rz); g.rotateX(giro); g.translate(...c.toArray()); return pieza(g, color);
}
function caja(c, sx, sy, sz, color, giro = 0) { const g = new THREE.BoxGeometry(sx, sy, sz); g.rotateX(giro); g.translate(...c.toArray()); return pieza(g, color); }
function rueda(x, y, z, r, tubo, color, seg = 22) { const g = new THREE.TorusGeometry(r, tubo, 4, seg); g.rotateY(Math.PI / 2); g.translate(x, y, z); return pieza(g, color); }

// Origen en el suelo bajo el eje de pedales; avanza hacia +z
export function bicicleta(color) {
  const goma = 0x17181a, metal = 0x8d9194, eje = V(0, 0.28, 0), tras = V(0, 0.34, -0.44), del = V(0, 0.34, 0.62), sillin = V(0, 0.9, -0.2), dir = V(0, 0.84, 0.36), dirB = V(0, 0.72, 0.4);
  const p = [rueda(0, 0.34, -0.44, 0.325, 0.017, goma), rueda(0, 0.34, 0.62, 0.325, 0.017, goma),
    barra(eje, sillin, 0.016, 0.014, 5, color), barra(eje, dirB, 0.018, 0.018, 5, color), barra(V(0, 0.8, -0.17), dir, 0.015, 0.015, 5, color),
    barra(eje, tras, 0.011, 0.009, 4, color), barra(V(0, 0.8, -0.17), tras, 0.009, 0.009, 4, color), barra(V(0, 1.0, 0.33), dirB, 0.014, 0.016, 5, metal), barra(dirB, del, 0.014, 0.01, 4, color),
    barra(V(-0.27, 1.02, 0.36), V(0.27, 1.02, 0.36), 0.013, 0.013, 5, goma), caja(V(0, 0.925, -0.21), 0.12, 0.05, 0.25, goma),
    barra(V(-0.012, 0.28, 0), V(0.012, 0.28, 0), 0.09, 0.09, 10, 0x3a3c3e)];
  for (const [s, y] of [[1, 0.17], [-1, -0.17]]) p.push(barra(V(s * 0.07, 0.28, 0), V(s * 0.08, 0.28 + y, 0), 0.011, 0.009, 4, metal, [0.28, 0, -1, 0]), caja(V(s * 0.11, 0.28 + y, 0), 0.09, 0.02, 0.08, goma).clone());
  // los pedales giran con la biela
  for (const k of [p.length - 1, p.length - 3]) p[k].attributes.aAnim.array.forEach((_, i, a) => { a[i] = [0.28, 0, -1, 0][i % 4]; });
  for (const z of [-0.44, 0.62]) for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI; p.push(barra(V(0, 0.34 + Math.sin(a) * 0.32, z + Math.cos(a) * 0.32), V(0, 0.34 - Math.sin(a) * 0.32, z - Math.cos(a) * 0.32), 0.003, 0.003, 3, metal)); }
  return mergeGeometries(p);
}
// Perro mediano (0,46 m a la cruz) mirando a +z, con la correa hasta la mano del dueño (que está en -0,5; 0; -0,9)
export function perro(color, anda) {
  const osc = new THREE.Color(color).multiplyScalar(0.55), a = anda ? 0.42 : 0;
  const p = [bola(V(0, 0.36, 0.1), 0.088, 0.108, 0.17, color, 0, 9), bola(V(0, 0.365, -0.03), 0.08, 0.09, 0.22, color, 0, 9), bola(V(0, 0.365, -0.17), 0.08, 0.094, 0.13, color, 0, 8), barra(V(0, 0.4, 0.17), V(0, 0.51, 0.27), 0.066, 0.05, 7, color),
    bola(V(0, 0.535, 0.29), 0.054, 0.056, 0.072, color, 0, 8), barra(V(0, 0.525, 0.32), V(0, 0.505, 0.42), 0.036, 0.024, 6, osc), bola(V(0, 0.51, 0.42), 0.02, 0.018, 0.016, 0x111111),
    barra(V(0.04, 0.575, 0.27), V(0.062, 0.5, 0.275), 0.026, 0.014, 4, osc), barra(V(-0.04, 0.575, 0.27), V(-0.062, 0.5, 0.275), 0.026, 0.014, 4, osc),
    barra(V(0, 0.42, -0.27), V(0, 0.5, -0.42), 0.02, 0.008, 5, color), barra(V(0, 0.455, 0.215), V(0, 0.475, 0.235), 0.062, 0.058, 7, 0x7a2f22), barra(V(-0.02, 0.48, 0.18), V(-0.25, 0.79, -0.87), 0.004, 0.004, 3, 0x2a2624)];
  for (const [x, z, f] of [[0.05, 0.15, 0], [-0.05, 0.15, Math.PI], [0.05, -0.2, Math.PI], [-0.05, -0.2, 0]]) {
    const at = z < 0 ? -0.045 : 0.008, an = [0.34, z, a, f];
    p.push(barra(V(x, 0.36, z), V(x, 0.18, z + at), z < 0 ? 0.052 : 0.042, 0.025, 6, color, an), barra(V(x, 0.185, z + at), V(x, 0.02, z), 0.024, 0.018, 6, color, an), barra(V(x, 0.03, z - 0.01), V(x, 0.012, z + 0.045), 0.02, 0.018, 5, color, an));
  }
  return mergeGeometries(p);
}
// Violonchelo: tabla extruida con cintura, mástil, voluta y arco. Origen en la pica, inclinado hacia el músico (que mira a +z)
export function violonchelo() {
  const s = new THREE.Shape(), w = [[0, 0], [0.13, 0.005], [0.21, 0.07], [0.215, 0.17], [0.165, 0.25], [0.118, 0.32], [0.125, 0.42], [0.165, 0.5], [0.165, 0.6], [0.11, 0.69], [0.03, 0.73]];
  s.moveTo(0, 0); s.splineThru(w.slice(1).map(q => new THREE.Vector2(...q))); s.lineTo(-0.03, 0.73); s.splineThru(w.slice(1, -1).reverse().map(q => new THREE.Vector2(-q[0], q[1])).concat(new THREE.Vector2(0, 0)));
  const caj = new THREE.ExtrudeGeometry(s, { depth: 0.1, curveSegments: 14, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.014, bevelSegments: 1 }); caj.translate(0, 0.3, -0.05); caj.clearGroups();
  const mad = 0x6e2f12, neg = 0x0f0d0c;
  const p = [pieza(caj, mad), caja(V(0, 1.02, 0.075), 0.036, 0.62, 0.02, neg, -0.03), caja(V(0, 1.13, 0.05), 0.034, 0.3, 0.03, mad), bola(V(0, 1.33, 0.045), 0.03, 0.045, 0.04, mad), caja(V(0, 0.6, 0.095), 0.08, 0.065, 0.012, 0x9a6a3a), caja(V(0, 0.44, 0.085), 0.045, 0.22, 0.012, neg), barra(V(0, 0.3, 0), V(0, 0, 0), 0.008, 0.004, 5, 0x777777),
    barra(V(-0.52, 0.7, 0.17), V(0.2, 0.76, 0.14), 0.006, 0.006, 4, 0x2a1609)];
  for (const x of [-0.012, -0.004, 0.004, 0.012]) p.push(barra(V(x, 0.45, 0.1), V(x, 1.3, 0.09), 0.0015, 0.0015, 3, 0xbbbbbb));
  for (const x of [-0.085, 0.085]) p.push(caja(V(x, 0.6, 0.066), 0.01, 0.12, 0.004, neg));
  const g = mergeGeometries(p); g.rotateX(-0.3); return g;
}
export function silla() {
  const c = 0x14130f, p = [caja(V(0, 0.45, 0), 0.4, 0.035, 0.38, c), caja(V(0, 0.8, -0.2), 0.38, 0.16, 0.025, c, 0.1)];
  for (const x of [-0.18, 0.18]) for (const z of [-0.17, 0.17]) p.push(barra(V(x, 0.44, z), V(x * 1.08, 0, z * 1.15), 0.012, 0.01, 5, c));
  for (const x of [-0.17, 0.17]) p.push(barra(V(x, 0.45, -0.17), V(x, 0.86, -0.21), 0.011, 0.01, 5, c));
  return mergeGeometries(p);
}
export const atril = () => mergeGeometries([barra(V(0, 0, 0), V(0, 0.98, 0), 0.01, 0.008, 6, 0x111111), caja(V(0, 1.08, 0.02), 0.48, 0.32, 0.012, 0x16161a, 0.35), caja(V(0, 1.09, 0.007), 0.4, 0.27, 0.006, 0xd8d5cc, 0.35), barra(V(0, 0.012, 0), V(0, 0.03, 0), 0.2, 0.02, 10, 0x111111)]);
export const microfono = () => mergeGeometries([barra(V(0, 0, 0), V(0, 0.025, 0), 0.15, 0.14, 14, 0x111111), barra(V(0, 0.02, 0), V(0, 1.42, 0), 0.011, 0.008, 6, 0x1b1b1d), barra(V(0, 1.42, 0), V(0, 1.5, -0.12), 0.012, 0.018, 7, 0x1b1b1d), bola(V(0, 1.51, -0.14), 0.026, 0.026, 0.03, 0x55585c)]);
// Carrito de bebé: origen en el suelo, el asa queda en z = 0 a 1,02 m
export function carrito(color) {
  const m = 0x6f7377, p = [bola(V(0, 0.66, 0.6), 0.2, 0.17, 0.33, color, 0.12, 9), bola(V(0, 0.8, 0.44), 0.21, 0.22, 0.2, 0x24272b, 0, 9)];
  for (const s of [-0.24, 0.24]) p.push(barra(V(s, 1.02, 0), V(s * 0.9, 0.55, 0.42), 0.012, 0.012, 5, m), barra(V(s * 0.9, 0.55, 0.42), V(s, 0.16, 0.92), 0.012, 0.012, 5, m), barra(V(s * 0.9, 0.6, 0.6), V(s, 0.16, 0.34), 0.012, 0.012, 5, m), rueda(s, 0.14, 0.34, 0.125, 0.018, 0x17181a, 14), rueda(s, 0.11, 0.92, 0.095, 0.018, 0x17181a, 14));
  p.push(barra(V(-0.24, 1.02, 0), V(0.24, 1.02, 0), 0.015, 0.015, 5, 0x17181a));
  return mergeGeometries(p);
}

// Estuche rígido de violonchelo, de pie: perfil con cintura, 1,32 m
export function estucheChelo() {
  const F = [[0, 0.1], [0.04, 0.19], [0.18, 0.245], [0.36, 0.225], [0.52, 0.16], [0.64, 0.155], [0.78, 0.17], [0.88, 0.14], [0.97, 0.075], [1.14, 0.06], [1.24, 0.085], [1.3, 0.07], [1.33, 0.01]], N = 14, p = [], ix = [];
  F.forEach(([y, a]) => { for (let i = 0; i < N; i++) { const t = i / N * Math.PI * 2; p.push(Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.75 * a, y, Math.sin(t) * (0.07 + a * 0.3)); } });
  for (let j = 0; j < F.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N; ix.push(a, a + N, b, b, a + N, b + N); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setIndex(ix); g.computeVertexNormals(); g.rotateX(-0.1);
  return pieza(g, 0x17181b);
}
