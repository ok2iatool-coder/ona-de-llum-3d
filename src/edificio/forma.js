// Forma del edificio (matemática pura, sin three.js). Todos los módulos que apoyan algo
// sobre la cubierta (jardín, personas, pabellón) leen la altura de aquí.
// Metros. x = este, z = sur, y = arriba. Agua y=0, cota del muelle y=2.
// Medidas obtenidas por triangulación conjunta de tres imágenes públicas: aproximadas (± 1-2 m).
export const SUELO = 2.0;
export const GROSOR = 2.3;            // canto visible: bisel de 1,0-1,2 m + faldón plegado de 1,3 m

// Interpolación cúbica monótona (Fritsch-Carlson)
function curva(ps) {
  const n = ps.length, x = ps.map(p => p[0]), y = ps.map(p => p[1]), d = [], m = [];
  for (let i = 0; i < n - 1; i++) d[i] = (y[i + 1] - y[i]) / (x[i + 1] - x[i]);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
  return t => {
    if (t <= x[0]) return y[0];
    if (t >= x[n - 1]) return y[n - 1];
    let i = 0; while (t > x[i + 1]) i++;
    const h = x[i + 1] - x[i], s = (t - x[i]) / h, s2 = s * s, s3 = s2 * s;
    return y[i] * (2 * s3 - 3 * s2 + 1) + h * m[i] * (s3 - 2 * s2 + s) + y[i + 1] * (3 * s2 - 2 * s3) + h * m[i + 1] * (s3 - s2);
  };
}
const xy = ps => ({ x: curva(ps.map(p => [p[0], p[1]])), y: curva(ps.map(p => [p[0], p[2]])) });

// [z, x, y] --- borde de la ola grande (lado oeste, sobre el vidrio)
export const OLA = [[-116, -25.3, 7.3], [-92.4, -31.4, 9.9], [-75, -35.6, 11.8], [-54, -41.6, 14.2], [-36, -46.2, 16.2], [-20, -49.2, 17.5],
  [-6, -49.8, 18.0], [6, -48.2, 17.8], [16, -44.7, 17.0], [27, -39.5, 15.9], [36, -34.6, 15.0], [50, -26.4, 13.4], [80, -9.2, 10.4], [108, 6, 7.2], [122, 14, 5.2], [134, 20.5, 2.6]];
// [z, x, y] --- borde de la ola pequeña (rampa que baja hasta el vestíbulo por debajo de la grande)
export const RAMPA = [[-172, -28, 2.1], [-160, -32.3, 2.6], [-145, -37, 4.1], [-130, -41.6, 5.7], [-114, -45.6, 7.2], [-98, -46.8, 7.8], [-83, -43.4, 5.4], [-68, -38, 2.1]];
// [z, x, y] --- borde este (muro ajardinado paralelo al muelle)
const ESTE = [[-176, 4.2, 2.1], [-140, 14.6, 4.2], [-100, 26.2, 6.9], [-50, 40.8, 9.8], [0, 55.4, 11.2], [40, 67, 10.2], [80, 78.7, 6.8], [115, 88.9, 3.4], [134, 94.4, 2.1]];
const fO = xy(OLA), fR = xy(RAMPA), fE = xy(ESTE);
export const Z_NORTE = -172, Z_CRUCE = -116, Z_VESTIBULO = -68, Z_SUR = 134;
const [, X_CRUCE, Y_CRUCE] = OLA[0];

export const bordeOla = z => ({ x: fO.x(z), y: fO.y(z) });       // válido z en [-116, 134]
export const bordeRampa = z => ({ x: fR.x(z), y: fR.y(z) });     // válido z en [-172, -68]
export const bordeEste = z => ({ x: fE.x(z), y: fE.y(z) });      // válido z en [-176, 134]
// Límite oeste de la CUBIERTA principal: rampa al norte del cruce y ola al sur, unidos con suavidad
export function bordeOeste(z) {
  if (z >= Z_CRUCE) return bordeOla(z);
  const k = Math.min(1, Math.max(0, (Z_CRUCE - z) / 14)), s = k * k * (3 - 2 * k), r = bordeRampa(z);
  return { x: X_CRUCE + (r.x - X_CRUCE) * s, y: Y_CRUCE + (r.y - Y_CRUCE) * s };
}
// Lengua inferior de la rampa: entre bordeRampa (oeste) y esta línea (este), z en [-130, -68]
export const bordeInteriorRampa = z => X_CRUCE + (z + 116) / 48 * (z < -116 ? 0 : -4);

