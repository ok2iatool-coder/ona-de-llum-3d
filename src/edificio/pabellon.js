// Pabellón de la cubierta: dos bandejas de lamas escalonadas y giradas, con una cuña de vidrio entre ambas,
// terrazas en las esquinas oeste y sureste y una proa de vidrio encendida bajo la esquina sur.
// Todo se apoya en PABELLON (forma.js). Medidas de detalle trianguladas sobre las tres imágenes públicas (± 0,5 m).
import * as THREE from 'three';
import { azar, reflejable, sombra } from '../nucleo/util.js';
import { alturaCubierta, PABELLON } from './forma.js';
import { materialVidrio, geometriaPanos } from './vidrio.js';

const mezcla = (a, b, t) => a + (b - a) * t;
const suave = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const C = h => new THREE.Color(h);

// ---------------------------------------------------------------- malla con luz horneada
class Malla {
  constructor() { this.p = []; this.n = []; this.c = []; this.l = []; }
  // luz y ao pueden ser número o función (x, y, z)
  vertice(v, n, col, luz, ao) {
    this.p.push(v[0], v[1], v[2]); this.n.push(n[0], n[1], n[2]); this.c.push(col.r, col.g, col.b);
    this.l.push(typeof luz === 'function' ? luz(...v) : luz, typeof ao === 'function' ? ao(...v) : ao);
  }
  tri(a, b, c, col, luz = 0, ao = 1) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], m = Math.hypot(...n);
    if (m < 1e-7) return;
    for (let i = 0; i < 3; i++) n[i] /= m;
    this.vertice(a, n, col, luz, ao); this.vertice(b, n, col, luz, ao); this.vertice(c, n, col, luz, ao);
  }
  quad(a, b, c, d, col, luz, ao) { this.tri(a, b, c, col, luz, ao); this.tri(a, c, d, col, luz, ao); }
  // Superficie f(u, v) -> [x, y, z] dividida en nu × nv (menos divisiones en calidad baja)
  parche(f, nu, nv, col, luz, ao) {
    if (nu > 9) nu = Math.ceil(nu * Malla.detalle); if (nv > 5) nv = Math.ceil(nv * Malla.detalle);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++)
      this.quad(f(i / nu, j / nv), f((i + 1) / nu, j / nv), f((i + 1) / nu, (j + 1) / nv), f(i / nu, (j + 1) / nv), col, luz, ao);
  }
  // Prisma entre cuatro puntos de planta [x, z] y dos alturas
  prisma(q, y0, y1, col, luz, ao) {
    const P = (i, y) => [q[i][0], y, q[i][1]];
    this.quad(P(0, y1), P(1, y1), P(2, y1), P(3, y1), col, luz, ao);
    this.quad(P(3, y0), P(2, y0), P(1, y0), P(0, y0), col, luz, ao);
    for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; this.quad(P(i, y0), P(k, y0), P(k, y1), P(i, y1), col, luz, ao); }
  }
  static detalle = 1;
  caja(x, y0, y1, z, ax, az, giro, col, luz, ao) {
    const c = Math.cos(giro), s = Math.sin(giro);
    this.prisma([[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([i, k]) => { const a = i * ax / 2, b = k * az / 2; return [x + a * c - b * s, z + a * s + b * c]; }), y0, y1, col, luz, ao);
  }
  // Polígono horizontal cualquiera
  poligono(pts, y, col, luz, ao) {
    const v = pts.map(([x, z]) => new THREE.Vector2(x, z));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v, [])) this.tri(...[a, b, c].map(i => [pts[i][0], y, pts[i][1]]), col, luz, ao);
  }
  // Barra de sección cuadrada entre dos puntos del espacio
  barra(a, b, r, col, luz, ao) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], m = Math.hypot(d[0], d[2]) || 1, nx = -d[2] / m * r, nz = d[0] / m * r;
    const e = (q, i, k) => [q[0] + nx * i, q[1] + r * k, q[2] + nz * i], ES = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const p = ES[i], q = ES[(i + 1) % 4]; this.quad(e(a, ...p), e(a, ...q), e(b, ...q), e(b, ...p), col, luz, ao); }
  }
  geometria() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aLuz', new THREE.Float32BufferAttribute(this.l, 2));
    const uv = new Float32Array(this.p.length / 3 * 2);
    for (let i = 0; i < uv.length / 2; i++) { uv[i * 2] = this.p[i * 3] / 5; uv[i * 2 + 1] = this.p[i * 3 + 2] / 5; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  }
}

