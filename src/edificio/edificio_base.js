// Herramientas del módulo edificio: constructor de mallas, texturas por código y materiales.
import * as THREE from 'three';
import { azar } from '../nucleo/util.js';

export const suave = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mezcla = (a, b, t) => a + (b - a) * t;
const SIN_JUNTA = 0.5;

// Acumula parches y cajas en una sola geometría. Cada vértice lleva `aux`:
// x = luz ambiental que recibe (oclusión), y = baño de luz cálida nocturna (negativo: oscurece el color), z/w = coordenadas de junta (junta en cada entero)
export class Malla {
  constructor() { this.p = []; this.n = []; this.uv = []; this.aux = []; this.i = []; }
  vertice(p, n, uv, aux) {
    this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(uv[0], uv[1]);
    this.aux.push(aux[0], aux[1] || 0, aux[2] ?? SIN_JUNTA, aux[3] ?? SIN_JUNTA);
  }
  // Rejilla nu x nv de punto(u,v) con normales suaves dentro del parche; info(u,v,p) -> [[uvx,uvy], aux]
  parche(nu, nv, punto, info, invertir = false) {
    const P = [], base = this.p.length / 3, a = nu + 1, s = invertir ? -1 : 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(punto(i / nu, j / nv));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const A = P[j * a + Math.max(0, i - 1)], B = P[j * a + Math.min(nu, i + 1)], C = P[Math.max(0, j - 1) * a + i], D = P[Math.min(nv, j + 1) * a + i];
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - C[0], vy = D[1] - C[1], vz = D[2] - C[2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = s / (Math.hypot(x, y, z) || 1);
      const [uv, aux] = info(i / nu, j / nv, P[j * a + i]);
      this.vertice(P[j * a + i], [x * l, y * l, z * l], uv, aux);
      if (i < nu && j < nv) {
        const q = base + j * a + i;
        if (invertir) this.i.push(q, q + a, q + 1, q + 1, q + a, q + a + 1); else this.i.push(q, q + 1, q + a, q + 1, q + a + 1, q + a);
      }
    }
  }
  // Prisma recto: centro (x,z), dirección larga (dx,dz) unitaria, semilargos l y w, cotas y0..y1 (número o función de las 4 esquinas).
  // aux(x, y, z, cara): cara 1 y 3 son los testeros (+d y -d)
  caja(x, z, dx, dz, l, w, y0, y1, aux = () => [1, 0], base = false) {
    const nx = -dz, nz = dx, e = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + dx * l * a + nx * w * b, z + dz * l * a + nz * w * b]);
    const f0 = typeof y0 === 'function' ? y0 : () => y0, f1 = typeof y1 === 'function' ? y1 : () => y1;
    for (let k = 0; k < 4; k++) {
      const A = e[k], B = e[(k + 1) % 4], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const ex = (B[0] - A[0]) / L, ez = (B[1] - A[1]) / L, n = [ez, 0, -ex], b = this.p.length / 3;
      for (const [q, f, u] of [[A, f0, 0], [B, f0, L], [B, f1, L], [A, f1, 0]]) { const y = f(q[0], q[1]); this.vertice([q[0], y, q[1]], n, [u + x + z, y], aux(q[0], y, q[1], k)); }
      this.i.push(b, b + 2, b + 1, b, b + 3, b + 2);
    }
    for (const [f, s] of base ? [[f1, 1], [f0, -1]] : [[f1, 1]]) {
      const b = this.p.length / 3;
      for (const q of e) { const y = f(q[0], q[1]); this.vertice([q[0], y, q[1]], [0, s, 0], q, aux(q[0], y, q[1])); }
      if (s > 0) this.i.push(b, b + 2, b + 1, b, b + 3, b + 2); else this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  geometria() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aux', new THREE.Float32BufferAttribute(this.aux, 4));
    g.setIndex(this.i); return g;
  }
}

