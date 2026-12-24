// Maremagnum: caja baja de vidrio oscuro con canto blanco fino, cubierta beige con equipos desordenados
// y cuña acristalada con placas. Marco local: origen en la esquina norte, x hacia el este, z hacia el sur.
import { azar, dentro } from '../nucleo/util.js';
import { orientar, rect, desfase } from './vecinos_piezas.js';

const GRAVA = 0xb9a98f, PERFIL = 0x23282a, W = 103.6, L = 120.7, YT = 17.3, Y0 = YT - 0.14;
// Cuña: pie bajo (a, b) y extremo alto (c, d); la cara larga a-d mira al muelle oeste
const CU = { a: [49, 39.6], b: [66.3, 40.9], c: [65.5, 90], d: [56.5, 92.4], y: 31.6 };

export function maremagnum(t) {
  t.marco(-57.4 + 3.5 * 0.8577 - 4 * 0.5142, 334.2 + 3.5 * 0.5142 + 4 * 0.8577, 0.5139);
  const p = rect(1.7, 1.7, W - 1.7, L - 1.7), z0 = rect(2.6, 2.6, W - 2.6, L - 2.6);
  // Planta baja algo retranqueada y dos plantas de vidrio muy oscuro
  t.prisma('mate', 0xa89d8a, rect(1.2, 1.2, W - 1.2, L - 1.2), 1.7, 2.18);
  t.muro('vidrio', [0.45, 0.6, 0.75], z0, 2.18, 6.8, { cerrado: true });
  t.muro('vidrio', [0.485, 0.6, 0.42], p, 6.8, YT - 0.8, { cerrado: true });
  t.tapa('mate', 0x6f6d69, p, 6.8, { abajo: true, luz: 0.7 });
  t.montantes(z0, 2.18, 6.8, { cerrado: true, paso: 3, a: 0.12, f: 0.14, color: PERFIL, m: 'mate' });
  t.montantes(p, 6.8, YT - 0.8, { cerrado: true, paso: t.baja ? 6 : 3, a: 0.09, f: 0.16, color: PERFIL, m: 'mate' });
  t.travesanos(p, [6.9, 11.6], { cerrado: true, h: 0.22, f: 0.12, color: PERFIL, m: 'mate' });
  t.travesanos(p, [9.2, 14.1], { cerrado: true, h: 0.08, f: 0.1, color: PERFIL, m: 'mate' });
  // paños blancos lisos de la planta baja (en la imagen llevan rótulos: aquí, sin texto)
  const F = 2.45, pano = (a, b, y0 = 2.5, y1 = 5) => t.caja('mate', 0xd6d8d6, a, y0, F - 0.12, b, y1, F, { j: [4.2, 9], luz: [0.35, 0.15] });
  for (const [a, b] of [[8, 13], [14.4, 20], [21.6, 32.5], [58, 71]]) pano(a, b);
  pano(75, 81, 2.7, 4.6); pano(84, 101, 3.2, 5.6);
  // paño claro de acceso y franjas de puertas de la fachada al muelle oeste
  for (const [a, b] of [[28, 34], [62, 70]]) for (let z = a; z < b; z += 2) t.caja('metal', 0x8b9192, F - 0.1, 2.2, z, F, 4.9, z + 0.14, { sin: 'e' });

  // Cubierta: canto blanco fino y sofito achaflanado
  const c = rect(-0.6, -0.6, W + 0.6, L + 0.6), ci = desfase(c, -0.5);
  t.muro('mate', 0xf8f6f1, c, YT - 0.5, YT + 0.14, { cerrado: true, luz: [0.12, 0.12] });
  t.tapa('mate', 0xf8f6f1, c, YT + 0.14, { huecos: [ci] });
  t.muro('mate', 0xb9b2a6, [...ci].reverse(), Y0, YT + 0.14, { cerrado: true });
  t.tapa('mate', GRAVA, ci, Y0, { j: [9, 9] });
  const s = desfase(c, -2.3);
  c.forEach((a, i) => { const b = c[(i + 1) % 4], d = s[(i + 1) % 4], e = s[i]; t.cara('mate', [[a[0], YT - 0.5, a[1]], [e[0], YT - 0.85, e[1]], [d[0], YT - 0.85, d[1]], [b[0], YT - 0.5, b[1]]], 0xbdbbb5, { luz: [0.05, 0.4, 0.4, 0.05] }); });
  // tablero en resalte de la franja delantera, como un camino de losa algo más claro
  t.tapa('mateD', 0xc0b199, rect(2.5, 2.5, 12, L - 3), Y0 + 0.05, { j: [9, 4] }); t.tapa('mateD', 0xc0b199, rect(12, 2.5, W - 3, 10), Y0 + 0.05, { j: [4, 9] });

  cuna(t); volumenBajo(t); equipos(t);
}

