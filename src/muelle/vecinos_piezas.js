// Taller de los edificios vecinos: acumula caras en mallas únicas por material (pocas llamadas)
// y define los materiales compartidos (mate con juntas, vidrio con interior fingido, placas…).
import * as THREE from 'three';
import { dentro } from '../nucleo/util.js';

// Todos los edificios del muelle comparten orientación: eje x local = tierra adentro desde el
// muelle oeste (SE), eje z local = a lo largo del muelle (SO).
const C = 0.8577, S = 0.5142;

export class Taller {
  constructor(nivel) { this.nivel = nivel; this.fino = nivel === 'alta'; this.baja = nivel === 'baja'; this.lotes = {}; this.marco(0, 0, 0); this.tintes = new Map(); }
  // Origen (en metros de la maqueta) y giro propio del siguiente grupo de piezas
  marco(ox, oz, giro = null) {
    const [c, s] = giro === null ? [C, S] : [Math.cos(giro), Math.sin(giro)];
    Object.assign(this, { ox, oz, c, s });
  }
  aMundo(x, z) { return [this.ox + x * this.c - z * this.s, this.oz + x * this.s + z * this.c]; }
  tinte(hex) { let t = this.tintes.get(hex); if (!t) { t = new THREE.Color(hex).toArray(); this.tintes.set(hex, t); } return t; }
  lote(m) { return this.lotes[m] ||= { p: [], n: [], u: [], k: [], l: [], i: [], v: 0 }; }

