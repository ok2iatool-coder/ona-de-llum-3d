// Edificios menores: restaurante del muelle oeste, club náutico, pérgolas del jardín, terraza elevada y explanada terracota.
import { azar } from '../nucleo/util.js';
import { orientar, rect, circulo, desfase } from './vecinos_piezas.js';

const BLANCO = 0xeeece6, TEJA = 0xb0694c, LADRILLO = 0xad715a, PERFIL = 0x2b3032, TARIMA = 0xa98a68;

// Mesas con sillas y sombrillas (terrazas)
function mesa(t, x, z, y, sombrilla) {
  t.cilindro('mateD', 0xe4e0d7, x, z, 0.42, y + 0.7, y + 0.75, 10); t.caja('mateD', 0x5a5d5e, x - 0.04, y, z - 0.04, x + 0.04, y + 0.7, z + 0.04, { sin: 'tb' });
  if (!t.baja) for (const [a, b] of [[0.75, 0], [-0.75, 0], [0, 0.75], [0, -0.75]]) { t.caja('mateD', 0xc3ab8a, x + a - 0.2, y + 0.4, z + b - 0.2, x + a + 0.2, y + 0.46, z + b + 0.2); t.caja('mateD', 0xc3ab8a, x + a * 1.26 - (a ? 0.02 : 0.2), y + 0.55, z + b * 1.26 - (b ? 0.02 : 0.2), x + a * 1.26 + (a ? 0.02 : 0.2), y + 0.84, z + b * 1.26 + (b ? 0.02 : 0.2)); for (const [i, j] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) t.caja('mateD', 0x8c7a62, x + a + i * 0.18 - 0.018, y, z + b + j * 0.18 - 0.018, x + a + i * 0.18 + 0.018, y + (i * a + j * b > 0 ? 0.8 : 0.4), z + b + j * 0.18 + 0.018, { sin: 'tb' }); }
  if (sombrilla) { t.caja('metalD', 0xd8d8d4, x - 0.03, y, z - 0.03, x + 0.03, y + 2.5, z + 0.03, { sin: 'tb' }); t.cono('mate', 0xf0ece2, x, z, 1.5, y + 2.25, 0, y + 2.75, 8); t.cono('mate', 0xc9c3b6, x, z, 0.01, y + 2.7, 1.5, y + 2.25, 8); }
}