function cuna(t) {
  const { a, b, c, d, y: yc } = CU, ya = Y0 + 0.3, e = 0.5, P = (q, y) => [q[0], y, q[1]];
  const cota = (x, z) => ya + (yc - ya) * (z - a[1]) / (d[1] - a[1]);
  // caras verticales de vidrio verde oscuro, con carpintería clara que sigue la pendiente
  const lado = (p, q) => {
    const Lp = Math.hypot(q[0] - p[0], q[1] - p[1]), hp = cota(...p), hq = cota(...q);
    t.cara('vidrio', [P(p, Y0), P(q, Y0), P(q, hq), P(p, hp)], [0.31, 0.5, 0.42], { uv: [[0, 0], [Lp, 0], [Lp, hq - Y0], [0, hp - Y0]] });
    const nx = -(q[1] - p[1]) / Lp, nz = (q[0] - p[0]) / Lp, k = Math.round(Lp / 4.4), at = (f, w) => [p[0] + (q[0] - p[0]) * f + nx * w, p[1] + (q[1] - p[1]) * f + nz * w];
    for (let i = 0; i <= k; i++) { const m = at(i / k, 0.08); if (cota(...m) - Y0 > 0.6) t.barra('mate', 0x6f7d7b, [m[0], Y0, m[1]], [m[0], cota(...m), m[1]], 0.1, 0.16); }
    // horizontales que en la cara larga suben en paralelo a la cubierta, como en la imagen
    if (Lp > 30) for (let i = 1; i < 5; i++) { const g = i / 5, s0 = at(0.02, 0.08), s1 = at(1, 0.08); t.barra('mate', 0x6f7d7b, [s0[0], Y0 + (cota(...s0) - Y0) * g, s0[1]], [s1[0], Y0 + (cota(...s1) - Y0) * g, s1[1]], 0.1, 0.1); }
    else for (let y = Y0 + 3; y < Math.min(hp, hq) - 0.5; y += 3) { const m = at(0, 0.08), n = at(1, 0.08); t.barra('mate', 0x6f7d7b, [m[0], y, m[1]], [n[0], y, n[1]], 0.1, 0.1); }
  };
  lado(a, d); lado(d, c); lado(c, b);
  // losa inclinada de canto claro muy fino
  const f = desfase(orientar([a, b, c, d]), 0.35);
  t.tapa('mate', 0x47505e, f, (x, z) => cota(x, z) + e); t.tapa('mate', 0xb5b5b0, f, (x, z) => cota(x, z), { abajo: true });
  f.forEach((p, i) => { const q = f[(i + 1) % 4]; t.cara('mate', [P(p, cota(...p)), P(q, cota(...q)), P(q, cota(...q) + e), P(p, cota(...p) + e)], 0xbfc3c2); });
  // placas a ras de la pendiente, en bandas largas
  const nx = 6, nz = t.baja ? 12 : 34, g = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k], L4 = (u, v) => g(g(a, b, u), g(d, c, u), v), H = q => [q[0], cota(...q) + e + 0.08, q[1]];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const u0 = 0.02 + i * 0.16, u1 = u0 + 0.155, v0 = 0.01 + j * 0.98 / nz, v1 = v0 + 0.968 / nz;
    t.cara('placas', [H(L4(u0, v1)), H(L4(u1, v1)), H(L4(u1, v0)), H(L4(u0, v0))], 0xb9bdc2, { uv: [[0, 0], [6, 0], [6, 3], [0, 3]] });
  }
}

// Cuerpo bajo contiguo a la cuña: frente de vidrio, azotea con equipos y dos planos claros plegados contra ella
function volumenBajo(t) {
  const y1 = Y0 + 4.1, q = orientar([[66, 43], [100, 43], [100, 91], [66, 91]]);
  t.muro('vidrio', [0.41, 0.5, 0.4], q, Y0, y1, { cerrado: true }); t.montantes(q, Y0, y1, { cerrado: true, paso: 4, color: 0x3f4748, m: 'metal' });
  t.prisma('mate', 0xd5cfc2, desfase(q, 0.25), y1, y1 + 0.35, { techo: 0xd8cfbe, jt: [9, 9] });
  // plano claro que asciende contra la cuña; por delante deja un triángulo oscuro abierto
  const y = y1 + 0.36, A = [66.4, y, 56], B = [66.4, y + 4.4, 56], C = [88, y, 58], D = [92, y, 90], E = [65.6, 28.6, 90];
  t.cara('mate', [B, E, C], 0xd9cfbd); t.cara('mate', [C, E, D], 0xe0d7c6); t.cara('mate', [D, E, [65.6, y, 90]], 0xc3bbab);
  t.cara('metal', [C, A, B], 0x3c4446, { luz: [0.4, 0.4, 0.4] });
  if (t.baja) return;
  const r = azar(77);
  for (let i = 0; i < 26; i++) { const x = 72 + r() * 24, z = 45 + r() * (x > 92 ? 60 : 16); if ((x < 90 && z > 53) || z > 84) continue; const w = 1 + r() * 2.2; t.caja('mateD', [0xe6e4de, 0xc7c8c4, 0xd6d1c6][i % 3], x, y1 + 0.3, z, x + w, y1 + 1 + r() * 1.6, z + 0.8 + r() * 1.8, { sin: 'b', j: [9, 0.3] }); }
  t.caja('mateD', 0x6d7071, 93, y1 + 0.3, 82, 98.6, y1 + 2.9, 89.6, { sin: 'b', techo: 0xe3dfd6 });
}

