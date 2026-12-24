// Texturas de la vegetación, dibujadas en canvas: ramilletes de hojas con alfa, palmas, flores y cortezas.
// Van todas en una textura de capas (sampler2DArray): un solo material para todas las especies.
import * as THREE from 'three';
import { azar } from '../nucleo/util.js';

export const CAPA = {
  olivo: 0, encina: 1, frondoso: 2, jacaranda: 3, naranjo: 4, pino: 5, palma: 6, abanico: 7, lentisco: 8, lavanda: 9,
  santolina: 10, adelfa: 11, graminea: 12, tapizante: 13, tipuana: 14, madrono: 15, albizia: 16, retama: 17, jara: 18, corteza: 19, estipe: 20, estipeLiso: 21,
};
export const PRIMERA_CORTEZA = CAPA.corteza;
const N = 512, UMBRAL = 0.4;

const tono = (c, k) => `rgb(${c.map(v => Math.max(0, Math.min(255, Math.round(v * k)))).join(',')})`;
const mezcla = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Una hoja: dos mitades con distinta luz y nervio central
function hoja(g, x, y, ang, largo, ancho, color, k, nervio = 1.25) {
  g.save(); g.translate(x, y); g.rotate(ang);
  const w = ancho / 2;
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(s * w * 1.25, -largo * 0.28, s * w * 1.05, -largo * 0.72, 0, -largo);
    g.closePath(); g.fillStyle = tono(color, k * (s < 0 ? 0.88 : 1.1)); g.fill();
  }
  if (ancho > 5) { g.strokeStyle = tono(color, k * nervio); g.lineWidth = Math.max(0.8, ancho * 0.06); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -largo * 0.94); g.stroke(); }
  g.restore();
}
const trazo = (g, ps, ancho, color) => { g.strokeStyle = color; g.lineWidth = ancho; g.lineCap = 'round'; g.beginPath(); g.moveTo(ps[0], ps[1]); g.quadraticCurveTo(ps[2], ps[3], ps[4], ps[5]); g.stroke(); };