// Marco: x tierra adentro desde el cantil, z a lo largo del muelle (49 m)
export function restaurante(t) {
  t.marco(-20.7, 167.6);
  const Y = 5.35, YC = 9.4, z1 = 48.6, X1 = 11.4;
  // planta baja de vidrio retranqueada, con testeros blancos
  const pb = orientar([[2.6, 1.4], [X1 - 0.8, 1.4], [X1 - 0.8, z1 - 1], [2.6, z1 - 1]]);
  t.tapa('mate', 0xcdbfa6, rect(0.2, 0.2, 13, z1), 2.1, { j: [1.2, 1.2] }); t.muro('mate', 0xb5aea1, rect(0.2, 0.2, 13, z1), 1.8, 2.1, { cerrado: true });
  t.muro('vidrio', [0.33, 0.45, 1.05], pb, 2.1, Y - 0.35, { cerrado: true }); t.montantes(pb, 2.1, Y - 0.35, { cerrado: true, paso: 1.55, color: PERFIL });
  t.travesanos(pb, [2.2, 4.4], { cerrado: true, h: 0.1, f: 0.08, color: PERFIL });
  t.caja('mate', BLANCO, 1, 2.1, 0.5, 4.6, Y - 0.35, 1.3, { sin: 'tb' }); t.caja('mate', BLANCO, 1.6, 2.1, z1 - 1, 5.6, Y - 0.35, z1 - 0.5, { sin: 'tb' });
  for (let i = 1; i <= 6; i++) t.cilindro('mate', BLANCO, 0.75, 1 + i * (z1 - 2) / 6, 0.16, 2.1, Y - 0.35, 10, { sinTapa: true });
  // forjado blanco volado, terraza de tarima y barandilla ligera de montantes
  const fo = rect(-0.1, 0, X1 + 0.4, z1 + 0.2);
  t.prisma('mate', 0xf4f2ed, fo, Y - 0.38, Y, { fondo: true, colorFondo: 0xb9b6ae, luzFondo: 0.55, techo: 0x75614f, jt: [0.16, 9] });
  t.baranda([[X1, 0.12], [0.05, 0.12], [0.05, z1 + 0.05], [4.5, z1 + 0.05]], Y, { paso: 1.5, color: 0x8d918f, grueso: 0.07 });
  // planta alta: vidrio oscuro retranqueado y postes finos que sostienen el alero
  const pa = rect(3.2, 1, X1 - 0.4, z1 - 0.8);
  t.muro('vidrio', [0.37, 0.45, 1.05], pa, Y, YC - 0.1, { cerrado: true }); t.montantes(pa, Y, YC - 0.1, { cerrado: true, paso: 1.55, color: PERFIL }); t.travesanos(pa, [Y + 0.1, Y + 2.7], { cerrado: true, h: 0.1, f: 0.08, color: PERFIL });
  t.caja('mate', 0x6b4636, 8.6, Y, 0.75, X1 - 0.2, YC - 0.1, 1, { sin: 'tb', j: [0.18, 9] }); t.caja('mate', 0x7a5140, 6.6, Y, z1 - 0.8, X1 - 0.2, YC - 0.1, z1 - 0.55, { sin: 'tb', j: [0.18, 9] });
  for (let i = 0; i <= 8; i++) t.caja('metal', i ? 0x70706c : 0xd9d9d4, 0.4, Y, 0.5 + i * (z1 - 1) / 8 - 0.07, 0.54, YC - 0.1, 0.5 + i * (z1 - 1) / 8 + 0.07, { sin: 'tb' });
  // cubierta teja muy fina, apenas inclinada, con una sola tira central de placas oscuras a trozos
  const cu = rect(-0.6, -0.8, 8.4, z1 + 1), cota = x => YC + x * 0.02;
  t.caja('mate', 0x9b9890, 8.4, YC - 0.7, 0.6, X1 + 0.3, YC - 0.35, z1 - 0.2, { techo: 0x8d8f8d }); t.placas(rect(8.8, 17, 11.4, z1 - 1), YC - 0.35, { w: 1.7, inc: 0.02 });
  t.tapa('mate', TEJA, cu, x => cota(x) + 0.26, { j: [99, 1.2] }); t.tapa('mate', 0xa38371, cu, x => cota(x), { abajo: true, luz: 0.5, j: [0.2, 99] });
  cu.forEach((p, i) => { const q = cu[(i + 1) % 4]; t.cara('mate', [[p[0], cota(p[0]), p[1]], [q[0], cota(q[0]), q[1]], [q[0], cota(q[0]) + 0.27, q[1]], [p[0], cota(p[0]) + 0.27, p[1]]], 0xa66c55); });
  const az = azar(12);
  for (let i = 0; i < 27; i++) { const z = 4 + i * 1.72, a = 3.6 + az() * 0.6, b = 6.1 + az() * 0.9; if (i === 14 || i === 20) continue; const P = (x, k) => [x, cota(x) + 0.36, k]; t.cara('metal', [P(a, z + 1.69), P(b, z + 1.69), P(b, z), P(a, z)], az() < 0.5 ? 0x1d2226 : 0x272d32); }
  for (const [x, z, h] of [[7, 31.5, 2.1], [7.6, 42.6, 1.9]]) { t.caja('mateD', h > 2 ? 0x44494b : 0xc9c5bc, x, YC + 0.4, z, x + 1, YC + h, z + 1, { sin: 'b', j: [9, 0.2] }); t.caja('mateD', 0x3f4344, x - 0.1, YC + h, z - 0.1, x + 1.1, YC + h + 0.12, z + 1.1); }
  // cuerpo gris de instalaciones al norte y sala trasera, con peto blanco y placas
  const ala = (x0, a, x1, b, h, col, pl) => {
    const r = rect(x0, a, x1, b);
    t.prisma('mate', col, r, 1.9, h, { j: [2.4, 9], techo: 0xe0ddd5 }); t.muro('mate', BLANCO, desfase(r, 0.12), h - 0.05, h + 0.3, { cerrado: true }); t.muro('mate', 0xc4c0b6, desfase(r, -0.2).reverse(), h, h + 0.3, { cerrado: true }); t.tapa('mate', 0xf6f4ef, desfase(r, 0.12), h + 0.3, { huecos: [desfase(r, -0.2)] });
    t.placas(rect(...pl), h, { w: 1.7, inc: 0.02 });
  };
  ala(9.6, 0.2, 18.6, 11.8, 9.3, 0xcac3b5, [10.2, 5.4, 18.1, 11.4]); ala(12.4, 33, 20.6, 46.6, 9.2, BLANCO, [12.9, 33.5, 20.1, 46.1]);
  t.caja('mate', 0xd5d5cf, 12, 9.3, 0.9, 16.4, 11.4, 4.3, { sin: 'b', j: [1.3, 9] }); t.maquina(9.9, 1.6, 1.2, 2.6, 1.2, 9.3, 0xb39a8a);
  // caseta de madera junto al testero
  t.caja('mate', 0x8f5b42, 1.8, 2, -7.6, 6.2, 4.9, -2.6, { sin: 'b', j: [0.2, 9], techo: 0xb9b5aa }); t.caja('mate', 0xb3afa5, 1.5, 4.9, -7.9, 7.4, 5.08, -2.3);
  for (let i = 0; i < 15; i++) mesa(t, 1.75, 2.6 + i * 3.1, Y, false);
  for (let i = 0; i < 16; i++) t.tapa('luz', 0xffffff, circulo(1.6, 2 + i * 2.95, 0.11, 6), YC - 0.02, { abajo: true });
}

