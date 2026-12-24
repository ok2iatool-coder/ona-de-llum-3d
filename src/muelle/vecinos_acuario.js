// Acuario: zócalo de hormigón claro con terraza, tambor cilíndrico y cubierta en abanico con placas.
// Marco local: origen en la punta norte, x hacia el muelle este, z a lo largo de la fachada de los jardines.
// Alturas y quiebros medidos sobre la imagen aérea con la cámara calibrada.
import { dentro } from '../nucleo/util.js';
import { orientar, redondear, circulo, desfase, rect } from './vecinos_piezas.js';

const HORMIGON = 0xcfc3ad, CLARO = 0xe8decb, SUELO_T = 0xe0d4bf, FASCIA = 0xe6dcc9, OSCURO = 0x33383a, REJA = 0x565c5e;
const Q = 68.5 / 63.6;                                     // inclinación del borde de muelle en el marco
const T = { x: 23, z: 67, r: 15.9 };                       // tambor
const Y1 = 12.3, YM = 14.5, Y2 = 15.8, H = 22.5;           // terraza, plataforma del tambor, cubierta y tambor

export function acuario(t) {
  t.marco(97.3 + 1.5 * 0.8577 - 3 * 0.5142, 151.5 + 1.5 * 0.5142 + 3 * 0.8577);
  zocalo(t); terraza(t); tambor(t); cubierta(t);
}

function zocalo(t) {
  // Losa de la terraza baja: frente recto y vuelta curva hacia el pórtico
  const frente = redondear([[32.4, 30], [-0.25, -0.35], [-0.25, 66], [5.6, 82], [15.5, 95.4]], [0, 1, 10, 9, 0], 10);
  t.tapa('mate', SUELO_T, orientar([...frente.slice(1), [60, 90], [68.9, 63.8]]), Y1, { j: [2.4, 2.4] });
  t.muro('mate', FASCIA, frente, Y1 - 1.5, Y1 + 0.15, { suave: true, ao: [0.9, 1] });
  t.muro('mate', 0xb9b4aa, frente.map(([x, z]) => [x + 0.45, z + 0.1]).reverse(), Y1, Y1 + 0.15, { suave: true });
  t.baranda(frente, Y1 + 0.12, { alto: 1.35, paso: 2.9, color: REJA, grueso: 0.12 });
  t.tapa('mate', 0xa8a39a, orientar([[-0.25, 46], [3.4, 46], [3.4, 72], [15.5, 95.4], [5.6, 82], [-0.25, 66]]), Y1 - 1.5, { abajo: true, luz: 0.35 });
  // muro macizo: machón de esquina, huecos negros horizontales entre pilares y mural debajo
  const YH = 7.7;
  t.caja('mate', HORMIGON, 0, 1.7, 0, 0.9, YH, 46, { sin: 'b', j: [5, 1.5], ao: [0.84, 1], techo: CLARO });
  t.caja('mate', HORMIGON, 0, YH, 0, 0.9, Y1 - 1.5, 3.2, { sin: 'tb' });
  for (let z = 13; z <= 46; z += 10.9) t.caja('mate', HORMIGON, 0, YH, z, 0.9, Y1 - 1.5, z + 0.8, { sin: 'tb' });
  t.muro('mate', 0x2b2e2f, [[1.6, 3], [1.6, 46]], YH, Y1 - 1.5, { j: [1.8, 9], luz: [0.6, 0.25] });
  t.cara('mural', [[-0.05, 2.7, 3.4], [-0.05, 2.7, 39], [-0.05, 6.9, 39], [-0.05, 6.9, 3.4]], 0xffffff, { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] });
  // planta baja acristalada bajo la terraza volada
  t.muro('vidrio', [0.48, 0.4, 0.8], [[3, 46], [3, 66], [11, 82.5]], 2, Y1 - 1.5);
  t.montantes([[3, 46], [3, 66], [11, 82.5]], 2, Y1 - 1.5, { paso: 2.25 });
  t.travesanos([[3, 46], [3, 66], [11, 82.5]], [2.15, 5.1, 8], { h: 0.14, f: 0.08 });
  // vuelta curva blanca con banda de ventanas, que cierra el frente antes del pórtico
  const curva = redondear([[11, 82.5], [13.4, 88.5], [18, 96.6], [29.5, 101]], [0, 3, 6, 0], 10);
  t.muro('mate', 0xebe5d8, curva, 2, Y1 - 1.5, { suave: true, j: [2.4, 1.95], luz: [0.25, 0.08] });
  t.muro('vidrio', [0.3, 0.3, 0.8], curva.slice(-12).map(([x, z]) => [x - 0.05, z + 0.08]), 8, 9.8, { suave: true });
  for (const [x, z] of [[1, 55], [1, 64.5], [3, 75], [8.6, 85]]) t.cilindro('mate', FASCIA, x, z, 0.3, 2, Y1 - 1.5, 12, { sinTapa: true });
  // fachada al muelle este: hormigón con banda de vidrio alta
  const m0 = [30.4 * Q, 30.4], m1 = [68.5, 63.6], v0 = [m0[0] - 0.4, m0[1] + 0.4], v1 = [m1[0] - 0.4, m1[1] + 0.4];
  t.muro('mate', HORMIGON, [m0, [0, 0]], 1.7, Y1 - 1.4, { j: [3.6, 1.95], ao: [0.86, 1] });
  t.muro('mate', HORMIGON, [m1, m0], 1.7, 8.4, { j: [3.6, 1.85], ao: [0.86, 1] });
  t.tapa('mate', CLARO, orientar([m0, m1, [m1[0] - 1, m1[1] + 1], [m0[0] - 1, m0[1] + 1]]), 8.4);
  t.muro('vidrio', [0.7, 0.4, 0.55], [v1, v0], 8.4, Y2 - 0.5); t.montantes([v1, v0], 8.4, Y2 - 0.5, { paso: 2.4 }); t.travesanos([v1, v0], [12.1], { h: 0.35, f: 0.1, color: 0xc9c6bf });
  // fachada sureste
  const se = [[66.8, 131], [68.1, 64]];
  t.muro('vidrio', [0.46, 0.5, 0.7], se, 2, Y2 - 0.5); t.montantes(se, 2, Y2 - 0.5, { paso: 2.6 }); t.travesanos(se, [2.2, 6.6, 11.2], { h: 0.2, f: 0.1, color: 0xc9c6bf });
}

