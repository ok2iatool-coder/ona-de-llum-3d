// Esquina noroeste del muelle: pabellón de cubierta plegada, pavimento gris, tramo de calle con rampa,
// panel oscuro y arcos metálicos. Medidas en Z.ESQUINA (aérea). Lo crea muelle.js, que presta su piedra por código.
import * as THREE from 'three';
import { plano, azar, sombra, reflejable } from '../nucleo/util.js';
import { ESQUINA as E } from './muelle_zonas.js';

const Y = 2, Y_CALLE = 1.9, HONDO = -2.7;                     // acera, calzada y fondo de la rampa
const V = (x, y, z) => new THREE.Vector3(x, y, z), mezcla = (a, b, t) => a + (b - a) * t;
const largo = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const punto = (a, b, t) => [mezcla(a[0], b[0], t), mezcla(a[1], b[1], t)];
// Desplaza un polígono cerrado d metros hacia fuera
function ensanchar(p, d) {
  const n = p.length, s = Math.sign(p.reduce((t, a, i) => { const b = p[(i + 1) % n]; return t + a[0] * b[1] - b[0] * a[1]; }, 0));
  const nor = (a, b) => { const l = largo(a, b); return [(b[1] - a[1]) / l * s, -(b[0] - a[0]) / l * s]; };
  return p.map((q, i) => { const u = nor(p[(i + n - 1) % n], q), v = nor(q, p[(i + 1) % n]), k = d / (1 + u[0] * v[0] + u[1] * v[1]); return [q[0] + (u[0] + v[0]) * k, q[1] + (u[1] + v[1]) * k]; });
}
// Caras sueltas con uv en metros
class Caras {
  constructor() { this.p = []; this.n = []; this.uv = []; }
  tri(a, b, c, ua = [0, 0], ub = [0, 0], uc = [0, 0]) {
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    for (const q of [a, b, c]) { this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); }
    this.uv.push(...ua, ...ub, ...uc);
  }
  quad(a, b, c, d, u = 1, v = 1) { this.tri(a, b, c, [0, 0], [u, 0], [u, v]); this.tri(a, c, d, [0, 0], [u, v], [0, v]); }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); return g;
  }
}
const caja = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y + h / 2, z);
// Barra recta de sección rectangular entre dos puntos
function barra(a, b, w, h = w) {
  const d = b.clone().sub(a), g = new THREE.BoxGeometry(w, h, d.length()).toNonIndexed();
  return g.applyMatrix4(new THREE.Matrix4().lookAt(b, a, Math.abs(d.y) > d.length() * 0.95 ? V(1, 0, 0) : V(0, 1, 0))).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
const tubo = (ps, r, n = 24, lados = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ps), n, r, lados).toNonIndexed();