// Marco: x tierra adentro, z hacia el sur
export function club(t) {
  t.marco(-131.5, 353.3);
  const YP = 9.5, blanco = 0xf0eee8, gris = 0xe2e0da;
  const franja = (p, q, a, b, n = 0.6) => { t.muro('vidrio', [0.35, 0.4, n], [p, q], a, b); t.montantes([p, q], a, b, { paso: 1.6, color: 0x3f4547, f: 0.1 }); };
  // planta baja: muro blanco con ventana corrida a un lado, pilotes y frente en sombra al otro
  t.prisma('mate', 0xc9c4b9, [[0, 6.6], [30, 6.6], [30, 34], [0, 34]], 1.8, 2.12);
  t.prisma('mate', gris, rect(14, 9.4, 29.5, 28), 2.1, 7.4, { j: [3, 9], ao: [0.9, 1] });
  franja([24.5, 9.36], [16, 9.36], 3.7, 5.4);
  t.muro('vidrio', [0.32, 0.4, 0.8], [[14, 11.4], [4.6, 11.4]], 2.1, 5.4); t.montantes([[14, 11.4], [4.6, 11.4]], 2.1, 5.4, { paso: 2, color: 0xb9bbb7 });
  for (const x of [5.4, 10.4]) t.caja('mate', blanco, x, 2.1, 8.6, x + 0.5, 5.4, 9.1, { sin: 'tb' });
  // antepecho corrido blanco de la primera planta y ventana en banda encima
  t.caja('mate', blanco, 4.4, 5.3, 8.4, 29.6, 7.1, 27, { fondo: true, techo: 0xcfc9bd });
  t.muro('vidrio', [0.3, 0.4, 0.5], [[29, 9.6], [4.4, 9.6]], 7.1, YP - 0.7); t.montantes([[29, 9.6], [4.4, 9.6]], 7.1, YP - 0.7, { paso: 2.2, color: 0x4b5153, f: 0.1 });
  // esquina de vidrio oscuro a doble altura
  const caja = rect(1.9, 8.8, 9, 18.2);
  t.muro('vidrio', [0.34, 0.45, 0.85], caja, 2.1, YP - 0.7, { cerrado: true }); t.montantes(caja, 2.1, YP - 0.7, { cerrado: true, paso: 1.9, color: 0x2f3537, a: 0.1 }); t.travesanos(caja, [5.6], { cerrado: true, h: 0.12, f: 0.08, color: 0x2f3537 });
  t.prisma('mate', gris, rect(13, 17.6, 29, 22.4), 2.1, YP - 0.7, { j: [3, 9] }); franja([12.95, 18.2], [12.95, 22], 5.6, 8.2);
  // cubierta con la piscina: canto blanco grueso, lámina turquesa casi a ras y borde estrecho
  const pis = [[0.6, 7.6], [25.4, 7.6], [25.4, 14], [20.6, 14], [20.6, 19], [0.6, 19]], agua = [[2, 9], [24.6, 9], [24.6, 13.4], [19.8, 13.4], [19.8, 17.7], [2, 17.7]];
  t.prisma('mate', 0xf8f6f1, pis, YP - 0.75, YP, { fondo: true, colorFondo: 0xc6c4bd, luzFondo: 0.4, sinTapa: true });
  t.tapa('mate', 0xf4f1ea, orientar(pis), YP, { huecos: [orientar(agua)] }); t.muro('mate', 0xdfeeea, orientar(agua).reverse(), YP - 0.3, YP, { cerrado: true });
  t.tapa('agua', 0x7fc2b4, orientar(agua), YP - 0.12);
  t.baranda([[25.2, 7.8], [0.8, 7.8], [0.8, 18.8], [20, 18.8]], YP, { vidrio: true, paso: 2.4, color: 0xc4c8c5 });
  // cuerpo alto blanco: peto trasero, bloque medio, torreta con remate terracota y ala baja
  t.prisma('mate', 0xe9e7e1, rect(22, 14, 35, 21.6), 2.1, 13.2, { j: [4.4, 9], techo: LADRILLO }); t.muro('mate', 0xf6f4ef, desfase(rect(22, 14, 35, 21.6), 0.1), 13.2, 13.7, { cerrado: true }); t.muro('mate', 0xc9c5bb, desfase(rect(22, 14, 35, 21.6), -0.2).reverse(), 13.2, 13.7, { cerrado: true }); t.tapa('mate', 0xf6f4ef, desfase(rect(22, 14, 35, 21.6), 0.1), 13.7, { huecos: [desfase(rect(22, 14, 35, 21.6), -0.2)] });
  t.prisma('mate', 0xf1efe9, rect(30, 9, 35.8, 14), 2.1, 15.7, { j: [3.1, 9], techo: LADRILLO }); t.muro('mate', 0xf6f4ef, rect(29.9, 8.9, 35.9, 14.1), 15.7, 16.1, { cerrado: true }); t.tapa('mate', 0xc58a6c, rect(29.9, 8.9, 35.9, 14.1), 16.1);
  t.muro('mate', 0x9b9c98, [[34.4, 8.96], [31, 8.96]], 9.5, 14.8, { j: [0.5, 9] });
  franja([29.95, 9.8], [29.95, 13.4], 14, 15, 0.6);
  t.prisma('mate', 0xe4e2dc, rect(35.8, 9.4, 41, 18), 2.1, 13.6, { j: [2.6, 9], techo: 0xd8c4a4 });
  t.cono('mateD', 0xeeece6, 26, 18.4, 2, 13.3, 0.4, 14.6, 14); t.maquina(30, 17.6, 2.6, 1.8, 1.3, 13.2);
  // sala sur: losa blanca volada sobre vidrio, con machón blanco en la esquina
  t.prisma('mate', 0xd9d7d0, rect(20, 22, 33, 42), 2.1, 5.2, { sinTapa: true }); t.muro('vidrio', [0.34, 0.45, 0.85], rect(20, 22, 33, 41), 5.2, 8.5, { cerrado: true }); t.montantes(rect(20, 22, 33, 41), 5.2, 8.5, { cerrado: true, paso: 2.4, color: 0xd6d8d4 });
  t.prisma('mate', 0xf8f7f3, [[17, 20.6], [36, 21.6], [35, 43], [18, 44]], 8.5, 8.95, { fondo: true, luzFondo: 0.6, techo: 0xf4f2ec });
  t.caja('mate', blanco, 18.6, 5.2, 40.4, 21, 8.5, 42.6, { sin: 'tb' }); for (const z of [25, 33]) t.caja('mate', blanco, 18.2, 5.2, z, 18.5, 8.5, z + 0.3, { sin: 'tb' });
  // podio de ladrillo sobre un frente bajo de vidrio, con canto blanco
  const pod = orientar([[0.6, 19], [0.6, 42], [5, 49.5], [20, 63], [27, 63], [27, 48], [20, 48], [20, 19]]), YB = 5.2;
  t.tapa('mate', LADRILLO, pod, YB, { j: [2.4, 2.4] }); t.muro('mate', 0xe6e1d7, pod, YB - 0.45, YB + 0.05, { cerrado: true }); t.tapa('mate', 0xb5b1a8, pod, YB - 0.45, { abajo: true, luz: 0.4 });
  const bajo = desfase(pod, -1.1);
  t.muro('mate', 0xbeb8ac, bajo, 1.9, YB - 0.45, { cerrado: true, j: [3, 9] }); t.muro('vidrio', [0.27, 0.4, 0.8], [[1.6, 19.4], [1.6, 40]], 2.2, YB - 0.5); t.montantes([[1.6, 19.4], [1.6, 40]], 2.2, YB - 0.5, { paso: 1.8, color: 0xd6d4cd, a: 0.14 });
  t.baranda([[0.8, 19.2], [0.8, 42], [5.1, 49.3], [20.1, 62.8], [26.8, 62.8]], YB, { paso: 2, color: 0x8b8e8c });
  // toldos blancos tensados sobre la terraza
  for (const [x, z, w, d] of [[6.4, 21.5, 5.2, 5.2], [7.2, 27.6, 5.2, 5.2], [8.2, 33.7, 5, 5], [15.4, 48.5, 3.6, 5]]) {
    const h = YB + 2.6, q = [[x, h, z + d], [x + w, h + 0.25, z + d], [x + w, h, z], [x, h + 0.25, z]];
    t.cara('mate', q, 0xf5f2ea); t.cara('mate', [...q].reverse().map(p => [p[0], p[1] - 0.04, p[2]]), 0xd8d3c8);
    for (const [a, b] of [[0, 0], [w, 0], [w, d], [0, d]]) t.caja('metalD', 0xb9bbb7, x + a - 0.04, YB, z + b - 0.04, x + a + 0.04, h + 0.1, z + b + 0.04, { sin: 'tb' });
  }
  for (let i = 0; i < 6; i++) mesa(t, 3.2 + (i % 2) * 1.2, 24 + i * 3.2, YB, false);
  // torre esbelta con dos bandejas desplazadas, sobre el muelle
  const tx = 3, tz = -18; t.caja('mate', 0xe9e8e4, tx - 0.65, 2, tz - 0.65, tx + 0.65, 17, tz + 0.65, { sin: 'b', j: [9, 3] });
  t.caja('mate', 0xf8f7f3, tx - 0.9, 16.4, tz - 3, tx + 2.4, 17.1, tz + 0.9); t.caja('mate', 0xd3d3ce, tx + 0.2, 14.8, tz - 2, tx + 1.8, 16.4, tz + 0.5);
  t.caja('mate', 0xf8f7f3, tx - 2.4, 12.3, tz - 0.9, tx + 0.9, 12.9, tz + 2.6); t.baranda([[tx - 2.3, tz - 0.8], [tx - 2.3, tz + 2.5], [tx + 0.8, tz + 2.5]], 12.9, { paso: 1.6, color: 0xb5b8b6 });

  // torre blanca junto a la pasarela: prisma con juntas horizontales y una cara de huecos en retícula
  const a = 61.5, b = 77.4, c = 68.4, d = 81, H = 15.6;
  t.prisma('mate', 0xd2d3d0, rect(a, b, c, d), 2, H, { j: [9, 2.7], techo: 0xb9b5ab });
  t.muro('mateD', 0x6f7577, [[a - 0.02, b + 0.5], [a - 0.02, d - 0.4]], 3, H - 0.6);
  for (let i = 0; i <= 8; i++) t.caja('mate', 0xf6f5f1, a - 0.35, 2.4 + i * 1.6, b, a, 3 + i * 1.6, d, { sin: 'e' });
  for (let i = 0; i <= 2; i++) { const z = b + (d - b - 0.4) * i / 2; t.caja('mate', 0xf6f5f1, a - 0.38, 2, z, a, H, z + 0.4, { sin: 'etb' }); }
  t.caja('mate', 0xf1efe9, a - 0.4, H, b - 0.2, c + 0.2, H + 0.35, d + 0.2, { techo: 0xc9c4b8 });
}