// Material estándar + luz cálida horneada (aLuz.x) y oclusión del ambiente (aLuz.y)
function material(ctx, opciones, dia, noche, grano = 0.06, poniente = 0) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...opciones });
  m.onBeforeCompile = s => {
    s.uniforms.uNoche = ctx.u.noche;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aLuz; varying vec2 vLuz; varying vec3 vPos, vNor;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vLuz = aLuz; vPos = position; vNor = normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uNoche; varying vec2 vLuz; varying vec3 vPos, vNor;
      float azar3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float ruido(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(mix(azar3(i), azar3(i + vec3(1,0,0)), f.x), mix(azar3(i + vec3(0,1,0)), azar3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(azar3(i + vec3(0,0,1)), azar3(i + vec3(1,0,1)), f.x), mix(azar3(i + vec3(0,1,1)), azar3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float px = length(fwidth(vPos));
        float g = (ruido(vPos * .7) - .5) + (ruido(vPos * vec3(6., 9., 6.)) - .5) * (1. - smoothstep(.05, .2, px));
        diffuseColor.rgb *= 1. + g * ${grano.toFixed(3)}; }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float k = mix(${dia.toFixed(3)}, ${noche.toFixed(3)}, pow(uNoche, .7));
        vec3 calida = mix(vec3(1., .54, .22), vec3(1., .72, .40), clamp(vLuz.x, 0., 1.));
        totalEmissiveRadiance += diffuseColor.rgb * calida * vLuz.x * k;
        // Horizonte encendido a poniente: rosado al atardecer, frío en la hora azul
        float o = max(0., -normalize(vNor).x);
        totalEmissiveRadiance += diffuseColor.rgb * (vec3(.62, .70, 1.) * .15 + mix(vec3(1., .82, .84), vec3(.90, .92, 1.), smoothstep(.6, 1., uNoche)) * o) * smoothstep(.15, .6, uNoche) * vLuz.y * vLuz.y * ${poniente.toFixed(2)}; }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.indirectDiffuse *= vLuz.y * mix(${poniente ? 'vec3(1.05, 1., .96)' : 'vec3(1.14, .97, .8)'}, vec3(1.), smoothstep(.3, 1., vLuz.y)); reflectedLight.indirectSpecular *= vLuz.y;
      reflectedLight.directDiffuse *= smoothstep(.1, .9, vLuz.y);`);
  };
  m.customProgramCacheKey = () => `pabellon_${dia}_${noche}_${grano}_${poniente}`;
  return m;
}

// ---------------------------------------------------------------- geometría de las dos bandejas
// Esquinas: 0 = noreste, 1 = sureste, 2 = sur (proa), 3 = oeste.
const P = 0.3, ALTA = 26;                                      // paso de hilada y última hilada (esquina sur)
const Y0 = PABELLON.yTecho - 0.235 - ALTA * P;                 // cara inferior de la losa (hilada 0)
const Y = k => Y0 + k * P;
const K_BANDA = 4, K_ALTA = 18;                                // hiladas: 0-3 canto macizo de la losa, 18+ bandeja alta
const Y_PISO = Y(6), Y_TECHO = Y(K_ALTA) - 0.03, Y_BAJO = Y(-10);
const { techo: T, base: B } = PABELLON;
// La bandeja baja gira respecto a la alta: se adelanta en las esquinas oeste y sureste y deja allí dos terrazas
const recta = (a, ya, b, yb) => y => { const t = (y - ya) / (yb - ya); return [mezcla(a[0], b[0], t), mezcla(a[1], b[1], t)]; };
const yT = PABELLON.yTecho, ESQ_NE = recta(T[0], yT, B[0], Y_BAJO), ESQ_S = recta(T[2], yT, B[2], Y0);
const ESQUINAS = {
  alta: [ESQ_NE, recta(T[1], yT, [T[1][0] + 1.1, T[1][1] + 0.7], 27), ESQ_S, recta(T[3], yT, [T[3][0] - 0.3, T[3][1] + 0.2], 26.6)],
  baja: [ESQ_NE, recta([T[1][0] + 0.7, T[1][1] + 5.0], 24.4, [T[1][0] + 1.9, T[1][1] + 4.0], Y_BAJO), ESQ_S, recta([T[3][0] - 2.6, T[3][1] - 2.1], 24.4, B[3], Y0)],
};
const contorno = (bandeja, y) => ESQUINAS[bandeja].map(f => f(y));

// Cada cara va de una esquina cerrada `a` (las dos bandejas se tocan) a una abierta `b` (cuña y terraza); t = 0…1 de a hasta b.
// cuna: final de las hiladas 17…9 entre las dos bandejas (la 8 y las inferiores llegan al final); `n` de ellas cuelgan de la alta y el resto se apila sobre la baja
// corona: escalones del remate; pie: comienzo y final de las hiladas -1…-10
const CARAS = [
  { a: 2, b: 1, n: 3, cuna: [0.82, 0.685, 0.545, 0.245, 0.435, 0.545, 0.655, 0.765, 0.87], corona: [[0.245, 25], [0.485, 24], [0.72, 23]], k0: 26, pie: k => [[0, 0.04, 0.08, 0.13, 0.19, 0.26, 0.34, 0.43, 0.55, 0.7][-k - 1], 1] },
  { a: 2, b: 3, n: 1, cuna: [0.6, 0.34, 0.4, 0.46, 0.53, 0.61, 0.68, 0.76, 0.86], corona: [[0.25, 25], [0.49, 24], [0.73, 23]], k0: 26, pie: () => null },
  { a: 0, b: 3, n: 3, cuna: [0.72, 0.55, 0.4, 0.27, 0.3, 0.42, 0.56, 0.7, 0.85], corona: [[0.27, 22], [0.74, 23]], k0: 21, pie: k => [0, 1 + k * 0.09] },
  { a: 0, b: 1, n: 3, cuna: [0.8, 0.66, 0.5, 0.28, 0.4, 0.52, 0.64, 0.76, 0.88], corona: [[0.3, 22], [0.72, 23]], k0: 21, pie: () => [0, 1] },
];
const coronaEn = (c, t) => { let k = c.k0; for (const [t0, v] of c.corona) if (t >= t0) k = v; return k; };
// Tramo [t0, t1] que ocupa la hilada k en la cara
function tramo(c, k) {
  if (k < 0) return c.pie(k);
  if (k < K_ALTA) return [0, k < 9 ? 1 : c.cuna[17 - k]];
  const N = 200; let i = 0, j = N;
  while (i <= N && coronaEn(c, i / N) < k) i++; while (j >= i && coronaEn(c, j / N) < k) j--;
  return i > j ? null : [i === 0 ? 0 : i / N, j === N ? 1 : j / N];
}

// Desplaza un polígono hacia fuera (d > 0) con ingletes en las esquinas
function desplazar(q, d) {
  const n = q.length, cx = q.reduce((s, p) => s + p[0], 0) / n, cz = q.reduce((s, p) => s + p[1], 0) / n;
  const nor = q.map((p, i) => {
    const k = q[(i + 1) % n], a = k[1] - p[1], b = p[0] - k[0], m = Math.hypot(a, b), s = (p[0] - cx) * a + (p[1] - cz) * b < 0 ? -1 : 1;
    return [a / m * s, b / m * s];
  });
  return q.map((p, i) => { const a = nor[(i + n - 1) % n], b = nor[i], k = d / (1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]; });
}
const entre = (a, b, t) => [mezcla(a[0], b[0], t), mezcla(a[1], b[1], t)];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const largoCara = c => dist(T[c.a], T[c.b]);

// Proa: vidrio retranqueado bajo la esquina sur
const uni = (a, b) => { const l = dist(a, b); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const DE = uni(T[2], T[1]), DO = uni(T[2], T[3]);
const PROA = [B[2][0] + 4.3, B[2][1] - 5.4], desde = (p, d, s) => [p[0] + d[0] * s, p[1] + d[1] * s];
const PROA_E = desde(PROA, DE, 14), PROA_O = desde(PROA, DO, 9.2);
const cubierta = (x, z) => alturaCubierta(x, z) ?? 11;
// Distancia al frente encendido de la proa: reparte la luz bajo el vuelo
function aProa(x, z) {
  let m = 1e9;
  for (const q of [PROA_E, PROA_O]) { const bx = q[0] - PROA[0], bz = q[1] - PROA[1], t = Math.min(1, Math.max(0, ((x - PROA[0]) * bx + (z - PROA[1]) * bz) / (bx * bx + bz * bz))); m = Math.min(m, Math.hypot(x - PROA[0] - bx * t, z - PROA[1] - bz * t)); }
  return m;
}

// ---------------------------------------------------------------- lamas
const LAMA = C(0xbfbbb4), CANTO = C(0xe9e5dd), FONDO = C(0x2f2b27), OSCURO = C(0x37332e), TIRANTE = C(0x4d4843);

function lamas(m, alta) {
  const r = azar(7);
  for (let k = -10; k <= ALTA; k++) for (const [f, c] of CARAS.entries()) {
    const tr = tramo(c, k); if (!tr || tr[1] - tr[0] < 0.01) continue;
    const superior = k >= K_ALTA - c.n, y = Y(k), q = contorno(superior ? 'alta' : 'baja', y);
    const h = k >= K_ALTA ? [0.225, 0.185, 0.25, 0.225][f] : k >= K_BANDA ? 0.165 : k >= 0 ? (f === 1 ? 0.215 : 0.255) : 0.15;
    const [t0, t1] = tr, L = largoCara(c), tejido = f === 2 ? 0.06 : 0.012, sombraN = f === 2 ? 0.7 : 1;
    // Donde la hilada es la última, su cara superior se ensancha y se aclara: es el remate escalonado
    const remata = t => k >= K_ALTA ? coronaEn(c, t) === k : k >= 8 && !superior && !(k + 1 < K_ALTA - c.n && t <= tramo(c, k + 1)[1]);
    const cortes = [t0];
    for (const [t] of c.corona) if (k >= K_ALTA) cortes.push(t);
    if (k >= 8 && k < K_ALTA - c.n - 1) cortes.push(tramo(c, k + 1)[1]);
    for (let t = t0; t < t1;) { t += (f === 2 ? 2 + r() * 4 : 9 + r() * 9) / L; if (t1 - t > 1.5 / L) cortes.push(t); }
    cortes.push(t1);
    const lim = [...new Set(cortes.filter(t => t >= t0 && t <= t1))].sort((a, b) => a - b);
    for (let i = 0; i < lim.length - 1; i++) {
      const u = lim[i], v = lim[i + 1], fin = remata((u + v) / 2), d1 = 0.1 + (u > 0.01 && v < 0.99 ? (r() - 0.5) * tejido : 0), d0 = fin ? (k >= K_ALTA ? -0.95 : -0.62) : -0.36;
      const I = desplazar(q, d0), E = desplazar(q, d1), g = v < t1 ? 0.005 / L : 0;
      const a = entre(I[c.a], I[c.b], u), b = entre(I[c.a], I[c.b], v - g), a2 = entre(E[c.a], E[c.b], u), b2 = entre(E[c.a], E[c.b], v - g);
      const col = LAMA.clone().multiplyScalar(sombraN * (f === 2 ? 0.92 + r() * 0.16 : 0.98 + r() * 0.03)), V = (p, w) => [p[0], w, p[1]], hondo = (x, yy, z) => (Math.abs(x - a2[0]) + Math.abs(z - a2[1]) < 1e-6 || Math.abs(x - b2[0]) + Math.abs(z - b2[1]) < 1e-6 ? 1 : f === 2 ? 0.4 : 0.12);
      m.quad(V(a, y + h), V(a2, y + h), V(b2, y + h), V(b, y + h), fin ? CANTO : col, 0.02, fin ? 1 : hondo);
      const bajo = k < 0 || (k >= K_BANDA && k < K_ALTA) ? 0.10 : 0.04;
      m.quad(V(a, y), V(b, y), V(b2, y), V(a2, y), col, bajo, 0.4);
      m.quad(V(a2, y), V(b2, y), V(b2, y + h), V(a2, y + h), col, 0.045, f === 2 ? 0.5 : 1);
      m.quad(V(a, y), V(a2, y), V(a2, y + h), V(a, y + h), col, 0.03, 0.85);
      m.quad(V(b, y), V(b2, y), V(b2, y + h), V(b, y + h), col, 0.03, 0.85);
    }
    // Tirantes cortos que atan las hiladas donde no hay fondo macizo
    if (alta && (k < 0 || (k >= K_BANDA && k < K_ALTA)) && k !== -10) for (let t = t0 + (2 + r() * 6) / L; t < t1 - 0.01; t += (7 + r() * 5) / L) {
      const p = entre(...[c.a, c.b].map(i => desplazar(q, -0.12)[i]), t); m.caja(p[0], y + h, y + P + 0.01, p[1], 0.07, 0.16, 0, TIRANTE, 0.05, 0.7);
    }
  }
}

// Lienzo macizo tras una franja de lamas; y0(t), y1(t)
function fondo(m, c, bandeja, d, y0, y1, col, luz, ao, n = 40, t0 = 0, t1 = 1) {
  const p = (t, y) => { const q = desplazar(contorno(bandeja, y), d), a = entre(q[c.a], q[c.b], t); return [a[0], y, a[1]]; };
  for (let i = 0; i < n; i++) {
    const u = mezcla(t0, t1, i / n), v = mezcla(t0, t1, (i + 1) / n), a = Math.max(y0(u + 1e-4), y0(v - 1e-4)), b = Math.min(y1(u + 1e-4), y1(v - 1e-4)); if (b - a < 0.02) continue;
    m.quad(p(u, a), p(v, a), p(v, b), p(u, b), col, luz, ao);
  }
}

// ---------------------------------------------------------------- conjunto
function cuerpo(ctx, alta) {
  const m = new Malla(), piel = new Malla(), vidrio = [], liso = new Malla();
  lamas(piel, alta);

  const V3 = (p, y) => [p[0], y, p[1]];
  const lienzo = (a, b, y0, y1, col, luz, ao, nu = 12, nv = 4) => m.parche((u, v) => { const p = entre(a, b, u), y = typeof y0 === 'function' ? y0(p[0], p[1]) : y0; return [p[0], mezcla(y, y1, v), p[1]]; }, nu, nv, col, luz, ao);
  const losa = (q, y, col, luz, ao, n = 12) => m.parche((u, v) => { const p = entre(entre(q[0], q[1], u), entre(q[3], q[2], u), v); return [p[0], y, p[1]]; }, n, n, col, luz, ao);

  for (const [f, c] of CARAS.entries()) {
    // Bandeja alta y canto de losa: fondo oscuro pegado a las lamas. Pie: fondo en sombra, más hundido
    fondo(piel, c, 'alta', -0.3, () => Y(K_ALTA), t => Y(coronaEn(c, t)) + 0.1, f === 2 ? C(0x6a665f) : FONDO, 0.02, 0.35);
    fondo(piel, c, 'baja', -0.3, () => Y0 + 0.02, () => Y_PISO - 0.02, FONDO, 0.03, 0.4);
    fondo(piel, c, 'baja', -0.75, t => { let k = 0; while (k > -10) { const s = c.pie(k - 1); if (!s || t < s[0] || t > s[1]) break; k--; } return Y(k) + 0.05; }, () => Y0 + 0.05, OSCURO, 0.04, 0.35);
    // Velo oscuro tras las lamas de la bandeja baja: deja pasar poca luz, salvo en la ventana y en la terraza
    const alto = t => { let k = 8; while (k < K_ALTA - c.n - 1 && t <= c.cuna[17 - k - 1]) k++; return Y(k) + 0.05; };
    const velo = (a, b, luz) => fondo(piel, c, 'baja', -0.36, () => Y_PISO - 0.02, alto, C(0x84715e), luz, 0.32, Math.ceil((b - a) * 60), a, b);
    if (f === 0) { velo(0, 0.013, 0.22); velo(0.024, 0.066, 0.22); velo(0.118, 0.3, 0.17); velo(0.3, 0.84, 0.15); }
    else velo(0, [0, 0.78, 0.84, 0.84][f], f === 1 ? 0.22 : 0.05);
    // Superficie lisa que solo escribe profundidad: evita que la oclusión de pantalla se manche con el ritmo de lamas
    fondo(liso, c, 'alta', 0.14, () => Y(K_ALTA), t => Y(coronaEn(c, t)) + 0.2, LAMA, 0, 1, 60);
    fondo(liso, c, 'baja', 0.14, t => { let k = 0; while (k > -10) { const s = c.pie(k - 1); if (!s || t < s[0] || t > s[1]) break; k--; } return Y(k); }, t => t > [0.84, 0.78, 0.84, 0.84][f] ? Y(K_BANDA) : alto(t) + 0.1, LAMA, 0, 1, 100);
    fondo(liso, c, 'alta', 0.14, alto, () => Y(K_ALTA), LAMA, 0, 1, 12, 0, [0.235, 0.3, 0.27, 0.28][f]);
    // Arranque de la cuña, junto a la esquina cerrada
    if (f < 2) fondo(piel, c, 'alta', -0.36, () => alto(0.01) - 0.05, () => Y(K_ALTA), C(0xa08c78), f ? 0.34 : 0.26, 0.45, 12, 0, f ? 0.3 : 0.235);
    // En la cara noroeste el cerramiento es ciego hasta cerca de la esquina oeste
    if (f === 2) fondo(piel, c, 'alta', -0.62, () => Y_PISO, () => Y_TECHO, C(0xb4b5b6), 0.05, 0.8, 60, 0, 0.93);
  }

  // Forjado con la terraza, techo de la sala (bandeja alta) y cara inferior del vuelo en tiras paralelas al borde
  losa(desplazar(contorno('baja', Y_PISO), -0.3), Y_PISO, C(0xcfc8bb), 0.18, 0.75);
  const ladoSE = (x, z) => { const a = T[3], b = T[1]; return suave(0.12, 0.45, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / dist(a, b) ** 2); };
  losa(desplazar(contorno('alta', Y_TECHO), -0.3), Y_TECHO, C(0xe9dcc6), (x, y, z) => 0.05 + 0.8 * ladoSE(x, z), 0.55, 20);
  const luzVuelo = (x, y, z) => 0.05 + 0.95 * Math.exp(-((aProa(x, z) / 2.6) ** 1.4)), q0 = contorno('baja', Y0), N = alta ? 24 : 10, paso = alta ? 0.46 : 1.1;
  for (let i = 0; i < N; i++) {
    const a = desplazar(q0, -0.36 - i * paso), b = desplazar(q0, -0.36 - i * paso - paso * 0.68), e = desplazar(q0, -0.36 - (i + 1) * paso);
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4, tira = (p, q, y, y2, col, ao) => m.parche((u, v) => V3(entre(entre(p[j], p[k], u), entre(q[j], q[k], u), v), mezcla(y, y2, v)), 14, 1, col, luzVuelo, ao);
      tira(a, b, Y0, Y0, C(0xb3a596), 0.5); tira(b, e, Y0 + 0.1, Y0 + 0.1, C(0x6f6459), 0.3);
    }
  }
  losa(desplazar(q0, -0.36 - N * paso + 0.1), Y0 + 0.02, C(0xa5988a), luzVuelo, 0.45, 8);

  // Proa encendida: vidrio a dos caras, pared del fondo bañada de luz, montante de esquina y jamba inclinada
  const suelo = (x, z) => cubierta(x, z) - 0.1, atrasE = desde(PROA_E, DO, 3.2), atrasO = desde(PROA_O, DE, 3.2), rincon = desde(desde(PROA, DE, 3.2), DO, 3.2);
  const luzProa = (x, y, z) => 0.62 + 0.5 * suave(17.5, Y0, y);
  for (const [a, b] of [[rincon, atrasE], [atrasO, rincon]]) lienzo(a, b, suelo, Y0, C(0xf3cf98), luzProa, 0.5, 14, 5);
  m.quad(V3(PROA_O, 15), V3(atrasO, 15), V3(atrasO, Y0), V3(PROA_O, Y0), C(0xf0cc98), 0.7, 0.5);
  m.quad(V3(PROA_E, 13), V3(atrasE, 13), V3(atrasE, Y0), V3(PROA_E, Y0), C(0xf0cc98), 0.6, 0.5);
  { const q = [rincon, atrasE, PROA_E, PROA, PROA_O, atrasO], S = (a, b, c, d) => m.parche((u, v) => { const p = entre(entre(a, b, u), entre(d, c, u), v); return [p[0], cubierta(...p) + 0.05, p[1]]; }, 12, 4, C(0xb9a58d), 0.4, 0.5); S(q[0], q[1], q[2], q[3]); S(q[0], q[5], q[4], q[3]); }
  // Paños de vidrio de a hasta b; el techo que vuela por delante (distancia y cota) tapa parte del cielo reflejado
  const acristala = (a, b, n, y0, y1, vuelo, borde) => {
    const [dx, dz] = uni(a, b), s = Math.sign(dz * ((a[0] + b[0]) / 2 - 9) - dx * ((a[1] + b[1]) / 2 + 18)) || 1, fuera = [dz * s, -dx * s];
    for (let i = 0; i < n; i++) vidrio.push({ a: entre(a, b, i / n), b: entre(a, b, (i + 1) / n), y0: [mezcla(...y0, i / n), mezcla(...y0, (i + 1) / n)], y1: [y1, y1], fuera, vuelo, borde });
  };
  const BRONCE = C(0x6b5f50), poste = (p, y0, y1, a = 0.05) => m.caja(p[0], y0, y1, p[1], a, a, 0.3, BRONCE, 0.12, 0.6);
  for (const [d, l, n] of [[DE, 14, 4], [DO, 9.2, 3]]) {
    const fin = desde(PROA, d, l);
    acristala(PROA, fin, n, [15, 13], Y0, 5, Y0);
    for (let i = 1; i <= n; i++) { const p = desde(PROA, d, l * i / n); poste(p, suelo(...p), Y0, 0.045); }
  }
  poste(PROA, 15.5, Y0, 0.12);
  // Jamba inclinada al norte y, al este, paño ciego con la puerta de servicio
  { const J = (d, y) => { const p = desde(desde(PROA_O, DO, d), DE, -0.1); return [p[0], y, p[1]]; }; m.quad(J(-1.7, 15), J(-0.9, 15), J(0, Y0), J(-1, Y0), C(0xf1dfc0), 1.1, 0.6); m.tri(J(0, 15), J(0, Y0), J(-0.9, 15), C(0x8d7a64), 0.12, 0.4); }
  const muroE = desde(PROA_E, DE, 3.6); lienzo(PROA_E, muroE, suelo, Y0, C(0xe2cba6), 0.5, 0.45);
  { const p = desde(desde(PROA_E, DE, 0.5), DO, -0.06), q = desde(p, DE, 1.1); m.quad(V3(p, suelo(...p)), V3(q, suelo(...q)), V3(q, suelo(...q) + 2.4), V3(p, suelo(...p) + 2.4), C(0x4a3a2c), 0.15, 0.4); }
  { const p = desde(rincon, DE, -0.5), q = desde(rincon, DE, 0.7), s = [DO[0] * -0.5, DO[1] * -0.5]; m.quad([p[0] + s[0], 15.6, p[1] + s[1]], [q[0] + s[0], 15.6, q[1] + s[1]], [q[0] + s[0], 18.9, q[1] + s[1]], [p[0] + s[0], 18.9, p[1] + s[1]], C(0xa98672), 0.4, 0.5); }
  // Cuerpo opaco que apoya en la cubierta, en sombra bajo el vuelo
  // Sigue el ritmo y el tono de las lamas y queda cerca de su plano: la bandeja se lee pegada al terreno
  const fE = desplazar(contorno('baja', Y0), -1.7), pie = [muroE, fE[1], fE[0], fE[3], desde(PROA_O, DE, 0.35)];
  // A poniente, en cambio, la panza baja en un plano inclinado y liso desde el borde de la bandeja hasta la cubierta
  const oB = desplazar(contorno('baja', Y0), -0.5)[3], pB = desde(desde(PROA_O, DE, 0.35), DO, -0.2), pieNO = entre(fE[3], fE[0], 0.14), PISO_O = suelo(...pieNO), baja = y => Math.min(1, Math.max(0, (Y0 - y) / (Y0 - PISO_O)));
  const finNO = y => entre(oB, pieNO, baja(y));
  m.parche((u, v) => { const alto = entre(oB, desde(pB, DE, -3.2), u), pie = entre(pieNO, pB, u), q = entre(alto, pie, v); return [q[0], mezcla(Y0 + 0.03, suelo(...pie), v), q[1]]; }, 18, 6, C(0x97938d), (x, y, z) => 0.05 + 0.6 * Math.exp(-aProa(x, z) / 5), 0.95);
  for (let i = 0; i < pie.length - 2; i++) {
    const a = pie[i], b = pie[i + 1], l = dist(a, b), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, s = Math.sign(dz * (a[0] - 10) - dx * (a[1] + 18)), nx = dz * s, nz = -dx * s;
    const luz = (x, y, z) => 0.04 + 0.45 * Math.exp(-aProa(x, z) / 5), sale = 0.26, n = Math.ceil(l / (alta ? 4 : 9)), largo = l + (i < 3 && i > 0 ? sale : 0);
    const fin = y => i === 2 ? finNO(y) : b;
    m.parche((u, v) => { const y = mezcla(9.5, Y0 + 0.05, v), p = entre(a, fin(y), u); return [p[0], y, p[1]]; }, 16, 4, C(0x5d5954), luz, 0.5);
    for (let k = -1; Y(k) > 11; k--) {
      const y = Y(k), f = i === 2 ? fin(y) : desde(a, [dx, dz], largo), P = (t, d, yy) => [mezcla(a[0], f[0], t) + nx * d, yy, mezcla(a[1], f[1], t) + nz * d];
      if (y + 0.2 < Math.min(suelo(...a), suelo(...b), suelo(...entre(a, b, 0.5)))) break;
      m.parche((u, v) => P(u, sale, y + 0.19 * v), n, 1, LAMA, luz, 0.95); m.parche((u, v) => P(u, sale * v, y + 0.19), n, 1, LAMA, luz, 0.85);
    }
  }

  // Sala: vidrio perimetral retranqueado y núcleo con la pared luminosa que se ve desde el sur
  const VS = desplazar(contorno('alta', 25), -1.75), LE = dist(VS[2], VS[1]), LO = dist(VS[2], VS[3]), LN = dist(VS[0], VS[3]);
  const [vNE, vSE, vS, vO] = VS;
  const n1 = desde(desde(vS, DE, 2.2), DO, 3.6), n2 = desde(desde(vS, DE, LE * 0.815), DO, 3.6), n3 = desde(entre(vNE, vSE, 0.2), DE, -9), n4 = desde(entre(vO, vNE, 0.18), DO, -1.4), n5 = desde(desde(vO, DO, -7), DE, 1.5), n6 = desde(desde(vS, DO, 3.6), DE, 1.5);
  const crema = C(0xf3bd70), sE = (x, z) => ((x - vS[0]) * DE[0] + (z - vS[1]) * DE[1]) / LE;
  const luzSala = (x, y, z) => { const t = sE(x, z), h = (y - Y_PISO) / (Y_TECHO - Y_PISO); return mezcla(0.2, 1.4, suave(0.14, 0.34, t)) + 0.8 * suave(0.2, 0.45, t) * Math.exp(-(((h - 0.62) / 0.2) ** 2)); };
  lienzo(n1, n2, Y_PISO, Y_TECHO, crema, luzSala, 0.35, 40, 12);
  lienzo(n2, n3, Y_PISO, Y_TECHO, crema, 0.55, 0.4);
  lienzo(n3, n4, Y_PISO, Y_TECHO, crema, 0.3, 0.4);
  lienzo(n4, n5, Y_PISO, Y_TECHO, C(0xc9b9a6), 0.2, 0.5);
  lienzo(n5, n6, Y_PISO, Y_TECHO, C(0xcdb8a2), 0.27, 0.6);
  lienzo(n6, n1, Y_PISO, Y_TECHO, crema, 0.2, 0.4);
  // Ventana encendida tras las lamas, cerca de la esquina sur
  for (const [s, a, l] of [[1.9, 1.5, 1.0], [0.2, 0.5, 0.6], [0.95, 0.7, 0.45]]) { const p = desde(desde(n1, DE, s), DO, -0.06), q = desde(p, DE, a); m.quad(V3(p, Y_PISO + 0.05), V3(q, Y_PISO + 0.05), V3(q, Y_TECHO - 0.5), V3(p, Y_TECHO - 0.5), C(0xffe3b4), l, 0.4); }

  // Vidrio de la sala por tramos: de suelo a techo, juntas finas. Cerca de la esquina oeste refleja más cielo
  const pano = (a, b, juntas) => { const n = Math.max(1, Math.round(dist(a, b) / juntas)); acristala(a, b, n, [Y_PISO, Y_PISO], Y_TECHO, 1.85, Y_TECHO); for (let i = 0; i <= n; i++) poste(entre(a, b, i / n), Y_PISO, Y_TECHO, 0.035); };
  pano(vS, vSE, 2.5); pano(vSE, vNE, 2.5); pano(vO, vS, 2.9); pano(vO, entre(vO, vNE, 0.085), 2.9);
  fondo(piel, CARAS[2], 'alta', -0.56, () => Y_PISO, () => Y_TECHO - 0.25, C(0x0b0b0b), 0, 0.1, 1, 0.9, 0.925);

  // Pilar redondo junto al final de la pared luminosa
  { const p = desde(desde(vS, DE, LE * 0.84), DO, 3.4), R = 0.32; m.parche((u, v) => [p[0] + Math.cos(u * 6.2832) * R, mezcla(Y_PISO, Y_TECHO, v), p[1] + Math.sin(u * 6.2832) * R], 18, 1, C(0xf0d2a4), 0.8, 0.5); }
  // Focos empotrados en el techo
  for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) { const p = desde(desde(vS, DE, LE * (0.3 + i * 0.075)), DO, 1.2 + j * 3); m.caja(p[0], Y_TECHO - 0.03, Y_TECHO - 0.01, p[1], 0.28, 0.28, 0, C(0xfff0d4), 2.2, 0.5); }

  // Gente en las dos terrazas, asomada al antepecho
  const q = desplazar(contorno('baja', Y_PISO), -1.05);
  const SE = t => entre(q[2], q[1], t), OE = t => entre(q[2], q[3], t);
  for (const [i, [x, z, giro]] of [[...SE(0.95), 0.5], [...SE(0.975), -0.4], [...OE(0.87), -1.2], [...OE(0.9), -1.9], [...OE(0.84), -1.5]].entries()) figura(m, x, Y_PISO, z, giro, i, alta ? 8 : 5);

  // Cubierta con pendiente suave hacia el noreste y peto claro
  const g = new THREE.Group(), obra = new THREE.Mesh(m.geometria(), material(ctx, { roughness: 0.82 }, 0.05, 1.7));
  sombra(obra); g.add(obra);
  // Las lamas llevan la oclusión horneada: el mapa de sombras es demasiado basto para su paso y las mancharía
  const lam = new THREE.Mesh(piel.geometria(), material(ctx, { roughness: 0.82 }, 0.05, 1.7, 0.06, 1)); sombra(lam, true, false); g.add(lam);
  // De lejos, cuando cada hilada baja de dos o tres píxeles, la misma superficie toma el tono medio de las lamas y evita el moiré
  const mLiso = material(ctx, { roughness: 0.82, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -40 }, 0.05, 1.7, 0.06, 1), previo = mLiso.onBeforeCompile;
  mLiso.onBeforeCompile = s => {
    previo(s);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      // Solo las caras que miran a la cámara: las de detrás asomarían sobre el peto
      vec3 nCara = cross(dFdx(vPos), dFdy(vPos)); if (dot(nCara.xz, vPos.xz - vec2(10., -20.)) < 0.) nCara = -nCara;
      if (dot(nCara, cameraPosition - vPos) < 0.) discard;
      // px: cuántas hiladas caben en un píxel. Llena y hueco se integran en esa altura: ni trazos ni moiré
      float px = fwidth(vPos.y) / ${P.toFixed(2)}, x = (vPos.y - ${Y0.toFixed(4)}) / ${P.toFixed(2)}, x0 = x - px * .5, x1 = x + px * .5;
      const float LLENO = .68; float lama = ((floor(x1) - floor(x0)) * LLENO + min(fract(x1), LLENO) - min(fract(x0), LLENO)) / max(px, 1e-4);
      lama = mix(clamp(lama, 0., 1.), LLENO, smoothstep(.75, 1., px));
      outgoingLight *= mix(vec3(1.), vec3(1.16, 1.04, .94), smoothstep(.4, 1., uNoche));
      outgoingLight *= mix(.26, .85, lama);
      // Vetas largas de dos hiladas: conservan de lejos la textura horizontal sin bajar del tamaño de píxel
      outgoingLight *= 1. + ((ruido(vPos * vec3(.22, 1.7, .22)) - .5) * .42 + (ruido(vPos * vec3(.7, 3.2, .7) + 9.) - .5) * .3 * (1. - smoothstep(.7, 1.3, px))) * smoothstep(.3, .6, px);
      diffuseColor.a = mix(.95, .68, smoothstep(.1, .5, uNoche)) * smoothstep(.12, .27, px);
      #include <opaque_fragment>`);
  };
  mLiso.customProgramCacheKey = () => 'pabellon_liso';
  const prof = new THREE.Mesh(liso.geometria(), mLiso); prof.renderOrder = 1; g.add(prof);
  const cristal = new THREE.Mesh(geometriaPanos(vidrio, 5), materialVidrio(ctx, { nombre: 'vidrio-alto', sondas: ['alta'], f0: 0.15 })); cristal.renderOrder = 4; g.add(cristal);
  return g;
}