// Línea en planta con longitud de arco: en(a) -> {x, z, nx, nz, z…}. La normal apunta hacia el este (interior)
export function linea(puntos) {
  const s = [0]; for (let i = 1; i < puntos.length; i++) s[i] = s[i - 1] + Math.hypot(puntos[i][0] - puntos[i - 1][0], puntos[i][1] - puntos[i - 1][1]);
  const largo = s[s.length - 1];
  const pos = a => {
    a = Math.min(largo, Math.max(0, a)); let lo = 0, hi = s.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m] <= a) lo = m; else hi = m; }
    const t = (a - s[lo]) / (s[hi] - s[lo] || 1); return [mezcla(puntos[lo][0], puntos[hi][0], t), mezcla(puntos[lo][1], puntos[hi][1], t)];
  };
  return { largo, en(a) {
    const p = pos(a), A = pos(a - 0.8), B = pos(a + 0.8), l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    return { x: p[0], z: p[1], tx: (B[0] - A[0]) / l, tz: (B[1] - A[1]) / l, nx: (B[1] - A[1]) / l, nz: -(B[0] - A[0]) / l };
  } };
}

// ---------- Texturas ----------
const lienzo = n => { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d')]; };
// Ruido de valores que casa por los bordes, dibujado sobre g con cierta opacidad
function nubes(g, n, celdas, alfa, claro, oscuro, al) {
  const [c, h] = lienzo(celdas + 2), im = h.createImageData(celdas + 2, celdas + 2), v = Array.from({ length: celdas * celdas }, () => al());
  for (let y = 0; y < celdas + 2; y++) for (let x = 0; x < celdas + 2; x++) {
    const r = v[((y + celdas - 1) % celdas) * celdas + (x + celdas - 1) % celdas], q = (y * (celdas + 2) + x) * 4, col = r > 0.5 ? claro : oscuro;
    im.data[q] = col[0]; im.data[q + 1] = col[1]; im.data[q + 2] = col[2]; im.data[q + 3] = Math.abs(r - 0.5) * 510 * alfa;
  }
  h.putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, 1, 1, celdas, celdas, 0, 0, n, n);
}
function textura(c, aniso, srgb = true) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Piedra clara: hiladas de alto variable y piezas de largo irregular, juntas finas (16 m por lado)
export function texturaPavimento(n, aniso) {
  const al = azar(71), [c, g] = lienzo(n), px = n / 16;
  g.fillStyle = '#a5927a'; g.fillRect(0, 0, n, n);
  const j = Math.max(1, 0.014 * px);
  for (let y = 0; y < 16 - 0.01;) {
    let h = [0.32, 0.4, 0.5, 0.62][al() * 4 | 0]; if (16 - y - h < 0.32) h = 16 - y;
    const ini = al() * 2; let x = ini;
    while (x < 16 + ini - 0.01) {
      let w = 0.55 + al() * al() * 1.9; if (16 + ini - x - w < 0.5) w = 16 + ini - x;
      const t = (al() - 0.5) * 20, m = al();
      const base = m < 0.1 ? [207, 182, 150] : m < 0.24 ? [235, 224, 205] : [225, 206, 178];
      g.fillStyle = `rgb(${base.map(v => v + t | 0)})`;
      for (const k of [0, -16]) g.fillRect((x + k) * px + j / 2, y * px + j / 2, w * px - j, h * px - j);
      x += w;
    }
    y += h;
  }
  nubes(g, n, 160, 0.10, [255, 246, 228], [150, 126, 98], al); nubes(g, n, 40, 0.10, [255, 248, 235], [160, 135, 105], al);
  nubes(g, n, n / 4, 0.09, [255, 250, 240], [120, 100, 80], al);
  return textura(c, aniso);
}
// Sustrato con tapizantes: mezcla de mantillo, hierba seca y matas verdes (9 m por lado)
export function texturaTierra(n, aniso) {
  const al = azar(23), [c, g] = lienzo(n);
  g.fillStyle = '#6d6047'; g.fillRect(0, 0, n, n);
  nubes(g, n, 14, 0.5, [112, 112, 66], [88, 74, 54], al);
  const tonos = ['#6f7443', '#59643a', '#868451', '#4c5633', '#a29864', '#7b7a4c', '#5c4f3a', '#93815b'];
  for (let k = 0; k < n * 14; k++) {
    const x = al() * n, y = al() * n, r = (0.4 + al() * al() * 2.6) * n / 512; g.globalAlpha = 0.35 + al() * 0.5; g.fillStyle = tonos[al() * tonos.length | 0];
    for (const [a, b] of [[0, 0], [x < r * 2 ? n : x > n - r * 2 ? -n : 0, y < r * 2 ? n : y > n - r * 2 ? -n : 0]]) { g.beginPath(); g.ellipse(x + a, y + b, r, r * (0.4 + al() * 0.6), al() * 3, 0, 7); g.fill(); }
  }
  g.globalAlpha = 1; return textura(c, aniso);
}
// Hormigón gris cálido claro (5 m por lado), casi liso
export function texturaHormigon(n, aniso) {
  const al = azar(5), [c, g] = lienzo(n);
  g.fillStyle = '#d9ccbb'; g.fillRect(0, 0, n, n);
  nubes(g, n, 5, 0.10, [232, 226, 217], [184, 176, 165], al); nubes(g, n, 24, 0.09, [234, 228, 219], [178, 169, 157], al); nubes(g, n, n / 3, 0.10, [242, 238, 231], [160, 151, 139], al);
  for (let k = 0; k < 260; k++) { g.fillStyle = `rgba(120,108,92,${0.1 + al() * 0.25})`; g.beginPath(); g.arc(al() * n, al() * n, (0.4 + al() * 0.8) * n / 512, 0, 7); g.fill(); }
  return textura(c, aniso);
}
// Cerámica esmaltada en rombo (10,24 m por lado): color, y normales con cada pieza algo girada
export function texturasCeramica(n, aniso) {
  const al = azar(99), [c, g] = lienzo(n), [d, h] = lienzo(n), w = n / 64, a = n / 40;
  g.fillStyle = '#29424b'; g.fillRect(0, 0, n, n); h.fillStyle = 'rgb(128,128,255)'; h.fillRect(0, 0, n, n);
  const tonos = [[34, 56, 70], [40, 68, 82], [52, 80, 90], [72, 98, 104], [30, 46, 62], [100, 122, 122], [58, 74, 78], [142, 150, 142], [196, 190, 172], [60, 84, 102]];
  const pesos = [0.16, 0.34, 0.5, 0.61, 0.72, 0.79, 0.86, 0.92, 0.96, 1];
  for (let j = 0; j < 40; j++) for (let i = 0; i < 32; i++) {
    const cx = i * 2 * w + (j % 2) * w, cy = j * a, r = al(), t = tonos[pesos.findIndex(p => r <= p)], v = 0.85 + al() * 0.35;
    const col = `rgb(${t.map(q => q * v | 0)})`, nor = `rgb(${128 + (al() - 0.5) * 52 | 0},${128 + (al() - 0.5) * 52 | 0},250)`;
    for (const ox of [0, n]) for (const oy of [0, n]) {
      if ((ox && cx > w) || (oy && cy > a)) continue;
      for (const [k, col2, m] of [[g, col, 0.93], [h, nor, 0.95]]) { k.fillStyle = col2; k.beginPath(); k.moveTo(cx + ox, cy + oy - a * m); k.lineTo(cx + ox + w * m, cy + oy); k.lineTo(cx + ox, cy + oy + a * m); k.lineTo(cx + ox - w * m, cy + oy); k.fill(); }
    }
  }
  return [textura(c, aniso), textura(d, aniso, false)];
}
export function texturaRuido() {
  const al = azar(3), [c, g] = lienzo(256); g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  nubes(g, 256, 6, 0.55, [255, 255, 255], [0, 0, 0], al); nubes(g, 256, 17, 0.4, [255, 255, 255], [0, 0, 0], al); nubes(g, 256, 48, 0.25, [255, 255, 255], [0, 0, 0], al);
  return textura(c, 4, false);
}

// ---------- Materiales ----------
// Añade a un material la oclusión y la luz nocturna guardadas en `aux`, y las juntas finas
export function conAux(mat, ctx, { juntas = false, luz = 1, tinte = '1.,.64,.33', extra } = {}) {
  mat.onBeforeCompile = s => {
    s.uniforms.uNoche = ctx.u.noche;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aux; varying vec4 vAux; varying vec3 vMundo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAux=aux; vMundo=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vAux; varying vec3 vMundo; uniform float uNoche;
      float junta(float q){ float a=fwidth(q)+1e-5, d=abs(fract(q+.5)-.5); return (1.-smoothstep(.004,.004+a,d))*min(1.,.016/a); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb*=1.+min(vAux.y,0.);
      ${juntas ? 'diffuseColor.rgb*=1.-.5*max(junta(vAux.z),junta(vAux.w));' : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(${tinte})*(max(vAux.y,0.)*smoothstep(.03,.62,uNoche)*${luz.toFixed(2)});`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=vAux.x; reflectedLight.indirectSpecular*=vAux.x;');
    extra?.(s);
  };
  mat.customProgramCacheKey = () => `edificio-${mat.name}`;
  return mat;
}