  // Cara de 3 o 4 vértices en sentido antihorario vista desde fuera.
  // o: { uv:[[u,v]…], luz:[…] luz nocturna horneada, ao:[…] oscurecimiento, n:[[x,z]…] normales suaves }
  cara(m, ps, color, o = {}) {
    const L = this.lote(m), [a, b, d] = [ps[0], ps[1], ps[ps.length - 1]], t = Array.isArray(color) ? color : this.tinte(color);
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2], nz = e[0] * f[1] - e[1] * f[0];
    const q = Math.hypot(nx, ny, nz) || 1; nx /= q; ny /= q; nz /= q;
    ps.forEach((p, i) => {
      L.p.push(this.ox + p[0] * this.c - p[2] * this.s, p[1], this.oz + p[0] * this.s + p[2] * this.c);
      const [ax, az] = o.n ? o.n[i] : [nx, nz], ay = o.n ? 0 : ny;
      L.n.push(ax * this.c - az * this.s, ay, ax * this.s + az * this.c);
      L.u.push(o.uv ? o.uv[i][0] : 0.5, o.uv ? o.uv[i][1] : 0.5);
      const s = o.ao ? o.ao[i] : 1; L.k.push(t[0] * s, t[1] * s, t[2] * s);
      L.l.push(o.luz ? o.luz[i] : 0);
      if (i > 1) L.i.push(L.v, L.v + i - 1, L.v + i);
    });
    L.v += ps.length;
  }
  // Caja alineada con el marco. o.j=[a,b]: juntas cada a (horizontal) y b (vertical) metros; o.sin: caras omitidas
  caja(m, color, x0, y0, z0, x1, y1, z1, o = {}) {
    const j = o.j, U = v => junta(v, j[0]), V = v => junta(v, j[1]), uv = (a, b, c, d) => j ? [[U(a), V(c)], [U(b), V(c)], [U(b), V(d)], [U(a), V(d)]] : undefined;
    const sin = o.sin || '', l = o.luz, lv = l && [l[0], l[0], l[1], l[1]], a = o.ao, av = a && [a[0], a[0], a[1], a[1]], X = x1 - x0, Y = y1 - y0, Z = z1 - z0;
    if (!sin.includes('n')) this.cara(m, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], color, { uv: uv(0, X, 0, Y), luz: lv, ao: av });
    if (!sin.includes('s')) this.cara(m, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], color, { uv: uv(0, X, 0, Y), luz: lv, ao: av });
    if (!sin.includes('o')) this.cara(m, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], color, { uv: uv(0, Z, 0, Y), luz: lv, ao: av });
    if (!sin.includes('e')) this.cara(m, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], color, { uv: uv(0, Z, 0, Y), luz: lv, ao: av });
    if (!sin.includes('t')) this.cara(m, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], o.techo ?? color, { uv: uv(0, X, 0, Z) });
    if (!sin.includes('b')) this.cara(m, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], color, { uv: uv(0, X, 0, Z), luz: l && [l[0], l[0], l[0], l[0]] });
  }
  // Barra de sección rectangular entre dos puntos (a = ancho, h = canto)
  barra(m, color, p, q, a, h = a) {
    const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
    const l = Math.abs(d.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-d.z, 0, d.x).normalize(), u = l.clone().cross(d).normalize();
    if (u.y < 0) u.negate();
    const e = (c, i, k) => [c[0] + l.x * i * a / 2 + u.x * k * h / 2, c[1] + l.y * i * a / 2 + u.y * k * h / 2, c[2] + l.z * i * a / 2 + u.z * k * h / 2];
    const s = [[-1, -1], [1, -1], [1, 1], [-1, 1]], giro = new THREE.Vector3().crossVectors(l, u).dot(d) > 0;
    for (let i = 0; i < 4; i++) {
      const [A, B] = giro ? [s[i], s[(i + 1) % 4]] : [s[(i + 1) % 4], s[i]];
      this.cara(m, [e(q, ...A), e(q, ...B), e(p, ...B), e(p, ...A)], color);
      const L = this.lote(m), k = L.v - 4;                       // orienta la cara hacia fuera
      const cx = (L.p[k * 3] + L.p[k * 3 + 6]) / 2, cy = (L.p[k * 3 + 1] + L.p[k * 3 + 7]) / 2, cz = (L.p[k * 3 + 2] + L.p[k * 3 + 8]) / 2;
      const [mx, mz] = this.aMundo((p[0] + q[0]) / 2, (p[2] + q[2]) / 2), my = (p[1] + q[1]) / 2;
      if ((cx - mx) * L.n[k * 3] + (cy - my) * L.n[k * 3 + 1] + (cz - mz) * L.n[k * 3 + 2] < 0) {
        for (let w = k * 3; w < k * 3 + 12; w++) L.n[w] *= -1;
        const n = L.i.length; for (let w = n - 6; w < n; w += 3) [L.i[w], L.i[w + 1]] = [L.i[w + 1], L.i[w]];
      }
    }
  }
  // Muro vertical por una línea [x,z]…; exterior a la derecha de quien mira con «arriba × normal» = avance
  muro(m, color, ps, y0, y1, o = {}) {
    const n = ps.length, tot = o.cerrado ? n : n - 1, no = [];
    for (let i = 0; i < tot; i++) { const a = ps[i], b = ps[(i + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; no[i] = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d, d]; }
    const media = (a, b) => { if (!a || !b) return a || b; if (!o.suave || a[0] * b[0] + a[1] * b[1] < 0.75) return null; const x = a[0] + b[0], z = a[1] + b[1], h = Math.hypot(x, z); return [x / h, z / h]; };
    const j = o.j || (m === 'vidrio' ? [1, 1] : null), vb = o.vb ?? (m === 'vidrio' ? y0 : 0); let s = o.s0 || 0;
    for (let i = 0; i < tot; i++) {
      const a = ps[i], b = ps[(i + 1) % n], N = no[i];
      const na = media(no[i - 1] || (o.cerrado ? no[tot - 1] : null), N) || N, nb = media(N, no[i + 1] || (o.cerrado ? no[0] : null)) || N;
      const l = o.luz, k = o.ao;
      this.cara(m, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], color, {
        uv: j ? [[junta(s, j[0]), junta(y0 - vb, j[1])], [junta(s + N[2], j[0]), junta(y0 - vb, j[1])], [junta(s + N[2], j[0]), junta(y1 - vb, j[1])], [junta(s, j[0]), junta(y1 - vb, j[1])]] : undefined,
        luz: l && [l[0], l[0], l[1], l[1]], ao: k && [k[0], k[0], k[1], k[1]], n: [na, nb, nb, na],
      });
      s += N[2];
    }
  }
  // Tapa horizontal de un polígono (con huecos); abajo = true la mira hacia el suelo
  tapa(m, color, ps, y, o = {}) {
    const f = p => p.map(([x, z]) => new THREE.Vector2(x, -z)), h = (o.huecos || []).map(f), c = f(ps), v = [...c, ...h.flat()];
    const j = o.j;
    for (const t of THREE.ShapeUtils.triangulateShape(c, h)) {
      let [a, b, d] = t.map(i => v[i]);
      if (((b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x) > 0) === !!o.abajo) [b, d] = [d, b];
      const q = [a, b, d], l = o.luz || 0, alto = typeof y === 'function' ? y : () => y;
      this.cara(m, q.map(p => [p.x, alto(p.x, -p.y), -p.y]), color, { uv: j && q.map(p => [junta(p.x, j[0]), junta(-p.y, j[1])]), luz: [l, l, l] });
    }
  }
  // Prisma: muro cerrado + tapa superior (e inferior si o.fondo)
  prisma(m, color, ps, y0, y1, o = {}) {
    const p = orientar(ps); this.muro(m, color, p, y0, y1, { ...o, cerrado: true });
    if (!o.sinTapa) this.tapa(m, o.techo ?? color, p, y1, { j: o.jt });
    if (o.fondo) this.tapa(m, o.colorFondo ?? color, p, y0, { abajo: true, luz: o.luzFondo, j: o.jf });
  }
  cilindro(m, color, x, z, r, y0, y1, n = 10, o = {}) { this.prisma(m, color, circulo(x, z, r, n), y0, y1, { suave: true, ...o }); }
  // Cono truncado (farolas, cúpulas, toldos)
  cono(m, color, x, z, r0, y0, r1, y1, n = 24, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.28319, b = (i + 1) / n * 6.28319, P = (r, y, t) => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
      const col = Array.isArray(color) ? color[i % color.length] : color;
      const v = r1 > 0.01 ? [P(r0, y0, b), P(r0, y0, a), P(r1, y1, a), P(r1, y1, b)] : [P(r0, y0, b), P(r0, y0, a), P(0, y1, a)];
      this.cara(m, v, col, { uv: o.radios && v.map((_, k) => [(k === 0 || k === 3 ? i + 1 : i) * o.radios, 0.5]), luz: o.luz && v.map((_, k) => o.luz[k < 2 ? 0 : 1]) });
    }
  }
  // Barandilla de montantes, pasamanos y dos cables, o de vidrio
  baranda(ps, y, { alto = 1.05, vidrio = false, paso = 1.6, color = 0x8d9294, cerrado = false, grueso = 0.06 } = {}) {
    const g = grueso / 2, n = ps.length, tot = cerrado ? n : n - 1; if (this.baja) paso *= 2;
    for (let i = 0; i < tot; i++) {
      const a = ps[i], b = ps[(i + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 0.05) continue;
      this.barra('metalD', color, [a[0], y + alto, a[1]], [b[0], y + alto, b[1]], grueso + 0.01, grueso);
      if (vidrio) { const v = [[a[0], y + 0.08, a[1]], [b[0], y + 0.08, b[1]], [b[0], y + alto - 0.04, b[1]], [a[0], y + alto - 0.04, a[1]]]; this.cara('cristal', v, 0xdfeaea); }
      else if (!this.baja) for (const h of [0.35, 0.7]) this.barra('metalD', color, [a[0], y + h, a[1]], [b[0], y + h, b[1]], 0.03);
      const k = Math.max(1, Math.round(d / paso));
      for (let q = 0; q < k; q++) { const x = a[0] + (b[0] - a[0]) * q / k, z = a[1] + (b[1] - a[1]) * q / k; this.caja('metalD', color, x - g, y, z - g, x + g, y + alto, z + g, { sin: 'tb' }); }
    }
  }
  // Montantes repartidos sobre una línea curva (paso medido a lo largo de toda la línea)
  montantesCurva(ps, y0, y1, o = {}) {
    let falta = 0; const paso = o.paso || 2;
    for (let i = 0; i < ps.length - 1; i++) {
      const [p, q] = [ps[i], ps[i + 1]], d = Math.hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
      for (; falta <= d; falta += paso) { const c = [p[0] + u[0] * falta, p[1] + u[1] * falta]; this.montantes([[c[0], c[1]], [c[0] + u[0] * 0.001, c[1] + u[1] * 0.001]], y0, y1, { ...o, paso: 1, uno: true }); }
      falta -= d;
    }
  }
  // Montantes verticales delante de un vidrio, siguiendo una línea
  montantes(ps, y0, y1, { paso = 3, a = 0.08, f = 0.16, color = 0x3b4042, cerrado = false, m = 'metalD', sale = 0.02, uno = false } = {}) {
    const n = ps.length, tot = cerrado ? n : n - 1;
    for (let i = 0; i < tot; i++) {
      const p = ps[i], q = ps[(i + 1) % n], d = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / d, (q[1] - p[1]) / d], nn = [-t[1], t[0]];
      const k = Math.max(1, Math.round(d / paso));
      for (let e = 0; e <= (uno ? 0 : k); e++) {
        const s = d * e / k, P = (u, w) => [p[0] + t[0] * (s + u) + nn[0] * w, p[1] + t[1] * (s + u) + nn[1] * w];
        const l = [P(-a / 2, sale), P(-a / 2, f), P(a / 2, f), P(a / 2, sale)];
        this.muro(m, color, l, y0, y1);
      }
    }
  }
  // Travesaños horizontales siguiendo una línea cerrada o abierta
  travesanos(ps, ys, { h = 0.1, f = 0.12, color = 0x3b4042, cerrado = false, m = 'metalD' } = {}) {
    const q = cerrado ? desfase(ps, f) : null, n = ps.length;
    for (const y of ys) {
      if (cerrado) { this.muro(m, color, q, y - h / 2, y + h / 2, { cerrado: true }); this.tapa(m, color, q, y + h / 2, { huecos: [ps] }); }
      else for (let i = 0; i < n - 1; i++) this.barra(m, color, [ps[i][0], y, ps[i][1]], [ps[i + 1][0], y, ps[i + 1][1]], f * 2, h);
    }
  }
  // Máquina de climatización: caja con lamas, ventiladores oscuros encima y bancada
  maquina(x, z, w, d, h, y, color = 0xb9bdbc) {
    this.caja('mateD', 0x74787a, x + 0.1, y, z + 0.1, x + w - 0.1, y + 0.3, z + d - 0.1, { sin: 'tb' });
    this.caja('mateD', color, x, y + 0.3, z, x + w, y + h, z + d, { sin: 'b', j: [0.9, 0.22] });
    if (this.baja) return;
    const n = Math.max(1, Math.round(w / d)), r = Math.min(d, w / n) * 0.36;
    for (let i = 0; i < n; i++) this.cilindro('mateD', 0x55595b, x + w * (i + 0.5) / n, z + d / 2, r, y + h, y + h + 0.14, 10, { techo: 0x2c2f31 });
  }
  // Campo de placas solares dentro de un polígono: módulos inclinados en filas, con pasillos
  placas(poli, y, { w = 2.1, d = 1.17, inc = 0.05, paso = 1.21, calles = 0, evita = () => false, sube = 0.18 } = {}) {
    const xs = poli.map(p => p[0]), zs = poli.map(p => p[1]), cota = typeof y === 'function' ? y : () => y;
    const f = this.baja ? 3 : 1; let n = 0;                       // en baja, módulos tres veces más largos
    for (let z = Math.min(...zs); z < Math.max(...zs); z += paso) {
      if (calles && (n++ % calles) === calles - 1) continue;
      for (let x = Math.min(...xs); x < Math.max(...xs); x += w * f + 0.02) {
        const e = [[x, z], [x + w * f, z], [x + w * f, z + d], [x, z + d]];
        if (e.some(p => !dentro(poli, ...p)) || evita(x + w * f / 2, z + d / 2)) continue;
        const a = sube, b = sube + Math.sin(inc) * d, Y = (p, h) => [p[0], cota(p[0], p[1]) + h, p[1]];
        this.cara('placas', [Y(e[3], a), Y(e[2], a), Y(e[1], b), Y(e[0], b)], 0xffffff, { uv: [[0, 0], [6 * f, 0], [6 * f, 3], [0, 3]] });
        if (this.fino) this.cara('mateD', [Y(e[1], 0.02), Y(e[0], 0.02), Y(e[0], b), Y(e[1], b)], 0x70757a);
      }
    }
  }
  mallas(mats) {
    const g = new THREE.Group();
    for (const [k, L] of Object.entries(this.lotes)) {
      const b = new THREE.BufferGeometry();
      b.setAttribute('position', new THREE.Float32BufferAttribute(L.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(L.n, 3));
      b.setAttribute('uv', new THREE.Float32BufferAttribute(L.u, 2)); b.setAttribute('color', new THREE.Float32BufferAttribute(L.k, 3));
      b.setAttribute('aLuz', new THREE.Float32BufferAttribute(L.l, 1)); b.setIndex(L.i);
      const m = new THREE.Mesh(b, mats[k]); m.name = `vecinos_${k}`; g.add(m);
    }
    return g;
  }
}