// Figura de pie de 1,72 m a base de anillos elípticos
const ROPA = [[0x8795a5, 0x23262d], [0xb39a90, 0x3a3436], [0x2b2b2f, 0x23262d], [0x8a7a68, 0x2f3440], [0x1f2228, 0x1c1c20]];
function figura(m, x, y, z, giro, i, n) {
  const c = Math.cos(giro), s = Math.sin(giro), [torso, pierna] = ROPA[i % ROPA.length], e = i % 2 ? 0.95 : 1.02;
  const P1 = (l, d) => [[0, 0.05, 0.12, l * 0.09, d + 0.05], [0.1, 0.055, 0.06, l * 0.09, d], [0.48, 0.065, 0.075, l * 0.09, d * 0.6], [0.9, 0.095, 0.11, l * 0.08, 0]];
  const BR = l => [[1.42, 0.055, 0.06, l * 0.19, 0], [1.12, 0.05, 0.055, l * 0.25, 0.04], [0.98, 0.035, 0.04, l * 0.2, 0.26]];
  const partes = [[pierna, P1(-1, 0.06)], [pierna, P1(1, -0.05)], [torso, BR(-1)], [torso, BR(1)],
    [torso, [[0.82, 0.175, 0.125, 0, 0], [1.05, 0.155, 0.105, 0, 0], [1.3, 0.195, 0.12, 0, 0], [1.42, 0.17, 0.1, 0, 0], [1.48, 0.06, 0.06, 0, 0]]],
    [0xb98d70, [[1.45, 0.05, 0.05, 0, 0], [1.555, 0.062, 0.078, 0, 0.012], [1.64, 0.07, 0.085, 0, 0.012]]], [0x2a201a, [[1.56, 0.074, 0.075, 0, -0.022], [1.66, 0.08, 0.095, 0, -0.004], [1.725, 0.01, 0.01, 0, -0.01]]]];
  for (const [col, a] of partes) for (let k = 0; k < a.length - 1; k++) m.parche((u, v) => {
    const q = a[k + Math.round(v)], t = u * Math.PI * 2, px = (q[3] + Math.cos(t) * q[1]) * e, pz = (q[4] + Math.sin(t) * q[2]) * e; return [x + px * c - pz * s, y + q[0] * e, z + px * s + pz * c];
  }, n, 1, C(col), 0.12, 0.8);
}