// Pérgola: malla de lamas blancas sobre patas metálicas finas. q = [frente inicio, frente fin, fondo fin, fondo inicio]
// en coordenadas del mundo, con planta de paralelogramo irregular
function pergola(t, q, y, vanos, rota = false) {
  t.marco(0, 0, 0);
  const g = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], P = (u, v) => g(g(q[0], q[1], u), g(q[3], q[2], u), v), D = (u, v, h) => { const p = P(u, v); return [p[0], h, p[1]]; };
  const fondo = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]), n = Math.max(4, Math.round(fondo / (t.baja ? 1.6 : 0.8)));
  for (let i = 0; i <= vanos; i++) {                           // pórticos: dos patas y viga
    const u = 0.03 + 0.94 * i / vanos; t.barra('metalD', 0x868d8e, D(u, 0, y + 0.3), D(u, 1, y + 0.3), 0.16, 0.24);
    if (i % 2 === 0 || vanos < 5) for (const v of [0.12, 0.88]) { const p = P(u, v); t.cilindro('mate', 0xe4e4df, p[0], p[1], 0.13, 2, y, 8, { sinTapa: true, luz: [0.3, 0.1] }); }
  }
  for (const v of [0.12, 0.88]) t.barra('metalD', 0x9da3a3, D(0, v, y - 0.05), D(1, v, y - 0.05), 0.12, 0.2);
  // lamas planas por vanos; en la pérgola grande cada vano va girado y decalado
  for (let i = 0; i < vanos; i++) for (let j = 0; j < n; j++) {
    const u0 = i / vanos, u1 = (i + 0.95) / vanos, s = rota ? (i % 2) * 0.5 : 0, v0 = (j + s) / n, k = rota ? 0.9 / n : 0, h = y + 0.2 + (rota ? 0.12 * (i % 2) : 0);
    if (v0 + k > 1.01) continue; t.barra('metal', rota ? 0xeaebe6 : 0xcdd2d0, D(u0, v0, h), D(u1, v0 + k, h), fondo / n * (rota ? 0.52 : 0.4), 0.05);
  }
}
export const PERGOLAS = [
  [[[76.9, 170.2], [45.7, 168.6], [51.8, 187], [74.9, 182.7]], 7.8, 9, true],
  [[[43, 226], [25.6, 226.5], [29, 240], [44, 234.4]], 7, 5],
  [[[17.2, 229.8], [-6.8, 234.4], [-8.6, 241], [22.6, 240.2]], 7, 7],
  [[[11.3, 267], [-4.5, 283.5], [-3.2, 289], [14, 277.2]], 7.3, 6], [[[2.7, 282.4], [-11.9, 297.8], [-10.1, 302.6], [9.8, 294.8]], 7.3, 5],
  [[[-17.6, 263.4], [-27.5, 269.5], [-23.6, 275.8], [-15.7, 271.4]], 6.6, 4],
];
export function jardin(t) { for (const p of PERGOLAS) pergola(t, ...p); }

