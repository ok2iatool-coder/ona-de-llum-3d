// Zonas del suelo del muelle (matemática pura, sin three.js ni descargas).
// La usan muelle, vegetacion y personas: `suelo(x, z)` dice qué hay en cada punto a y = 2.
//   'plaza'     piedra clara (plaza norte, explanada oeste, senderos del jardín, bordes de muelle)
//   'paseo'     paseo arbolado del este    'terracota'  explanada del Maremagnum
//   'jardin'    parterre plantable         'edificio'   cubierta, interior o huella de un vecino
//   'calle'     calzada de la esquina noroeste
//   null        agua o zona ocupada (banco corrido, rampa y piezas de la esquina)
// Los árboles del paseo este van en ALCORQUES: [{ x, z, tipo: 'paseo', lado }].
import * as F from '../edificio/forma.js';

// Copia de datos/muelle.json (OpenStreetMap, ODbL) para que el módulo sea autónomo
export const CONTORNO = [[-70.2, -64.4], [-8.1, 147.8], [-20.7, 167.6], [-46.1, 209.4], [-78, 265.1], [-130.4, 352.2], [-132, 351.1], [-137.6, 360.7], [-142.1, 358.1], [-150, 371], [-145.4, 373.6], [-155.8, 391.9], [-147.6, 427.1], [-146, 426.7], [-141.9, 443.3], [-89.1, 475.7], [-35.9, 507.2], [-24.7, 504.6], [135, 238.4], [156, 231.5], [152, 215.8], [138.8, 210.7], [25.31, -178.57], [11.5, -216.5], [-123.5, -177.27], [-148.4, -123.7], [-96, -48.4], [-86.83, -74.4]];
export const HUELLAS = {
  club: [[-129.6, 369], [-137.9, 364], [-131.5, 353.3], [-113.6, 364], [-113.1, 363.3], [-110, 365.2], [-106.4, 368.6], [-115.9, 384.5], [-122.6, 395.7], [-125, 396.2], [-127.4, 394.5], [-129.3, 397.4], [-135.9, 393.5], [-134.2, 390.7], [-140.3, 387]],
  maremagnum: [[-86.2, 459.5], [-31.4, 492.4], [31.6, 387.2], [-57.4, 334.2], [-119.3, 437.7]],
  acuario: [[97.3, 151.5], [123.5, 241.2], [87.3, 301.8], [38, 271.7], [58, 238.6], [52.1, 222.9]],
  restaurante: [[-11.5, 173.2], [-10.6, 171.7], [-2.6, 176.6], [-9.6, 188.1], [-17.1, 183.6], [-24.8, 196.4], [-17.2, 201], [-25.5, 214.6], [-31.5, 211], [-34.7, 216.3], [-46.1, 209.4], [-20.7, 167.6]],
};