// Coordenada de junta: v metros con una junta cada `cada` metros (9 o más = sin juntas)
const junta = (v, cada) => cada >= 9 ? 0.5 : v / cada;

// ---- Polígonos [x,z] ----
const area = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
export const orientar = p => area(p) < 0 ? p : [...p].reverse();
export const rect = (x0, z0, x1, z1) => orientar([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
export const circulo = (x, z, r, n = 32) => orientar(Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 6.28319) * r, z + Math.sin(i / n * 6.28319) * r]));
// Redondea las esquinas; r puede ser un número o una lista por vértice
export function redondear(p, r, n = 6) {
  const o = [], N = p.length;
  p.forEach((b, i) => {
    const a = p[(i + N - 1) % N], c = p[(i + 1) % N], R = Array.isArray(r) ? r[i] : r; if (!R) return o.push(b);
    const da = Math.hypot(a[0] - b[0], a[1] - b[1]), dc = Math.hypot(c[0] - b[0], c[1] - b[1]), t = Math.min(R, da * 0.48, dc * 0.48);
    const A = [b[0] + (a[0] - b[0]) * t / da, b[1] + (a[1] - b[1]) * t / da], B = [b[0] + (c[0] - b[0]) * t / dc, b[1] + (c[1] - b[1]) * t / dc];
    for (let k = 0; k <= n; k++) { const s = k / n, q = 1 - s; o.push([q * q * A[0] + 2 * q * s * b[0] + s * s * B[0], q * q * A[1] + 2 * q * s * b[1] + s * s * B[1]]); }
  });
  return o;
}
// Desplaza un polígono orientado hacia fuera (d > 0) o hacia dentro (d < 0)
export function desfase(p, d) {
  const n = p.length;
  return p.map((b, i) => {
    const a = p[(i + n - 1) % n], c = p[(i + 1) % n], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1;
    const x = -u[1] / lu - v[1] / lv, z = u[0] / lu + v[0] / lv, h = x * x + z * z || 1;
    return [b[0] + x * 2 * d / h, b[1] + z * 2 * d / h];
  });
}