// Terraza de ladrillo (marco del Maremagnum): nace a ras de la explanada y sube en cuña hacia el agua
// sobre un cuerpo de una planta acristalado
const TX = [-51, 2], TZ = [-32.5, 8.5], alto = x => 2.1 + 3.1 * (TX[1] - x) / (TX[1] - TX[0]);
const TERRAZA = [[TX[0], TZ[0]], [6, TZ[0]], [2, TZ[1]], [TX[0], TZ[1] + 0.8]];
// Cota de la terraza en un punto del mundo (null fuera): para apoyar gente u objetos
export function alturaTerraza(X, Z) {
  const dx = X + 57.4, dz = Z - 334.2, x = dx * 0.8577 + dz * 0.5142, z = -dx * 0.5142 + dz * 0.8577;
  return x > TX[0] && x < TX[1] && z > TZ[0] && z < TZ[1] ? alto(x) : null;
}
export function explanada(t) {
  t.marco(-57.4, 334.2);
  const [x0, x1] = TX, [z0, z1] = TZ, y = x => Math.max(2.03, alto(x)), G = 0.42;
  t.tapa('mate', LADRILLO, orientar(TERRAZA), x => y(x), { j: [3, 3] });
  t.tapa('mate', 0x9d9a93, orientar([[x0, z0], [-16, z0], [-16, z1], [x0, z1 + 0.8]]), x => y(x) - G, { abajo: true, luz: 0.55 });
  // canto metálico gris por los tres lados libres
  const canto = (a, b, c) => t.cara('metal', [[a[0], y(a[0]) - G, a[1]], [b[0], y(b[0]) - G, b[1]], [b[0], y(b[0]) + 0.1, b[1]], [a[0], y(a[0]) + 0.1, a[1]]], c);
  canto([6, z0], [x0, z0], 0x59676d); canto([x0, z0], [x0, z1 + 0.8], 0xc3c4c0); canto([x0, z1 + 0.8], [2, z1], 0x596064);
  t.barra('metal', 0x8d9698, [x0 + 0.1, y(x0) + 0.1, z0 + 0.15], [6, y(6) + 0.1, z0 + 0.15], 0.3, 0.06); t.barra('metal', 0xd2d2cd, [x0 + 0.15, y(x0) + 0.1, z0], [x0 + 0.15, y(x0) + 0.1, z1 + 0.8], 0.35, 0.06); t.barra('metal', 0x3d4345, [x0, y(x0) + 0.1, z1 + 0.75], [2, y(2) + 0.1, z1 - 0.05], 0.18, 0.1);
  // frentes de vidrio retranqueados bajo el vuelo
  const paso = 3, pz = z0 + 1.1, pz1 = z1 - 0.4;
  for (let x = x0 + 1.6; x < -14; x += paso) {
    const b = Math.min(x + paso, -14), ya = y(x) - G, yb = y(b) - G;
    t.cara('vidrio', [[b, 2.02, pz], [x, 2.02, pz], [x, ya, pz], [b, yb, pz]], [0.3, 0.4, 0.8], { uv: [[b, 0], [x, 0], [x, ya - 2], [b, yb - 2]] });
    t.cara('mate', [[x, 2.02, pz1], [b, 2.02, pz1], [b, yb, pz1], [x, ya, pz1]], 0x8b8c88);
    t.caja('metal', 0x5d676a, x - 0.08, 2, pz - 0.12, x + 0.08, ya, pz, { sin: 'tb' });
  }
  const fr = [[x0 + 1.6, pz], [x0 + 1.6, pz1]]; t.muro('vidrio', [0.27, 0.4, 0.9], fr, 2.02, y(x0 + 1.6) - G); t.montantes(fr, 2.02, y(x0 + 1.6) - G, { paso: 2.6, color: 0x5d676a, a: 0.12 });
  t.caja('mate', 0xd9dad6, x0 + 0.5, 2, z0 + 0.4, x0 + 2.2, y(x0) - G, z0 + 3.4, { sin: 'tb', j: [9, 9] });

  // siete costillas curvas de acero oscuro: rectas al nacer y vencidas hacia el sur en la punta
  for (const [x, z, H, v] of [[-12.9, -15, 5.6, 3.1], [-7.4, -4.1, 9.2, 3], [-19, -11.4, 6, 3.6], [-13.6, -0.5, 9, 3], [-23.3, -4, 6, 3.4], [-22.6, 2.4, 9, 2.9], [-31.4, 5.2, 8.6, 3]]) {
    const n = t.baja ? 6 : 14, b = y(x), P = k => { const s = v * Math.max(0, k - 0.25) ** 1.7 / 0.613; return [x - s * 0.72, b - 0.1 + H * (k - 0.1 * k ** 3) / 0.9, z + s * 0.72]; };
    for (let i = 0; i < n; i++) t.barra('mate', 0x68493f, P(i / n), P((i + 1) / n + 0.012), 0.62 - 0.12 * i / n, 0.78 - 0.2 * i / n);
    t.cilindro('mateD', 0x5b5653, x, z, 0.7, b - 0.2, b + 0.08, 14);
  }
  // dos casetas blancas, marquesina de dos alas y dos carruseles de toldo a rayas
  t.caja('mate', 0xe6e6e1, 10.5, 2, -11.4, 16.2, 4.9, -6, { sin: 'b', j: [1.9, 9] }); t.caja('mate', 0xf6f5f1, 10.3, 4.9, -11.6, 16.4, 5.05, -5.8);
  t.caja('mate', 0xc9b59a, 10.5, 2, -5.6, 16.2, 4.9, -0.8, { sin: 'b', j: [1.7, 9] }); t.caja('mate', 0xf6f5f1, 10.3, 4.9, -5.8, 16.4, 5.05, -0.6);
  for (const [dx, h, a, b] of [[0, 3.9, -12.4, -8.4], [0.6, 4.9, -8.6, -4.8]]) { t.caja('mate', 0xf3f0e9, 49 + dx, h, a, 61 + dx, h + 0.22, b, { luz: [0.6, 0.1] }); for (const x of [50, 60]) t.caja('metal', 0xaeb0ac, x + dx - 0.07, 2, (a + b) / 2 - 0.07, x + dx + 0.07, h, (a + b) / 2 + 0.07, { sin: 'tb' }); }
  t.caja('mateD', 0xa98a6c, 51, 2, -9.4, 60, 3.05, -8.4, { j: [0.3, 9] });
  for (const [x, z] of [[34.6, -9.4], [84.5, -5.6]]) carrusel(t, x, z);
  grua(t);
}

