// Plan de plantación: qué ejemplar va en cada sitio. Solo números (sin three.js).
// Las zonas salen de forma.js (cubierta) y muelle_zonas.js (suelo del muelle y alcorques).
import { azar } from '../nucleo/util.js';
import * as F from '../edificio/forma.js';
import { suelo, campoJardin, ALCORQUES, CONTORNO, ESQUINA, firmada, distancia, vidrioX } from './muelle_zonas.js';
import { JARDIN_NORTE, CANTO_NORTE, CLAROS, RAMPA, MATAS_RAMPA, PLAZA, PALMERAS, PASEO_FUERA, PASEO_DENTRO, ESQUINA_MENOR, JARDIN_SUR, PALMERAS_MAREMAGNUM, PUNTA, ESTE_PABELLON, FINAL_OLA, cotaVisual } from './vegetacion_medidas.js';

const limita = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function ruido(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
const manchas = (x, z, m, d = 0) => 0.68 * ruido(x / m + d, z / m - d) + 0.32 * ruido(x / m * 2.1 - d, z / m * 2.1 + d);

// Ejes de las pérgolas del jardín (vecinos_menores.js) con su semiancho: debajo no crecen árboles
const PERGOLAS = [[[[77, 160.5], [63, 169], [50, 175.5]], 5.3], [[[41, 222], [30, 231], [19, 238.5]], 3.8], [[[17, 239.5], [6, 246], [-5, 251]], 3.5], [[[18, 281], [4, 287], [-12, 295]], 3.5], [[[-24, 262], [-33, 268]], 2.8]];
const bajoPergola = (x, z, m) => PERGOLAS.some(([eje, a]) => distancia(eje, x, z, false) < a + m);

export const ALTO = { palmera: 9, washingtonia: 13.5, pino: 8.5, olivo: 4.8, olivo2: 4.6, encina: 5.4, frondoso: 8.3, jacaranda: 7.1, tipuana: 6.5, alineacion: 5.3, naranjo: 3.2, madrono: 4.4, laurel: 6.6, albizia: 6, plaza: 7.2, esbelto: 5.3, ficus: 11.6 };

// Semiancho de la copa a escala 1
const COPA = { olivo: 2.45, olivo2: 2.55, encina: 2.45, madrono: 2.1, frondoso: 4.4, plaza: 3.2, esbelto: 1.6, ficus: 7.6, jacaranda: 2.9, tipuana: 2.9, alineacion: 2.2, pino: 3.9, palmera: 3.2, laurel: 1.9, albizia: 2.9 };

export function plantar({ densidad = 1, arboles = 1, jardineras = null, franjaBorde = null } = {}) {
  const r = azar(4021), lista = [], troncos = new Map(), alcorques = [], bancales = [];
  const clave = (x, z) => Math.floor(x / 8) * 4096 + Math.floor(z / 8);
  const cerca = (x, z, d) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of troncos.get(clave(x + i * 8, z + j * 8)) || []) if (Math.hypot(p[0] - x, p[1] - z) < Math.max(d, 0)) return true;
    return false;
  };
  const pon = (e, x, y, z, s = 1, sy = s) => lista.push({ e, x, y, z, s, sy, giro: r() * 6.283, tono: r(), luz: 0.86 + 0.28 * r() });
  const arbol = (e, x, y, z, s, fijo, sx = s) => {
    if (!fijo && r() > arboles) return;
    pon(e, x, y, z, sx * (0.94 + 0.12 * r()), s); const k = clave(x, z); if (!troncos.has(k)) troncos.set(k, []); troncos.get(k).push([x, z]);
  };

  // --- Cubierta ajardinada -------------------------------------------------
  const plantado = (x, z) => F.zona(x, z) === 'plantado';
  const holgura = (x, z, d) => plantado(x + d, z) && plantado(x - d, z) && plantado(x, z + d) && plantado(x, z - d);
  const pab = F.PABELLON.base, distPab = (x, z) => -firmada(pab, x, z);
  // Altura disponible bajo las visuales de las imágenes: junto al pabellón y en el canto solo cabe vegetación baja
  const techo = (x, z, suelto = false) => {
    const e = F.bordeEste(z).x - x, p = distPab(x, z);
    return Math.min(cotaVisual(x, z, 1e9, suelto) - F.alturaCubierta(x, z), p < 2 ? 1 : 12, 2.6 + e * 0.9);
  };
  // Árbol medido: se arrima al terreno plantado más próximo y se recorta a la altura que dejan las visuales
  const medido = (e, x, z, alto, ancho = 0, libre = false) => {
    let mejor = null;
    for (let k = 0; k < 220 && !mejor; k++) { const d = k * 0.03, a = k * 2.4, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (libre ? F.alturaCubierta(X, Z) !== null : holgura(X, Z, 0.9) && distPab(X, Z) > 2.2) mejor = [X, Z]; }
    if (!mejor) return;
    const h = e === 'laurel' || e === 'plaza' ? alto : Math.min(alto, techo(...mejor, true)); if (h < 2) return;
    const s = h / ALTO[e], sx = ancho ? limita(1.12 * ancho / COPA[e], s * 0.5, s * 1.6) : s;
    arbol(e, mejor[0], F.alturaCubierta(...mejor) - 0.05, mejor[1], s, true, sx);
  };
  // Árbol de pie exacto: alto y semiancho de copa en metros
  const exacto = (e, x, y, z, alto, ancho) => arbol(e, x, y, z, alto / ALTO[e], true, ancho ? ancho / COPA[e] : alto / ALTO[e]);
  for (const [x, z, h, w] of JARDIN_NORTE.encina) medido(r() < 0.3 ? 'olivo2' : 'encina', x, z, h, w);
  for (const [x, z, h, w] of JARDIN_NORTE.olivo) medido(r() < 0.3 ? 'olivo2' : 'olivo', x, z, h, w);
  for (const [x, z, h, w] of JARDIN_NORTE.frutal) { const rampa = z < -120; medido(rampa ? 'naranjo' : 'madrono', x, z, rampa ? Math.min(h, 4.6) : h, rampa ? 0 : w, rampa && x < -10); }
  for (const [e, x, z, h, w = 0] of [...PUNTA, ...ESTE_PABELLON]) medido(e, x, z, h, w, x < -20);
  for (const [x, z, h, w] of RAMPA) exacto('esbelto', x, (F.alturaCubierta(x, z) ?? F.alturaRampaInferior(x, z) ?? 2) - 0.05, z, h, w);
  // Olivar junto al canto: la zona es de paso en forma.js, pero en la imagen las copas llegan al borde
  const olivar = (x, z) => z > -122 && z < -88 && x > F.bordeOeste(z).x + 1.6 && !F.enOculo(x, z, 1.4) && F.alturaCubierta(x, z) !== null && !plantado(x, z) && x < F.bordeOeste(z).x + 20 && (z > -114 || x > F.bordeOeste(z).x + 6 + (-114 - z));
  CANTO_NORTE.forEach(([x, z, h, w], i) => { if (!cerca(x, z, 2) && !F.enOculo(x, z, 1)) exacto(i % 3 ? 'olivo' : 'encina', x, F.alturaCubierta(x, z) - 0.05, z, h, w); });
  // Dos filas de olivos apretados al pie de la cara noroeste del pabellón: detrás plateados y bajos, delante grandes
  for (const [sep, paso, h0, w0] of [[3.1, 3.6, 5.2, 2.4], [7.4, 5.2, 7.2, 3.7]]) for (let a = 1.5; a < 48; a += paso * (0.9 + 0.2 * r())) {
    const [[ax, az], , , [bx, bz]] = pab, l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, d = sep + (r() - 0.5) * 1.2, x = ax + ux * a - uz * d, z = az + uz * a + ux * d;
    if (F.dentroPoligono(pab, x, z) || F.enOculo(x, z, 1.6) || !plantado(x, z) || cerca(x, z, sep > 5 ? 3 : 2)) continue;
    const alto = Math.min(cotaVisual(x, z) - F.alturaCubierta(x, z), h0 * (0.85 + 0.3 * r())); if (alto < 2) continue;
    exacto(sep < 5 || r() < 0.4 ? 'olivo' : 'encina', x, F.alturaCubierta(x, z) - 0.05, z, alto, w0 * (0.9 + 0.25 * r()));
    if (sep < 5) lista[lista.length - 1].luz *= 1.25;
  }
  // Copas menores entre las medidas, sin tapar patios, senderos ni claros. Desde la aérea se mira hacia (0.62, 0.78): delante de cada patio no crece nada alto
  const despejado = (x, z) => !F.OCULOS.some(o => { const dx = o.x - x, dz = o.z - z, t = dx * 0.62 + dz * 0.78, l = Math.abs(dx * 0.78 - dz * 0.62); return t > -6 && t < 13 && l < o.rx + 1; }) && Math.hypot((x + 9) / 1.7, z + 47) > 8 && !CLAROS.some(([a, b, q]) => Math.hypot(x - a, z - b) < q);
  for (let k = 0; k < 900; k++) {
    const x = -34 + 76 * r(), z = -146 + 112 * r(); if (!holgura(x, z, 1.6) || distPab(x, z) < 3 || F.enOculo(x, z, 3) || cerca(x, z, 4.3) || !despejado(x, z) || manchas(x, z, 15) < 0.45) continue;
    const h = Math.min(techo(x, z), 4.4 + 2.8 * r()), e = ['encina', 'olivo', 'olivo', 'olivo2'][Math.floor(manchas(x, z, 13, 31) * 3.99)]; if (h > 2.2) arbol(e, x, F.alturaCubierta(x, z) - 0.05, z, h / ALTO[e], false, h / ALTO[e] * 1.22);
  }
  // Al sur del pabellón: hileras oscuras paralelas, con franjas claras de tapizante entre ellas
  const HILERA = [0.849, -0.528], fase = (x, z) => ((z + 0.622 * x - 27) / 14.4 % 1 + 1) % 1;
  const enHilera = (x, z) => z + 0.622 * x > 20 && z > 5 && z < 128;
  for (let k = 0; k < 11; k++) for (let a = -70; a < 90; a += 3.5 + 0.9 * r()) {
    const s0 = 27 + 14.4 * k, x = a * HILERA[0] + (r() - 0.5) * 1.2, z = s0 + a * HILERA[1] + (r() - 0.5) * 1.5;
    if (z < 5 || z > 126 || x > F.bordeEste(z).x - 3 || !holgura(x, z, 1.2) || cerca(x, z, 2.8) || r() < 0.04) continue;
    const m = manchas(x, z, 30, 31), alto = Math.min(techo(x, z), cotaVisual(x, z, 0.108) - F.alturaCubierta(x, z), 1.5 + (F.alturaCubierta(x, z) - 1.8) * 1.7, 4.8 + 2.6 * r()); if (alto < 1.4) continue;
    // Donde no cabe un árbol, la hilera sigue en mata redonda y oscura
    if (alto < 3) { const s = alto / 1.15; pon('lentisco', x, F.alturaCubierta(x, z) - 0.05, z, s * (1.05 + 0.3 * r()), s); lista[lista.length - 1].luz *= 0.6; continue; }
    const e = m < 0.55 ? 'encina' : m < 0.7 ? 'olivo2' : 'madrono';
    arbol(e, x, F.alturaCubierta(x, z) - 0.05, z, alto / ALTO[e], true, alto / ALTO[e] * (1.1 + 0.25 * r()));
    lista[lista.length - 1].luz *= 0.72;
  }

  // Arbustos y flores: dominan los bordes; dentro, sotobosque
  const mezclaArbustos = (x, z, borde) => {
    const m = manchas(x, z, 9, 53), q = r(), flor = manchas(x, z, 7, 77);
    if (borde && q < 0.5 && (flor < 0.3 || flor > 0.68)) return flor < 0.3 ? 'retama' : 'jara';
    if (q < 0.24) return ['lentisco', 'romero', 'santolina', 'lavanda', 'graminea', 'adelfa'][Math.floor(r() * 6)];
    if (borde) return m < 0.3 ? 'lavanda' : m < 0.42 ? 'santolina' : m < 0.54 ? 'graminea' : m < 0.68 ? 'romero' : 'adelfa';
    return m < 0.36 ? 'romero' : m < 0.6 ? 'lentisco' : m < 0.72 ? 'santolina' : 'adelfa';
  };
  // Vegetación en primer término sobre el canto: lavanda, gramíneas claras, romero, lentisco
  const mezclaCanto = (x, z) => { const m = manchas(x, z, 6.5, 19), q = r(); return q < 0.2 ? 'lentisco' : m < 0.3 ? 'graminea' : m < 0.45 ? 'lavanda' : m < 0.58 ? 'romero' : m < 0.7 ? 'lentisco' : 'santolina'; };
  const ESC = { lentisco: [0.8, 0.7], romero: [0.8, 0.6], santolina: [0.85, 0.5], lavanda: [0.85, 0.45], graminea: [0.8, 0.6], adelfa: [0.75, 0.55], tapizante: [0.8, 0.6], retama: [0.7, 0.55], jara: [0.7, 0.5] };
  const arbusto = (e, x, y, z, max = 9) => { const [a, b] = ESC[e], s = a + b * r(), alto = { adelfa: 1.7, lentisco: 1.15, graminea: 1, retama: 1.6, jara: 1.5 }[e] || 0.7; const sy = Math.min(s * (0.85 + 0.3 * r()), max / alto); pon(e, x, y - 0.03, z, e === 'tapizante' ? s : Math.min(s, sy * 1.5), sy); };
  const pa = 1.62;
  for (let z = -171; z < 133; z += pa) for (let gx = -45; gx < 95; gx += pa) {
    const x = gx + (r() - 0.5) * pa, zz = z + (r() - 0.5) * pa; if (!holgura(x, zz, 0.8)) continue;
    const borde = !holgura(x, zz, 3.2), m = manchas(x, zz, 12, 90), y = F.alturaCubierta(x, zz);
    // Entre hileras queda casi todo a ras; en el resto, masas de arbustos con claros
    const f = fase(x, zz), franja = enHilera(x, zz) && f > 0.2 && f < 0.8 && distPab(x, zz) > 9 && x - F.bordeOeste(zz).x > 16;
    const dens = (franja ? 0.13 : borde ? 0.72 : 0.12 + 0.85 * m) * densidad;
    if (r() < dens) { const max = Math.max(0.5, techo(x, zz)); arbusto(franja ? (r() < 0.4 ? 'santolina' : 'graminea') : max < 1.5 && r() < 0.8 ? mezclaCanto(x, zz) : mezclaArbustos(x, zz, borde), x, y, zz, franja ? 0.55 : max); if (franja) lista[lista.length - 1].luz *= 1.4; }
    if (r() < (franja ? 0.42 : 0.46) * densidad && holgura(x, zz, 1.35)) { arbusto('tapizante', x, y + 0.02, zz); if (franja) lista[lista.length - 1].luz *= 1.55; }
  }

  for (let z = -121; z < -88; z += 1.5) for (let gx = -36; gx < -4; gx += 1.5) {
    const x = gx + (r() - 0.5) * 1.4, Z = z + (r() - 0.5) * 1.4; if (!olivar(x, Z)) continue; const y = F.alturaCubierta(x, Z), d = x - F.bordeOeste(Z).x;
    if (r() < 0.62 * densidad) { const m = manchas(x, Z, 6, 23); arbusto(m < 0.28 ? 'retama' : m < 0.45 ? 'romero' : m < 0.62 ? 'lentisco' : m < 0.75 ? 'jara' : 'santolina', x, y, Z, d < 3 ? 0.9 : 1.7); }
    if (r() < 0.5 * densidad) arbusto('tapizante', x, y + 0.02, Z);
    if (d > 3 && r() < 0.04 * arboles && !cerca(x, Z, 3.3)) exacto('olivo', x, y - 0.05, Z, 3.6 + 1.6 * r(), 2 + 0.7 * r());
  }

  // Tira continua tras el bisel de la ola: 1-1,3 m de alto y alguna mata rastrera que cuelga sobre el canto
  for (let z = 27; z < 127; z += 0.62 / Math.max(0.4, densidad)) {
    const w = F.bordeOla(z), q = F.bordeOla(z + 0.5), nx = 1 / Math.hypot(1, (q.x - F.bordeOla(z - 0.5).x)), nz = -(q.x - F.bordeOla(z - 0.5).x) * nx, entra = limita((z - 27) / 7) * limita((127 - z) / 9);
    for (const [d, h] of [[2.5, 0.8], [3, 1.25], [3.5, 1.2]]) {
      const D = d + (r() - 0.5) * 0.5; let x = w.x + nx * D, Z = z + nz * D;
      if (franjaBorde) { const a = franjaBorde.x0(z), b = franjaBorde.x1(z); if (b - a < 0.3) continue; x = a + (b - a) * limita((D - 1.7) / 1.9); Z = z; }
      const y = F.alturaCubierta(x, Z); if (y === null || r() > 0.86 * entra) continue;
      arbusto(d < 2.6 && r() < 0.4 ? 'romero' : mezclaCanto(x, Z), x, y, Z, Math.min(h * (0.75 + 0.5 * r()), Math.max(0.7, techo(x, Z))));
    }
    if (r() < 0.025 * entra) { const D = 1.1 + 0.3 * r(); pon('colgante', w.x + nx * D, w.y + 0.42, z + nz * D, 0.75 + 0.4 * r(), 0.8 + 0.4 * r()); lista[lista.length - 1].giro = Math.atan2(nz, -nx) + (r() - 0.5) * 0.5; }
  }

  // --- Paseo este: una hilera, como en la aérea, y otra más baja al pie del muro en el arranque norte
  // La hilera de la aérea es continua: entre alcorque y alcorque va otro árbol algo menor
  const deFila = (x, z, h, w) => { const e = r() < 0.72 ? 'olivo' : 'encina'; exacto(e, x, 2, z, h, w); };
  for (const a of ALCORQUES) if (a.tipo === 'paseo' && a.lado !== 'agua') {
    deFila(a.x, a.z, 6.8 + 1.4 * r(), 2.9 + 0.8 * r());
    const x = a.x + 0.9, z = a.z + 4 + (r() - 0.5); if (suelo(x, z) === 'paseo' && r() < 0.9) { deFila(x, z, 5.4 + 1.2 * r(), 2.2 + 0.6 * r()); alcorques.push([x, z]); }
  }
  for (const [x, z, h, w] of PASEO_FUERA) if (suelo(x, z) !== null) { deFila(x, z, h, w); alcorques.push([x, z]); }
  for (const [x, z, h, w] of PASEO_DENTRO) if (['paseo', 'plaza'].includes(suelo(x, z))) { exacto(r() < 0.6 ? 'encina' : 'madrono', x, 2, z, h, w); alcorques.push([x, z]); }
  // Plaza norte: sitios medidos en la aérea
  for (const [x, z, h, w] of PLAZA) if (['plaza', 'calle'].includes(suelo(x, z))) { exacto('plaza', x, 2, z, h, w); alcorques.push([x, z]); }
  for (const [x, z, h] of PALMERAS) if (suelo(x, z) === 'plaza') { exacto('palmera', x, 2, z, h - 1, 3.1 + 0.08 * h); alcorques.push([x, z]); }
  // Palmeras ante la fachada del Maremagnum
  for (const [x, z, h, w] of PALMERAS_MAREMAGNUM) {
    let mejor = null; for (let k = 0; k < 160 && !mejor; k++) { const d = k * 0.08, a = k * 2.4, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (['plaza', 'terracota'].includes(suelo(X, Z)) && ['plaza', 'terracota'].includes(suelo(X + 1, Z + 0.6))) mejor = [X, Z]; }
    if (mejor) { exacto('palmera', mejor[0], 2, mejor[1], h, w); alcorques.push(mejor); }
  }

  // --- Parterres del suelo: talud de la rampa, macizo sur y jardines del Acuario
  const libreSuelo = (x, z) => suelo(x, z) === 'jardin' ? campoJardin(x, z) : -1;
  for (const [e, x, z, h, w] of [...JARDIN_SUR, ['tipuana', -1, 146, 6.5, 3.4], ['jacaranda', -9, 306, 7, 3.6], ['jacaranda', -40, 250, 6.6, 3.4]]) {
    let mejor = null;                                          // el punto plantable más próximo al medido
    for (let k = 0; k < 160 && !mejor; k++) { const d = k * 0.14, a = k * 2.4, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (libreSuelo(X, Z) > 1.3 && !bajoPergola(X, Z, 2.6)) mejor = [X, Z]; }
    if (mejor && !cerca(...mejor, 1.8)) exacto(e, mejor[0], 2, mejor[1], h, w);
  }
  for (let z = 138; z < 400; z += 5) for (let gx = -130; gx < 135; gx += 5) {
    const x = gx + (r() - 0.5) * 4.4, zz = z + (r() - 0.5) * 4.4, c = libreSuelo(x, zz); if (c < 1.8 || bajoPergola(x, zz, 2.2)) continue;
    if (r() > (manchas(x, zz, 21, 5) - 0.3) * 2.4 || cerca(x, zz, 5.2)) continue;
    const m = manchas(x, zz, 26, 44), e = m < 0.36 ? 'encina' : m < 0.5 ? 'tipuana' : m < 0.6 ? 'olivo' : m < 0.7 && zz > 250 ? 'pino' : 'olivo2';
    arbol(e, x, 2, zz, 0.95 + 0.35 * r());
  }
  for (const [e, x, z, h] of FINAL_OLA) arbol(e, x, 2, z, h / ALTO[e], true);
  for (const [x0, x1, z0, z1, p] of [[-20, 30, 88, 137, 1.4], [-130, 135, 137, 400, 1.85]])
    for (let z = z0; z < z1; z += p) for (let gx = x0; gx < x1; gx += p) {
      const x = gx + (r() - 0.5) * p, zz = z + (r() - 0.5) * p; if (x < x0) continue; const c = libreSuelo(x, zz); if (c < (zz < -60 ? 0.3 : 0.5)) continue;
      const borde = c < 2.4, m = manchas(x, zz, 11, 71), talud = zz < -60;
      if (r() < (talud ? 0.8 : borde ? 0.6 : 0.16 + 0.75 * m) * densidad) {
        let e = mezclaArbustos(x, zz, borde); if (talud && r() < 0.4) e = m < 0.5 ? 'santolina' : 'lentisco';
        arbusto(e, x, 2, zz, talud ? 1.6 : 9);
      }
      if (r() < 0.4 * densidad) arbusto('tapizante', x, 2.02, zz);
    }
  // --- Franja densa al pie del muro de la rampa: retama, lentisco, gramíneas y matas grises, más altas en los extremos
  for (let z = -170; z < -72; z += 0.95) for (let d = -0.2; d < 7.6; d += 0.9) {
    const Z = z + (r() - 0.5) * 0.8, x = F.bordeRampa(Z).x - d + (r() - 0.5) * 0.8, c = campoJardin(x, Z); if (c < (Z > -100 ? -0.7 : 0) || r() > 0.92 * Math.max(0.4, densidad) || !['jardin', 'plaza'].includes(suelo(x, Z))) continue;
    const m = manchas(x, Z, 7, 37), sur = limita((Z + 100) / 12), norte = limita((-122 - Z) / 12), centro = 1 - Math.max(sur, norte);
    const e = sur > 0.5 ? (Z > -80 ? (r() < 0.6 ? 'lentisco' : 'retama') : m < 0.3 ? 'lavanda' : m < 0.55 ? 'romero' : m < 0.72 ? 'adelfa' : 'graminea')
      : m < 0.36 ? 'retama' : m < 0.47 ? 'graminea' : m < 0.58 ? 'lentisco' : m < 0.7 ? 'adelfa' : r() < 0.5 ? 'jara' : 'santolina';
    const muro = F.bordeRampa(Z).y - 2, max = Math.min(0.9 + 1.1 * Math.max(c, 0), centro > 0.5 ? 2.2 : 2.7, 1.2 + 0.7 * muro);
    arbusto(e, x, 2, Z, max); const p = lista[lista.length - 1]; p.s = Math.max(p.s, 1.1); p.luz *= 1.25; if (c > 1.2 && max > 1.6) { p.s *= 1.25; p.sy *= 1.2; }
    if (r() < 0.35) arbusto('tapizante', x, 2.02, Z);
  }

  for (const [e, x, z, h] of MATAS_RAMPA) if (suelo(x, z) !== 'edificio') { const s = h / ({ retama: 1.6, lentisco: 1.15, adelfa: 1.7, romero: 0.8, lavanda: 0.72, santolina: 0.6, graminea: 1 }[e]); pon(e, x, 1.97, z, Math.min(s, 1.9), s); lista[lista.length - 1].luz *= 1.25; }

  // --- Esquina noroeste: palmeras, ficus y jacarandá en sus pies medidos, con sotobosque en los parterres
  const enParterre = (x, z) => Math.max(...ESQUINA.parterres.map(p => firmada(p, x, z)));
  const pie = (e, x, z, h, w) => { const s = suelo(x, z); if (s === null || s === 'edificio' || s === 'calle') return; exacto(e, x, 2, z, h, w); if (s !== 'jardin') alcorques.push([x, z]); };
  for (const [x, z, h] of ESQUINA.palmeras) pie('palmera', x, z, h, 2.9 + 0.07 * h);
  for (const [x, z, h] of ESQUINA.ficus) h > 9 ? pie('ficus', x, z, h, h * (x < -110 ? 0.62 : 0.53)) : pie('tipuana', x, z, h, h * 0.5);
  for (const [x, z, h] of ESQUINA.jacaranda) pie('jacaranda', x, z, h, 5);
  ESQUINA.otros.forEach(([x, z, h], i) => pie(i < 3 ? 'encina' : 'alineacion', x, z, h, h * 0.5));
  for (const [e, x, z, h, w] of ESQUINA_MENOR) if (enParterre(x, z) > 0.6 && !cerca(x, z, 1.6)) pie(e, x, z, h, w);
  for (let z = -161; z < -85; z += 1.15) for (let gx = -120; gx < -72; gx += 1.15) {
    const x = gx + (r() - 0.5), Z = z + (r() - 0.5), c = enParterre(x, Z); if (c < 0.45) continue;
    const m = manchas(x, Z, 8, 61);
    if (r() < 0.78 * densidad) arbusto(m < 0.3 ? 'romero' : m < 0.52 ? 'lentisco' : m < 0.68 ? 'adelfa' : r() < 0.5 ? 'graminea' : 'retama', x, 2.05, Z, Math.min(2.2, 0.45 + 0.7 * c));
    if (r() < 0.4 * densidad) arbusto('tapizante', x, 2.06, Z);
  }

  // --- Jardineras a cota de suelo ante el muro sur: arbolitos de varios troncos sobre lavanda y gramíneas
  const suyas = jardineras?.length ? jardineras.map(j => ({ p: j.contorno || j.poligono || j, y: j.y ?? 2.1 })) : null;
  const propia = () => { const a = [], b = []; for (let z = 61; z <= 88; z += 3) { const v = vidrioX(z), k = Math.sin((z - 61) / 27 * Math.PI) ** 0.45; a.push([v - 0.9, z]); b.push([v - 0.9 - 4.6 * k, z]); } return { p: [...a, ...b.reverse()], y: 2.12 }; };
  for (const { p, y } of suyas || [propia()]) {
    if (!suyas) bancales.push({ p, y });
    const xs = p.map(q => q[0]), zs = p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), hueco = (x, z) => firmada(p, x, z), pies = suyas ? [] : [68, 75.5, 83.4].map(z => [vidrioX(z) - 3, z]);
    for (const [x, z] of pies) arbol('madrono', x, y, z, 1.06, true);
    const libre = (x, z) => { const c = F.alturaCubierta(x, z); return c === null ? 9 : c - F.GROSOR - y; };
    // Tres arbolitos repartidos por el eje de la jardinera; en la del fondo, bajo la parte baja del vuelo, solo matas
    for (const k of suyas && z0 < 85 ? [0.2, 0.5, 0.86] : []) {
      const z = z0 + (z1 - z0) * k; let x = x0, c = -1; for (let X = x0; X < x1; X += 0.2) if (hueco(X, z) > c) { c = hueco(X, z); x = X; }
      const alto = Math.min(5.2, libre(x, z) - 0.2); if (c > 0.3 && alto > 2) { pies.push([x, z]); arbol('madrono', x, y, z, alto / ALTO.madrono, true, 1.08 * alto / ALTO.madrono); }
    }
    for (let x = x0; x < x1; x += 0.72) for (let z = z0; z < z1; z += 0.72) {
      const X = x + (r() - 0.5) * 0.7, Z = z + (r() - 0.5) * 0.7, c = hueco(X, Z); if (c < 0.42 || r() > 0.8 * densidad) continue;
      if (c < 0.75) arbusto(r() < 0.5 ? 'santolina' : 'romero', X, y, Z, 0.32); else arbusto(mezclaCanto(X, Z), X, y, Z, Math.min(1.25, 0.4 + c * 0.7));
    }
  }
  // --- Flor y gramíneas entre los olivos y al pie de la rampa. Va con su propio azar y al final: no mueve ningún pie ya plantado
  const f = azar(7717), TALLA = { adelfa: 1.7, lentisco: 1.15, graminea: 0.95, retama: 1.6, jara: 1.5, lavanda: 0.72, romero: 0.8, santolina: 0.6 };
  const enRampa = (x, z) => z < -72 && z > -172 && x < -33 && x > -56;
  for (const p of lista) {
    const rampa = enRampa(p.x, p.z) && p.y < 2.2; if (!['romero', 'lentisco', 'santolina', 'adelfa'].includes(p.e) || p.z > 0 || !(rampa || p.y > 2.3)) continue;
    const m = manchas(p.x, p.z, 5.5, 111), q = f(), e = m < 0.34 ? 'jara' : m > 0.62 ? 'lavanda' : m > 0.46 && m < 0.55 ? 'graminea' : null; if (!e || q > (rampa ? 0.6 : 0.72)) continue;
    const alto = Math.min(p.sy * TALLA[p.e], { jara: 1.7, lavanda: 0.95, graminea: 1.35 }[e]); p.sy = alto / TALLA[e]; p.s = Math.min(Math.max(p.s, 0.7), p.sy * 1.5); p.e = e; p.luz = Math.max(p.luz, 0.95);
  }
  if (densidad >= 1) {
    // Borde de los parterres: matas bajas que rebosan a trechos sobre el bordillo y le quitan la línea recta
    const rebosa = (x, y, z) => {
      const m = manchas(x, z, 3.4, 131), q = f(); if (m < 0.4 || q > (m - 0.3) * 1.9) return;
      const e = q < 0.16 ? 'tapizante' : m < 0.52 ? 'santolina' : m < 0.62 ? 'graminea' : m < 0.7 ? 'lavanda' : 'romero', s = 0.4 + 0.38 * f();
      pon(e, x, y - 0.03, z, s, e === 'tapizante' ? 0.9 : s * (0.8 + 0.3 * f()));
    };
    for (let z = -171; z < 133; z += 0.8) for (let x = -45; x < 95; x += 0.8) {
      const X = x + (f() - 0.5) * 0.7, Z = z + (f() - 0.5) * 0.7;
      if (plantado(X, Z) && !holgura(X, Z, 0.75) && !F.enOculo(X, Z, 0.8) && distPab(X, Z) > 0.8) rebosa(X, F.alturaCubierta(X, Z), Z);
      else { const c = suelo(X, Z) === 'jardin' ? campoJardin(X, Z) : -1; if (c > 0.08 && c < 0.55) rebosa(X, 2, Z); }
    }
    // Corros de lavanda, gramínea y jara en los claros del olivar, nunca pegados a un patio
    for (let k = 0; k < 2600; k++) {
      const x = -36 + 78 * f(), z = -150 + 122 * f(), m = manchas(x, z, 4.6, 151); if (m < 0.56 || !holgura(x, z, 0.9) || F.enOculo(x, z, 1.5) || distPab(x, z) < 2) continue;
      const g = manchas(x, z, 9, 171), e = g < 0.4 ? 'lavanda' : g < 0.56 ? 'graminea' : 'jara', alto = Math.min(e === 'jara' ? 1.15 : 0.85, techo(x, z)) * (0.75 + 0.35 * f()); if (alto < 0.3) continue;
      pon(e, x, F.alturaCubierta(x, z) - 0.03, z, alto / TALLA[e] * 1.15, alto / TALLA[e]); lista[lista.length - 1].luz *= 1.1;
    }
  }
  // Junto al agua: lo que merece reflejarse
  for (const p of lista) if (ALTO[p.e]) p.orilla = firmada(CONTORNO, p.x, p.z) < 22;
  return { lista, alcorques, bancales };
}