// ---- Materiales ----
const RUIDO = `
float vhash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vruido(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(vhash(i), vhash(i + vec3(1,0,0)), f.x), mix(vhash(i + vec3(0,1,0)), vhash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(vhash(i + vec3(0,0,1)), vhash(i + vec3(1,0,1)), f.x), mix(vhash(i + vec3(0,1,1)), vhash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float vjunta(vec2 u, float w){ vec2 d = min(fract(u), 1. - fract(u)), f = fwidth(u) + 1e-5; vec2 l = 1. - smoothstep(vec2(w), w + f * 1.2, d);
  l *= clamp(2.4 * w / f, 0., 1.) * clamp(1.6 - f * 3., 0., 1.); return max(l.x, l.y); }`   // de lejos la junta pierde fuerza, no se ensancha;
const conMundo = (s, ctx) => {
  s.uniforms.uNoche = ctx.u.noche;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLuz; varying float vLuz; varying vec3 vPw; varying vec3 vNw; varying vec2 vJ;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvLuz = aLuz; vJ = uv; vPw = (modelMatrix * vec4(transformed, 1.)).xyz; vNw = mat3(modelMatrix) * normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uNoche; varying float vLuz; varying vec3 vPw; varying vec3 vNw; varying vec2 vJ;\n${RUIDO}`);
};
const LUZ_HORNEADA = `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vLuz * uNoche * diffuseColor.rgb * vec3(1., .62, .33);`;

export function materiales(ctx) {
  // Mate: hormigón, blanco, terracota, madera, grava. Manchas muy suaves y juntas dibujadas con uv
  const mate = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 });
  mate.onBeforeCompile = s => {
    conMundo(s, ctx);
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float vlejos = smoothstep(420., 90., distance(vPw, cameraPosition));
      float vr = vruido(vPw * vec3(.16, .3, .16)) * .6 + vruido(vPw * vec3(.9, .16, .9)) * .4;
      diffuseColor.rgb *= .93 + .12 * vr + (vruido(vPw * 7.) - .5) * .07 * vlejos;
      diffuseColor.rgb *= 1. - .34 * vjunta(vJ, .012);`).replace('#include <emissivemap_fragment>', LUZ_HORNEADA);
  };
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35 });
  metal.onBeforeCompile = s => { conMundo(s, ctx); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', LUZ_HORNEADA); };

  // Vidrio con interior fingido por paralaje. color.r = altura de planta /10, color.g = módulo /10, color.b = luz de noche
  const vidrio = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.07, metalness: 0.3, envMapIntensity: 1 });
  vidrio.onBeforeCompile = s => {
    conMundo(s, ctx);
    s.fragmentShader = s.fragmentShader
      .replace('#include <color_fragment>', 'vec3 vpar = vColor.rgb * vec3(10., 10., 1.); diffuseColor.rgb = vec3(.062, .078, .078);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 vN = normalize(vNw), vT = normalize(vec3(vN.z, 0., -vN.x) + vec3(1e-5, 0., 0.));
        vec2 vh = floor(vJ / vec2(vpar.y * .5, vpar.x * .5));
        vec2 vi = vec2(vhash(vec3(vh, 3.)), vhash(vec3(vh, 9.))) - .5;
        normal = normalize(normal + mat3(viewMatrix) * (vT * vi.x + vec3(0., vi.y, 0.)) * .022);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 vV = normalize(vPw - cameraPosition);
        float dz = max(-dot(vV, vN), .06), dx = dot(vV, vT), dy = vV.y;
        vec2 cel = vec2(vpar.y * 3., vpar.x), q = vJ / cel, c0 = floor(q), fr = fract(q);
        float prof = 5. + 4. * vhash(vec3(c0.y, 4., 7.));
        float tf = prof / dz, ty = (dy > 0. ? (1. - fr.y) * cel.y : fr.y * cel.y) / max(abs(dy), 1e-3);
        float tt = min(tf, ty); float hx = vJ.x + dx * tt, hz = dz * tt, hy = fr.y * cel.y + dy * tt;
        vec3 inte;
        if (ty < tf) {                                             // techo con líneas de luz, o suelo
          float lin = smoothstep(.12, .05, abs(fract(hz / 2.6) - .5)) * step(.3, fract(hx / 2.4));
          inte = dy > 0. ? vec3(.34) + 1.9 * lin * clamp(1.4 - fwidth(hz), 0., 1.) : vec3(.15, .125, .10) * (.8 + .4 * vhash(vec3(floor(hx / 1.6), floor(hz / 1.6), 8.)));
        } else {                                                   // fondo: paños y muebles
          float b = vhash(vec3(floor(hx / 5.4), c0.y, 1.)), e = step(.35, vhash(vec3(floor(hx / 2.4), c0.y, 5.)));
          inte = mix(vec3(.27, .24, .20), vec3(.42, .37, .31), b) * mix(.55, 1.08, smoothstep(0., .8, hy / cel.y));
          inte *= hy < .95 * e ? .62 : 1.; inte *= fract(hx / 5.4) < .07 ? .45 : 1.;
        }
        inte *= exp(-hz * .13);
        // reflejo difuso del arbolado cercano en la parte baja, solo de día
        float hoja = vruido(vPw * vec3(.3, .22, .3)) * .45 + vruido(vPw * vec3(1.3, .9, 1.3)) * .55;
        totalEmissiveRadiance += vec3(.034, .036, .024) * smoothstep(.40, .75, hoja) * smoothstep(17., 6., vPw.y) * (1. - uNoche);
        float zona = vhash(vec3(floor(vJ.x / cel.x), c0.y, 2.)), enc = mix(.25, 1., smoothstep(.25, .8, zona));
        float cristal = 1. - pow(1. - dz, 4.);
        totalEmissiveRadiance += inte * cristal * (.36 * (1. - uNoche) + uNoche * vpar.z * enc * vec3(1., .66, .36) * 1.5);`);
  };
  const cristal = new THREE.MeshStandardMaterial({ color: 0xcfe0df, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const agua = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.05, emissive: 0x3fa9a4, emissiveIntensity: 0 });

  // Placas: azul-gris con retícula fina de células
  const placas = new THREE.MeshStandardMaterial({ color: 0x4c5b7e, vertexColors: true, roughness: 0.32, metalness: 0.3, envMapIntensity: 1.1 });
  placas.onBeforeCompile = s => {
    conMundo(s, ctx);
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 vm = floor(vPw.xz / 2.3); diffuseColor.rgb *= .93 + .14 * vhash(vec3(vm, 1.));
      vec2 vb = min(vJ, vec2(1e3, 3.) - vJ); float marco = 1. - smoothstep(.06, .06 + fwidth(vJ.x) , min(min(vb.y, vJ.x), min(fract(vJ.x / 6.) * 6., 6. - fract(vJ.x / 6.) * 6.)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .46, .52), max(marco * .6 * clamp(.1 / fwidth(vJ.x), .0, 1.), vjunta(vJ, .02) * .28));`);
  };
  const mural = new THREE.MeshStandardMaterial({ map: lienzoMural(ctx), roughness: 0.6 });
  const luz = new THREE.MeshStandardMaterial({ color: 0xd9d4c8, roughness: 0.5, emissive: 0xffb56a, emissiveIntensity: 0 });
  return { mate, mateD: mate, metal, metalD: metal, vidrio, cristal, agua, placas, mural, luz };
}