// Ramillete: ramitas que salen de la base y se abren (o, con `suelto`, repartidas por la tarjeta para que no parezca una hoja gigante), con hojas a los lados. De atrás (oscuro) hacia delante (claro).
function ramillete(g, r, o) {
  const { colores, largo, ancho, ramas = 15, paso = 15, abre = 0.95, tallo = [88, 76, 58], capas = 3, suelto = 0 } = o;
  for (let c = 0; c < capas; c++) {
    const luz = 0.6 + 0.42 * c / Math.max(1, capas - 1);
    for (let i = 0; i < ramas; i++) {
      const a = (i / (ramas - 1) - 0.5) * 2 * abre * 1.55 + (r() - 0.5) * 0.35, L = N * (0.5 + 0.4 * r()) * (1 - 0.14 * Math.abs(a)) * (1 - 0.52 * suelto);
      const giro = r() * 6.283, lejos = suelto * N * 0.27 * Math.sqrt(r()), x0 = N / 2 + (r() - 0.5) * 60 + Math.cos(giro) * lejos, y0 = N * (0.74 - 0.12 * suelto) + (r() - 0.5) * 70 + Math.sin(giro) * lejos;
      let x1 = x0 + Math.sin(a) * L, y1 = y0 - Math.cos(a) * L * 0.86;
      x1 = Math.max(largo * 0.8, Math.min(N - largo * 0.8, x1)); y1 = Math.max(largo * 0.95, Math.min(N - largo * 0.8, y1));
      const mx = (x0 + x1) / 2 + (r() - 0.5) * 70, my = (y0 + y1) / 2 + (r() - 0.5) * 50;
      trazo(g, [x0, y0, mx, my, x1, y1], 2.4, tono(tallo, luz));
      const pasos = Math.floor(L / paso);
      for (let j = 2; j <= pasos; j++) {
        const t = j / pasos, u = 1 - t, x = u * u * x0 + 2 * u * t * mx + t * t * x1, y = u * u * y0 + 2 * u * t * my + t * t * y1;
        const dx = 2 * u * (mx - x0) + 2 * t * (x1 - mx), dy = 2 * u * (my - y0) + 2 * t * (y1 - my), dir = Math.atan2(dx, -dy);
        for (const s of j === pasos ? [0] : [-1, 1]) {
          if (r() < 0.12) continue;
          const col = colores[Math.floor(r() * colores.length)], k = luz * (0.78 + 0.44 * r());
          hoja(g, x, y, dir + s * (0.55 + 0.6 * r()), largo * (0.7 + 0.5 * r()), ancho * (0.75 + 0.45 * r()), col, k);
        }
      }
    }
    o.extra?.(g, r, luz, c);
  }
}
// Rama suelta: un tallo con ramitas alternas y hojas por pares, con aire entre ellas. Es lo que deja ver el cielo a través de la copa
function rama(g, r, { colores, largo, ancho, ramitas = 9, paso = 17, tallo = [104, 94, 76], capas = 2, alza = 0.62 }) {
  for (let c = 0; c < capas; c++) {
    const luz = capas < 2 ? 1 : 0.62 + 0.4 * c / (capas - 1), tuerce = (r() - 0.5) * 90, tx = u => N / 2 + tuerce * Math.sin(u * 2.6) * (c ? 1 : -1), ty = u => N * (0.97 - alza * u);
    trazo(g, [tx(0), ty(0), tx(0.5), ty(0.5), tx(1), ty(1)], 5, tono(tallo, luz));
    for (let i = 0; i <= ramitas; i++) {
      const u = 0.1 + 0.9 * i / ramitas, fin = i === ramitas, lado = i % 2 ? 1 : -1, a = fin ? (r() - 0.5) * 0.5 : lado * (1.25 - 0.55 * u + (r() - 0.5) * 0.5), L = N * (0.44 - 0.14 * u) * (0.6 + 0.5 * r());
      const x0 = tx(u), y0 = ty(u), x1 = Math.max(largo, Math.min(N - largo, x0 + Math.sin(a) * L)), y1 = Math.max(largo, Math.min(N - largo * 0.6, y0 - Math.cos(a) * L * 0.9)), mx = (x0 + x1) / 2 + (r() - 0.5) * 34, my = (y0 + y1) / 2 - 14 * r();
      trazo(g, [x0, y0, mx, my, x1, y1], 2.6, tono(tallo, luz));
      const pasos = Math.max(3, Math.floor(L / paso));
      for (let j = 1; j <= pasos; j++) {
        const t = j / pasos, v = 1 - t, x = v * v * x0 + 2 * v * t * mx + t * t * x1, y = v * v * y0 + 2 * v * t * my + t * t * y1, dir = Math.atan2(2 * v * (mx - x0) + 2 * t * (x1 - mx), -(2 * v * (my - y0) + 2 * t * (y1 - my)));
        for (const s of j === pasos ? [0] : [-1, 1]) if (r() > 0.1) hoja(g, x, y, dir + s * (0.5 + 0.55 * r()), largo * (0.72 + 0.45 * r()), ancho * (0.75 + 0.4 * r()), colores[Math.floor(r() * colores.length)], luz * (0.76 + 0.48 * r()));
      }
    }
  }
}
const flor = (g, x, y, R, col, k, petalos, centro) => {
  for (let i = 0; i < petalos; i++) { const a = i / petalos * 6.283; g.fillStyle = tono(col, k * (0.9 + 0.12 * Math.sin(a))); g.beginPath(); g.ellipse(x + Math.cos(a) * R * 0.55, y + Math.sin(a) * R * 0.55, R * 0.52, R * 0.36, a, 0, 6.3); g.fill(); }
  if (centro) { g.fillStyle = tono(centro, k); g.beginPath(); g.arc(x, y, R * 0.24, 0, 6.3); g.fill(); }
};
const enCopa = r => { const a = r() * 6.283, d = Math.sqrt(r()) * N * 0.4; return [N / 2 + Math.cos(a) * d, N * 0.47 + Math.sin(a) * d * 0.98]; };