// Esquina noroeste, medida en la aérea con ray.py. Metros [x, z], suelo a y = 2.
// `limite` separa la plaza clara (al este) del pavimento gris de la esquina; `cortes` son las caras limpias de la pieza.
// Los parterres (tierra y bordillo) los dibuja esquina.js: vegetación solo planta. Árboles: [x, z, alto].
const LIMITE = [[-55, -197.2], [-82.6, -174.8], [-88.4, -170.1], [-92.2, -166.2], [-87.6, -160.2], [-88.4, -155.2], [-84.4, -146], [-81.5, -130], [-80.4, -118], [-84.1, -112], [-87, -106], [-91.6, -102.6], [-86.4, -90], [-84, -82.8], [-86.83, -74.4]];
export const ESQUINA = {
  cortes: [[-96, -48.4], [-148.4, -123.7], [-123.5, -177.27], [11.5, -216.5]],
  limite: LIMITE,
  contorno: [...LIMITE, [-96, -48.4], [-148.4, -123.7], [-123.5, -177.27]],
  pabellon: [[-86.4, -118.2], [-85.2, -113.4], [-87.2, -107.4], [-92.6, -103], [-99.4, -108.6], [-111.9, -121.6], [-111.8, -128.6], [-106.6, -131.4], [-99.6, -135.4], [-93.6, -128]],       // línea de vidrio
  calle: [[-93.5, -185.99], [-96.1, -181.3], [-101.1, -176], [-109.1, -160.8], [-114.3, -153.9], [-130.2, -127], [-139.2, -110.48], [-148.4, -123.7], [-123.5, -177.27]],
  rampa: [[-109.1, -160.8], [-101.1, -176], [-96.1, -181.3], [-83.7, -184.4], [-90.8, -175.5], [-103.7, -163.6]],
  // Escultura en forma de pez: isleta que la rodea, zócalo, pies de las tres costillas (plaza, calzada) y cola
  arcos: [[-120.5, -143.4], [-128.3, -149.9], [-135.3, -137.2], [-133.9, -132.6], [-130.3, -130.9], [-125.1, -132.9]],
  pez: { base: [[-121.3, -142.9], [-128.3, -148.7], [-133.2, -139.9], [-125.6, -133.8]], costillas: [[[-121.6, -141.8], [-129, -146.3], 4.8], [[-123, -139.2], [-130.4, -142.1], 5], [[-124.6, -135.2], [-132.4, -138.9], 5.2]], cola: [-131.2, -134.5] },
  panel: { a: [-116.2, -144.1], b: [-119.7, -145.2], bajo: 5, alto: 11 },
  bajada: [[-121.4, -104.2], [-127, -106.9], [-125.6, -109.8], [-120, -107.1]],   // hueco de la escalera: se entra por el lado 3-0 y baja hacia 1-2
  parterres: [
    [[-88.2, -152.6], [-91, -159], [-95, -160.5], [-96.4, -155], [-98.4, -151], [-103.4, -141.8], [-99.4, -137], [-92.6, -128.4], [-85.2, -118.6], [-83.8, -112.6], [-81, -114.4], [-73.4, -123], [-75.4, -131.4], [-82, -140]],
    [[-103.4, -92.8], [-111.9, -96.1], [-111, -89.6], [-104.1, -86.7]],
    [[-112.2, -93.4], [-118.1, -94.7], [-119.3, -90.2], [-114.9, -87.8], [-112.2, -88.4]],
  ],
  palmeras: [[-74.2, -134.3, 9], [-70.4, -129.2, 11.5], [-72.6, -123.9, 10], [-73.6, -127.8, 6.5], [-74.9, -117.2, 8], [-83.5, -121.2, 16.5], [-71.8, -106.1, 17], [-82.6, -115.8, 9], [-74.9, -94, 16], [-79.4, -103.1, 12], [-81.6, -106.4, 8.5], [-84.4, -98.6, 11.5], [-88.3, -97.4, 6.5], [-106.8, -89.5, 12.2], [-116.3, -91.5, 8.2]],
  ficus: [[-95.2, -150.9, 11.6], [-100.1, -146, 11.8], [-93.7, -158.4, 6.9], [-114.4, -118.6, 13.4]],
  jacaranda: [[-88.6, -153.4, 9.3]],
  otros: [[-78.3, -126, 7.5], [-78.6, -130.6, 6.9], [-80.1, -118.4, 5.2], [-105.4, -88.4, 4.6], [-110.6, -95, 8.5], [-93.8, -92.6, 4.6], [-99.6, -93, 5]],
};

const suave = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// Distancia a una línea quebrada (abierta o cerrada)
export function distancia(p, x, z, cerrada = true) {
  let m = 1e18;
  for (let i = cerrada ? 0 : 1, j = cerrada ? p.length - 1 : 0; i < p.length; j = i++) {
    const ax = p[j][0], az = p[j][1], bx = p[i][0] - ax, bz = p[i][1] - az;
    let t = ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz); t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - ax - bx * t, dz = z - az - bz * t, d = dx * dx + dz * dz;
    if (d < m) m = d;
  }
  return Math.sqrt(m);
}
// Distancia con signo: positiva dentro
export const firmada = (p, x, z) => (F.dentroPoligono(p, x, z) ? 1 : -1) * distancia(p, x, z);
// Mínimo suave: redondea las esquinas de los parterres
const minS = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * 0.25; };
// Puntos -> curva Catmull-Rom abierta
export function curva(ps, n = 8) {
  const o = [];
  for (let i = 0; i < ps.length - 1; i++) {
    const a = ps[Math.max(0, i - 1)], b = ps[i], c = ps[i + 1], d = ps[Math.min(ps.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      o.push([0, 1].map(e => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t2 + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t3)));
    }
  }
  o.push(ps[ps.length - 1]); return o;
}

// Ejes locales del Maremagnum: s a lo largo de su fachada norte, t hacia el sur
export const aLocal = (x, z) => [(x + 57.4) * 0.8592 + (z - 334.2) * 0.5117, -(x + 57.4) * 0.5117 + (z - 334.2) * 0.8592];
export const aMundo = (s, t) => [-57.4 + s * 0.8592 - t * 0.5117, 334.2 + s * 0.5117 + t * 0.8592];