const suave = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// Gradas de la zona de patios: salvan un escalón del terreno hacia el norte. `linea` = borde alto [x, z] de oeste a este;
// `alto` se pierde con suavidad en `fondo` metros hacia el sur y en 3 m más allá de los extremos
export const GRADAS = [
  { linea: [[-27, -54.2], [-18, -54.1], [-10, -53.5], [-3, -53.3], [4, -52.4]], n: 3, huella: 1.15, alto: 1.15, fondo: 11 },
  { linea: [[-2, -80.6], [4, -82.6], [12, -86], [18, -88.4]], n: 3, huella: 1.35, alto: 1.15, fondo: 10 },
].map(g => {
  const a = g.linea[0], b = g.linea.at(-1), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return { ...g, cos: (b[0] - a[0]) / l, z(x) { let i = 1; while (i < g.linea.length - 1 && x > g.linea[i][0]) i++; const [p, q] = [g.linea[i - 1], g.linea[i]]; return p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]); } };
});
// Distancia al borde alto: positiva hacia el sur (arriba), negativa sobre los escalones
const aGrada = (g, x, z) => (z - g.z(x)) * g.cos;
function relieve(x, z) {
  let h = 0;
  for (const g of GRADAS) {
    if (z < -100 || z > -35) continue;
    const s = aGrada(g, x, z), v = g.n * g.huella; if (s < -v || s > g.fondo) continue;
    const a = g.linea[0][0], b = g.linea.at(-1)[0], e = suave(a - 3, a, x) * (1 - suave(b, b + 3, x));
    h += g.alto * e * (s < 0 ? 1 + s / v : 1 - suave(0, g.fondo, s));
  }
  return h;
}
// Altura de la superficie transitable/ajardinada de la cubierta principal, o null fuera de ella
export function alturaCubierta(x, z) { const h = alturaBase(x, z); return h === null ? null : h + relieve(x, z); }
// La misma sin el relieve de las gradas: es la que siguen la losa y el techo de debajo
export function alturaBase(x, z) {
  if (z < Z_NORTE || z > Z_SUR) return null;
  const w = bordeOeste(z), e = bordeEste(z);
  if (x < w.x - 0.01 || x > e.x + 0.01) return null;
  const s = (x - w.x) / (e.x - w.x);
  const base = w.y + (e.y - w.y) * suave(0, 1, s);
  const panza = Math.sin(Math.PI * s) * suave(-172, -90, z) * (1 - suave(70, 134, z));
  return base + panza * (0.5 + 0.35 * Math.sin(x * 0.09 + 1.3) * Math.cos(z * 0.075));
}
// Altura de la lengua inferior (acceso al vestíbulo), o null fuera
export function alturaRampaInferior(x, z) {
  if (z < Z_CRUCE - 14 || z > Z_VESTIBULO || alturaCubierta(x, z) !== null) return null;
  const r = bordeRampa(z), xi = bordeInteriorRampa(z);
  return x < r.x - 0.01 || x > xi ? null : r.y;
}