const DIBUJO = {
  olivo: (g, r) => rama(g, r, { colores: [[112, 122, 92], [126, 134, 104], [98, 110, 80], [160, 166, 142], [138, 146, 116]], largo: 62, ancho: 14, ramitas: 7, paso: 25, alza: 0.7 }),
  encina: (g, r) => rama(g, r, { colores: [[90, 104, 66], [102, 116, 74], [78, 92, 58], [120, 128, 86], [110, 120, 76]], largo: 50, ancho: 23, ramitas: 8, paso: 27, alza: 0.7 }),
  frondoso: (g, r) => rama(g, r, { colores: [[80, 98, 58], [92, 110, 66], [70, 86, 52], [112, 126, 78]], largo: 50, ancho: 26, ramitas: 9, paso: 24, alza: 0.7 }),
  tipuana: (g, r) => rama(g, r, { colores: [[122, 140, 74], [138, 154, 84], [108, 126, 66], [154, 166, 98]], largo: 42, ancho: 18, ramitas: 9, paso: 20, alza: 0.7 }),
  jacaranda: (g, r) => ramillete(g, r, { colores: [[160, 148, 174], [174, 162, 188], [146, 134, 160], [190, 180, 202], [130, 130, 104]], largo: 27, ancho: 16, ramas: 11, paso: 13 }),
  naranjo: (g, r) => ramillete(g, r, {
    colores: [[88, 104, 62], [102, 118, 70], [78, 94, 58], [120, 134, 80]], largo: 40, ancho: 18, ramas: 11, paso: 17,
    extra: (g, r, k, c) => { if (c !== 1) return; for (let i = 0; i < 4; i++) { const [x, y] = enCopa(r), G = g.createRadialGradient(x - 7, y - 8, 2, x, y, 23); G.addColorStop(0, tono([232, 158, 66], k + 0.1)); G.addColorStop(1, tono([190, 98, 28], k)); g.fillStyle = G; g.beginPath(); g.arc(x, y, 21, 0, 6.3); g.fill(); } },
  }),
  madrono: (g, r) => rama(g, r, { colores: [[80, 98, 64], [94, 112, 74], [70, 88, 56], [116, 130, 92], [104, 118, 82]], largo: 66, ancho: 26, ramitas: 8, paso: 30, alza: 0.7 }),
  albizia: (g, r) => ramillete(g, r, {
    colores: [[92, 112, 64], [106, 126, 74], [82, 100, 58]], largo: 26, ancho: 10, ramas: 13, paso: 10,
    extra: (g, r, k, c) => { if (c !== 2) return; for (let i = 0; i < 13; i++) { const [x, y0] = enCopa(r), y = y0 * 0.85; for (let j = 0; j < 40; j++) { const a = r() * 6.283, L = 20 + 18 * r(); g.strokeStyle = tono(mezcla([222, 112, 76], [238, 160, 116], r()), k); g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L * 0.8); g.stroke(); } } },
  }),
  adelfa: (g, r) => ramillete(g, r, {
    colores: [[104, 116, 80], [118, 129, 90], [94, 106, 74]], largo: 60, ancho: 12, ramas: 11, paso: 17,
    extra: (g, r, k, c) => { if (c) for (let i = 0; i < 4; i++) { const [x, y] = enCopa(r); for (let j = 0; j < 6; j++) flor(g, x + (r() - 0.5) * 50, y - 14 + (r() - 0.5) * 42, 12, [226, 219, 208], k * (0.86 + 0.14 * r()), 5, [214, 200, 150]); } },
  }),
  lentisco: (g, r) => rama(g, r, { colores: [[90, 104, 66], [106, 118, 76], [78, 92, 58], [130, 134, 90]], largo: 44, ancho: 17, ramitas: 10, paso: 19, alza: 0.7 }),
  santolina: (g, r) => ramillete(g, r, {
    colores: [[138, 140, 110], [152, 153, 120], [122, 126, 96]], largo: 26, ancho: 6, ramas: 14, paso: 10,
    extra: (g, r, k, c) => { if (c) for (let i = 0; i < 34; i++) { const [x, y0] = enCopa(r), y = y0 * 0.9; g.fillStyle = tono([188, 168, 84], k * (0.78 + 0.3 * r())); g.beginPath(); g.ellipse(x, y, 10, 7.5, 0, 0, 6.3); g.fill(); g.fillStyle = tono([208, 192, 112], k); g.beginPath(); g.ellipse(x - 1, y - 2, 6, 4, 0, 0, 6.3); g.fill(); } },
  }),
  // Retama en flor: verde oliva cubierto de amarillo
  retama: (g, r) => ramillete(g, r, {
    colores: [[118, 122, 62], [134, 134, 70], [104, 110, 58]], largo: 26, ancho: 9, ramas: 13, paso: 12,
    extra: (g, r, k, c) => { for (let i = 0; i < 26 + 20 * c; i++) { const [x, y0] = enCopa(r), y = y0 * 0.92; for (let j = 0; j < 7; j++) { g.fillStyle = tono(mezcla([196, 148, 44], [226, 186, 82], r()), k * (0.8 + 0.3 * r())); g.beginPath(); g.ellipse(x + (r() - 0.5) * 34, y + (r() - 0.5) * 26, 7, 5.5, r() * 3, 0, 6.3); g.fill(); } } },
  }),
  // Jara: mata verde con ramos de flor blanca
  jara: (g, r) => ramillete(g, r, {
    colores: [[92, 106, 70], [106, 118, 80], [80, 94, 62]], largo: 34, ancho: 13, ramas: 13, paso: 14,
    extra: (g, r, k, c) => { if (c) for (let i = 0; i < 9; i++) { const [x, y] = enCopa(r); for (let j = 0; j < 7; j++) flor(g, x + (r() - 0.5) * 62, y - 8 + (r() - 0.5) * 50, 13, [234, 228, 218], k * (0.86 + 0.14 * r()), 5, [206, 186, 120]); } },
  }),
  // Penachos de acículas
  pino(g, r) {
    for (let c = 0; c < 3; c++) for (let i = 0; i < 46; i++) {
      const [x, y] = enCopa(r), luz = 0.58 + 0.24 * c, base = [[98, 108, 68], [112, 120, 76], [86, 97, 62]][i % 3];
      g.lineCap = 'round';
      for (let j = 0; j < 44; j++) { const a = (r() - 0.5) * 3.9, L = 34 + 26 * r(); g.strokeStyle = tono(base, luz * (0.75 + 0.5 * r())); g.lineWidth = 2.1; g.beginPath(); g.moveTo(x, y); g.lineTo(Math.max(3, Math.min(N - 3, x + Math.sin(a) * L)), Math.max(3, Math.min(N - 3, y - Math.cos(a) * L))); g.stroke(); }
    }
  },
  // Hoja pinnada de palmera datilera: raquis en vertical (v = 0 en la base)
  palma(g, r) {
    const cx = N / 2;
    for (let c = 0; c < 2; c++) for (const s of [-1, 1]) for (let i = 0; i < 74; i++) {
      const t = i / 74, y = N - 6 - t * (N - 44) - r() * 4, al = Math.min(1, 0.3 + t * 5) * (1 - 0.38 * t ** 3);
      const L = N * 0.47 * al * (0.88 + 0.16 * r()), a = 0.98 - 0.5 * t + (r() - 0.5) * 0.16, k = (c ? 1 : 0.7) * (0.8 + 0.36 * r());
      const x1 = cx + s * Math.sin(a) * L, y1 = Math.max(2, y - Math.cos(a) * L), col = mezcla([134, 134, 86], [104, 114, 72], r());
      g.fillStyle = tono(col, k); g.beginPath(); g.moveTo(cx, y + 3.4); g.quadraticCurveTo((cx + x1) / 2, (y + y1) / 2 + 3.6, x1, y1); g.quadraticCurveTo((cx + x1) / 2, (y + y1) / 2 - 2.6, cx, y - 2.8); g.fill();
    }
    g.fillStyle = tono([152, 144, 92], 1); g.beginPath(); g.moveTo(cx - 8, N); g.lineTo(cx + 8, N); g.lineTo(cx + 4, 22); g.lineTo(cx - 4, 22); g.fill();
  },
  // Hoja de abanico (Washingtonia): peciolo y limbo
  abanico(g, r) {
    const cx = N / 2, cy = N * 0.55;
    trazo(g, [cx, N, cx + 3, N * 0.75, cx, cy], 9, tono([132, 124, 74], 1));
    for (let c = 0; c < 2; c++) for (let i = 0; i < 44; i++) {
      const a = (i / 43 - 0.5) * 4.3 + (r() - 0.5) * 0.05, L = N * 0.485 * (1 - 0.09 * Math.abs(a)) * (0.9 + 0.12 * r()), k = (c ? 1 : 0.7) * (i % 2 ? 0.82 : 1.08) * (0.92 + 0.16 * r());
      const X = l => cx + Math.sin(a) * l, Y = l => cy - Math.cos(a) * l, px = Math.cos(a), py = Math.sin(a), w = L * 0.052;
      g.fillStyle = tono(mezcla([126, 132, 84], [108, 118, 74], r()), k); g.beginPath(); g.moveTo(cx, cy); g.lineTo(X(L * 0.62) + px * w, Y(L * 0.62) + py * w); g.lineTo(X(L), Y(L)); g.lineTo(X(L * 0.62) - px * w, Y(L * 0.62) - py * w); g.fill();
    }
  },
  lavanda(g, r) {
    for (let c = 0; c < 3; c++) for (let i = 0; i < 62; i++) {
      const luz = 0.62 + 0.2 * c, x0 = N / 2 + (r() - 0.5) * N * 0.5, x1 = N / 2 + (x0 - N / 2) * 1.75 + (r() - 0.5) * 30, h = N * (0.52 + 0.42 * r()), y1 = N - h;
      trazo(g, [x0, N, x0, N - h * 0.5, x1, y1], 2.4, tono([116, 122, 92], luz));
      if (i % 2) hoja(g, x0, N - 4, (x1 - x0) / 260, h * 0.55, 8, [120, 128, 100], luz);
      if (r() < 0.8) for (let j = 0; j < 10; j++) { g.fillStyle = tono(mezcla([140, 122, 162], [182, 166, 200], r()), luz * (0.85 + 0.3 * r())); g.beginPath(); g.ellipse(x1 + (r() - 0.5) * 7 - (x1 - x0) * j * 0.012, y1 + 6 + j * 6.5, 5.2, 4.4, 0, 0, 6.3); g.fill(); }
    }
  },
  graminea(g, r) {
    for (let c = 0; c < 3; c++) for (let i = 0; i < 120; i++) {
      const luz = 0.62 + 0.2 * c, x0 = N / 2 + (r() - 0.5) * N * 0.22, a = (r() - 0.5) * 1.5, h = N * (0.55 + 0.4 * r()), x1 = Math.max(4, Math.min(N - 4, x0 + a * N * 0.38)), y1 = N - h * (1 - 0.4 * a * a);
      trazo(g, [x0, N, x0 + a * 26, N - h * 0.72, x1, y1], 2.6, tono(mezcla([156, 146, 96], [116, 122, 72], r()), luz));
      if (c && i % 7 === 0) for (let j = 0; j < 12; j++) { g.fillStyle = tono([202, 186, 146], luz * (0.85 + 0.3 * r())); g.beginPath(); g.ellipse(x1 - a * j * 3, y1 + j * 6, 4.5, 6, a, 0, 6.3); g.fill(); }
    }
  },
  tapizante(g, r) {
    for (let c = 0; c < 3; c++) for (let i = 0; i < 480; i++) {
      const [x, y] = enCopa(r), luz = 0.6 + 0.2 * c, col = [[118, 121, 84], [134, 134, 96], [102, 109, 74], [150, 142, 106]][i % 4];
      hoja(g, Math.max(24, Math.min(N - 24, N / 2 + (x - N / 2) * 1.12)), y, r() * 6.28, 28 * (0.7 + 0.6 * r()), 13, col, luz * (0.8 + 0.4 * r()));
      if (c === 2 && i % 9 === 0) flor(g, x, y, 7, [[222, 214, 196], [196, 166, 74], [150, 134, 176]][Math.floor(r() * 3)], 1, 5);
    }
  },
  // Cortezas: se repiten en vertical y horizontal
  corteza(g, r) {
    g.fillStyle = 'rgb(112,100,84)'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 900; i++) {
      const x = r() * N, y = r() * N, h = 40 + 90 * r(), w = 3 + 9 * r(), k = 0.55 + 0.75 * r();
      g.fillStyle = tono([116, 104, 88], k); g.globalAlpha = 0.55;
      for (const ox of [0, x > N - 20 ? -N : N]) for (const oy of [0, -N]) { g.beginPath(); g.ellipse(x + ox, y + oy + h / 2, w, h / 2, (i % 7 - 3) * 0.05, 0, 6.3); g.fill(); }
    }
    g.globalAlpha = 1;
  },
  // Estipe de datilera: cicatrices romboidales de las hojas
  estipe(g, r) {
    g.fillStyle = 'rgb(74,62,50)'; g.fillRect(0, 0, N, N);
    const nx = 8, ny = 12, w = N / nx, h = N / ny;
    for (let j = -1; j <= ny; j++) for (let i = -1; i <= nx; i++) {
      const x = (i + (j & 1) / 2 + 0.5) * w, y = (j + 0.5) * h, k = 0.82 + 0.3 * Math.sin((((i + nx) % nx) * 5 + ((j + ny) % ny) * 11) * 1.7);
      const G = g.createLinearGradient(0, y - h, 0, y + h * 0.8); G.addColorStop(0, tono([158, 138, 112], k)); G.addColorStop(0.5, tono([124, 106, 84], k)); G.addColorStop(1, tono([72, 60, 48], k));
      g.fillStyle = G; g.beginPath(); g.moveTo(x, y - h * 0.86); g.lineTo(x + w * 0.47, y); g.lineTo(x, y + h * 0.7); g.lineTo(x - w * 0.47, y); g.fill();
    }
  },
  estipeLiso(g, r) {
    g.fillStyle = 'rgb(132,120,104)'; g.fillRect(0, 0, N, N);
    for (let y = 0; y < N; y += 16) { g.fillStyle = tono([96, 86, 74], 0.8 + 0.4 * r()); g.fillRect(0, y, N, 4); g.fillStyle = tono([156, 144, 126], 0.9 + 0.15 * r()); g.fillRect(0, y + 5, N, 4); }
    for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(70,62,52,${0.1 + 0.2 * r()})`; g.fillRect(r() * N, r() * N, 2, 20 + 40 * r()); }
  },
};

const cobertura = (d, k) => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] * k > UMBRAL * 255) n++; return n / (d.length / 4); };

// Reduce a la mitad promediando el color por opacidad y conserva la cobertura del recorte (no se "pelan" de lejos)
function reducir(d, n, objetivo) {
  const m = n / 2, s = new Uint8ClampedArray(m * m * 4);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
    let r = 0, v = 0, b = 0, a = 0;
    for (const o of [0, 4, n * 4, n * 4 + 4]) { const i = (y * 2 * n + x * 2) * 4 + o, w = d[i + 3] + 0.5; r += d[i] * d[i] * w; v += d[i + 1] * d[i + 1] * w; b += d[i + 2] * d[i + 2] * w; a += w; }
    const j = (y * m + x) * 4; s[j] = Math.sqrt(r / a); s[j + 1] = Math.sqrt(v / a); s[j + 2] = Math.sqrt(b / a); s[j + 3] = a / 4;
  }
  if (objetivo < 0.995) {
    let lo = 0.5, hi = 4; for (let i = 0; i < 9; i++) { const k = (lo + hi) / 2; if (cobertura(s, k) < objetivo) lo = k; else hi = k; }
    const k = (lo + hi) / 2; for (let i = 3; i < s.length; i += 4) s[i] = s[i] * k;
  }
  return s;
}

export function crearCapas(renderer) {
  const nombres = Object.keys(CAPA), niveles = Math.log2(N) + 1, mips = [];
  for (let l = 0; l < niveles; l++) { const n = N >> l; mips.push({ data: new Uint8Array(n * n * 4 * nombres.length), width: n, height: n }); }
  const lienzo = document.createElement('canvas'); lienzo.width = lienzo.height = N;
  const g = lienzo.getContext('2d', { willReadFrequently: true });
  for (const nombre of nombres) {
    const capa = CAPA[nombre], r = azar(900 + capa * 17);
    g.globalAlpha = 1; g.clearRect(0, 0, N, N); DIBUJO[nombre](g, r);
    const crudo = g.getImageData(0, 0, N, N).data;
    // Voltea en vertical y rellena lo transparente con el color medio (sin halos oscuros)
    let d = new Uint8ClampedArray(crudo.length), R = 0, V = 0, B = 0, A = 1;
    for (let y = 0; y < N; y++) d.set(crudo.subarray(y * N * 4, (y + 1) * N * 4), (N - 1 - y) * N * 4);
    for (let i = 0; i < d.length; i += 64) if (d[i + 3] > 128) { R += d[i]; V += d[i + 1]; B += d[i + 2]; A++; }
    R /= A; V /= A; B /= A;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 40) { d[i] = R; d[i + 1] = V; d[i + 2] = B; }
    const obj = cobertura(d, 1) * (nombre === 'palma' ? 0.88 : nombre === 'madrono' ? 0.85 : 0.94);
    for (let l = 0, n = N; l < niveles; l++, n >>= 1) { if (l) d = reducir(d, n * 2, obj); mips[l].data.set(d, capa * n * n * 4); }
  }
  // CompressedArrayTexture en RGBA es la vía de three para subir una textura de capas con mipmaps propios
  const t = new THREE.CompressedArrayTexture(mips, N, N, nombres.length, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}