// Banda mural: fondo marino abstracto en azules intensos, con manchas claras en movimiento; sin figuras ni texto
function lienzoMural(ctx) {
  const W = 2048, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, '#3a8fae'); f.addColorStop(0.4, '#205f96'); f.addColorStop(1, '#152f60');
  g.fillStyle = f; g.fillRect(0, 0, W, H);
  let a = 7; const r = () => (a = (a * 16807) % 2147483647) / 2147483647;
  const azules = ['#357fa8', '#235488', '#4f9fb0', '#1c335f', '#2f6a99', '#6fb1b8', '#24467c'];
  const mancha = (x, y, R, col, al, e = 1) => { const n = 2 + Math.floor(r() * 3), p = r() * 6, q = r() * 3; g.globalAlpha = al; g.fillStyle = col; g.beginPath(); for (let k = 0; k <= 36; k++) { const t = k / 36 * 6.2832, d = R * (0.78 + 0.16 * Math.sin(t * n + p) + 0.08 * Math.sin(t * 5 + q)); g.lineTo(x + Math.cos(t) * d * e, y + Math.sin(t) * d * 0.55); } g.fill(); };
  for (let i = 0; i < 190; i++) mancha(r() * W, r() * H, 14 + r() * r() * 110, azules[Math.floor(r() * 7)], 0.25 + r() * 0.35, 1.6);
  for (let i = 0; i < 220; i++) mancha(r() * W, H * (0.6 + r() * 0.42), 4 + r() * 20, ['#12284f', '#2b7690', '#3f8f94', '#8a6f86', '#b08a78'][Math.floor(r() * 5)], 0.5, 1);
  for (let i = 0; i < 190; i++) mancha(r() * W, H * (0.1 + r() * 0.62), 3 + r() * r() * r() * 34, ['#e9f1ee', '#bfe0e2', '#f1e6c8', '#8fd0d8'][Math.floor(r() * 4)], 0.6 + r() * 0.35, 1.7);
  for (let i = 0; i < 2600; i++) { const x = r() * W, y = r() * H; g.globalAlpha = 0.06 + r() * 0.12; g.fillStyle = r() < 0.5 ? '#ffffff' : '#15303f'; g.fillRect(x, y, 3 + r() * 16, 1 + r() * 1.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ctx.renderer.capabilities.getMaxAnisotropy(); return t;
}