// Senderos de los jardines del Acuario: [semiancho, eje]
export const SENDEROS = [
  [4.6, [[-6, 104], [3, 121], [9.5, 140], [18.5, 166], [27, 196], [31, 228], [24, 262], [6, 292], [-20, 318], [-40, 330]]],
  [3.0, [[14, 160], [34, 178], [50, 190], [68, 178], [84, 156], [98, 142], [108, 138]]],
  [2.4, [[-52, 226], [-30, 232], [-8, 230], [12, 236], [30, 246], [44, 246]]],
  [2.6, [[-72, 258], [-48, 270], [-26, 272], [-6, 284], [18, 296], [44, 296], [66, 306], [90, 314]]],
  [1.7, [[26, 200], [10, 206], [-4, 218], [-12, 236], [-14, 256], [-26, 272], [-34, 290], [-52, 304]]],
  [1.7, [[52, 134], [46, 150], [54, 164], [50, 190]]],
  [1.7, [[18, 296], [30, 312], [24, 330], [30, 350]]],
].map(([a, p]) => { const eje = curva(p), xs = eje.map(q => q[0]), zs = eje.map(q => q[1]); return { a, eje, caja: [Math.min(...xs) - 12, Math.max(...xs) + 12, Math.min(...zs) - 12, Math.max(...zs) + 12] }; });

// Banco macizo del recodo: frente medido en la imagen desde el muelle sur y en la aérea; se afina hacia el restaurante
export const FRENTE_BANCO = curva([[-4.1, 127], [-3.1, 130.6], [-1.9, 135.5], [1.3, 142.7], [3.9, 151], [5.4, 159], [6, 167], [4.9, 174]], 4);
export const COTA_BANCO = 2.48;
export const BANCO = [...FRENTE_BANCO, ...FRENTE_BANCO.map(([x, z], i, l) => {
  const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], n = Math.hypot(b[0] - a[0], b[1] - a[1]), w = 2.5 - 1.6 * suave(130, 156, z);
  return [x + (b[1] - a[1]) / n * w, z - (b[0] - a[0]) / n * w];
}).reverse()];

// Borde de la terracota hacia el jardín (en coordenadas locales)
const bordeT = s => -31 + 4.5 * Math.sin(s * 0.055 + 0.6);
// Patio de hormigón entre la terraza y el club: s menor y t mayor que estos valores (coordenadas locales)
export const HORMIGON = { s: -6, t: 14 };
// Campo de la terracota: positivo dentro
export function campoTerracota(x, z) {
  const [s, t] = aLocal(x, z);
  if (t < -45 || s > 110) return -8;
  const patio = Math.max(HORMIGON.t - t, s - HORMIGON.s);     // la terracota se retira del patio de hormigón
  return Math.min(minS(Math.min(minS(s + 44, t - bordeT(s), 14), 105 - s, 124 - t), firmada(CONTORNO, x, z) - 7.5, 10), patio);
}
// Campo del paseo este: positivo dentro
const PASEO = [[F.bordeEste(-176).x, -176], [F.bordeEste(134).x, 134], [99, 150], [123.4, 233], [160, 220], [150, 200], [30, -183.5]];
export const campoPaseo = (x, z) => (z < -190 || z > 240 ? -8 : firmada(PASEO, x, z));

// Campo de los parterres: positivo dentro
export function campoJardin(x, z) {
  if (z < -172 || z > 400) return -8;
  if (z < -60) {                                                // macizo al pie del muro de la rampa
    const w = F.bordeRampa(z).x, ancho = (5.9 * suave(-170, -138, z) + 1.6 * suave(-106, -96, z)) * (1 - suave(-90, -74, z)) * (0.8 + 0.2 * Math.sin(z * 0.23));
    const d = w - x; return Math.min(d + 0.6, ancho - 0.9 - d);
  }
  if (z < 90) return -8;
  let d = -99;
  if (z < 136) {                                               // macizo que cose el final de la ola con el suelo
    const w = F.bordeOla(Math.min(z, 134)).x, ancho = 5.2 * suave(92, 116, z) * (1 - suave(124, 135, z));
    d = Math.min(w - x + 0.6, ancho - 0.9 - (w - x));
  }
  const [s, t] = aLocal(x, z);
  let g = minS(minS(s + 32, z - 142.2, 6), 101 - s, 4);
  g = minS(g, bordeT(s) - 4 - t, 5);
  if (g > -8) {
    g = minS(g, -firmada(HUELLAS.acuario, x, z) - 7.5, 5);
    g = minS(g, -firmada(HUELLAS.restaurante, x, z) - 2.6, 3);
    g = minS(g, firmada(CONTORNO, x, z) - (z < 230 ? 24 : 12), 5);
    if (z < 182 && x < 14) g = minS(g, -firmada(BANCO, x, z) - 2.2, 3);
    for (const c of SENDEROS) if (x > c.caja[0] && x < c.caja[1] && z > c.caja[2] && z < c.caja[3]) g = minS(g, distancia(c.eje, x, z, false) - c.a, 4.5);
    g -= 0.25;
  }
  return Math.max(d, g, -8);
}

