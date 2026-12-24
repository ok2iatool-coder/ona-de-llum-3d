// Dónde está la gente: comprueba que cada punto se puede pisar, traza recorridos y reparte los corros.
import * as F from '../edificio/forma.js';
import * as Z from './muelle_zonas.js';
import { azar } from '../nucleo/util.js';
import { PROYECTO } from '../datos/proyecto.js';

const LADOS = [...Array(8)].map((_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
// ---- superficies: altura(x, z) y pisable(x, z) ----
// Mapa de obstáculos a ras de suelo (celdas de 0,5 m): mobiliario, casetas, árboles…
const OX = -165, OZ = -225, ON = 660, OM = 1480, mapa = new Uint8Array(ON * OM), mapaTerraza = new Uint8Array(ON * OM);
let franja = null, alturaTerraza = () => null;                // franja plantada tras el bisel y terraza de ladrillo elevada
export function ocupar(x, z, r = 0.35, mapa_ = mapa) {
  for (let i = Math.round((x - r - OX) * 2); i <= (x + r - OX) * 2; i++) for (let j = Math.round((z - r - OZ) * 2); j <= (z + r - OZ) * 2; j++) if (i >= 0 && i < ON && j >= 0 && j < OM) mapa_[j * ON + i] = 1;
}
export function preparar(modulos) { mapa.fill(0); mapaTerraza.fill(0); franja = modulos.edificio?.franjaBorde ?? null; alturaTerraza = modulos.vecinos?.alturaTerraza ?? (() => null); }
// Cota de la terraza donde ya se despega del suelo; null fuera de ella
const enAlto = (x, z) => { const y = alturaTerraza(x, z); return y !== null && y > F.SUELO + 0.02 ? y : null; };
// Marca lo que las mallas de un grupo ocupan entre los tobillos y la cabeza
export function ocuparGrupo(grupo) {
  const lejos = q => Math.abs(q[0]) > 170;
  grupo?.updateMatrixWorld(true);
  grupo?.traverse(m => {
    if (!m.isMesh || !m.geometry.attributes.position) return;
    const g = m.geometry, p = g.attributes.position;
    if (m.isInstancedMesh) {                                    // piezas sueltas: su caja, girada
      if (!g.boundingBox) g.computeBoundingBox();
      const { min, max } = g.boundingBox, e = m.instanceMatrix.array, ancho = max.x - min.x, fondo = max.z - min.z;
      if (ancho > 6 || fondo > 6) return;
      for (let k = 0; k < m.count; k++) {
        const o = k * 16, y0 = e[o + 13] + min.y * e[o + 5], y1 = e[o + 13] + max.y * e[o + 5];
        if (y1 < 2.25 || y0 > 3.6 || y0 < 1.4) continue;
        const nx = Math.ceil(ancho / 0.5), nz = Math.ceil(fondo / 0.5);
        for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const x = min.x + ancho * i / nx, z = min.z + fondo * j / nz; ocupar(e[o] * x + e[o + 8] * z + e[o + 12], e[o + 2] * x + e[o + 10] * z + e[o + 14], 0.2); }
      }
      return;
    }
    const ix = g.index, n = ix ? ix.count : p.count, v = k => { const i = ix ? ix.getX(k) : k; const X = p.getX(i), Y = p.getY(i), W = p.getZ(i), e = m.matrixWorld.elements; return [e[0] * X + e[4] * Y + e[8] * W + e[12], e[1] * X + e[5] * Y + e[9] * W + e[13], e[2] * X + e[6] * Y + e[10] * W + e[14]]; };
    for (let k = 0; k < n; k += 3) {
      const t = [v(k), v(k + 1), v(k + 2)];
      if (Math.max(t[0][1], t[1][1], t[2][1]) < 2.3 || Math.min(t[0][1], t[1][1], t[2][1]) > 7.5 || lejos(t[0])) continue;
      for (let a = 0; a < 3; a++) {
        const A = t[a], B = t[(a + 1) % 3], pasos = Math.min(400, Math.ceil(Math.hypot(B[0] - A[0], B[2] - A[2]) / 0.5) + 1);
        for (let i = 0; i <= pasos; i++) { const f = i / pasos, y = A[1] + (B[1] - A[1]) * f, x = A[0] + (B[0] - A[0]) * f, z = A[2] + (B[2] - A[2]) * f, h = enAlto(x, z); if (h !== null) { if (y > h + 0.3 && y < h + 1.9) ocupar(x, z, 0.25, mapaTerraza); } else if (y < 4 && y > 2) ocupar(x, z, 0.25); }
      }
    }
  });
}
const ocupado = (x, z) => mapa[Math.round((z - OZ) * 2) * ON + Math.round((x - OX) * 2)] === 1;
// Nadie en primer plano: las cámaras fijas de la interfaz guardan un claro alrededor
const CLARO = 13, CAMARAS = PROYECTO.vistas.filter(v => !v.dentro).flatMap(v => [v.pos, v.vertical?.pos]).filter(Boolean);
const anteCamara = (x, z) => CAMARAS.some(c => Math.hypot(c[0] - x, c[2] - z) < CLARO);
// Pórtico sur: entre el muro que prolonga el vidrio y el borde de la ola
const FIN = F.VIDRIO[F.VIDRIO.length - 1], MURO = [FIN, [12.5, 92.5], [18.5, 104], [25, 118]];
const muroX = z => { let i = 0; while (i < MURO.length - 2 && z > MURO[i + 1][1]) i++; const a = MURO[i], b = MURO[i + 1]; return a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]); };
const enPortico = (x, z) => z > 78 && z < 112 && x < muroX(z) - 0.9 && x > F.bordeOla(z).x - 0.5 && F.alturaCubierta(Math.max(x, F.bordeOla(z).x + 0.1), z) > 6;
const enSuelo = (x, z) => { if (ocupado(x, z) || anteCamara(x, z) || enAlto(x, z) !== null) return false; if (enPortico(x, z)) return true; const s = Z.suelo(x, z); return s === 'plaza' || s === 'paseo' || s === 'terracota'; };
// Distancia al borde oeste medida en perpendicular (el borde va en diagonal)
const alBorde = (f, x, z) => (x - f(z).x) / Math.hypot(1, f(z + 0.5).x - f(z - 0.5).x);
// En la imagen desde el muelle sur nadie asoma sobre la ola: cuánto se vería de una persona por encima de la cubierta
const OJO = [-11.8, 3.9, 163.9];
function asoma(x, z) {
  const cab = F.alturaCubierta(x, z) + 1.75, largo = Math.hypot(OJO[0] - x, OJO[2] - z); let m = 9;
  for (let s = 0.4; s < largo; s += 0.8) { const t = s / largo, a = x + (OJO[0] - x) * t, b = z + (OJO[2] - z) * t, h = F.alturaCubierta(a, b); if (h === null) break; m = Math.min(m, cab + (OJO[1] - cab) * t - h); }
  return m;
}
// Paseo de la cubierta: fuera del pretil (1,3 m), de la franja plantada del borde y de los bancos corridos del jardín
function enCubierta(x, z) {
  if (F.zona(x, z) !== 'camino' || z < -168 || z > 128 || anteCamara(x, z) || (franja && z > franja.z0 && z < franja.z1 && x < franja.x1(z) + 0.35)) return false;
  const d = alBorde(F.bordeOeste, x, z);
  return d > (z < -116 ? 1.1 : 1.42) && (z < -128 || z > 80 || d > 14 || F.zona(x + 0.75, z) === 'camino') && (z < -60 || asoma(x, z) < 0.75);
}
// Rampa inferior: entre su pretil y la ola, sin meterse debajo de ella
const enRampa = (x, z) => z < -74 && F.alturaRampaInferior(x, z) !== null && alBorde(F.bordeRampa, x, z) > 1.1 && x < F.bordeOeste(z).x - 1.1 && x < F.bordeInteriorRampa(z) - 0.5;
function alturaRampa(x, z) {                                  // el pavimento se funde con la cubierta donde se tocan
  z = Math.min(-68, Math.max(-130, z)); const w = F.bordeOeste(z), r = F.bordeRampa(z), t = Math.min(1, Math.max(0, (w.x - x) / 7));
  return w.y < r.y ? w.y + (r.y - w.y) * t * t * (3 - 2 * t) : r.y;
}
export const CAPAS = {
  suelo: { y: () => F.SUELO, pisa: enSuelo },
  cubierta: { y: (x, z) => F.alturaCubierta(x, z) ?? F.SUELO, pisa: enCubierta },
  rampa: { y: alturaRampa, pisa: enRampa },
  dentro: { y: () => F.SUELO + 0.06, pisa: () => true },
  terraza: { y: (x, z) => alturaTerraza(x, z) ?? F.SUELO, pisa: (x, z) => enAlto(x, z) !== null && mapaTerraza[Math.round((z - OZ) * 2) * ON + Math.round((x - OX) * 2)] === 0 },
};
export function libre(capa, x, z, m = 0.6) {
  const c = CAPAS[capa];
  if (!c.pisa(x, z)) return false;
  for (const [a, b] of LADOS) if (!c.pisa(x + a * m, z + b * m)) return false;
  if (capa === 'suelo') for (const a of Z.ALCORQUES) if (Math.abs(a.x - x) < 2 && Math.hypot(a.x - x, a.z - z) < 1.25 + m * 0.3) return false;
  return true;
}
// ---- recorridos: eje -> carril cerrado (ida por un lado, vuelta por el otro) ----
function remuestrear(p, paso) {
  const o = [p[0].slice()]; let falta = paso;
  for (let i = 1; i < p.length; i++) {
    let [ax, az] = p[i - 1]; const [bx, bz] = p[i]; let d = Math.hypot(bx - ax, bz - az);
    while (d >= falta) { ax += (bx - ax) * falta / d; az += (bz - az) * falta / d; o.push([ax, az]); d -= falta; falta = paso; }
    falta -= d;
  }
  return o;
}
function carril(capa, eje, semi, holgura) {
  const p = remuestrear(eje, 0.5), n = p.length, nor = p.map((_, i) => {
    const a = p[Math.max(0, i - 3)], b = p[Math.min(n - 1, i + 3)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
  });
  // tramos en los que caben los dos sentidos
  const tramos = []; let ini = 0;
  for (let i = 0; i <= n; i++) {
    if (i < n && [-1, 0, 1].every(s => libre(capa, p[i][0] + nor[i][0] * semi * s, p[i][1] + nor[i][1] * semi * s, holgura))) continue;
    const a = ini + Math.ceil(semi * 2) + 1, b = i - 2 - Math.ceil(semi * 2); if (b - a > 36) tramos.push(cerrar(a, b)); ini = i + 1;
  }
  return tramos;
  function cerrar(a, b) {
    const c = [], giro = (k, s) => { for (let j = 1; j < 6; j++) { const t = j / 6 * Math.PI, u = nor[k], q = Math.cos(t) * semi * s, r = Math.sin(t) * semi * s; c.push([p[k][0] + u[0] * q - u[1] * r, p[k][1] + u[1] * q + u[0] * r]); } };
    for (let i = a; i <= b; i++) c.push([p[i][0] + nor[i][0] * semi, p[i][1] + nor[i][1] * semi]);
    giro(b, 1);
    for (let i = b; i >= a; i--) c.push([p[i][0] - nor[i][0] * semi, p[i][1] - nor[i][1] * semi]);
    giro(a, -1); c.push(c[0].slice());
    const r = remuestrear(c, 0.5); r.capa = capa; r.largo = r.length * 0.5; return r;
  }
}
const tira = (a, b, f, paso = 4) => { const o = []; for (let z = a; z <= b; z += paso) o.push([f(z), z]); return o; };
const recta = (...p) => Z.curva(p, 8);
// [capa, eje, semiancho, tipo, peso relativo de gente]
const EJES = () => [
  ['cubierta', tira(-166, -130, z => F.bordeOeste(z).x + 4), 0.8, 'andar', 0.9],
  ['cubierta', tira(-126, 100, z => F.bordeOeste(z).x + 3.2 + 1.8 * Math.min(1, Math.max(0, (z + 20) / 40))), 0.8, 'andar', 2],
  ['cubierta', tira(-150, -36, F.ejeSendero, 3), 0.62, 'andar', 1.4],
  ['cubierta', tira(38, 124, F.ejeSendero, 3), 0.62, 'andar', 1.2],
  ['rampa', tira(-118, -71, z => (F.bordeRampa(z).x + F.bordeInteriorRampa(z)) / 2), 0.9, 'andar', 0.9],
  ['suelo', recta([-86, -170], [-76, -120], [-64, -84], [-58, -50], [-49.6, -20], [-42.4, 8], [-30.8, 45], [-16.8, 85], [-12, 106], [-9.2, 124], [-6.5, 137]), 1.4, 'andar', 3.4],
  ['suelo', tira(-60, 120, z => Z.bordeMuelleOeste(z) + 4.4), 0.7, 'correr', 0.7],
  ['suelo', tira(-160, 196, z => Z.bordeMuelleEste(z) - 5), 0.78, 'bici', 1],
  ['suelo', tira(-160, 196, z => Z.bordeMuelleEste(z) - 12.8), 1.0, 'andar', 2],
  ['suelo', recta([-104, -172], [-70, -186], [-40, -193], [-10, -196], [4, -188]), 1.2, 'andar', 1.3],
  ['suelo', recta([-40, -186], [-30, -176], [-44, -150], [-58, -122], [-66, -96], [-60, -66]), 1.0, 'andar', 1.2],
  ...Z.SENDEROS.map(s => ['suelo', s.eje, Math.min(1.1, s.a * 0.36), 'andar', s.a > 2 ? 1 : 0.5]),
  ['suelo', recta(Z.aMundo(-22, -5.6), Z.aMundo(10, -5.6), Z.aMundo(60, -5.6), Z.aMundo(103, -5.6)), 1.1, 'andar', 1.8],
  ['suelo', recta(Z.aMundo(112, -20), Z.aMundo(113, 40), Z.aMundo(113, 118)), 1.0, 'andar', 0.8],
  ['suelo', recta(Z.aMundo(-34, -8), Z.aMundo(-34, 50), Z.aMundo(-30, 120)), 0.9, 'andar', 0.7],
];
export const carriles = () => EJES().flatMap(([capa, eje, semi, tipo, peso]) => carril(capa, eje, semi, semi < 0.8 ? 0.38 : 0.55).map(c => Object.assign(c, { tipo, peso })));

// ---- gente quieta ----
// Grupos medidos en la imagen aérea: [capa, x, z, personas, perro]
const MEDIDOS = [
  // plaza y explanada
  ['suelo', -35.8, -65.4, 2], ['suelo', -34.6, -60.6, 1], ['suelo', -38.6, -62.8, 3], ['suelo', -37.8, -71.6, 2], ['suelo', -48.6, -79.5, 2], ['suelo', -45.4, -49.3, 5],
  ['suelo', -58.8, -57.6, 3], ['suelo', -60.6, -47.3, 3], ['suelo', -53.8, -28.9, 2], ['suelo', -56.3, -28.4, 3], ['suelo', -62.4, -38.6, 1],
  // junto a la esquina del pabellón gris
  ['suelo', -57.9, -110.1, 2], ['suelo', -66.4, -134.6, 3], ['suelo', -70.5, -143, 2, 1], ['suelo', -62.3, -157, 2], ['suelo', -55.4, -162.9, 1, 1],
  // arranque de la cubierta y rampa pequeña
  ['cubierta', -19.1, -149.7, 2], ['cubierta', -23.5, -144.4, 3], ['cubierta', -27.9, -150.6, 3], ['rampa', -42, -97.5, 2],
  // paseo de la cubierta y explanada del pabellón
  ['cubierta', -33.7, -69.2, 3], ['cubierta', -38.1, -51.7, 3], ['cubierta', -12.4, -0.8, 3], ['cubierta', -17.7, -4.5, 1], ['cubierta', -31.1, -10.3, 4], ['cubierta', -26, 0, 3],
  ['cubierta', -33.5, -8.8, 3], ['cubierta', -37, -17.5, 2], ['cubierta', -31.2, -18.3, 3], ['cubierta', -37.8, -30.5, 3], ['cubierta', -34.4, -2.3, 3],
  // al pie del final de la ola y camino del Acuario
  ['suelo', -4.1, 106.3, 2], ['suelo', 0, 120.2, 1, 1], ['suelo', 9.7, 140.6, 4], ['suelo', 33.6, 185.7, 2], ['suelo', 41.1, 190.2, 1], ['suelo', 39.8, 205.6, 3],
];
// Focos de lo que la imagen no enseña o tapa: [capa, x, z, dispersión, personas]
const FOCOS = [
  ['suelo', -34, -178, 7, 7], ['suelo', -10, -200, 7, 4],
  ['suelo', -14, 104, 3.5, 5], ['suelo', -9, 122, 3.5, 7], ['suelo', -6, 138, 3, 4],
  // paseo este
  ['suelo', 24, -120, 7, 4], ['suelo', 46, -45, 7, 4], ['suelo', 67, 30, 7, 5], ['suelo', 92, 112, 7, 5], ['suelo', 122, 196, 7, 4], ['suelo', 143, 224, 5, 5],
  // jardines del Acuario
  ['suelo', 8, 150, 5, 6], ['suelo', 48, 186, 5, 5], ['suelo', 30, 230, 5, 7], ['suelo', 6, 290, 5, 4], ['suelo', -30, 231, 5, 3], ['suelo', 44, 260, 5, 6], ['suelo', 70, 305, 5, 4],
  // explanada sur: terraza de ladrillo, frente del Maremagnum y junto al club
  ['terraza', -84, 305, 7, 9], ['terraza', -68, 316, 7, 8], ['suelo', -20, 338, 7, 10], ['suelo', 22, 362, 7, 7], ['suelo', -108, 352, 7, 6], ['suelo', -132, 418, 6, 4], ['suelo', 46, 372, 5, 4],
];
// Público ante el vidrio y dentro del pórtico: grupos sueltos a lo largo de toda la fachada, holgados y repartidos
function anteVidrio(o, r, cuantos, cs) {
  const eje = remuestrear([...F.VIDRIO, ...MURO.slice(1, 3)], 1), nor = i => { const a = eje[Math.max(0, i - 2)], b = eje[Math.min(eje.length - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  for (let k = 0; k < 1600 && cuantos > 0; k++) {
    const i = Math.min(eje.length - 1, (k * 0.618034 + 0.06 * r()) % 1 * eje.length | 0), [nx, nz] = nor(i), d = 1.8 + 11 * r() ** 1.2, a = r(), n = Math.min(cuantos, a < 0.2 ? 1 : a < 0.68 ? 2 : a < 0.92 ? 3 : 4), rad = n === 1 ? 0.35 : n < 3 ? 0.55 : 0.42 + n * 0.12;
    const x = eje[i][0] + nx * d, z = eje[i][1] + nz * d;
    if (!libre('suelo', x, z, rad + 0.25) || cercaCarril(cs, 'suelo', x, z, rad + 0.6) || o.some(q => q.capa === 'suelo' && Math.hypot(q.x - x, q.z - z) < q.rad + rad + 2.2)) continue;
    o.push({ capa: 'suelo', x, z, y: F.SUELO, giro: r() * 6.283, n, rad, fachada: Math.atan2(-nx, -nz) }); cuantos -= n;
  }
}
// Distancia al carril más cercano de la misma capa
const cercaCarril = (cs, capa, x, z, m) => cs.some(c => { if (c.capa !== capa) return false; for (let i = 0; i < c.length; i += 2) if (Math.abs(c[i][0] - x) < m && Math.hypot(c[i][0] - x, c[i][1] - z) < m) return true; return false; });

// Devuelve [{capa, x, z, y, giro, tipo, n}] ; cada elemento es un corro
export function corros(cs, parte, delante) {
  const r = azar(4021), o = [], g = () => (r() + r() + r() - 1.5) / 0.75;
  // Los medidos van en su sitio, o en el punto libre más cercano (hasta 6 m) si hay un obstáculo
  for (const [capa, mx, mz, n, perro] of MEDIDOS) {
    if (r() > 0.2 + parte * 1.8) continue;
    const rad = n === 1 ? 0.35 : n < 3 ? 0.5 : 0.42 + n * 0.12;
    for (let k = 0; k < 240; k++) {
      const d = k / 40, x = mx + Math.cos(k * 2.4) * d, z = mz + Math.sin(k * 2.4) * d;
      if (!libre(capa, x, z, rad + 0.2) || cercaCarril(cs, capa, x, z, rad + 0.4) || o.some(q => q.capa === capa && Math.hypot(q.x - x, q.z - z) < q.rad + rad + 0.5)) continue;
      o.push({ capa, x, z, y: CAPAS[capa].y(x, z), giro: r() * 6.283, n, rad, perro: !!perro }); break;
    }
  }
  anteVidrio(o, r, delante, cs);
  for (const [capa, fx, fz, disp, total] of FOCOS) {
    let quedan = Math.max(1, Math.round(total * parte));
    for (let k = 0; k < 90 && quedan > 0; k++) {
      const a = r(), n = Math.min(quedan, a < 0.2 ? 1 : a < 0.62 ? 2 : a < 0.82 ? 3 : a < 0.94 ? 4 : 5), rad = n === 1 ? 0.35 : n < 3 ? 0.65 : 0.5 + n * 0.14;
      const x = fx + g() * disp, z = fz + g() * disp;
      if (!libre(capa, x, z, rad + 0.35) || cercaCarril(cs, capa, x, z, rad + 0.75) || o.some(q => q.capa === capa && Math.hypot(q.x - x, q.z - z) < q.rad + rad + 0.7)) continue;
      o.push({ capa, x, z, y: CAPAS[capa].y(x, z), giro: r() * 6.283, n, rad }); quedan -= n;
    }
  }
  return o;
}
// Sentados en el canto del muelle: recorre el contorno por el lado oeste
export function sentados(cuantos) {
  // Cada tramo se busca por la esquina en la que empieza, así vale aunque cambie el contorno
  const C = Z.CONTORNO, desde = (x, z) => C.findIndex(c => Math.hypot(c[0] - x, c[1] - z) < 0.6), r = azar(77), o = [];
  const tramos = [[-70.2, -64.4, 0.75], [-78, 265.1, 0.12], [-86.83, -74.4, 0.05], [-46.1, 209.4, 0.08]].map(([x, z, p]) => [desde(x, z), p]).filter(t => t[0] >= 0).map(([i, p]) => [C[i], C[(i + 1) % C.length], p]);
  if (!tramos.length) return o;
  let n = 0;
  if (cuantos > 8) {                                           // trío del primer plano de la imagen desde el muelle sur
    const [a, b] = tramos[0], l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, s = l - 7.4;
    o.push({ x: a[0] + dx * s, z: a[1] + dz * s, dx, dz, giro: Math.atan2(-dz, dx), n: 3 }); n = 3;
  }
  for (let k = 0; k < 400 && n < cuantos; k++) {
    let q = r(), t = tramos[0]; for (const c of tramos) { if (q < c[2]) { t = c; break; } q -= c[2]; }
    const [a, b] = t, l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    const s = 3 + r() * (l - 6), x = a[0] + dx * s, z = a[1] + dz * s, m = Math.min(cuantos - n, 1 + (0.4 + r() * 2.9 | 0));
    let nx = dz, nz = -dx; if (Z.suelo(x + nx * 1.5, z + nz * 1.5) !== null) { nx = -nx; nz = -nz; }              // normal hacia el agua
    if (Math.hypot(x + 54.9, z + 12) < 7.5 || (o[0]?.n === 3 && Math.hypot(x - o[0].x, z - o[0].z) < 24) || anteCamara(x, z)) continue;                                              // hueco de las gradas
    if (!libre('suelo', x - nx * 1.6, z - nz * 1.6, 0.8) || o.some(p => Math.hypot(p.x - x, p.z - z) < 3.4)) continue;
    o.push({ x, z, dx, dz, giro: Math.atan2(nx, nz), n: m }); n += m;
  }
  return o;
}