function terraza(t) {
  // Plataforma alta sobre la que se posa el tambor: muro liso claro hacia la terraza
  const p = [[32, 29.8], [27.6, 30.2], [27.6, 38.6], [18.5, 40.4], [16, 47], [15.6, 78], [40, 80], [40, 36]];
  t.prisma('mate', CLARO, p, Y1, YM, { j: [3.6, 9], techo: SUELO_T, jt: [2.4, 2.4], ao: [0.94, 1] });
  // Escalera corrida con pretiles macizos, de la plataforma a la terraza, paralela al frente norte
  const n = 14, x0 = 6, x1 = 27.6, y = k => Y1 + (YM - Y1) * k / n;
  for (let i = 0; i < n; i++) t.caja('mate', SUELO_T, x0 + (x1 - x0) * i / n, Y1, 36.2, x0 + (x1 - x0) * (i + 1) / n, y(i + 1), 38.6, { sin: 'b' });
  for (const z of [35.7, 38.6]) {
    const P = (x, h) => [x, h, z], a = Y1 + 0.55, b = YM + 0.6;
    t.cara('mate', [P(x0 - 0.6, Y1), P(x0 - 0.6, a), P(x1, b), P(x1, Y1)], 0xcbc4b6);
    t.cara('mate', [[x1, Y1, z + 0.5], [x1, b, z + 0.5], [x0 - 0.6, a, z + 0.5], [x0 - 0.6, Y1, z + 0.5]], 0xcbc4b6);
    t.cara('mate', [[x0 - 0.6, a, z + 0.5], [x1, b, z + 0.5], P(x1, b), P(x0 - 0.6, a)], 0xefe9dc);
    t.cara('mate', [P(x0 - 0.6, Y1), [x0 - 0.6, Y1, z + 0.5], [x0 - 0.6, a, z + 0.5], P(x0 - 0.6, a)], 0xefe9dc);
    t.barra('metalD', REJA, [x0 - 0.5, a + 0.9, z + 0.25], [x1, b + 0.9, z + 0.25], 0.09);
    for (let i = 0; i <= 8; i++) { const x = x0 - 0.5 + (x1 - x0 + 0.5) * i / 8, h = a + (b - a) * i / 8; t.barra('metalD', REJA, [x, h, z + 0.25], [x, h + 0.9, z + 0.25], 0.08); }
  }
  // banda de ventanas bajo la cubierta, del tambor a la vuelta curva
  const cinta = redondear([[12.5, 77], [15.5, 95], [29, 101], [30.5, 106], [30.5, 131], [66.8, 131]], [0, 6, 5, 4, 3, 0], 8);
  const alta = cinta.filter(q => q[1] < 98.2 && q[0] < 25), baja = cinta.filter(q => q[1] > 95);
  t.muro('vidrio', [0.35, 0.45, 1], alta, Y1, Y2 - 0.5, { suave: true });
  t.montantesCurva(alta, Y1, Y2 - 0.5, { paso: 1.75, color: 0xe4e1d8, a: 0.22, f: 0.25 });
  // fondo del pórtico: vidrio de suelo a techo
  t.muro('vidrio', [0.45, 0.55, 0.95], baja, 2, Y2 - 0.5, { suave: true });
  t.montantesCurva(baja, 2, Y2 - 0.5, { paso: 2.2, a: 0.1, f: 0.2 }); t.travesanos(baja, [2.1, 6.5, 11], { h: 0.1, f: 0.08 });
}