// Pabellón facetado: cuatro esquinas [x, z]: norte-este, sur-este, sur (proa), oeste.
// `base` es el borde inferior de la bandeja de lamas, que vuela sobre la cubierta; `yBase`, su cota más baja.
export const PABELLON = { base: [[24, -49.5], [39, -1], [-6.7, 10.9], [-18, -33.5]], yBase: 18.3, techo: [[21, -49], [33.4, -3], [-5.2, 9.2], [-13.7, -30.4]], yTecho: 29.5 };
// Explanada dura que une el paseo del borde con las caras oeste y sur del pabellón
const EXPLANADA = [[-52, -34], [-40, -31], [-31, -26], [-24, -20], [-18, -15.5], [-10, -13], [-3, 12], [5, 8], [7, 12], [4, 17], [-3, 20], [-12, 21.5], [-22, 22.5], [-30, 25], [-36, 30], [-46, 38]];
// Patios abiertos en la cubierta: polígonos convexos [x, z] medidos sobre la imagen aérea, y su centro
export const OCULOS = [
  [[19.8, -81.4], [21, -76.6], [17.7, -72.4], [13.2, -72.6], [10.9, -74.6], [10.5, -77.6], [12.6, -80.6], [16, -81.9]],
  [[-12.9, -61], [-14, -59.4], [-17.4, -58.5], [-22, -58], [-26, -58], [-28.4, -59], [-28.9, -61], [-27.2, -63.2], [-24.3, -64.8], [-21, -65.2], [-17, -64], [-14.2, -62.6]],
  [[20, -61], [17.5, -57.5], [10.9, -57.9], [5.2, -60], [-0.4, -63.4], [-0.3, -66], [8.9, -67], [17, -65.4]],
].map(contorno => {
  const n = contorno.length, x = contorno.reduce((s, p) => s + p[0], 0) / n, z = contorno.reduce((s, p) => s + p[1], 0) / n;
  return { x, z, contorno, radio: Math.max(...contorno.map(p => Math.hypot(p[0] - x, p[1] - z))) };
});
export const enOculo = (x, z, m = 0) => OCULOS.some(o => Math.hypot(x - o.x, z - o.z) < o.radio + m && (dentroPoligono(o.contorno, x, z) || (m > 0 && distSegs(o.contorno, x, z) < m)));
// Claros pavimentados entre olivos: el alto, sobre las gradas del patio oeste, y el bajo, al pie de las del patio norte
const CLAROS = [
  [[-35.5, -53.4], [-28, -54.2], [-18, -54.1], [-10, -53.5], [-3, -53.3], [4.6, -52.3], [5, -46], [0.6, -42.8], [-8, -42.6], [-16, -44.8], [-24, -48.6], [-35.5, -50.8]],
  [[17, -92.6], [10.4, -89.4], [2.4, -86.4], [-3.4, -84.6], [-10, -82.4], [-16.5, -83.4], [-20, -90], [-24, -94], [-24, -96.5], [-14, -98.6], [-7, -100.6], [3.4, -101.4], [12, -97.4]],
];
const enGrada = (x, z) => GRADAS.some(g => { if (x < g.linea[0][0] - 0.4 || x > g.linea.at(-1)[0] + 0.4) return false; const s = aGrada(g, x, z); return s < 0.2 && s > -g.n * g.huella - 0.3; });
export function dentroPoligono(p, x, z) {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
  return d;
}
function distSegs(p, x, z) {
  let m = 1e9;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const ax = p[j][0], az = p[j][1], bx = p[i][0] - ax, bz = p[i][1] - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz)));
    m = Math.min(m, Math.hypot(x - ax - bx * t, z - az - bz * t));
  }
  return m;
}
// Eje del sendero secundario que serpentea por el jardín
export const ejeSendero = z => { const w = bordeOeste(z).x, e = bordeEste(z).x; return w + (e - w) * (0.52 + 0.17 * Math.sin(z * 0.045 + 0.6)); };
// Uso de cada punto de la cubierta: 'camino' | 'plantado' | 'pabellon' | 'oculo' | 'grada' | null (fuera)
export function zona(x, z) {
  if (alturaCubierta(x, z) === null) return null;
  if (enOculo(x, z)) return 'oculo';
  if (enGrada(x, z)) return 'grada';
  const enPab = dentroPoligono(PABELLON.base, x, z), dp = distSegs(PABELLON.base, x, z);
  if (enPab) return 'pabellon';
  const d = x - bordeOeste(z).x;
  const ancho = z < -128 ? 26 - 10 * suave(-172, -128, z) : z < -100 ? 16 - 8 * suave(-128, -100, z) : 8 + 5 * suave(-30, 10, z) * (1 - suave(40, 90, z)) - 3 * suave(60, 120, z);
  if (d < ancho) return 'camino';
  if (dentroPoligono(EXPLANADA, x, z)) return 'camino';
  if (CLAROS.some(c => dentroPoligono(c, x, z))) return 'camino';
  if (Math.abs(x - ejeSendero(z)) < 1.6 && dp > 5 && (z < -92 || z > -52)) return 'camino';     // entre los dos claros lo cortan los patios
  if (enOculo(x, z, 1.4)) return 'camino';
  return 'plantado';
}
// Línea de vidrio del vestíbulo en planta [x, z] (y = SUELO hasta la cara inferior de la cubierta)
export const VIDRIO = [[-23.5, -57], [-29.5, -48], [-34.6, -41], [-37.2, -34], [-38.9, -26], [-39.6, -17], [-39.2, -9], [-37.4, -1], [-34.2, 6], [-29.8, 12.5], [-24.3, 19], [-17.4, 27.2], [-12.6, 33.2], [-6.8, 42], [0.6, 57], [4.6, 70], [8, 84]];