export function crearEsquina(ctx, { piedra, comunes, barrido, une, EJES, cinta }) {
  const grupo = new THREE.Group(), baja = ctx.calidad.nivel === 'baja', r = azar(515);
  const pon = (g, m, da = true, recibe = true) => { const o = sombra(new THREE.Mesh(g, m), da, recibe); grupo.add(o); return o; };
  const liso = (color, roughness = 0.6, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

  // ---------------------------------------------------------------- suelos
  // Coordenadas de la calle: a, a lo largo; d, hacia la calzada
  const CALLE = /* glsl */`vec2 q = M.xz, w = q - vec2(-110., -160.); float a = dot(w, vec2(-.507, .862)), d = dot(w, vec2(-.862, -.507)), fz = length(fwidth(q)) * .5 + .004;
    vec4 r1 = texture2D(tRuido, q * .43), r2 = texture2D(tRuido, q * .021), r3 = texture2D(tRuido, q * .09 + .3), r4 = texture2D(tRuido, q * 2.9);
    float cerca = 1. - smoothstep(20., 120., distance(cameraPosition, M));`;
  const acera = piedra(comunes, CALLE + /* glsl */`
    // Losa grande rosada junto al pabellón y banda lisa gris hacia la calle
    vec4 p = aparejo(vec2(a, d), 1.5, 1.5, 3., .022, .02); float banda = max(smoothstep(-9.3 - fz, -9.3 + fz, d), 1. - smoothstep(-5. - fz, -5. + fz, a));
    vec3 cL = mix(srgb(203., 180., 164.), srgb(184., 160., 146.), p.y) * mix(1., .50, p.x);
    vec4 b = aparejo(vec2(a, d + .4), 3.2, 4., 6., .03, .02);
    vec3 cB = mix(srgb(146., 135., 127.), srgb(136., 126., 119.), b.y) * mix(1., .72, b.x);
    float franja = (1. - smoothstep(-fz, fz, abs(d + 9.15) - .16)) * step(-5., a);
    // Andén claro a lo largo del cantil, con su bordillo
    float dq = dot(q - vec2(-86.83, -74.4), vec2(-.943, -.333)), anden = 1. - smoothstep(-fz, fz, dq - 8.6); cL = mix(cL, srgb(208., 194., 180.) * mix(.95, 1.04, p.y) * mix(1., .6, p.x), anden);
    col = mix(mix(cL, cB, banda), srgb(206., 196., 184.), max(franja, 1. - smoothstep(-fz, fz, abs(dq - 8.6) - .16)));
    col *= (.86 + .28 * r2.r) * (.90 + .20 * r3.r) * (.93 + .14 * r1.r) * mix(1., .8 + .4 * r4.a, cerca);
    rug = .86; incl.xz = (r1.gb - .5) * .08 + (r4.gb - .5) * .10;`);
  const calzada = piedra(comunes, CALLE + /* glsl */`
    col = srgb(112., 105., 104.) * (.84 + .32 * r2.r) * (.90 + .20 * r3.r) * (.93 + .14 * r1.r) * mix(1., .7 + .6 * r4.a, cerca);
    // Rodadas, parches y grietas selladas
    float rod = sin((d - 1.2) * 3.49); col *= 1. - .05 * smoothstep(.2, 1., rod);
    col *= mix(1., .90, step(.86, h2(floor(vec2(a / 9., d / 3.6)) + 4.)));
    float g = abs(texture2D(tRuido, q * .013 + .7).r - .5) + abs(texture2D(tRuido, q * .11).r - .5) * .12; col *= mix(1., .80, (1. - smoothstep(.0, .012 + fz * .02, g)) * .8);
    // Marcas viales gastadas
    float gasto = .55 + .45 * smoothstep(.3, .6, r1.r), dis = step(fract(a / 7.5), .4);
// Las líneas se abren para rodear la isleta de la escultura
    float isla = smoothstep(2., 16., a) * (1. - smoothstep(37., 51., a)), l1 = mix(1.55, 11.5, isla), l3 = mix(8.5, 14.5, isla);
    float raya = 1. - smoothstep(-fz, fz, abs(d - l1) - .07); raya = max(raya, (1. - smoothstep(-fz, fz, abs(d - 5.) - .07)) * dis * step(l1, 3.4)); raya = max(raya, (1. - smoothstep(-fz, fz, abs(d - l3) - .07)) * dis);
    col = mix(col, srgb(205., 200., 193.), raya * gasto * .7); rug = .92; incl.xz = (r4.gb - .5) * .14;`);
  const Q = E.cortes[0], borde = E.calle.slice(0, 7);
  // calle: tapa del túnel, muro de la rampa, barandilla y corte oeste; E.rampa: tres puntos del lado calle y tres del lado plaza
  const [t0, s1, s2, p2, p1, p0] = E.rampa;
  pon(plano([...E.limite, Q, ...borde.slice().reverse().slice(0, -3), t0, p0, p1, p2, s2, E.calle[0]], Y, [E.bajada]), acera, false);
  pon(plano(E.calle, Y_CALLE), calzada, false);
  // Cinta de granito entre la plaza clara y el pavimento gris, y encintado de la calzada
  const plana = (l, a) => barrido(l, [[-a, Y - 0.05], [-a, Y + 0.012], [a, Y + 0.012], [a, Y - 0.05]]);
  pon(une([plana(E.limite.slice(0, 4), 0.16), plana(E.limite.slice(-4), 0.16), ...[borde.slice(3), borde.slice(0, 2)].map(l => barrido(l.slice().reverse(), [[-0.02, Y_CALLE - 0.05], [-0.02, Y + 0.02], [0.28, Y + 0.02], [0.28, Y - 0.05]]))]), cinta, false);

  // ---------------------------------------------------------------- parterres: tierra y bordillo
  const tierra = piedra(comunes, /* glsl */`vec2 q = M.xz; vec4 r1 = texture2D(tRuido, q * .43), r2 = texture2D(tRuido, q * .13), r4 = texture2D(tRuido, q * 2.9);
    col = mix(srgb(92., 78., 60.), srgb(88., 90., 58.), smoothstep(.4, .62, r1.r * .5 + r2.r * .5)) * (.5 + r4.a) * (.75 + .5 * r2.r); rug = 1.; incl.xz = (r1.gb - .5) * .8 + (r4.gb - .5) * .9;`);
  const PERF = [[0, Y - 0.05], [0, Y + 0.09], [0.02, Y + 0.11], [0.16, Y + 0.11], [0.18, Y + 0.09], [0.18, Y]];
  const macizos = E.parterres.map(p => new THREE.CatmullRomCurve3(p.map(([x, z]) => V(x, 0, z)), true, 'catmullrom', 0.18).getSpacedPoints(baja ? 24 : 60).slice(0, -1).map(q => [q.x, q.z]));
  const derecho = p => (p.reduce((t, a, i) => { const b = p[(i + 1) % p.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0) > 0 ? p : p.slice().reverse());
  pon(une(macizos.map(p => plano(p, Y + 0.05))), tierra, false);
  pon(une(macizos.map(p => barrido(derecho(p).slice().reverse(), PERF, true))), cinta, false);

  // ---------------------------------------------------------------- rampa entre muros
  const hormigon = piedra(comunes, EJES + /* glsl */`
    float f = fwidth(p.x) + 1e-4, u = vUvM.x, v = M.y; vec4 r4 = texture2D(tRuido, p * 2.7);
    col = srgb(232., 211., 190.) * (.80 + .40 * r2.r) * (.90 + .20 * r1.r) * (.90 + .20 * r4.a);
    if (abs(N.y) < .5) { float jv = junta(abs(fract(u / 2.4) - .5) * 2.4, .03, fwidth(u) + 1e-4); col *= mix(1., .55, jv);
      vec2 o = vec2(fract(u / 1.2) - .5, fract((v + 3.) / 1.1) - .5) * vec2(1.2, 1.1); col *= 1. - .35 * (1. - smoothstep(.03, .05 + fwidth(u), length(o)));
      float reg = texture2D(tRuido, vec2(u * .31, v * .04)).r; col *= mix(1., .72, smoothstep(.5, .7, reg)); }
    rug = .88; incl = (T * (r1.g - .5) + B * (r1.b - .5)) * .14;`);
  const T0 = largo(t0, s1) + largo(s1, s2), hondo = q => { const t = Math.min(1, largo([-106.4, -162.2], q) / (T0 * 0.92)); return mezcla(Y_CALLE, HONDO, t * t * (3 - 2 * t) * 0.35 + t * 0.65); };
  const ladoS = [], ladoP = [], NR = 24, en = (l, t) => { const L = l.slice(1).map((q, i) => largo(l[i], q)), S = L.reduce((x, y) => x + y); let s = t * S, i = 0; while (i < L.length - 1 && s > L[i]) s -= L[i++]; return punto(l[i], l[i + 1], Math.min(1, s / L[i])); };
  for (let i = 0; i <= NR; i++) { ladoS.push(en([t0, s1, s2], i / NR)); ladoP.push(en([p0, p1, p2], i / NR)); }
  const muros = new Caras(), piso = new Caras();
  let uS = 0, uP = 0;
  const pared = (a, b, ya, yb, u0) => { const l = largo(a, b), A = V(a[0], ya, a[1]), B = V(b[0], yb, b[1]), C = V(b[0], Y, b[1]), D = V(a[0], Y, a[1]); muros.tri(A, B, C, [u0, 0], [u0 + l, 0], [u0 + l, 1]); muros.tri(A, C, D, [u0, 0], [u0 + l, 1], [u0, 1]); return u0 + l; };
  for (let i = 0; i < NR; i++) {
    const m0 = hondo(punto(ladoS[i], ladoP[i], 0.5)), m1 = hondo(punto(ladoS[i + 1], ladoP[i + 1], 0.5));
    uP = pared(ladoP[i + 1], ladoP[i], m1, m0, uP); uS = pared(ladoS[i], ladoS[i + 1], m0, m1, uS);
    const c = (q, y) => V(q[0], y, q[1]); piso.quad(c(ladoP[i], m0), c(ladoP[i + 1], m1), c(ladoS[i + 1], m1), c(ladoS[i], m0));
  }
  hormigon.side = THREE.DoubleSide; const asfalto = calzada.clone(); asfalto.onBeforeCompile = calzada.onBeforeCompile; asfalto.customProgramCacheKey = calzada.customProgramCacheKey; asfalto.side = THREE.DoubleSide;
  pon(piso.geo(), asfalto, false);
  // Boca del túnel: dintel de hormigón y fondo oscuro
  const boca = new Caras(), b0 = V(s2[0], HONDO - 0.3, s2[1]), b1 = V(p2[0], HONDO - 0.3, p2[1]), al = (q, y) => V(q.x, y, q.z);
  boca.quad(b0, b1, al(b1, 0.9), al(b0, 0.9)); pon(boca.geo(), liso(0x0c0d0f, 1, 0, { side: THREE.DoubleSide }), false);
  muros.quad(al(b0, 0.9), al(b1, 0.9), al(b1, Y + 0.35), al(b0, Y + 0.35), largo(s2, p2), 1);
  // Petos: bordillo en el lado de la plaza, muro bajo en el de la calle, que sigue hasta los arcos
  const peto = (l, h, a) => barrido(l, [[-a, Y_CALLE - 0.1], [-a, Y + h - 0.03], [-a + 0.03, Y + h], [a - 0.03, Y + h], [a, Y + h - 0.03], [a, Y_CALLE - 0.1]]);
  const linea = [s2, s1, t0, borde[4], punto(borde[4], borde[5], 0.42)].map(q => [q[0], q[1]]);
  const ORLA = [p2, p1, p0, [-108.4, -160]], TRAS = [p2, s2];
  pon(une([muros.geo(), peto([s2, s1, t0, borde[4]], 0.85, 0.2), peto(linea.slice(3), 0.32, 0.2), peto(ORLA, 0.26, 0.17), peto(TRAS, 0.35, 0.17)]), hormigon);
  // Barandillas de montante fino
  const metal = liso(0x5d6263, 0.5, 0.5), fierro = [];
  const baranda = (l, y0, h, paso, dest, barras = 1, g = 0.045) => {
    for (let i = 0; i < l.length - 1; i++) {
      const a = l[i], b = l[i + 1], n = Math.max(1, Math.round(largo(a, b) / paso));
      for (let k = 0; k <= n; k++) { if (k === n && i < l.length - 2) break; const q = punto(a, b, k / n); dest.push(caja(g, h, g, q[0], y0, q[1])); }
      for (let k = 0; k < barras; k++) { const y = y0 + h * (1 - k / Math.max(1, barras) * 0.9); dest.push(barra(V(a[0], y, a[1]), V(b[0], y, b[1]), g)); }
    }
  };
  baranda([p2, p1, p0, [-108.4, -160]], Y + 0.26, 0.95, 2.4, fierro, 2); baranda([s2, s1, t0], Y + 0.85, 0.6, 2.4, fierro, 1); baranda([p2, s2], Y + 0.35, 0.9, 2.2, fierro, 2);

  // ---------------------------------------------------------------- pabellón
  const PIE = E.pabellon, ALERO = 5.05, alero = ensanchar(PIE, 0.85), C1 = V(-97.4, 6.75, -122.4), C2 = V(-93.6, 6.75, -111.4);
  const e = alero.map(([x, z]) => V(x, ALERO, z)), chapa = new Caras(), n = e.length;
  // Paño plegado: u a lo largo del alero, v pendiente arriba
  const pano = (a, b, c, eje = [a, b]) => {
    const t = eje[1].clone().sub(eje[0]).setY(0).normalize(), nn = b.clone().sub(a).cross(c.clone().sub(a)), o = nn.y > 0 ? [a, b, c] : [a, c, b], uv = q => { const w = q.clone().sub(eje[0]); return [w.dot(t) + 100, Math.hypot(w.x - t.x * w.dot(t), w.z - t.z * w.dot(t))]; };
    chapa.tri(...o, ...o.map(uv));
  };
  for (const [i, c] of [[1, C2], [2, C2], [3, C2], [5, C1], [6, C1], [7, C1], [8, C1], [9, C1]]) pano(e[i], e[(i + 1) % n], c);
  pano(e[4], e[5], C1); pano(e[4], C1, C2, [e[4], e[5]]); pano(e[0], e[1], C2); pano(e[0], C2, C1, [e[0], e[1]]);
  const cubierta = piedra(comunes, /* glsl */`
    float u = vUvM.x, f = fwidth(u) + 1e-4; vec4 r1 = texture2D(tRuido, M.xz * .31), r2 = texture2D(tRuido, M.xz * .037), r4 = texture2D(tRuido, M.xz * 2.1);
    float x = (fract(u / 1.05) - .5) * 1.05, j = junta(.525 - abs(x), .09, f), k = floor(u / 1.05);
    col = srgb(146., 158., 153.) * (.88 + .20 * h2(vec2(k, 3.))) * (.82 + .36 * r2.r) * (.90 + .20 * r1.r) * (.95 + .10 * r4.a);
    // Escurridos claros junto a las juntas alzadas
    col = mix(col, srgb(196., 202., 194.), smoothstep(.55, .75, texture2D(tRuido, vec2(u * .6, vUvM.y * .05)).r) * .22);
    col *= mix(1., .38, j); rug = .55; incl = vec3(r1.g - .5, 0., r1.b - .5) * .05;`, { metalness: 0.15, shadowSide: THREE.DoubleSide });
  pon(chapa.geo(), cubierta);
  // Limas y cumbrera, canto claro y falso techo
  const gris = liso(0xa9aeac, 0.5, 0.3), limas = [[C1, C2], [C2, e[2]], [C2, e[3]], [C2, e[4]], [C1, e[4]], [C1, e[5]], [C1, e[6]], [C1, e[7]], [C1, e[8]], [C1, e[9]], [C1, e[0]], [C2, e[1]], [C2, e[0]]].map(([a, b]) => barra(a, b, 0.13, 0.07));
  const remate = new Caras(), dA = ensanchar(alero, 0.05), bajo = ensanchar(alero, -0.12);
  const sent = derecho(alero) === alero ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, A = q => V(q[0], ALERO - 0.34, q[1]), B = q => V(q[0], ALERO + 0.05, q[1]), [a, b] = sent > 0 ? [dA[j], dA[i]] : [dA[i], dA[j]], [c, d] = sent > 0 ? [bajo[j], bajo[i]] : [bajo[i], bajo[j]];
    remate.quad(A(a), A(b), B(b), B(a), largo(a, b), 0.4); remate.quad(B(a), B(b), V(d[0], ALERO + 0.05, d[1]), V(c[0], ALERO + 0.05, c[1]));
  }
  gris.side = THREE.DoubleSide;
  pon(une([...limas, remate.geo()]), gris);
  const techo = liso(0xcfc4b2, 0.9, 0, { side: THREE.DoubleSide, emissive: 0xffc58a, emissiveIntensity: 0 });
  pon(plano(alero, ALERO - 0.33), techo, false);
  // Cota de la cubierta: el paño más alto bajo cada punto
  const rayo = new THREE.Raycaster(), malla = new THREE.Mesh(chapa.geo(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), cota = (x, z) => { rayo.set(V(x, 20, z), V(0, -1, 0)); return rayo.intersectObject(malla)[0]?.point.y ?? ALERO; };
  // Lucernarios redondos: zócalo claro y cúpula lechosa
  const zocalos = [], cupulas = [];
  for (const [x, z, k] of [[-89.8, -113.2, 0.85], [-90.4, -108.4, 1], [-94.4, -115.6, 1.15], [-95.6, -120.2, 0.8], [-98.6, -119.6, 0.9], [-100.6, -123.6, 0.8], [-92.6, -125, 1], [-105.4, -128.4, 1.1], [-88.2, -118, 0.8]]) {
    const y = cota(x, z); zocalos.push(new THREE.CylinderGeometry(0.62 * k, 0.70 * k, 0.5, baja ? 14 : 28).toNonIndexed().translate(x, y + 0.12, z), new THREE.TorusGeometry(0.6 * k, 0.05, 6, baja ? 14 : 28).rotateX(Math.PI / 2).toNonIndexed().translate(x, y + 0.38, z));
    cupulas.push(new THREE.SphereGeometry(0.58 * k, baja ? 12 : 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1).toNonIndexed().translate(x, y + 0.37, z));
  }
  const cupula = liso(0xe9ebe6, 0.25, 0, { emissive: 0xffdcae, emissiveIntensity: 0 });
  pon(une(cupulas), cupula);
  // Máquinas y registros de la cubierta
  const giroP = Math.atan2(-(PIE[7][1] - PIE[8][1]), PIE[7][0] - PIE[8][0]);
  const maquina = (x, z, w, h, d) => zocalos.push(caja(w, 0.25, d, 0, -0.1, 0).rotateY(giroP).translate(x, cota(x, z), z), caja(w * 0.86, h, d * 0.8, 0, 0.15, 0).rotateY(giroP).translate(x, cota(x, z), z));
  maquina(-95.9, -122.9, 1.5, 0.9, 1.1); maquina(-104.6, -122.9, 2.3, 1, 1.4); maquina(-103.4, -120.7, 1.5, 1.1, 1.2);
  pon(une(zocalos), liso(0xd9d6cd, 0.7));

  // Cerramiento: zócalo, pilares, montantes oscuros y paños de vidrio
  const oscuro = liso(0x33383a, 0.55, 0.15), fustes = [], vidrios = new Caras(), ALTO = ALERO - 0.34 - Y, dentro = [];
  for (let i = 0; i < n; i++) {
    const a = PIE[i], b = PIE[(i + 1) % n], L = largo(a, b), k = Math.max(2, Math.round(L / 1.25)), g = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), m = punto(a, b, 0.5);
    fustes.push(caja(L, 0.22, 0.14).rotateY(g).translate(m[0], Y, m[1]), caja(L, 0.3, 0.12, 0, ALTO - 0.3).rotateY(g).translate(m[0], Y, m[1]), caja(L, 0.05, 0.07, 0, ALTO - 0.75).rotateY(g).translate(m[0], Y, m[1]), caja(0.3, ALTO, 0.3).rotateY(g).translate(a[0], Y, a[1]));
    for (let j = 1; j < k; j++) { const q = punto(a, b, j / k), p = j % 3 ? 0.055 : 0.13; fustes.push(caja(p, ALTO, 0.11).rotateY(g).translate(q[0], Y, q[1])); }
    vidrios.quad(V(a[0], Y + 0.2, a[1]), V(b[0], Y + 0.2, b[1]), V(b[0], Y + ALTO - 0.28, b[1]), V(a[0], Y + ALTO - 0.28, a[1]), L, ALTO);
  }
  pon(une(fustes), oscuro);
  const vidrio = new THREE.MeshPhysicalMaterial({ color: 0x4d5a55, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.3 });
  pon(vidrios.geo(), vidrio, false, false).renderOrder = 2;
  // Interior sobrio: suelo, núcleo de madera, mesas y mostrador
  const madera = liso(0xb98f5e, 0.75, 0, { emissive: 0xffb469, emissiveIntensity: 0 }), claro = liso(0xc9b796, 0.85, 0, { emissive: 0xffc07a, emissiveIntensity: 0, side: THREE.DoubleSide });
  const nucleo = ensanchar(PIE, -4.2), fondo = new Caras();
  for (let i = 0; i < n; i++) { const a = nucleo[i], b = nucleo[(i + 1) % n], c = q => [V(q[0], Y, q[1]), V(q[0], Y + ALTO, q[1])]; fondo.quad(c(a)[0], c(b)[0], c(b)[1], c(a)[1]); }
  pon(une([plano(ensanchar(PIE, -0.1), Y + 0.03), fondo.geo()]), claro, false);
  const sala = ensanchar(PIE, -2.1), muebles = [];
  for (let i = 0; i < n; i++) {
    const a = sala[i], b = sala[(i + 1) % n], L = largo(a, b);
    for (let s = 1; s < L - 0.6; s += 1.9) {
      const q = punto(a, b, s / L), g = r() * 3; muebles.push(caja(0.75, 0.05, 0.75, 0, 0.72).rotateY(g).translate(q[0], Y, q[1]), caja(0.07, 0.72, 0.07).translate(q[0], Y, q[1]));
      for (const t of [0, Math.PI]) muebles.push(caja(0.42, 0.05, 0.42, 0.72, 0.44).rotateY(g + t).translate(q[0], Y, q[1]), caja(0.05, 0.86, 0.4, 0.92).rotateY(g + t).translate(q[0], Y, q[1]));
    }
    const u = nucleo[i], v = nucleo[(i + 1) % n], l = largo(u, v), g = Math.atan2(-(v[1] - u[1]), v[0] - u[0]);
    for (let s = 0.9; s < l - 0.6; s += 1.7) if (r() < 0.7) { const q = punto(u, v, s / l); muebles.push(caja(1.4, 1.1 + r() * 1.1, 0.3).rotateY(g).translate(q[0], Y, q[1])); }
  }
  pon(une(muebles), madera, false);

  // ---------------------------------------------------------------- panel oscuro sobre dos postes
  const P = E.panel, gP = Math.atan2(-(P.b[1] - P.a[1]), P.b[0] - P.a[0]), LP = largo(P.a, P.b), mP = punto(P.a, P.b, 0.5), HP = P.alto - P.bajo, tablero = [caja(LP, HP, 0.16, 0, P.bajo - Y)];
  const NC = 9; for (let i = 0; i < NC; i++) tablero.push(caja(LP / NC * 0.62, HP - 0.3, 0.1, (i + 0.5) / NC * LP - LP / 2, P.bajo - Y + 0.15, 0.1), caja(LP / NC * 0.62, HP - 0.3, 0.1, (i + 0.5) / NC * LP - LP / 2, P.bajo - Y + 0.15, -0.1));
  const situar = g => g.rotateY(gP).translate(mP[0], Y, mP[1]);
  pon(situar(une(tablero)), liso(0x565d68, 0.6, 0.1));
  pon(situar(une([caja(LP + 0.16, 0.14, 0.34, 0, P.alto - Y), caja(LP + 0.16, 0.14, 0.34, 0, P.bajo - Y - 0.14), caja(0.1, HP, 0.34, -LP / 2 - 0.05, P.bajo - Y), caja(0.1, HP, 0.34, LP / 2 + 0.05, P.bajo - Y), caja(0.34, P.bajo - Y, 0.3, -LP * 0.36), caja(0.34, P.bajo - Y, 0.3, LP * 0.36), caja(LP * 0.95, 0.12, 0.9)])), liso(0x737a80, 0.55, 0.2));

  // ---------------------------------------------------------------- escultura en forma de pez, en su isleta
  const Z3 = E.pez, acero = liso(0x3f4847, 0.5, 0.55), red = liso(0x59605d, 0.6, 0.4), aleta = liso(0x77837f, 0.55, 0.45, { side: THREE.DoubleSide }), hierro = [], hilos = [], YI = Y + 0.1;
  pon(plano(E.arcos, YI), acera, false);
  pon(barrido(derecho(E.arcos).slice().reverse(), [[-0.02, Y_CALLE - 0.05], [-0.02, YI], [0.02, YI + 0.02], [0.28, YI + 0.02], [0.3, YI - 0.05]], true), cinta, false);
  pon(plano(ensanchar(Z3.base, -0.1), YI + 0.05), liso(0x74685f, 0.95), false);
  Z3.base.forEach((a, i) => { const b = Z3.base[(i + 1) % 4]; hierro.push(barra(V(a[0], YI + 0.13, a[1]), V(b[0], YI + 0.13, b[1]), 0.26, 0.26)); });
  // Costilla: k va de la plaza (0) a la calzada (1), más alta cerca de la plaza
  const costilla = ([a, b, H], k) => V(mezcla(a[0], b[0], k), YI + 0.1 + H * Math.pow(Math.sin(Math.PI * Math.pow(k, 0.78)), 0.75), mezcla(a[1], b[1], k));
  // Red: hilos entre dos curvas f(u) y g(u), a lo largo y a lo ancho
  const tejer = (f, g, nu, nv, abre = v => v) => {
    const q = (u, v) => f(u).lerp(g(u), abre(v)), R = 0.021, P = baja ? 8 : 16;
    for (let i = 0; i <= nu; i++) hilos.push(tubo([0, 0.33, 0.66, 1].map(v => q(i / nu, v)), R, 4, 4));
    for (let j = 1; j <= nv; j++) hilos.push(tubo(Array.from({ length: 9 }, (_, i) => q(i / 8, j / nv)), R, P, 4));
  };
  const atras = V(0.49, 0, -0.87);                  // a lo largo de la calle, lejos de la cola
  for (const c of Z3.costillas) {
    hierro.push(tubo(Array.from({ length: 17 }, (_, i) => costilla(c, i / 16)), 0.17, baja ? 18 : 40, baja ? 6 : 10));
    // La red cuelga de la mitad que da a la plaza y se abre hacia el suelo
    tejer(u => costilla(c, 0.02 + u * 0.5), u => { const p = costilla(c, 0.02 + u * 0.5); return p.addScaledVector(atras, 2.3 * (1 - u * 0.75)).setY(mezcla(YI + 0.15, p.y - 0.5, Math.pow(u, 0.7))); }, baja ? 6 : 11, baja ? 3 : 6);
  }
  const [cx, cz] = Z3.cola, DER = V(-0.78, 0, 0.624), ultima = Z3.costillas[2];
  // Red entre la última costilla y la cintura de la cola
  tejer(u => costilla(ultima, 0.04 + u * 0.55), u => V(cx + 0.9 - u * 0.7, YI + 0.3 + u * 2.4, cz + 0.2), baja ? 5 : 9, baja ? 3 : 6);
  // Cola: falda de varillas, cintura y dos aletas de chapa con nervios
  const NV = baja ? 8 : 14, RAD = [[1.35, 0], [0.8, 1.2], [0.36, 2.5], [0.24, 3.2]], anillo = (rr, y) => tubo(Array.from({ length: 13 }, (_, i) => V(cx + rr * Math.cos(i / 6 * Math.PI), YI + y, cz + rr * Math.sin(i / 6 * Math.PI))), 0.035, baja ? 12 : 24, 4);
  for (let i = 0; i < NV; i++) { const w = i / NV * Math.PI * 2; hierro.push(tubo(RAD.map(([rr, y]) => V(cx + rr * Math.cos(w), YI + y, cz + rr * Math.sin(w))), 0.035, 10, 4)); }
  for (const [rr, y] of [[1.35, 0.04], ...RAD.slice(1)]) hierro.push(anillo(rr, y));
  const hojas = new Caras();
  for (const [dx, H, W] of [[-1.9, 2.5, 0.62], [0.75, 4.1, 0.95]]) {
    const eje3 = t => V(cx, YI + 3 + H * t, cz).addScaledVector(DER, dx * Math.pow(t, 1.25)), ancho = t => W * Math.pow(Math.sin(Math.PI * Math.min(1, 0.04 + 0.96 * Math.pow(t, 1.25))), 0.8);
    const q = (t, v) => eje3(t).addScaledVector(DER, v * ancho(t)).add(V(0.624, 0, 0.78).multiplyScalar(0.35 * v * v * ancho(t)));
    const N = baja ? 8 : 16, vs = [-1, -0.5, 0, 0.5, 1];
    for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) hojas.quad(q(i / N, vs[j]), q(i / N, vs[j + 1]), q((i + 1) / N, vs[j + 1]), q((i + 1) / N, vs[j]));
    for (const v of vs) hierro.push(tubo(Array.from({ length: 9 }, (_, i) => q(i / 8, v)), Math.abs(v) === 1 ? 0.05 : 0.03, N, 4));
  }
  pon(hojas.geo(), aleta); pon(une(hierro), acero); pon(une(hilos), red);

  // ---------------------------------------------------------------- barrera de la calle, bajada, muros bajos y postes
  const roja = [], tramoRojo = [null, punto(borde[5], borde[6], 0.35), borde[6]].map((q, i) => (i ? q : [-129.6, -128.4]));
  baranda(tramoRojo, Y, 0.85, 2.6, roja, 3, 0.07); pon(une(roja), liso(0x6d4f4b, 0.7, 0.2));
  // Bajada peatonal: hueco real con peldaños, murete con pasamanos y barandilla de vidrio
  const D = E.bajada, HB = 3.3, bl = liso(0xc3beb6, 0.8), escal = [], NP = 20, en2 = (t, v, y) => { const q = punto(punto(D[0], D[1], t), punto(D[3], D[2], t), v); return V(q[0], y, q[1]); };
  for (let i = 0; i < NP; i++) {
    const t = i / NP * 0.94, y = Y - (i + 1) * HB / NP, L = largo(D[0], D[1]) * 0.94 / NP;
    escal.push(barra(en2(t + 0.47 / NP, 0, y - 0.12), en2(t + 0.47 / NP, 1, y - 0.12), L + 0.02, 0.24));
  }
  pon(une(escal), liso(0x9b948b, 0.9), false);
  const caja2 = new Caras(), fin = new Caras(), pared2 = (g, t0b, v0, t1b, v1, l) => g.quad(en2(t0b, v0, Y - HB - 0.3), en2(t1b, v1, Y - HB - 0.3), en2(t1b, v1, Y), en2(t0b, v0, Y), l, HB);
  pared2(caja2, 0, 0, 1, 0, 6.2); pared2(caja2, 1, 1, 0, 1, 6.2); pared2(fin, 1, 0, 1, 1, 3.2);
  pon(caja2.geo(), liso(0x8d877f, 0.92, 0, { side: THREE.DoubleSide }), false); pon(fin.geo(), liso(0x17191b, 1, 0, { side: THREE.DoubleSide }), false);
  // Murete del lado de la plaza, que sigue recto a los dos lados del hueco, con remate y pasamanos
  const lado = (t, y) => V(mezcla(D[0][0], D[1][0], t) + 0.06, y, mezcla(D[0][1], D[1][1], t) + 0.13);
  pon(une([barra(lado(-0.5, Y + 0.24), lado(1.12, Y + 0.24), 0.24, 0.48), barra(lado(-0.5, Y + 0.51), lado(1.12, Y + 0.51), 0.3, 0.06)]), bl);
  for (let i = 0; i <= 6; i++) { const q = lado(i / 6, 0); fierro.push(caja(0.045, 0.5, 0.045, q.x, Y + 0.54, q.z)); } fierro.push(barra(lado(0, Y + 1.05), lado(1, Y + 1.05), 0.06));
  // Vidrio en el fondo y en el lado de la calle, sobre zócalo metálico
  const cris = new Caras(), corre = [D[1], D[2], D[3]];
  for (let i = 0; i < 2; i++) {
    const a = corre[i], b = corre[i + 1], n2 = Math.round(largo(a, b) / 1.5); fierro.push(barra(V(a[0], Y + 0.06, a[1]), V(b[0], Y + 0.06, b[1]), 0.12, 0.14), barra(V(a[0], Y + 1.08, a[1]), V(b[0], Y + 1.08, b[1]), 0.06, 0.05));
    for (let k = 0; k < n2; k++) { const u = punto(a, b, (k + 0.012) / n2), v = punto(a, b, (k + 0.988) / n2); cris.quad(V(u[0], Y + 0.12, u[1]), V(v[0], Y + 0.12, v[1]), V(v[0], Y + 1.06, v[1]), V(u[0], Y + 1.06, u[1])); }
  }
  pon(cris.geo(), new THREE.MeshPhysicalMaterial({ color: 0xb9cbc8, roughness: 0.08, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }), false, false).renderOrder = 2;
  // Caseta de ventilación: cuerpo claro con zócalo, tapa volada y rejilla
  const giroB = Math.atan2(D[1][1] - D[0][1], D[0][0] - D[1][0]) , cas = g => g.rotateY(giroB).translate(-122.6, Y, -111.2);
  pon(une([caja(1.5, 1.25, 1.1, 0, 0.08), caja(1.62, 0.07, 1.22, 0, 1.33)].map(cas)), bl);
  pon(une([caja(1.44, 0.08, 1.04), ...Array.from({ length: 7 }, (_, i) => caja(1.1, 0.05, 0.03, 0, 0.42 + i * 0.1, 0.56)), ...Array.from({ length: 7 }, (_, i) => caja(1.1, 0.05, 0.03, 0, 0.42 + i * 0.1, -0.56))].map(cas)), liso(0x4c4f50, 0.7, 0.2));
  // Murete oscuro que separa la terraza del pabellón: remate de piedra y encuentro en escuadra con el bordillo
  const M0 = [-114.4, -113.1], M1 = [-123.2, -118.9], M2 = [-124.2, -117.1], mv = (q, y) => V(q[0], y, q[1]);
  pon(une([barra(mv(M0, Y + 0.2), mv(M1, Y + 0.2), 0.3, 0.4), barra(mv(M1, Y + 0.2), mv(M2, Y + 0.2), 0.3, 0.4)]), liso(0x6a6c6c, 0.88));
  pon(une([barra(mv(M0, Y + 0.43), mv(M1, Y + 0.43), 0.38, 0.06), barra(mv(M1, Y + 0.43), mv(M2, Y + 0.43), 0.38, 0.06)]), liso(0x86867f, 0.85));
  // Farolas, semáforos y norays
  const poste = (x, z, h, g = 0.075) => fierro.push(new THREE.CylinderGeometry(g * 0.7, g, h, 10).toNonIndexed().translate(x, Y + h / 2, z), new THREE.CylinderGeometry(g * 1.9, g * 2.1, 0.12, 12).toNonIndexed().translate(x, Y + 0.06, z));
  const farolas = [[-108.4, -143.5, 10.4], [-93.6, -88.8, 7], [-129.2, -124.4, 6]].map(([x, z, alto]) => ({ x, z, y: Y, alto }));
  const focos = []; for (const f of farolas) { poste(f.x, f.z, f.alto, 0.1); fierro.push(caja(1.5, 0.09, 0.34, 0, f.alto - 0.05).rotateY(0.9).translate(f.x, Y, f.z)); focos.push(caja(1.3, 0.03, 0.26, 0, f.alto - 0.09).rotateY(0.9).translate(f.x, Y, f.z)); }
  for (const [x, z, h] of [[-106.2, -158, 4.4], [-111.4, -154.9, 2.9]]) { poste(x, z, h, 0.06); fierro.push(caja(0.32, 0.95, 0.28, 0.12, h - 0.95).rotateY(0.5).translate(x, Y, z)); }
  poste(-105.3, -142.9, 1.9, 0.09);
  pon(une(fierro), metal);
  const foco = liso(0xf2ede2, 0.4, 0, { emissive: 0xffc98a, emissiveIntensity: 0 }); pon(une(focos), foco, false, false);
  const NORAY = [[0.24, 0], [0.24, 0.06], [0.15, 0.1], [0.14, 0.38], [0.24, 0.46], [0.24, 0.56], [0.12, 0.62], [0.001, 0.62]].map(q => new THREE.Vector2(...q));
  pon(une([[-84.6, -81.6], [-88, -73.8], [-93, -60.3]].map(([x, z]) => new THREE.LatheGeometry(NORAY, 16).toNonIndexed().translate(x, Y, z)).concat([[-119.1, -102], [-120.9, -102], [-126.4, -103.6]].map(([x, z]) => new THREE.CylinderGeometry(0.28, 0.24, 0.95, 14).toNonIndexed().translate(x, Y + 0.47, z)))), liso(0x54585a, 0.65, 0.1));

  grupo.children.forEach(o => { if (o.material !== vidrio && o.castShadow) reflejable(o); });
  const actualizar = noche => { const k = Math.min(1, Math.max(0, (noche - 0.1) / 0.4)); foco.emissiveIntensity = 9 * k; techo.emissiveIntensity = 0.9 * k; claro.emissiveIntensity = 0.12 + 0.75 * k; madera.emissiveIntensity = 0.08 + 0.3 * k; cupula.emissiveIntensity = 0.7 * k; };
  return { grupo, farolas, actualizar };
}