function carrusel(t, x, z) {
  t.cilindro('mate', 0xa98873, x, z, 3.7, 2, 2.3, 28); const n = 16, r = 4.1, ye = 4.7, yt = 7.4;
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; t.cilindro('metal', 0xc9bfae, x + Math.cos(a) * 3.3, z + Math.sin(a) * 3.3, 0.07, 2.3, ye, 8, { sinTapa: true }); }
  t.cono('mate', [0xf1ebdf, 0x9c8474], x, z, r, ye, 0.25, yt, n, { luz: [0.35, 0.1] }); t.muro('mate', 0xe6dccb, circulo(x, z, r, 32), ye - 0.4, ye, { cerrado: true, suave: true, luz: [0.5, 0.3] });
  t.tapa('mate', 0xb9a78f, circulo(x, z, r, 32), ye - 0.35, { abajo: true, luz: 0.9 }); t.cilindro('mate', 0x8d7462, x, z, 1.5, 2.3, ye, 16, { luz: [0.7, 0.5], sinTapa: true }); t.cilindro('mateD', 0xe6dccb, x, z, 0.3, yt, yt + 0.5, 8);
}

// Grúa azul del varadero, junto al cantil: mástil, pluma y perfil corto que cuelga de la punta
function grua(t) {
  const x = -51.3, z = -101, A = 0x446a80;
  t.caja('mateD', 0x9b9a95, x - 0.9, 2, z - 0.9, x + 0.9, 2.35, z + 0.9); t.caja('metal', A, x - 0.45, 2.3, z - 0.45, x + 0.45, 14, z + 0.45, { sin: 'b' });
  t.barra('metal', A, [x, 13.7, z + 0.4], [x, 13.7, z - 7.4], 0.6, 0.75); t.barra('metal', A, [x, 11.8, z], [x, 13.4, z - 1.8], 0.3); t.barra('metal', A, [x, 13.7, z - 7.1], [x, 12.2, z - 7.1], 0.45);
  t.caja('metal', 0xb39c55, x - 0.48, 6, z - 0.48, x + 0.48, 7.2, z + 0.48, { sin: 'tb' }); t.barra('metalD', 0x3a3f41, [x, 12.2, z - 7.1], [x, 8.8, z - 7.1], 0.07);
}