// Línea de vidrio del vestíbulo: x para cada z
export function vidrioX(z) {
  const v = F.VIDRIO; let i = 0; while (i < v.length - 2 && z > v[i + 1][1]) i++;
  return v[i][0] + (v[i + 1][0] - v[i][0]) * (z - v[i][1]) / (v[i + 1][1] - v[i][1]);
}
const cajas = Object.values(HUELLAS).map(p => [p, Math.min(...p.map(q => q[0])), Math.max(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[1]))]);

export function suelo(x, z) {
  if (!F.dentroPoligono(CONTORNO, x, z)) return null;
  if (z > -178 && z < 136) {
    if (F.alturaRampaInferior(x, z) !== null) return 'edificio';
    if (F.alturaCubierta(x, z) !== null) return z > -66 && z < 82 && x < vidrioX(z) - 0.4 ? 'plaza' : 'edificio';   // bajo el voladizo se pasea
    if (z > -130 && z < -68 && x > F.bordeRampa(z).x && x < F.bordeEste(z).x) return 'edificio';                    // hueco entre rampa y ola
  }
  for (const [p, a, b, c, d] of cajas) if (x > a && x < b && z > c && z < d && F.dentroPoligono(p, x, z)) return 'edificio';
  if (z > 125 && z < 176 && x > -5 && x < 9 && F.dentroPoligono(BANCO, x, z)) return null;
  if (x < -54 && z < -48 && F.dentroPoligono(ESQUINA.contorno, x, z)) {
    const en = p => F.dentroPoligono(p, x, z);
    if (en(ESQUINA.pabellon)) return 'edificio';
    if (en(ESQUINA.rampa) || en(ESQUINA.arcos) || en(ESQUINA.bajada)) return null;
    if (ESQUINA.parterres.some(en)) return 'jardin';
    return en(ESQUINA.calle) ? 'calle' : 'plaza';
  }
  if (x < -72 && ESQUINA.parterres.some(p => F.dentroPoligono(p, x, z))) return 'jardin';
  if (campoJardin(x, z) > 0) return 'jardin';
  if (campoTerracota(x, z) > 0) return 'terracota';
  if (campoPaseo(x, z) > 0) return 'paseo';
  return 'plaza';
}

// Borde del muelle este: x para cada z
export const bordeMuelleEste = z => 25.31 + (z + 178.57) * 0.29155;
// Borde del muelle oeste (tramo recto de la explanada)
export const bordeMuelleOeste = z => -70.2 + (z + 64.4) * 0.29265;
// Plataformas flotantes junto a las gradas (medidas en la imagen): contorno en metros y cota de la cara superior
const EJE = [0.2809, 0.9597], PIE = [-54.86, -12];
export const deGradas = (a, b) => [PIE[0] + a * EJE[0] - b * EJE[1], PIE[1] + a * EJE[1] + b * EJE[0]];   // a: a lo largo del muelle, b: hacia el agua
export const COTA_PLATAFORMA = 0.62;
// Graderío de piedra: tres escalones de asiento entre a0 y a1; el escalón i va de b = i·huella a (i + 1)·huella
export const GRADAS = { a0: -5.2, a1: 5.1, huella: 0.76, cotas: [2.03, 1.56, 1.09] };
export const PLATAFORMAS = [
  [[-56.6, -6.6], [-55.4, -0.5], [-58.1, 1.4], [-62.3, -4.4], [-61.1, -8], [-62.8, -13.6], [-60.2, -16.4], [-57.6, -14.6]],
  [[-64.75, -16.1], [-62.8, -9.6], [-62.3, -6.6], [-63.3, -4.6], [-66.2, 0.6], [-68, -1.6], [-69.4, -4.8], [-70.3, -9], [-69.8, -14.4], [-68, -15.6]],
];
// Pontón de los músicos, medido en la imagen desde el muelle sur (no aparece en la aérea)
export const PONTON = { x: -49.2, z: 68.5, giro: 0.18, ancho: 5.1, fondo: 3, cota: 0.4 };
// Alineación única del paseo este, medida en la aérea (los pies de la plaza norte los decide vegetacion_plan.js)
export const ALCORQUES = [];
for (let z = -166; z < 200; z += 8) {
  const x = bordeMuelleEste(z) - 17;
  if (suelo(x, z) === 'paseo' && campoPaseo(x, z) > 1) ALCORQUES.push({ x, z, tipo: 'paseo', lado: 'edificio' });
}