function equipos(t) {
  const y = Y0, r = azar(41), gris = [0xc9c5bb, 0xdedacf, 0x9b9a94, 0xe6e1d5, 0x75746f, 0xc7bba7], pie = [CU.a, CU.b, CU.c, CU.d];
  const libre = (x, z, m = 1) => !dentro(desfase(orientar(pie), m), x, z) && !(x > 64 - m && z > 42 - m && z < 92 + m);
  // Nube irregular de máquinas, cajas y conductos: densidad que decae hacia los bordes de cada zona
  const nube = (n, x0, z0, x1, z1, grande = 0.35) => {
    const pu = []; if (t.baja) n = Math.round(n * 0.35);
    for (let k = 0; k < n * 4 && pu.length < n; k++) {
      const x = x0 + (x1 - x0) * r(), z = z0 + (z1 - z0) * r(), g = r() < grande, w = g ? 2.2 + r() * 3.2 : 0.7 + r() * 1.5, d = g ? 1.6 + r() * 1.4 : 0.7 + r() * 1.2;
      if (!libre(x + w / 2, z + d / 2, 1.6) || pu.some(q => x < q[2] + 0.2 && x + w > q[0] - 0.2 && z < q[3] + 0.2 && z + d > q[1] - 0.2)) continue;
      pu.push([x, z, x + w, z + d]); const c = gris[Math.floor(r() * 6)], h = g ? 1.4 + r() * 1.6 : 0.5 + r() * 1.3;
      if (g) t.maquina(x, z, w, d, h, y, c);
      else if (r() < 0.3) t.cilindro('mateD', c, x + 0.4, z + 0.4, 0.28 + r() * 0.3, y, y + h + 0.5, 8);
      else t.caja('mateD', c, x, y, z, x + w, y + h, z + d, { sin: 'b', j: [9, 0.35] });
      if (!t.baja && r() < 0.3) { const l = 2 + r() * 5, o = r() < 0.5; t.caja('mateD', 0xc9c6bd, x, y + 0.35, z + d, x + (o ? l : 0.45), y + 0.75, z + d + (o ? 0.45 : l), { j: [1.5, 9] }); }
    }
  };
  nube(120, 40, 13, 98, 38); nube(36, 74, 26, 101, 41, 0.75); nube(55, 24, 52, 42, 96, 0.3); nube(14, 14, 60, 24, 92, 0.1); nube(12, 30, 100, 60, 114, 0.2);
  // hilera de grandes unidades claras contra el cuerpo bajo
  for (let i = 0; i < 9; i++) t.maquina(68 + i * 3.6, 38.6, 3, 2.4, 2.9, y, i % 3 ? 0xcfd3cf : 0xb9b9b2);
  // cajón largo de hormigón junto al pie de la cuña, castillete y caseta del fondo
  t.caja('mate', 0xb9a58c, 40, y, 44, 43.6, y + 2.6, 57, { sin: 'b', j: [9, 1.3], techo: 0xcfc3ae });
  t.caja('mateD', 0x5d6365, 35, y, 55, 38, y + 2.4, 59.5, { sin: 'b', j: [0.8, 9], techo: 0xd8d4ca });
  t.caja('mateD', 0x9a958a, 52, y, 100, 60, y + 3, 109, { sin: 'b', j: [1.4, 9], techo: 0xcac2b4 }); t.caja('mateD', 0x7b7d7b, 47, y, 103, 51.6, y + 2.2, 111, { sin: 'b', j: [1, 9] });
  // canaletas oscuras que cruzan la grava hacia el pie de la cuña
  t.barra('mateD', 0x5d5a54, [62, y + 0.2, 36], [44, y + 0.2, 35], 0.6, 0.4); t.barra('mateD', 0x5d5a54, [44, y + 0.2, 35], [38, y + 0.2, 20], 0.4, 0.3);
}
