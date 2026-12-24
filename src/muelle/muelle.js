// Muelle: pieza de tierra a y = 2 (muros, cortes norte y oeste, pavimentos) y gradas, banco corrido y farolas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { azar, plano, reflejable, sombra } from '../nucleo/util.js';
import * as Z from './muelle_zonas.js';
import { bordeOeste, bordeOla } from '../edificio/forma.js';
import { crearEsquina } from './esquina.js';

const Y = 2, FONDO = -11, REMATE = 0.012;                    // cota, pie de los muros y resalte de la losa de remate

// ---------------------------------------------------------------- texturas de apoyo
// Ruido repetible con mipmaps: R manchas, G y B pendientes de grano, A grano fino
function texturaRuido(n) {
  const r = azar(77), d = new Uint8Array(n * n * 4);
  const capa = (celdas, octavas) => {
    const o = new Float32Array(n * n); let amp = 1, tot = 0;
    for (let k = 0; k < octavas; k++, celdas *= 2, amp *= 0.55) {
      if (celdas > n) break;
      const g = Float32Array.from({ length: celdas * celdas }, r), e = celdas / n; tot += amp;
      for (let j = 0; j < n; j++) {
        const y = j * e, y0 = y | 0, fy = y - y0, sy = fy * fy * (3 - 2 * fy), a = y0 * celdas, b = ((y0 + 1) % celdas) * celdas;
        for (let i = 0; i < n; i++) {
          const x = i * e, x0 = x | 0, fx = x - x0, sx = fx * fx * (3 - 2 * fx), x1 = (x0 + 1) % celdas;
          const p = g[a + x0] + (g[a + x1] - g[a + x0]) * sx, q = g[b + x0] + (g[b + x1] - g[b + x0]) * sx;
          o[j * n + i] += amp * (p + (q - p) * sy);
        }
      }
    }
    for (let i = 0; i < o.length; i++) o[i] = Math.min(1, Math.max(0, (o[i] / tot - 0.5) * 1.7 + 0.5));
    return o;
  };
  [capa(4, 6), capa(48, 3), capa(48, 3), capa(n / 4, 2)].forEach((c, k) => { for (let i = 0; i < c.length; i++) d[i * 4 + k] = c[i] * 255; });
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
// Línea de agua: el contorno sin las caras de corte, recorrido oeste-sur-este (tierra hacia +dentro)
const ORILLA = (() => { const C = Z.CONTORNO, k = C.findIndex(p => p[0] === Z.ESQUINA.cortes[0][0] && p[1] === Z.ESQUINA.cortes[0][1]), n = C.length - Z.ESQUINA.cortes.length + 2; return Array.from({ length: n }, (_, i) => C[(k + i) % C.length]); })();
// Campos de zona muestreados cada metro: R jardín, G terracota, B paseo, A distancia al agua
function rejillaZonas() {
  const x0 = -158, z0 = -220, w = 318, h = 732, v = new Float32Array(w * h * 4), m = new Uint16Array(w * h * 4);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) {
    const x = x0 + i, z = z0 + j, d = Z.firmada(Z.CONTORNO, x, z), o = Z.distancia(ORILLA, x, z, false), agua = d > 0 || (d > -2.5 && o > 3.5) ? o : -o;   // en los cortes no hay orilla
    v[k] = d < -3 ? -8 : Z.campoJardin(x, z); v[k + 1] = d < -3 ? -8 : Z.campoTerracota(x, z); v[k + 2] = d < -3 ? -8 : Z.campoPaseo(x, z); v[k + 3] = agua;
  }
  for (let i = 0; i < v.length; i++) m[i] = THREE.DataUtils.toHalfFloat(Math.max(-40, Math.min(40, v[i])));
  const t = new THREE.DataTexture(m, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { t, v, x0, z0, w, h };
}

// ---------------------------------------------------------------- piedra por código
const GLSL = /* glsl */`
varying vec3 vMundo; varying vec3 vNorM; varying vec2 vUvM;
uniform sampler2D tRuido;
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Línea de junta con filtro propio: no parpadea de lejos
float junta(float d, float j, float f){ return clamp((j * .5 + f * .5 - d) / max(f, 1e-4), 0., 1.) * min(1., j / max(f, 1e-4)); }
// Aparejo por hiladas de largo variable. x: junta, y: azar de la pieza, zw: pendiente del canto
vec4 aparejo(vec2 p, float alto, float lmin, float lmax, float j, float canto){
  vec2 f = fwidth(p) + 1e-5; float fila = floor(p.y / alto), a = h2(vec2(fila, 3.7)), L = mix(lmin, lmax, a);
  float u = p.x / L + a * 17.31, id = floor(u), fx = fract(u) - .5, fy = fract(p.y / alto) - .5;
  float dx = (.5 - abs(fx)) * L, dy = (.5 - abs(fy)) * alto;
  float lejos = smoothstep(.3, 1., max(f.y / alto, f.x / L));
  float cj = mix(max(junta(dx, j, f.x), junta(dy, j, f.y)), j * (1. / alto + 1. / L), lejos);
  vec2 pend = vec2(sign(fx) * (1. - smoothstep(0., canto, dx)), sign(fy) * (1. - smoothstep(0., canto, dy))) * (1. - smoothstep(canto * .5, canto * 3., max(f.x, f.y)));
  return vec4(cj, mix(h2(vec2(id, fila) + 11.), .5, lejos), pend);
}
// Hilada de sillares desiguales. x: distancia a la junta (m), y: azar de la pieza, z: lado de la junta
vec3 hilada(float u, float L, float s){
  float x = u / L + s * 7.31, k = floor(x);
  #define BORDE(K) ((K) + (h2(vec2(K, s)) - .5) * .5)
  float a = BORDE(k), b = BORDE(k + 1.);
  if (x < a) { b = a; k -= 1.; a = BORDE(k); } else if (x > b) { a = b; k += 1.; b = BORDE(k + 1.); }
  float i = x - a, d = b - x; return vec3(min(i, d) * L, h2(vec2(k, s + 5.)), i < d ? -1. : 1.);
}
// Espiga irregular en diagonal: piezas de un ancho por dos con juntas que se cruzan a unos 75°, a veces partidas. x: junta, y: azar
vec2 espiga(vec2 q, float W, float j){
  vec2 p = vec2(dot(q, vec2(.743, .669)), dot(q, vec2(.45, -.893))) / W;
  p += vec2(.11 * sin(p.x * 2.13) + .03 * sin(p.x * 3.71 + 1.) + .22 * sin(p.y * .31 + .4), .11 * sin(p.y * 2.31 + 2.) + .03 * sin(p.y * 3.47) + .22 * sin(p.x * .27 + 1.7));
  vec2 f = fwidth(p) * W + 1e-4, c = floor(p); float m = mod(c.x - c.y, 4.); vec2 t = vec2(2., 1.);
  if (m > 1.5) { t = t.yx; if (m < 2.5) c.y -= 1.; } else if (m > .5) c.x -= 1.;
  vec2 l = p - c, e = min(l, t - l); bool h = t.x > t.y; float a = h2(c + 3.), o = h ? l.x : l.y, w = h ? l.y : l.x, k = 9.;
  if (a < .30) { k = o - .75 - a * 1.8 + (w - .5) * .26; if (h) e.x = min(e.x, abs(k)); else e.y = min(e.y, abs(k)); }     // partida a lo ancho, al sesgo
  else if (a < .46) { k = w - .45 - (o - 1.) * .16; if (h) e.y = min(e.y, abs(k)); else e.x = min(e.x, abs(k)); }      // partida a lo largo
  a = fract(a * 7.7 + (k < 0. ? .37 : 0.));
  vec2 z = smoothstep(vec2(.5), vec2(1.7), f / W), u = mix(vec2(junta(e.x * W, j, f.x * .65), junta(e.y * W, j, f.y * .65)), vec2(j / W * .75), z);
  return vec2(max(u.x, u.y), mix(a, .5, max(z.x, z.y)));
}
// Motas redondas repartidas al azar. x: cobertura, y: azar de la mota
vec2 motas(vec2 q, float celda, float radio, float f){
  vec2 c = floor(q / celda), l = fract(q / celda); float a = h2(c), b = h2(c + 17.3);
  float r = radio * (.35 + .65 * b * b), d = length((l - .22 - .56 * vec2(h2(c + 5.1), h2(c + 9.7))) * vec2(1., .7 + .6 * a)) * celda;
  return vec2((1. - smoothstep(r - f * .5, r + f, d)) * (1. - smoothstep(radio, radio * 4., f)), a);
}
float cieloTapado = 0.;
vec3 srgb(float r, float g, float b){ return pow(vec3(r, g, b) / 255., vec3(2.2)); }
`;
// Material estándar al que `cuerpo` (GLSL) da col, rug e incl (inclinación de la normal en mundo)
function piedra(comunes, cuerpo, { extra = '', uniformes = {}, ...op } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...op });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, comunes, uniformes);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo; varying vec3 vNorM; varying vec2 vUvM;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 q = vec4(transformed, 1.); vec3 nn = objectNormal;
          #ifdef USE_INSTANCING
            q = instanceMatrix * q; nn = mat3(instanceMatrix) * nn;
          #endif
          vMundo = (modelMatrix * q).xyz; vNorM = nn; vUvM = uv; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL + extra)
      .replace('#include <color_fragment>', `vec3 col = diffuse; float rug = roughness; vec3 incl = vec3(0.); vec3 N = normalize(vNorM); vec3 M = vMundo;
        ${cuerpo}
        diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rug, .05, 1.);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= 1. - cieloTapado * vec3(1.06, 1.01, .9); reflectedLight.indirectSpecular *= 1. - cieloTapado;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(incl, 0.)).xyz);');
  };
  m.customProgramCacheKey = () => cuerpo + extra;
  return m;
}
// Coordenadas de despiece para piezas sueltas: planta en lo horizontal, desarrollo en lo vertical
const EJES = /* glsl */`
  vec3 T = abs(N.y) > .6 ? vec3(.2809, 0., .9597) : normalize(vec3(N.z, 0., -N.x) + 1e-5);
  vec3 B = abs(N.y) > .6 ? vec3(.9597, 0., -.2809) : vec3(0., 1., 0.);
  vec2 p = vec2(dot(M, T), dot(M, B));
  vec4 r1 = texture2D(tRuido, p * .55), r2 = texture2D(tRuido, p * .047 + .31);`;

// Granito viejo del cantil: coordenadas de cara y tono de cada sillar (rosado, gris o tostado)
const PIEDRA_VIEJA = /* glsl */`
  vec2 g = abs(N.y) > .6 ? M.xz : vec2(vUvM.x, M.y);
  vec4 r1 = texture2D(tRuido, g * .47), r2 = texture2D(tRuido, g * .09 + .2), r4 = texture2D(tRuido, g * 2.3);`;
const VIEJA = /* glsl */`
  vec3 vieja(float a, vec2 g, vec4 r1, vec4 r2, vec4 r4){
    vec3 c = mix(srgb(194., 179., 169.), srgb(180., 173., 167.), smoothstep(.25, .5, a)); c = mix(c, srgb(168., 155., 145.), smoothstep(.6, .8, a));
    return c * (.86 + .28 * fract(a * 7.3)) * (.74 + .52 * r1.r) * (.84 + .32 * r2.r) * (.50 + 1. * r4.a) * (1. - .5 * motas(g, .043, .009, length(fwidth(g))).x);
  }
  vec3 tangente(){ vec3 T = normalize(vec3(vNorM.z, 0., -vNorM.x) + 1e-5); return dot(T, dFdx(vMundo)) * dFdx(vUvM.x) + dot(T, dFdy(vMundo)) * dFdy(vUvM.x) < 0. ? -T : T; }
`;

// ---------------------------------------------------------------- geometría
// Barre un perfil [[dentro, y], …] a lo largo de una línea [x,z] con esquinas a inglete. `dentro` = hacia tierra
function barrido(linea, perfil, cerrada = false) {
  const n = linea.length, pos = [], uv = [], idx = [], nor = [];
  const tramo = i => { const a = linea[i % n], b = linea[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; };
  const ing = linea.map((_, i) => {
    const t1 = cerrada || i < n - 1 ? tramo(i) : tramo(i - 1), t0 = cerrada || i > 0 ? tramo((i - 1 + n) % n) : t1;
    const n0 = [t0[1], -t0[0]], n1 = [t1[1], -t1[0]], k = Math.max(0.35, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
    return [(n0[0] + n1[0]) / k, (n0[1] + n1[1]) / k];
  });
  // Normal de cada segmento del perfil: gira su dirección hacia fuera del sólido; los quiebros suaves se redondean
  const np = perfil.slice(1).map(([d, y], k) => { const [a, b] = perfil[k], e = Math.hypot(d - a, y - b); return [-(y - b) / e, (d - a) / e]; });
  const suaviza = (k, v) => { const p = np[k], q = np[v]; if (!q || p[0] * q[0] + p[1] * q[1] < 0.8) return p; const l = Math.hypot(p[0] + q[0], p[1] + q[1]); return [(p[0] + q[0]) / l, (p[1] + q[1]) / l]; };
  let largo = 0;
  for (let i = 0; i < (cerrada ? n : n - 1); i++) {
    const j = (i + 1) % n, [tx, tz, l] = tramo(i), A = linea[i], C = linea[j]; let desarrollo = 0;
    for (let k = 0; k < perfil.length - 1; k++) {
      const [d0, y0] = perfil[k], [d1, y1] = perfil[k + 1], e = Math.hypot(d1 - d0, y1 - y0), b = pos.length / 3;
      const n0 = suaviza(k, k - 1), n1 = suaviza(k, k + 1);
      for (const [P, q, L] of [[A, ing[i], largo], [C, ing[j], largo + l]]) for (const [d, y, w, [nd, ny]] of [[d0, y0, desarrollo, n0], [d1, y1, desarrollo + e, n1]]) {
        pos.push(P[0] + q[0] * d, y, P[1] + q[1] * d); uv.push(L + d * (q[0] * tx + q[1] * tz), w);   // desarrollo real: las juntas salen a escuadra
        nor.push(tz * nd, ny, -tx * nd);
      }
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); desarrollo += e;
    }
    largo += l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
const cil = (r1, r2, h, x = 0, y = 0, z = 0, n = 12) => new THREE.CylinderGeometry(r1, r2, h, n).toNonIndexed().translate(x, y, z);
const toro = (r, t, arco = Math.PI * 2, a = 6, b = 14) => new THREE.TorusGeometry(r, t, a, b, arco).toNonIndexed();
const une = gs => mergeGeometries(gs.map(g => (g.index ? g.toNonIndexed() : g)));
// Bloque con cantos matados
function bloque(w, h, d, c = 0.03) {
  const s = new THREE.Shape([[-w / 2 + c, -d / 2 + c], [w / 2 - c, -d / 2 + c], [w / 2 - c, d / 2 - c], [-w / 2 + c, d / 2 - c]].map(q => new THREE.Vector2(...q)));
  return new THREE.ExtrudeGeometry(s, { depth: h - 2 * c, bevelThickness: c, bevelSize: c, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, c, 0);
}
// Losa poligonal de esquinas redondeadas con la cara superior en `y`
function losa(poli, y, grueso, radio, canto = 0.05) {
  const p = poli.map(([x, z]) => new THREE.Vector2(x, -z)), s = new THREE.Shape(), n = p.length;
  p.forEach((q, i) => {
    const a = p[(i + n - 1) % n], b = p[(i + 1) % n], ra = Math.min(radio, q.distanceTo(a) * 0.45), rb = Math.min(radio, q.distanceTo(b) * 0.45);
    const e = q.clone().lerp(a, ra / q.distanceTo(a)), f = q.clone().lerp(b, rb / q.distanceTo(b));
    i ? s.lineTo(e.x, e.y) : s.moveTo(e.x, e.y); s.quadraticCurveTo(q.x, q.y, f.x, f.y);
  });
  return new THREE.ExtrudeGeometry(s, { depth: grueso - 2 * canto, bevelThickness: canto, bevelSize: canto, bevelOffset: -canto, bevelSegments: 2, curveSegments: 5 }).rotateX(-Math.PI / 2).translate(0, y - grueso + canto, 0);
}
// Líneas de nivel 0 de una rejilla (cuadrados en marcha), cerradas y con el interior a la derecha
function contornos({ v, x0, z0, w, h }, canal) {
  const val = (i, j) => v[(j * w + i) * 4 + canal], sig = new Map(), pt = new Map();
  const cruce = (i, j, dir) => {                             // punto de corte en la arista horizontal (0) o vertical (1)
    const k = (j * w + i) * 2 + dir;
    if (!pt.has(k)) { const a = val(i, j), b = dir ? val(i, j + 1) : val(i + 1, j), t = a / (a - b); pt.set(k, [x0 + i + (dir ? 0 : t), z0 + j + (dir ? t : 0)]); }
    return k;
  };
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    const c = (val(i, j) > 0) | (val(i + 1, j) > 0) << 1 | (val(i + 1, j + 1) > 0) << 2 | (val(i, j + 1) > 0) << 3;
    if (!c || c === 15) continue;
    const e = [() => cruce(i, j, 0), () => cruce(i + 1, j, 1), () => cruce(i, j + 1, 0), () => cruce(i, j, 1)];
    // Recorre las aristas: se entra donde pasa de fuera a dentro
    const dentro = k => c >> k & 1, sale = [], entra = [];
    for (let k = 0; k < 4; k++) { const a = dentro(k), b = dentro((k + 1) % 4); if (a && !b) sale.push(k); if (!a && b) entra.push(k); }
    sale.forEach((s, k) => sig.set(e[s](), e[entra[k]]()));
  }
  const lazos = [], visto = new Set();
  for (const k0 of sig.keys()) {
    if (visto.has(k0)) continue; const l = []; let k = k0;
    while (k !== undefined && !visto.has(k)) { visto.add(k); l.push(pt.get(k)); k = sig.get(k); }
    if (l.length > 8) lazos.push(l);
  }
  return lazos;
}
// Suaviza y reparte los puntos de un lazo cada `paso` metros
function alisar(l, paso) {
  for (let k = 0; k < 3; k++) l = l.map((q, i) => { const a = l[(i + l.length - 1) % l.length], b = l[(i + 1) % l.length]; return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4]; });
  const o = [l[0]]; let falta = paso;
  for (let i = 0; i < l.length; i++) {
    let a = l[i]; const b = l[(i + 1) % l.length]; let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (d >= falta) { const t = falta / d; a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; o.push(a); d -= falta; falta = paso; }
    falta -= d;
  }
  if (Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < paso * 0.5) o.pop();
  return o;
}
function instancias(geo, mat, sitios, y = Y) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, sitios.length)), o = new THREE.Object3D(); m.count = sitios.length;
  sitios.forEach((s, i) => { o.position.set(s.x, s.y ?? y, s.z); o.rotation.y = s.giro || 0; o.scale.setScalar(s.e || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.computeBoundingSphere(); return m;
}

// ================================================================
export async function crear(ctx) {
  const grupo = new THREE.Group(), baja = ctx.calidad.nivel === 'baja', C = ctx.datos.contorno;
  const comunes = { tRuido: { value: texturaRuido(baja ? 256 : 512) } };
  const pon = (o, da = false, recibe = true) => { sombra(o, da, recibe); grupo.add(o); return o; };

  const c1 = ctx.datos.corte[1];

  // ---------------------------------------------------------------- suelo
  const rej = rejillaZonas(), zonas = { tZonas: { value: rej.t }, cajaZ: { value: new THREE.Vector4(rej.x0, rej.z0, rej.w, rej.h) }, uNoche: ctx.u.noche,
    uOla: { value: Array.from({ length: 26 }, (_, i) => bordeOla(Math.min(134, -116 + i * 10)).x) } };   // borde de la ola cada 10 m
  // La plaza clara termina en el límite de la esquina noroeste, que pavimenta esquina.js
  const [LQ, , LN] = Z.ESQUINA.cortes, claro = C.filter(p => ![LQ, LN, Z.ESQUINA.cortes[1]].some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.1));
  const iK = claro.findIndex(p => p[0] === 11.5); claro.splice(iK + 1, 1, ...Z.ESQUINA.limite);
  const suelo = new THREE.Mesh(plano(claro, Y), piedra(comunes, /* glsl */`
    vec2 q = M.xz; vec4 zo = texture2D(tZonas, (q - cajaZ.xy + .5) / cajaZ.zw); float fz = length(fwidth(q)) * .5 + .004;
    vec4 r1 = texture2D(tRuido, q * .43), r2 = texture2D(tRuido, q * .021), r3 = texture2D(tRuido, q * .0067 + .4), r4 = texture2D(tRuido, q * 2.9);
    // Bajo la losa de borde no hay pavimento
    if (zo.a < .7) discard;
    // Piedra gris en espiga irregular: gris fría y con juntas marcadas a los pies, crema bajo el sol desde el aire
    float lejos = distance(cameraPosition, M), cerca = 1. - smoothstep(6., 48., lejos), aire = smoothstep(90., 330., lejos), fq = sqrt(length(dFdx(q)) * length(dFdy(q))) * 1.1 + 1e-4;
    vec2 ruidoJ = (texture2D(tRuido, q * .21).gb - .5) * .006, e = espiga(q + ruidoJ, .46, .024);
    float cj = e.x, az = e.y; vec2 pend = vec2(0.), ej = vec2(.2809, .9597);
    vec3 cA = mix(mix(srgb(209., 193., 175.), srgb(176., 163., 146.), cerca), srgb(255., 229., 192.), aire);
    cA *= mix(1., mix(.84, 1.13, az), .8); cA *= mix(vec3(1.), mix(vec3(1.03, .99, .95), vec3(.97, 1., 1.03), fract(az * 5.3)), .7);
    // Lotes de cantera y desgaste, apenas visibles desde el aire
    vec2 pa = vec2(dot(q, ej), dot(q, vec2(.9597, -.2809)));
    cA *= mix(vec3(.86, .83, .79), vec3(1.10, 1.10, 1.09), texture2D(tRuido, pa * vec2(.047, .21) + .63).r) * (.96 + .08 * r2.r) * (.96 + .08 * r3.r);
    float grano = texture2D(tRuido, q * 8.3).a; cA *= mix(1., (.62 + .76 * r4.a) * (.66 + .68 * grano), cerca);
    // Poros negros y motas de óxido
    vec2 po = motas(q, .047, .0075, fq), ox = motas(q + 3.7, .13, .018, fq); cA *= 1. - .75 * po.x * step(.62 + .3 * r1.r, po.y);
    cA = mix(cA, srgb(168., 104., 52.), ox.x * step(.66, ox.y) * .9);
    col = mix(cA, cA * .14 + srgb(18., 20., 25.), cj * mix(.96, .5, aire)); rug = .80 + .1 * r1.r;
    // Paseo este: la misma piedra, apenas más apagada
    float mB = smoothstep(-fz, fz, zo.b); col *= mix(vec3(1.), vec3(.92, .91, .90), mB);
    // Terracota: baldosa cerámica con retícula de cinta clara, paralela al Maremagnum
    vec2 st = vec2(dot(q - vec2(-57.4, 334.2), vec2(.8592, .5117)), dot(q - vec2(-57.4, 334.2), vec2(-.5117, .8592)));
    float mC = smoothstep(-fz, fz, zo.g);
    if (mC > .001) {
      vec4 c = aparejo(st, .20, .40, .40, .008, .010); vec2 re = abs(mod(st + 3., 7.2) - 3.6); float rl = min(re.x, re.y), cr = 1. - smoothstep(-fz, fz, rl - .12);
      vec3 cC = mix(srgb(190., 134., 110.), srgb(170., 114., 92.), c.y); cC = mix(cC, srgb(202., 150., 126.), smoothstep(.85, 1., c.y)); cC *= .88 + .24 * r2.r; cC *= .94 + .12 * r3.r;
      cC = mix(cC * mix(1., .6, c.x), srgb(198., 170., 148.), cr * .6);
      col = mix(col, cC, mC); pend = mix(pend, c.zw * .4, mC); ej = mix(ej, vec2(.8592, .5117), step(.5, mC)); rug = mix(rug, .82, mC);
    }
    // Patio de hormigón entre la terraza del Maremagnum y el club: paños grandes y juntas de dilatación
    float mH = smoothstep(-fz, fz, min(${Z.HORMIGON.s.toFixed(1)} - st.x, st.y - ${Z.HORMIGON.t.toFixed(1)}));
    if (mH > .001) {
      vec2 l = abs(fract(st / 5.) - .5) * 5.; float jh = junta(min(2.5 - l.x, 2.5 - l.y), .035, fz * 2.);
      vec3 cH = srgb(203., 193., 180.) * (.93 + .14 * h2(floor(st / 5.))) * (.80 + .40 * r2.r) * (.86 + .28 * texture2D(tRuido, q * .09).r) * (.94 + .12 * r1.r);
      col = mix(col, cH * mix(1., .6, jh), mH); pend *= 1. - mH; rug = mix(rug, .88, mH);
    }
    // Cinta de granito enrasada en los cambios de pavimento
    float ci = abs(zo.g); float mi = 1. - smoothstep(-fz, fz, ci - .17);
    col = mix(col, srgb(196., 184., 168.) * (.92 + .16 * r1.r), mi); pend *= 1. - mi;
    // Grano, suciedad suave y desgaste
    col *= .90 + .20 * mix(.5, r4.a, .8); col *= .95 + .1 * r1.r; incl.xz += (r1.gb - .5) * .10 + (r4.gb - .5) * .10;
    incl += vec3(ej.x, 0., ej.y) * pend.x + vec3(ej.y, 0., -ej.x) * pend.y;
    // Parterre: tierra con cobertura baja
    float mJ = smoothstep(-fz, fz, zo.r - .1);
    if (mJ > .001) {
      float ma = smoothstep(.42, .62, r1.r * .45 + texture2D(tRuido, q * 1.13).r * .35 + texture2D(tRuido, q * .11).r * .2);
      vec3 cJ = mix(srgb(74., 64., 50.), srgb(78., 80., 54.), ma * .8) * (.5 + 1. * r4.a) * (.8 + .4 * r2.r);
      col = mix(col, cJ, mJ); rug = mix(rug, 1., mJ); incl.xz = mix(incl.xz, (r1.gb - .5) * .9 + (r4.gb - .5) * .9, mJ);
    }
    // De día, la ola tapa casi todo el cielo: debajo y delante, la sombra es honda y algo fría
    float io = clamp((M.z + 116.) / 10., 0., 24.99); int ki = int(io); float dOla = M.x - mix(uOla[ki], uOla[ki + 1], fract(io));
    cieloTapado = .62 * smoothstep(-15., 3., dOla) * smoothstep(-112., -88., M.z) * smoothstep(112., 70., M.z) * (1. - smoothstep(.06, .45, uNoche));`, { extra: 'uniform sampler2D tZonas; uniform vec4 cajaZ; uniform float uOla[26]; uniform float uNoche;', uniformes: zonas }));
  suelo.material.polygonOffset = true; suelo.material.polygonOffsetFactor = 1; suelo.material.polygonOffsetUnits = 4;   // la losa de borde queda a ras
  pon(suelo);

  // ---------------------------------------------------------------- muros y remate
  const R = Y + REMATE, ANCHO = 1.45, RADIO = 0.13;           // losa de borde
  // Dos hiladas de sillares viejos y un zócalo saliente siempre mojado
  const muro = new THREE.Mesh(barrido(ORILLA, [[-0.10, FONDO], [-0.10, 0.385], [0.012, 0.42], [0.012, 1.36]]), piedra(comunes, PIEDRA_VIEJA + /* glsl */`
    float f = max(fwidth(vUvM.x), fwidth(M.y)) + 1e-4, fila = M.y > .91 ? 2. : M.y > .45 ? 3. : 4. - floor((M.y - .45) / .8), base = M.y > .91 ? .91 : M.y > .45 ? .45 : .45 + .8 * floor((M.y - .45) / .8), alto = M.y > .45 ? .45 : .8;
    vec3 s = hilada(vUvM.x + (r1.g - .5) * .05, fila < 3.5 ? 1.18 : 1.9, fila); float dy = min(M.y - base, base + alto - M.y) + (r1.b - .5) * .022;
    float jv = junta(s.x + (r4.r - .5) * .006, .030, f), jh = junta(dy, .032, f), cj = max(jv, jh);
    col = vieja(s.y, g, r1, r2, r4);
    // Escorrentías oscuras: pocas piezas muy manchadas y regueros verticales
    float reg = texture2D(tRuido, vec2(vUvM.x * .43, M.y * .05 + fila * .31)).r; col *= mix(1., .40, smoothstep(.50, .66, reg) * .85); col *= mix(1., .42, smoothstep(.86, .95, s.y) * smoothstep(.35, .6, r1.r + .15));
    // Junta tendida con restos de cal
    col = mix(col, srgb(196., 184., 172.), junta(abs(dy - .014), .012, f) * smoothstep(.45, .62, texture2D(tRuido, vec2(vUvM.x * .11, fila * .27)).r) * .75 * step(.45, M.y));
    float lejos = smoothstep(90., 300., distance(cameraPosition, M)); col = mix(col, srgb(180., 170., 159.) * (.88 + .24 * r2.r), lejos * .6);
    col *= mix(1., mix(.10, .45, lejos), cj);
    // Marea: piedra mojada, verdín y algas
    float y = M.y + (r2.r - .5) * .45 + (r1.r - .5) * .28, mojado = smoothstep(.62, .18, y), verdin = smoothstep(.40, .05, y);
    col *= mix(1., .46, mojado); col = mix(col, srgb(54., 57., 40.) * (.45 + 1.1 * r1.r), verdin * .78); col *= mix(1., .5, smoothstep(0., -2.5, M.y)); rug = mix(.92, .42, mojado);
    float canto = 1. - smoothstep(0., .05, min(s.x, max(dy, 0.))); vec3 T = tangente();
    incl = T * s.z * (1. - smoothstep(0., .05, s.x)) * .45 + (T * (r1.g - .5) + vec3(0., r1.b - .5, 0.)) * .55 + (T * (r4.g - .5) + vec3(0., r4.b - .5, 0.)) * .5; col *= 1. - .22 * canto;`, { extra: VIEJA }));
  pon(muro);
  // Hilada de coronación y losa de borde de una sola pieza, con el canto superior muy redondeado
  const arco = Array.from({ length: 6 }, (_, i) => { const a = i / 5 * Math.PI / 2; return [RADIO * (1 - Math.cos(a)), R - RADIO + RADIO * Math.sin(a)]; });
  const granito = piedra(comunes, PIEDRA_VIEJA + /* glsl */`
    float f = max(fwidth(vUvM.x), length(fwidth(M)) * .6) + 1e-4, plana = smoothstep(.55, .95, N.y), dentro = ${(0.67 - RADIO + RADIO * Math.PI / 2 + ANCHO - RADIO).toFixed(3)} - vUvM.y;
    vec3 s = hilada(vUvM.x + (r1.g - .5) * .03, 2.35, 1.);
    float lejos = distance(cameraPosition, M), cerca = 1. - smoothstep(6., 48., lejos), aire = smoothstep(90., 330., lejos);
    vec3 cara = vieja(s.y, g, r1, r2, r4), tapa = mix(mix(srgb(200., 186., 170.), srgb(172., 166., 155.), cerca), srgb(238., 207., 173.), aire) * mix(.91, 1.08, s.y) * (.80 + .40 * r2.r) * mix(1., (.55 + .90 * r4.a) * (.55 + .90 * texture2D(tRuido, g * 8.3).a), cerca);
    vec2 po = motas(g, .031, .0042, f); tapa *= 1. - .5 * po.x * step(.5, po.y); tapa = mix(tapa, tapa * vec3(.82, .66, .62), smoothstep(.70, .82, texture2D(tRuido, g * .19 + .27).r) * .5);
    col = mix(cara, tapa, plana); rug = mix(.9, .74, plana);
    col *= mix(1., .16, max(junta(s.x + (r4.r - .5) * .004, .022, f), max(junta(M.y - 1.36, .03, f), junta(dentro + (r1.r - .5) * .012, .026, f))));
    float reg = texture2D(tRuido, vec2(vUvM.x * .57, M.y * .06)).r; col *= mix(1., mix(.60, 1., plana), smoothstep(.54, .70, reg) * smoothstep(2., 1.6, M.y));
    incl = tangente() * s.z * (1. - smoothstep(0., .035, s.x)) * .4 + vec3(r1.g - .5, 0., r1.b - .5) * .16 + vec3(r4.g - .5, (r4.r - .5) * (1. - plana), r4.b - .5) * .42;`, { extra: VIEJA });
  const remate = new THREE.Mesh(barrido(ORILLA, [[0.02, 1.36], [0, 1.37], ...arco, [ANCHO, R], [ANCHO, Y - 0.05]]), granito);
  pon(remate, true);

  // ---------------------------------------------------------------- cortes norte y oeste: sección de maqueta
  const seccion = piedra(comunes, /* glsl */`
    vec2 p = vec2(vUvM.x, M.y); float f = fwidth(p.y) + .004;
    // Sección sobria de maqueta: losa de pavimento, lecho y un único relleno liso
    vec4 r2 = texture2D(tRuido, p * vec2(.018, .05)), r4 = texture2D(tRuido, p * 1.9);
    #define CAPA(H) smoothstep(H - f, H + f, p.y)
    col = mix(srgb(206., 192., 172.), srgb(214., 201., 182.), CAPA(1.45)); col = mix(col, srgb(224., 211., 192.), CAPA(1.82));
    col *= mix(1., .62, junta(abs(p.y - 1.82), .014, f)) * (.95 + .10 * r4.a) * (.97 + .06 * r2.r); rug = .9;`);
  // Las caras sobresalen 15 cm del contorno: tapan el canto del agua. En la calzada bajan a su cota
  const calle = Z.ESQUINA.calle, cara = (l, y) => barrido(l, [[-0.15, FONDO], [-0.15, y], [0.02, y]]);
  pon(new THREE.Mesh(une([cara([c1, calle[0]], R), cara([calle[0], LN, Z.ESQUINA.cortes[1], calle[6]], 1.905), cara([calle[6], LQ], R)]), seccion));

  // ---------------------------------------------------------------- bordillos de los parterres
  const clara = piedra(comunes, EJES + /* glsl */`
    vec4 a = aparejo(p + vec2(0., .06), abs(N.y) > .6 ? 1.2 : .47, 1.3, 1.9, .010, .014), r4 = texture2D(tRuido, p * 2.7);
    col = mix(mix(srgb(206., 197., 184.), srgb(190., 181., 169.), a.y), mix(srgb(255., 232., 201.), srgb(244., 220., 190.), a.y), smoothstep(90., 330., distance(cameraPosition, M))) * (.94 + .12 * r1.r) * (.94 + .12 * r2.r) * (.84 + .32 * r4.a);
    float humedo = smoothstep(.40, .16, M.y + (r1.r - .5) * .12); col *= mix(1., .45, humedo); rug = mix(.8, .4, humedo);
    col *= mix(1., .6, a.x); incl = (T * a.z + B * a.w) * .4 + (T * (r1.g - .5) + B * (r1.b - .5)) * .14 + (T * (r4.g - .5) + B * (r4.b - .5)) * .12;`);
  const bordillos = [];
  for (const l of contornos(rej, 0)) {
    const s = alisar(l, baja ? 2.4 : 1.1), tramos = [[]];
    // Donde el parterre se mete bajo la cubierta no hay bordillo
    const fuera = ([x, z]) => z > 136 || x < bordeOeste(Math.min(134, Math.max(-172, z))).x - 0.25;
    const ini = s.findIndex((q, i) => fuera(q) && !fuera(s[(i + s.length - 1) % s.length])), PERF = [[0.02, Y - 0.05], [0.02, Y + 0.055], [0.035, Y + 0.07], [0.125, Y + 0.07], [0.14, Y + 0.055], [0.14, Y - 0.02]];
    if (ini < 0) { bordillos.push(barrido(s, PERF, true)); continue; }
    for (let i = 0; i < s.length; i++) { const q = s[(ini + i) % s.length]; if (fuera(q)) tramos[tramos.length - 1].push(q); else if (tramos[tramos.length - 1].length) tramos.push([]); }
    for (const t of tramos) if (t.length > 2) bordillos.push(barrido(t, PERF));
  }
  pon(new THREE.Mesh(mergeGeometries(bordillos), granitoFino(comunes)), !baja);

  // ---------------------------------------------------------------- gradas, plataformas y banco corrido
  const obra = [], G = Z.GRADAS, giroG = Math.atan2(-0.9597, 0.2809), PIE = -1.4;
  const enGradas = (largo, ancho, techo, a, b) => { const [x, z] = Z.deGradas(a, b); return bloque(largo, techo - PIE, ancho, 0.02).rotateY(giroG).translate(x, PIE, z); };
  G.cotas.forEach((y, i) => {
    obra.push(enGradas(G.a1 - G.a0, G.huella, y, (G.a0 + G.a1) / 2, (i + 0.5) * G.huella));
    obra.push(enGradas(1.4, 0.38, y - 0.235, -0.6, (i + 1) * G.huella + 0.18));     // medio peldaño para bajar andando
  });
  const [platA, platB] = Z.PLATAFORMAS, cB = platB.reduce(([a, b], [x, z]) => [a + x / platB.length, b + z / platB.length], [0, 0]);
  obra.push(losa(platA, Z.COTA_PLATAFORMA, 1.6, 0.12, 0.03), losa(platB, Z.COTA_PLATAFORMA, 0.36, 0.5, 0.03), losa(platB.map(([x, z]) => [cB[0] + (x - cB[0]) * 0.93, cB[1] + (z - cB[1]) * 0.93]), 0.3, 1, 0.5, 0.03));
  pon(new THREE.Mesh(une(obra), clara), true);
  const terrazo = piedra(comunes, EJES + /* glsl */`
    float f = length(fwidth(M)) * .6 + 1e-4; vec2 a = motas(p + (r1.gb - .5) * .05, .040, .0125, f), b = motas(p * mat2(.8, .6, -.6, .8) + 1.7, .023, .006, f); vec4 r4 = texture2D(tRuido, p * 2.7);
    col = srgb(196., 183., 172.) * (.90 + .20 * r1.r) * (.92 + .16 * r2.r) * (.86 + .28 * r4.a); col *= 1. - .62 * a.x * step(.5, a.y); col *= 1. - .5 * b.x * step(.4, b.y);
    incl = (T * (r4.g - .5) + B * (r4.b - .5)) * .2; rug = .82;`);
  pon(new THREE.Mesh(losa(Z.BANCO, Z.COTA_BANCO, Z.COTA_BANCO - Y + 0.05, 0.05, 0.025), terrazo), true);
  const P = Z.PONTON, tarima = new THREE.MeshStandardMaterial({ color: 0x57524e, roughness: 0.85 });
  pon(new THREE.Mesh(une([bloque(P.ancho, 0.12, P.fondo, 0.015).translate(0, P.cota - 0.12, 0), bloque(P.ancho - 0.12, 0.9, P.fondo - 0.12, 0.02).translate(0, P.cota - 1.04, 0)]).rotateY(P.giro).translate(P.x, 0, P.z), tarima), true);

  // ---------------------------------------------------------------- mobiliario: solo lo que se ve en las imágenes
  const metal = new THREE.MeshStandardMaterial({ color: 0x6d6e70, roughness: 0.5, metalness: 0.5 });
  const inox = new THREE.MeshStandardMaterial({ color: 0x9a9c9b, roughness: 0.35, metalness: 0.9 });
  // Farolas esbeltas junto al agua en el paseo este, con dos globos
  const farolas = []; for (let z = -163; z < 205; z += 16.2) farolas.push({ x: Z.bordeMuelleEste(z) - 2.7, z, y: Y, alto: 6, giro: giroG });
  const fuste = une([cil(0.032, 0.055, 5.75, 0, 2.875, 0, baja ? 6 : 10), cil(0.10, 0.11, 0.05, 0, 0.025, 0, 12), cil(0.055, 0.055, 0.6, 0, 0.3, 0, 10), cil(0.014, 0.014, 0.74, 0, 0, 0, 6).rotateZ(Math.PI / 2).translate(0, 5.72, 0), cil(0.05, 0.03, 0.09, 0.37, 5.75, 0, 8), cil(0.05, 0.03, 0.09, -0.37, 5.75, 0, 8)]);
  pon(instancias(fuste, metal, farolas), true);
  const cristal = new THREE.MeshStandardMaterial({ color: 0xf1ece0, roughness: 0.4, emissive: 0xffc98a, emissiveIntensity: 0 });
  pon(instancias(une([-0.37, 0.37].map(x => new THREE.SphereGeometry(0.15, 12, 8).translate(x, 5.92, 0))), cristal, farolas), false, false);
    // Tres bloques bajos de piedra junto a las gradas
  const bancos = [[-9.5, -3.6], [-12.6, -3.6], [-17.5, -4.4]].map(([a, b]) => { const [x, z] = Z.deGradas(a, b); return { x, z, giro: giroG }; });
  pon(instancias(bloque(2.4, 0.44, 0.62, 0.02), clara, bancos), true);
  // Escala de baño en el costado sur de las gradas
  const [ex, ez] = Z.deGradas(G.a1 + 0.12, 0.42), asa = s => [cil(0.022, 0.022, 2.1, s * 0.2, 0.35, 0, 8), cil(0.022, 0.022, 2.0, s * 0.2, 0.3, 0.26, 8), toro(0.13, 0.022, Math.PI, 6, 10).rotateY(-Math.PI / 2).translate(s * 0.2, 1.36, 0.13)];
  pon(new THREE.Mesh(une([...asa(1), ...asa(-1), ...[-0.5, -0.2, 0.1, 0.4].map(y => cil(0.014, 0.014, 0.4, 0, 0, 0, 6).rotateZ(Math.PI / 2).translate(0, y, 0.26))]).rotateY(giroG + Math.PI / 2).translate(ex, 0, ez), inox), true);

  // Esquina noroeste
  const esquina = crearEsquina(ctx, { piedra, comunes, barrido, une, EJES, cinta: granitoFino(comunes) }); grupo.add(esquina.grupo);
  const luces = lucesDeNoche([...farolas, ...esquina.farolas], ctx.u.noche, zonas); grupo.add(...luces);

  // Alcorques: tierra a ras del pavimento, sin marco
  const alcorques = Z.ALCORQUES.map(a => ({ x: a.x, z: a.z, giro: a.x + a.z }));
  const arido = piedra(comunes, 'vec4 r = texture2D(tRuido, M.xz * 3.7), r1 = texture2D(tRuido, M.xz * .9); col = mix(srgb(74., 62., 50.), srgb(120., 104., 84.), r.a) * (.8 + .4 * r1.r); rug = 1.; incl.xz = (r.gb - .5) * 1.2;', { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  pon(instancias(new THREE.CircleGeometry(0.8, baja ? 7 : 11).rotateX(-Math.PI / 2).translate(0, 0.02, 0), arido, alcorques), false);

  for (const o of [muro, remate, grupo.children.find(h => h.material === clara)]) reflejable(o);

  const intensidad = () => { const n = ctx.u.noche.value, k = Math.min(1, Math.max(0, (n - 0.12) / 0.4)); cristal.emissiveIntensity = 9 * k; esquina.actualizar(n); for (const l of luces) l.visible = k > 0.01; };
  intensidad();
  return { grupo, farolas, balizas: [], suelo: Z.suelo, esquina: Z.ESQUINA, alcorques: Z.ALCORQUES, plataformas: Z.PLATAFORMAS.map(contorno => ({ contorno, y: Z.COTA_PLATAFORMA })), ponton: Z.PONTON, bancos, bancoCorrido: { frente: Z.FRENTE_BANCO, y: Z.COTA_BANCO }, actualizar: intensidad };
}

// Bordillo: granito gris claro en piezas de 1 m
function granitoFino(comunes) {
  return piedra(comunes, /* glsl */`
    float u = vUvM.x, d = (.5 - abs(fract(u) - .5)); float j = junta(d, .010, fwidth(u)); vec4 r = texture2D(tRuido, M.xz * 2.3 + M.y), r1 = texture2D(tRuido, M.xz * .2);
    col = mix(srgb(206., 196., 178.), srgb(192., 182., 165.), h2(vec2(floor(u), 2.))) * (.84 + .32 * r.a) * (.92 + .16 * r1.r) * mix(1., .5, j); rug = .8; incl.xz = (r.gb - .5) * .15;`);
}
// Halo (cartel orientado a cámara) y charco de luz en el suelo, aditivos
function lucesDeNoche(puntos, noche, zonas) {
  const datos = new Float32Array(puntos.length * 4); puntos.forEach((p, i) => datos.set([p.x, p.y, p.z, p.alto], i * 4));
  const hacer = (base, vs, fs, orden) => {
    const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('punto', new THREE.InstancedBufferAttribute(datos, 4)); g.instanceCount = puntos.length;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { noche, ...zonas }, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
      vertexShader: `attribute vec4 punto; varying vec2 q, piso; varying float alto; void main(){ q = position.xy; piso = vec2(0.); alto = punto.w; ${vs} }`,
      fragmentShader: `uniform float noche; uniform sampler2D tZonas; uniform vec4 cajaZ; varying vec2 q, piso; varying float alto; void main(){ float r = length(q); if (r > 1.) discard; float k = smoothstep(.12, .52, noche); ${fs}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    m.frustumCulled = false; m.renderOrder = orden; return m;
  };
  const cuadro = new THREE.PlaneGeometry(2, 2);
  return [
    hacer(cuadro, 'float R = alto > 2. ? 7.5 : 2.6; piso = vec2(punto.x + position.x * R, punto.z - position.y * R); gl_Position = projectionMatrix * viewMatrix * vec4(punto.x + position.x * R, punto.y + .06, punto.z - position.y * R, 1.);',
      'float h = alto > 2. ? .42 : .3, borde = texture2D(tZonas, (piso - cajaZ.xy + .5) / cajaZ.zw).a, a = smoothstep(-.1, .05, borde) * (pow(h / sqrt(h * h + r * r), 3.) - pow(h / sqrt(h * h + 1.), 3.)); gl_FragColor = vec4(vec3(1., .60, .30) * a * k * .55, 1.);', 5),
    hacer(cuadro, 'vec4 v = viewMatrix * vec4(punto.x, punto.y + punto.w, punto.z, 1.); float R = alto > 2. ? 1.5 : .5; v.xy += position.xy * R; v.z += .3; gl_Position = projectionMatrix * v;',
      'float a = pow(1. - r, 4.5); gl_FragColor = vec4(vec3(1., .66, .36) * a * k * .5, 1.);', 6),
  ];
}