// ---------------------------------------------------------------- cubierta de placas
// Plano de cubierta que pasa por las esquinas S, SE y O, justo bajo el remate de lamas
const PLANO = (() => {
  const p = [[2, 26], [1, 23], [3, 23]].map(([i, k]) => { const y = Y(k) + 0.02, q = ESQUINAS.alta[i](y); return new THREE.Vector3(q[0], y, q[1]); });
  const n = new THREE.Vector3().crossVectors(p[1].clone().sub(p[0]), p[2].clone().sub(p[0])).normalize(); if (n.y < 0) n.negate();
  return { n, y: (x, z) => p[0].y - (n.x * (x - p[0].x) + n.z * (z - p[0].z)) / n.y };
})();

function cubiertaPlacas(ctx) {
  const g = new THREE.Group(), borde = desplazar(contorno('alta', PABELLON.yTecho - 1), -0.3), m = new Malla();
  m.quad(...borde.map(p => [p[0], PLANO.y(...p), p[1]]), C(0xeae3d7), 0, 1);
  g.add(new THREE.Mesh(m.geometria(), material(ctx, { roughness: 0.9 }, 0.05, 1.7)));

  // Las cuatro bandas claras son paralelas; entre ellas, filas de módulos paralelas a las bandas
  const D = desplazar(contorno('alta', PABELLON.yTecho - 1), -1.15), e = uni([-4.5, -30.1], [28.8, -12.6]), w = [-e[1], e[0]], t = p => p[0] * w[0] + p[1] * w[1];
  const ejes = [[17, -32.65], [12.15, -21.35], [7.45, -9.95], [3.15, 1.75]].map(t), cortes = [Math.min(...D.map(t)), ...ejes, Math.max(...D.map(t))];
  const LZ = 1.04, SEP = 0.4, sitios = [], cx = D.reduce((s, p) => s + p[0], 0) / 4, cz = D.reduce((s, p) => s + p[1], 0) / 4;
  const lado = (a, b, p) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / dist(a, b), signo = Math.sign(lado(D[0], D[1], [cx, cz]));
  for (let k = 0; k < cortes.length - 1; k++) {
    const util = cortes[k + 1] - cortes[k] - (k === 0 || k === cortes.length - 2 ? SEP : 2 * SEP), filas = Math.max(1, Math.round(util / LZ)), lz = util / filas, ini = cortes[k] + (k === 0 ? 0 : SEP);
    for (let j = 0; j < filas; j++) {
      // Tramo de la fila que cabe entero dentro del borde
      const v = ini + (j + 0.5) * lz, Q = (s, o) => [e[0] * s + w[0] * (v + o), e[1] * s + w[1] * (v + o)];
      let s0 = -90, s1 = 90;
      D.forEach((a, n) => { const b = D[(n + 1) % 4]; for (const o of [-lz / 2, lz / 2]) {
        const f0 = lado(a, b, Q(0, o)) * signo, p = lado(a, b, Q(1, o)) * signo - f0, c = -f0 / p; if (p > 0) s0 = Math.max(s0, c); else s1 = Math.min(s1, c);
      } });
      if (s1 - s0 < 0.8) continue;
      sitios.push([...Q((s0 + s1) / 2, 0), s1 - s0, lz]);
    }
  }
  const pz = new Malla(), z0 = -0.5, z1 = 0.4; Malla.detalle = 1;
  pz.quad([-0.5, 0, z0], [-0.5, 0, z1], [0.5, 0, z1], [0.5, 0, z0], C(0xffffff), 0, 1);
  pz.quad([-0.5, 0, z1], [-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 0, z1], C(0xb4b8c4), 0, 1);
  const geo = pz.geometria();
  const placas = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide }), sitios.length);
  const o = new THREE.Object3D(), r = azar(3), col = C(0x6a7fa9), giro = new THREE.Matrix4(), X = new THREE.Vector3(e[0], 0, e[1]), Zv = new THREE.Vector3();
  X.addScaledVector(PLANO.n, -X.dot(PLANO.n)).normalize(); Zv.crossVectors(X, PLANO.n).normalize(); giro.makeBasis(X, PLANO.n, Zv); o.quaternion.setFromRotationMatrix(giro);
  sitios.forEach(([x, z, ex, ez], i) => {
    o.position.set(x, PLANO.y(x, z) + 0.1, z); o.scale.set(ex, 1, ez); o.updateMatrix(); placas.setMatrixAt(i, o.matrix);
    placas.setColorAt(i, col.clone().multiplyScalar(0.96 + r() * 0.08));
  });
  placas.receiveShadow = true; placas.computeBoundingSphere(); g.add(placas);
  return g;
}

export function crearPabellon(ctx) {
  const alta = ctx.calidad.nivel !== 'baja', grupo = new THREE.Group();
  Malla.detalle = alta ? 1 : 0.6;
  grupo.name = 'pabellon';
  grupo.add(cuerpo(ctx, alta), cubiertaPlacas(ctx));
  reflejable(grupo);
  // Proyección en planta del vuelo del pabellón: por debajo no caben árboles
  const vueloPabellon = desplazar([ESQ_NE(Y_BAJO), ESQUINAS.baja[1](Y_BAJO), ESQ_S(Y0), ESQUINAS.baja[3](Y0)], 1);
  return { grupo, vueloPabellon };
}