function tambor(t) {
  const n = t.baja ? 40 : 88, aro = circulo(T.x, T.z, T.r, n), P = (g, r) => [T.x + Math.cos(g) * r, T.z + Math.sin(g) * r];
  const paso = Math.PI * 2 * T.r / 60;
  for (const [a, b, l0, l1] of [[Y1, 15.6, 0.34, 0.13], [15.6, 19, 0.13, 0.03], [19, H, 0.03, 0]]) t.muro('mate', 0xe9e2d3, aro, a, b, { cerrado: true, suave: true, j: [paso, 1.02], vb: Y1, luz: [l0, l1], ao: [a === Y1 ? 0.92 : 1, 1] });
  t.muro('mate', 0xb5afa4, circulo(T.x, T.z, T.r - 0.5, n).reverse(), H - 1, H, { cerrado: true, suave: true });
  t.tapa('mate', 0xeeeadf, aro, H, { huecos: [circulo(T.x, T.z, T.r - 0.5, n)] });
  // tapa plana con nervios radiales y linterna central
  t.cono('mate', 0xd9cfc0, T.x, T.z, T.r - 0.5, H - 0.55, 3, H - 0.05, t.baja ? 40 : 72, { radios: 0.5 });
  if (!t.baja) for (let i = 0; i < 36; i++) { const g = i / 36 * 6.28319, a = P(g, T.r - 0.7), b = P(g, 3); t.barra('mateD', 0xe9e1d2, [a[0], H - 0.5, a[1]], [b[0], H, b[1]], 0.12, 0.12); }
  t.cilindro('mate', 0xf0eee8, T.x, T.z, 2.9, H - 0.4, H + 0.3, 32);
  t.cono('metal', [0xdfe3e2, 0xeef0ee], T.x, T.z, 2.55, H + 0.3, 0.3, H + 0.75, 32, { luz: [0.5, 0.5] });
  // ventanas: dos grupos cortos de huecos oscuros, a izquierda y derecha del frente
  const hueco = (m, c, g0, g1, a, b, s) => t.muro(m, c, [P(g1, T.r + s), P(g0, T.r + s)], a, b);
  for (const [a, k] of [[4, 5], [2.2, 7]]) {
    for (let i = 0; i < k; i++) hueco('vidrio', [0.3, 1, 0.8], a + i * 0.108, a + (i + 0.86) * 0.108, 17.6, 19.3, 0.05);
    for (const y of [17.5, 19.4]) for (let i = 0; i < k; i++) { const q = [P(a + i * 0.108 - 0.01, T.r + 0.04), P(a + (i + 0.9) * 0.108, T.r + 0.04)]; t.barra('metalD', OSCURO, [q[0][0], y, q[0][1]], [q[1][0], y, q[1][1]], 0.24, 0.12); }
  }
  // rótulo azul resuelto como piezas lisas, sin texto ni marca
  t.cara('metal', Array.from({ length: 14 }, (_, i) => { const e = -i / 14 * 6.28319, q = P(3.1 + Math.cos(e) * 0.06, T.r + 0.18); return [q[0], 21 + Math.sin(e) * 0.95, q[1]]; }), 0x4b7f9b);
  for (let i = 0; i < 6; i++) hueco('metalD', 0x5f8ea6, 2.97 - (i + 1) * 0.08, 2.97 - i * 0.08, 20.7, 21.35, 0.12);
}

function cubierta(t) {
  const cub = orientar(redondear([[30.6 * Q, 29.4], [27.4, 29.8], [27.4, 38.8], [19.5, 41], [23, 47], [26, 60], [11, 76], [10.5, 97.2], [11, 133.4], [70.4, 135], [69.6, 63]], [0, 1, 1, 2, 3, 0, 0, 6, 0.6, 1, 0], 8));
  t.muro('mate', 0xefeae0, cub, Y2 - 0.55, Y2 + 0.4, { cerrado: true, suave: true });
  const pretil = desfase(cub, -0.6);
  t.tapa('mate', 0xf1eee6, cub, Y2 + 0.4, { huecos: [pretil] });
  t.muro('mate', 0xbdb9b0, [...pretil].reverse(), Y2, Y2 + 0.4, { cerrado: true });
  t.tapa('mate', 0xd6cebf, pretil, Y2, { j: [4, 4] });
  t.tapa('mate', 0xc4c1ba, cub, Y2 - 0.55, { abajo: true, j: [1.2, 6], luz: 0.4 });
  // marquesina fina que asoma bajo el canto y se afila en la esquina sur
  t.prisma('mate', 0xe6e2d9, [[8.8, 84], [11, 84], [13, 131.6], [68, 135.6], [8, 135.9]], Y2 - 1.15, Y2 - 0.9, { fondo: true, luzFondo: 0.4 });
  // placas en paños grandes y continuos, con una junta en diagonal; libres el tambor y las salas de máquinas
  const maq = [[58, 78, 67, 86], [58, 90, 66, 99], [33, 40, 36, 43]];
  const evita = (x, z) => Math.hypot(x - T.x, z - T.z) < T.r + 2.6 || maq.some(([a, b, c, d]) => x > a - 1 && x < c + 1 && z > b - 1 && z < d + 1) || Math.abs(z - 88 - (x - 14) * 0.5) < 0.45 || (z > 76 && x < 13.2);
  t.placas(desfase(cub, -1.6), Y2, { evita, inc: 0.02, sube: 0.12, paso: 1.18 });
  for (const [a, b, c, d] of maq) {
    t.muro('mateD', 0xc9c5bb, rect(a, b, c, d), Y2, Y2 + 2.1, { cerrado: true, j: [99, 0.3] }); t.muro('mateD', 0x9b9994, rect(a + 0.15, b + 0.15, c - 0.15, d - 0.15).reverse(), Y2, Y2 + 2.1, { cerrado: true });
    for (let x = a + 0.8; x < c - 2; x += 3) t.maquina(x, b + 0.4, 2.4, 2, 1.6, Y2);
  }
  // banderolas cortas en fila sobre el canto del pórtico
  if (!t.baja) for (let i = 0; i < 12; i++) {
    const z = 88 + i * 3.7, x = 11.6, c = [0xc4623f, 0xe8dfd0, 0xb98a63, 0xd9d2c4][i * 7 % 4];
    t.barra('metalD', 0x8a7a6a, [x, Y2, z], [x + 0.5, Y2 + 2.5, z], 0.09); t.barra('mateD', c, [x + 0.25, Y2 + 1.3, z + 0.35], [x + 0.5, Y2 + 2.4, z + 0.35], 0.06, 0.75);
  }
  // Pórtico: pilares finos en doble fila
  const pil = [];
  for (let z = 100; z < 134; z += 5.4) pil.push([18.6, z], [25.4, z + 2.4]);
  for (let x = 24.5; x < 68; x += 6.2) pil.push([x, 134]);
  pil.push([13.2, 131.4], [14.8, 121]);
  for (const [x, z] of pil) { t.cilindro('mate', 0xeceae4, x, z, 0.27, 2, Y2 - 0.5, 12, { sinTapa: true, luz: [0.05, 0.32] }); t.cilindro('mateD', 0x9c9a94, x, z, 0.4, 2, 2.12, 12); }
  // tres telas colgadas junto a los pilares, como en la imagen
  for (const [x, z, c, y0, y1] of [[17.6, 106.5, 0xb39165, 8.8, 13.6], [24.4, 118, 0x6e8c9b, 7.8, 13.6], [15.4, 126.4, 0x4a7a78, 6.6, 12.4]]) t.barra('mate', c, [x, y0, z], [x, y1, z], 2, 0.08);
  for (let x = 17; x < 66; x += 5.4) for (let z = 100; z < 135; z += 5.4) if (dentro(cub, x - 1.5, z) && (x < 34 || z > 130)) t.tapa('luz', 0xffffff, circulo(x, z, 0.16, 8), Y2 - 0.6, { abajo: true });
}
