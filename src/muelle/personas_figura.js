// Figura humana articulada: una sola malla de reposo (1,75 m, brazos caídos, mirando a +z)
// que se dobla en el shader con los ángulos de cada persona, guardados en una textura.
// Así todas las posturas y tallas se dibujan en una llamada por nivel de detalle.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TORSO = 0, PIERNA = 1, BRAZO = 2, CABEZA = 3, FALDA = 4, MELENA = 5, MOCHILA = 6, PIE = 7, PELO = 8, CUELLO = 9, BUSTO = 10, MONO = 11;
export const TEXELES = 14;          // píxeles de la textura por persona

// Piel tubular por anillos elípticos [y, x, z, rx, rz, peso, vuelco]; `vuelco` inclina el anillo hacia fuera (hombro)
// y `cuadra` acerca la elipse a un rectángulo redondeado. Extremos cerrados si se pide
function tubo(anillos, seg, tipo, lado, { tapaA = false, tapaB = false, eje = 'y', cuadra = 1, desfase = 0 } = {}) {
  if (anillos[0][0] > anillos[1][0]) { anillos = [...anillos].reverse(); [tapaA, tapaB] = [tapaB, tapaA]; }   // siempre en sentido creciente
  const p = [], h = [], ix = [], n = anillos.length, sg = (v, e) => Math.sign(v) * Math.abs(v) ** e;
  for (const [a, b, c, r1, r2, w = 0, vuelco = 0] of anillos) for (let i = 0; i < seg; i++) {
    const t = (i + desfase) / seg * Math.PI * 2 + Math.PI / 2, u = sg(Math.cos(t), cuadra) * r1, v = sg(Math.sin(t), cuadra) * r2;       // un vértice justo al frente
    if (eje === 'y') p.push(b + u * Math.cos(vuelco), a - u * Math.sin(vuelco) * lado, c + v); else p.push(b + u, Math.max(0.004, c + v), a);   // eje z: zapato con suela plana
    h.push(tipo, w, lado);
  }
  const cara = (a, b, c) => eje === 'y' ? ix.push(a, b, c) : ix.push(a, c, b);
  for (let k = 0; k < n - 1; k++) for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg, a = k * seg + i, b = k * seg + j, c = a + seg, d = b + seg;
    cara(a, c, b); cara(b, c, d);
  }
  if (tapaA) for (let i = 1; i < seg - 1; i++) cara(0, i, i + 1);
  if (tapaB) { const o = (n - 1) * seg; for (let i = 1; i < seg - 1; i++) cara(o, o + i + 1, o + i); }
  return malla(p, h, ix);
}
function malla(p, h, ix) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('aHueso', new THREE.Float32BufferAttribute(h, 3));
  g.setIndex(ix); g.computeVertexNormals(); return g;
}

// Cráneo: [y, z, rx, rz] de la barbilla a la coronilla
const CRANEO = [[1.528, 0.03, 0.03, 0.05], [1.545, 0.022, 0.046, 0.07], [1.575, 0.014, 0.06, 0.084], [1.615, 0.008, 0.069, 0.092], [1.655, 0.002, 0.074, 0.097], [1.692, -0.004, 0.072, 0.093], [1.722, -0.008, 0.059, 0.075], [1.742, -0.01, 0.037, 0.047], [1.75, -0.01, 0.012, 0.016]];
function enCraneo(y) {
  const c = CRANEO; let i = 0; while (i < c.length - 2 && y > c[i + 1][0]) i++;
  const t = Math.min(1, Math.max(0, (y - c[i][0]) / (c[i + 1][0] - c[i][0]))); return [1, 2, 3].map(k => c[i][k] + (c[i + 1][k] - c[i][k]) * t);
}
// Casquete de pelo: sigue el cráneo y termina en una línea más alta en la frente que en la nuca
function casquete(seg, pasos) {
  const p = [0, 1.767, -0.01], h = [PELO, 0, 0], ix = [], n = pasos.length;
  for (const t of pasos) for (let i = 0; i < seg; i++) {
    const a = i / seg * Math.PI * 2 + Math.PI / 2, f = Math.sin(a), borde = f > 0 ? 1.622 + 0.082 * Math.min(1, f * 1.5) : 1.628 - 0.075 * Math.min(1, -f * 1.5);
    const y = 1.765 - (1.765 - borde) * t, [z, rx, rz] = enCraneo(Math.min(1.738, y)), g = t > 0.99 ? -0.003 : 0.013 + 0.005 * Math.max(0, -f);
    p.push(Math.cos(a) * (rx + g), y, z + f * (rz + g)); h.push(PELO, 1, 0);
  }
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg; ix.push(0, 1 + j, 1 + i);
    for (let k = 0; k < n - 1; k++) { const a = 1 + k * seg + i, b = 1 + k * seg + j, c = a + seg, d = b + seg; ix.push(a, b, c, b, d, c); }
  }
  return malla(p, h, ix);
}

// Figura con volumen: fina (~1.400 triángulos, primer plano) o media (~600)
export function figura(fina) {
  const S = (a, b) => fina ? a : b, F = (...l) => l.filter(q => fina || !q.f), x = (...a) => Object.assign(a, { f: true });          // x(...): anillo que solo lleva la fina
  const cabeza = tubo(F([1.43, 0, -0.014, 0.056, 0.058], ...CRANEO.map(([y, z, a, b], i) => fina || i % 2 ? [y, 0, z, a, b] : x(y, 0, z, a, b))), S(12, 8), CABEZA, 0, { tapaB: true });
  if (fina) { const q = cabeza.attributes.position; for (let i = 0; i < q.count; i++) if (Math.abs(q.getX(i)) < 0.004 && q.getZ(i) > 0.05 && Math.abs(q.getY(i) - 1.615) < 0.003) q.setZ(i, q.getZ(i) + 0.017); cabeza.computeVertexNormals(); }    // nariz apenas insinuada
  const g = [
    tubo(F([0.82, 0, 0, 0.08, 0.07], [0.885, 0, -0.01, 0.163, 0.112], x(0.97, 0, -0.008, 0.162, 0.112), [1.08, 0, 0.004, 0.143, 0.1], [1.29, 0, 0.01, 0.164, 0.116], [1.385, 0, 0, 0.17, 0.1], x(1.43, 0, -0.006, 0.142, 0.082), [1.462, 0, -0.01, 0.092, 0.068], [1.492, 0, -0.01, 0.054, 0.056]), S(12, 8), TORSO, 0, { tapaA: true, cuadra: 0.86 }),
    cabeza, casquete(S(12, 8), S([0.16, 0.5, 0.9, 1], [0.25, 0.7, 1])),
    tubo([[1, 0, 0, 1, 1, 0], ...S([[0.84, 0, 0, 1, 1, 0.16]], []), [0.6, 0, 0, 1, 1, 0.4], [0, 0, 0, 1, 1, 1]], S(12, 8), FALDA, 0),
    tubo(F([1.7, 0, -0.03, 0.082, 0.086], [1.62, 0, -0.044, 0.09, 0.076], x(1.53, 0, -0.06, 0.087, 0.058), [1.45, 0, -0.078, 0.084, 0.044], [1.36, 0, -0.094, 0.062, 0.022]), S(7, 6), MELENA, 0, { tapaB: true, tapaA: true }),
    tubo([[1.05, 0, -0.165, 0.13, 0.06], [1.12, 0, -0.18, 0.15, 0.09], [1.3, 0, -0.18, 0.145, 0.085], [1.42, 0, -0.15, 0.09, 0.045]], 6, MOCHILA, 0, { tapaA: true, tapaB: true, cuadra: 0.7 }),
    tubo([[1.425, 0, -0.012, 0.1, 0.088], [1.47, 0, -0.012, 0.077, 0.078], [1.515, 0, -0.012, 0.066, 0.07]], S(8, 6), CUELLO, 0),
  ];
  if (fina) g.push(tubo([[1.57, 0, -0.1, 0.018, 0.016], [1.588, 0, -0.112, 0.036, 0.028], [1.62, 0, -0.114, 0.036, 0.028], [1.64, 0, -0.104, 0.018, 0.016]], 6, MONO, 0, { tapaA: true, tapaB: true }));
  for (const s of [1, -1]) {
    g.push(tubo(F([0.93, s * 0.084, -0.006, 0.084, 0.1, 0], [0.8, s * 0.088, 0.002, 0.083, 0.094, 0], [0.56, s * 0.091, 0.006, 0.061, 0.067, 0.1], x(0.5, s * 0.092, 0.004, 0.058, 0.064, 0.5), [0.44, s * 0.092, -0.002, 0.056, 0.063, 0.9],
      [0.14, s * 0.096, -0.01, 0.048, 0.056, 1], [0.055, s * 0.097, -0.004, 0.05, 0.062, 1]), S(8, 6), PIERNA, s));
    g.push(tubo(F([-0.078, s * 0.098, 0.036, 0.03, 0.034, 1], [-0.03, s * 0.099, 0.044, 0.038, 0.046, 1], [0.06, s * 0.102, 0.038, 0.045, 0.045, 1], x(0.13, s * 0.106, 0.026, 0.044, 0.032, 1), [0.182, s * 0.107, 0.018, 0.026, 0.018, 1]), S(6, 5), PIE, s, { eje: 'z', tapaA: true, tapaB: true }));
    // brazo: nace dentro del tronco (peso −1: no gira con el hombro) y dobla en un hombro redondo
    g.push(tubo(F([1.452, s * 0.095, -0.008, 0.012, 0.05, -1, 1.25], x(1.44, s * 0.132, -0.007, 0.03, 0.058, -0.75, 1.0), [1.412, s * 0.163, -0.006, 0.047, 0.06, -0.35, 0.65], [1.355, s * 0.184, -0.005, 0.05, 0.058, 0, 0.18], [1.2, s * 0.19, -0.006, 0.045, 0.052, 0.08], x(1.145, s * 0.192, -0.006, 0.042, 0.048, 0.5), [1.09, s * 0.193, -0.004, 0.041, 0.046, 0.92],
      [0.885, s * 0.196, 0.006, 0.031, 0.034, 1], [0.86, s * 0.195, 0.008, 0.02, 0.027, 1], x(0.81, s * 0.193, 0.014, 0.018, 0.04, 1), [0.765, s * 0.19, 0.018, 0.017, 0.041, 1], [0.7, s * 0.182, 0.022, 0.012, 0.028, 1]), S(7, 5), BRAZO, s, { tapaB: true }));
    if (fina) g.push(tubo([[0.84, s * 0.188, 0.032, 0.013, 0.014, 1], [0.8, s * 0.18, 0.06, 0.011, 0.012, 1], [0.762, s * 0.176, 0.07, 0.006, 0.007, 1]], 4, BRAZO, s, { tapaB: true }));
  }
  return mergeGeometries(g);
}
// 60 triángulos, para cuando ocupa menos de ~30 píxeles
export function figuraLejos() {
  const op = { desfase: 0.5 }, g = [
    tubo([[0.88, 0, 0, 0.19, 0.13], [1.12, 0, 0.004, 0.185, 0.13], [1.46, 0, 0, 0.18, 0.1]], 4, TORSO, 0, op),
    tubo([[1.5, 0, 0.008, 0.075, 0.09], [1.66, 0, 0, 0.115, 0.135], [1.755, 0, 0, 0.012, 0.012]], 4, BUSTO, 0, op).setIndex([0, 4, 5, 0, 5, 6, 0, 6, 7, 0, 7, 4, 4, 8, 5, 5, 8, 6, 6, 8, 7, 7, 8, 4]),
  ];
  for (const s of [1, -1]) {
    g.push(tubo([[0.95, s * 0.088, 0, 0.1, 0.105, 0], [0.5, s * 0.092, 0, 0.066, 0.072, 0.5], [0.0, s * 0.098, 0.02, 0.05, 0.08, 1]], 3, PIERNA, s, op));
    g.push(tubo([[1.45, s * 0.19, 0, 0.05, 0.06, 0], [0.78, s * 0.206, 0.01, 0.034, 0.042, 1]], 3, BRAZO, s, op));
  }
  return mergeGeometries(g);
}

// ---------- shader ----------
export const GLSL_POSE = /* glsl */`
uniform highp sampler2D tPersonas; uniform float uTiempo;
vec4 dato(int k, float id) { return texelFetch(tPersonas, ivec2(k, int(id + 0.5)), 0); }
void giraX(inout vec3 v, float a) { float c = cos(a), s = sin(a); v.yz = vec2(v.y * c + v.z * s, v.z * c - v.y * s); }
void giraZ(inout vec3 v, float a) { float c = cos(a), s = sin(a); v.xy = vec2(v.x * c - v.y * s, v.y * c + v.x * s); }
void giraY(inout vec3 v, float a) { float c = cos(a), s = sin(a); v.xz = vec2(v.x * c - v.z * s, v.z * c + v.x * s); }
const float MUSLO = 0.43, CANILLA = 0.42, CADERA = 0.93, RODILLA = 0.5;
// Ángulos (cadera, rodilla) de una pierna según el modo: 0 quieto, 1 andar/correr, 2 pedalear
vec2 pierna(vec2 fijo, float modo, float fase, vec2 zancada) {
  if (modo < 0.5) return fijo;
  if (modo < 1.5) {
    float a = zancada.x, v = max(0.0, cos(fase + 0.45));
    return vec2(a * sin(fase) + a * 0.12, 0.08 + a * 0.3 * (0.5 - 0.5 * sin(fase)) + (0.22 + a * 1.4) * pow(v, 1.6));
  }
  vec2 pedal = vec2(0.2 + 0.17 * sin(fase), 0.37 + 0.17 * cos(fase) - 0.98);         // (z, y) desde la cadera
  float d = min(length(pedal), 0.845);
  return vec2(atan(pedal.x, -pedal.y) + acos((MUSLO * MUSLO + d * d - CANILLA * CANILLA) / (2.0 * MUSLO * d)),
    3.14159 - acos((MUSLO * MUSLO + CANILLA * CANILLA - d * d) / (2.0 * MUSLO * CANILLA)));
}
void posar(inout vec3 p, inout vec3 n, vec3 hueso, float id) {
  float tipo = hueso.x, w = hueso.y, lado = hueso.z;
  vec4 d0 = dato(0, id), d1 = dato(1, id), d2 = dato(2, id), d3 = dato(3, id), d4 = dato(4, id), d5 = dato(5, id), d13 = dato(13, id);
  float modo = d4.z, fase = uTiempo * d5.y + d4.w, ancho = dato(11, id).w, vivo = modo < 0.5 ? 1.0 : 0.0;
  vec2 pI = pierna(d0.xz, modo, fase, d5.xy), pD = pierna(d0.yw, modo, fase + 3.14159, d5.xy);
  float baja = d1.w > -5.0 ? d1.w : MUSLO + CANILLA - max(MUSLO * cos(pI.x) + CANILLA * cos(pI.x - pI.y), MUSLO * cos(pD.x) + CANILLA * cos(pD.x - pD.y));
  float inclina = d1.z + vivo * 0.012 * sin(uTiempo * 0.8 + d4.w * 3.0);
  vec3 o; float yRef = 0.0;                                                // altura con la que sigue al tronco
  if (tipo == ${PIERNA}.0 || tipo == ${PIE}.0) {
    vec2 a = lado > 0.0 ? pI : pD; float ab = lado > 0.0 ? d1.x : d1.y, tw = (lado > 0.0 ? dato(12, id).x : dato(12, id).y) * -lado;
    float bajoTela = d5.z > 0.01 ? 1.0 - 0.1 * smoothstep(0.98 - d5.z, 1.03 - d5.z, p.y) : 1.0;              // la ropa larga nunca deja asomar lo de dentro
    p.xz *= mix(1.0, ancho, 0.7) * vec2(1.0, bajoTela);
    if (tipo == ${PIE}.0) { float t = modo > 0.5 ? -0.6 * clamp(a.x - a.y, -1.2, 0.7) : 0.0; o = vec3(lado * 0.096, 0.08, 0.0); p -= o; giraX(p, t); giraX(n, t); p += o; }
    o = vec3(lado * 0.09, RODILLA, 0.0); p -= o; giraX(p, -a.y * w); giraX(n, -a.y * w); p += o;
    o = vec3(lado * 0.088, CADERA, 0.0); p -= o;
    float wc = smoothstep(0.02, 0.2, -p.y + (w > 0.05 ? 1.0 : 0.0)) * 0.65 + 0.35;   // el muslo se dobla sin cortar la cadera
    giraY(p, tw); giraY(n, tw); giraX(p, a.x * wc); giraX(n, a.x * wc); giraZ(p, lado * ab); giraZ(n, lado * ab); p += o;
  } else if (tipo == ${BRAZO}.0) {
    bool iz = lado > 0.0; vec4 a = iz ? vec4(d2.x, d2.z, d3.x, d3.z) : vec4(d2.y, d2.w, d3.y, d3.w);     // hombro, codo, separación, giro
    if (modo > 0.5 && modo < 1.5) { float ac = dato(12, id).w, bal = ac > 2.5 || (ac > 0.5 && iz) ? 0.1 : 0.85; a.x += -bal * d5.x * sin(fase + (iz ? 0.0 : 3.14159)); a.y += 0.3 * bal * d5.x * (1.0 - sin(fase + (iz ? 0.0 : 3.14159))); }
    o = vec3(lado * 0.19, 1.145, 0.0); p -= o; float cw = max(w, 0.0); giraX(p, a.y * cw); giraX(n, a.y * cw); giraY(p, lado * a.w * cw); giraY(n, lado * a.w * cw); p += o;
    float suelto = 1.0 + min(w, 0.0); yRef = 1.4;                                              // el arranque del hombro queda cosido al tronco
    o = vec3(lado * 0.168, 1.4, 0.0); p -= o; giraX(p, a.x * suelto); giraX(n, a.x * suelto); giraZ(p, lado * a.z * suelto); giraZ(n, lado * a.z * suelto); p += o;
    p.x += lado * 0.168 * (ancho * (1.0 - 0.07 * d13.w) - 1.0);
  } else if (tipo == ${FALDA}.0) {
    float largo = d5.z;                                                     // largo de falda o abrigo en metros; 0 = no lleva
    if (largo < 0.01) p = vec3(0.0, 1.05, 0.0);
    else {
      float y = 1.04 - largo * w, vuelo = step(0.3, largo) * 0.1, paso = modo > 0.5 ? abs(sin(fase)) * d5.x : 0.0, cad = smoothstep(0.0, 0.14, largo * w);
      float an = mix(1.0, ancho, 0.85), gordo = step(0.5, d13.z) * 0.012;
      p = vec3(p.x * (mix(0.148, 0.182, cad) + gordo + vuelo * largo * w) * an, y, p.z * (mix(0.108, 0.128, cad) + gordo + (vuelo + paso * 0.5) * largo * w) * an - 0.004);
      n = normalize(vec3(n.x, 0.12, n.z)); yRef = y;
    }
  } else {
    yRef = p.y;
    if (tipo == ${TORSO}.0) {
      p.xz *= mix(1.0, ancho, smoothstep(1.5, 1.4, p.y));
      float cin = exp(-pow((p.y - 1.1) * 9.0, 2.0)), bus = exp(-pow((p.y - 1.29) * 11.0, 2.0));       // talle y pecho
      p.x *= 1.0 + d13.w * (0.05 * smoothstep(1.02, 0.92, p.y) - 0.08 * cin - 0.07 * smoothstep(1.25, 1.4, p.y)); p.z += d13.w * 0.02 * bus * step(0.02, p.z);
    }
    if (tipo == ${TORSO}.0 && d5.z > 0.01) p.xz *= 1.0 - 0.09 * smoothstep(1.03, 0.98, p.y);
    if (tipo == ${CUELLO}.0) { if (d13.z < 0.5) p = vec3(0.0, 1.46, 0.0); else if (d13.z > 1.5) p.xz *= 1.06; }
    if (tipo == ${MONO}.0 && abs(dato(8, id).w - 3.0) > 0.5) p = vec3(0.0, 1.66, 0.0);
    if (tipo == ${PELO}.0 && dato(8, id).w < 0.5) p = vec3(0.0, 1.66, 0.0);
    if (tipo == ${MOCHILA}.0 && dato(10, id).w < 0.5) p = vec3(0.0, 1.2, 0.0);
    if (tipo == ${CABEZA}.0 || tipo == ${MELENA}.0 || tipo == ${PELO}.0 || tipo >= ${BUSTO}.0) {
      if (tipo == ${MELENA}.0 && abs(dato(8, id).w - 2.0) > 0.5) p = vec3(0.0, 1.62, 0.0);
      float g = smoothstep(1.47, 1.57, p.y + (tipo == ${MELENA}.0 ? 0.1 : 0.0)), yaw = -(d4.x + vivo * 0.12 * sin(uTiempo * 0.35 + d4.w * 5.0));
      o = vec3(0.0, 1.52, -0.005); p -= o; p *= mix(1.0, dato(9, id).w, g);
      giraX(p, -d4.y * g); giraX(n, -d4.y * g); giraY(p, yaw * g); giraY(n, yaw * g); p += o;
    }
  }
  if (tipo != ${PIERNA}.0 && tipo != ${PIE}.0) {                                   // inclinación del tronco
    float g = -inclina * (tipo == ${FALDA}.0 ? 0.0 : smoothstep(0.92, 1.08, tipo == ${BRAZO}.0 ? 2.0 : p.y));
    o = vec3(0.0, 1.0, 0.0); p -= o; giraX(p, g); giraX(n, g); p += o;
    float tor = (d13.y + (modo > 0.5 && modo < 1.5 ? -0.32 * d5.x * sin(fase) : 0.0)) * smoothstep(0.98, 1.36, yRef); giraY(p, tor); giraY(n, tor);
  }
  // Peso sobre una pierna: la cadera se desplaza y el tronco lo compensa
  if (abs(d13.x) > 0.001) p.x += d13.x * (min(yRef > 0.0 ? yRef : p.y, 0.95) / 0.95 - 0.95 * smoothstep(1.0, 1.5, yRef));
  p.y -= baja;
}`;

const GLSL_COLOR = /* glsl */`
uniform highp sampler2D tPersonas;
flat varying vec2 vQuien; varying vec3 vReposo;
vec4 dato(int k) { return texelFetch(tPersonas, ivec2(k, int(vQuien.x + 0.5)), 0); }
vec3 colorFigura() {
  float t = vQuien.y, y = vReposo.y, x = abs(vReposo.x), z = vReposo.z;
  vec4 arriba = dato(6), abajo = dato(7), piel = dato(8), pelo = dato(9), d5 = dato(5); vec3 zapato = dato(10).rgb; float q0 = vQuien.x;
  vec3 c = arriba.rgb; float falda = 1.04 - d5.z, bajo = fract(vQuien.x * 0.38) < 0.35 ? 1.0 : 0.875;     // por dentro o por fuera
  if (t == ${CABEZA}.0) c = piel.rgb * mix(0.78, 1.0, smoothstep(1.5, 1.56, y));                       // rostro liso, de figura de maqueta
  else if (t == ${PELO}.0 || t == ${MONO}.0) c = pelo.rgb * (1.0 + 0.16 * sin(atan(vReposo.x, z + 0.02) * 23.0 + y * 40.0 + q0) * (1.0 - smoothstep(0.004, 0.02, fwidth(y))));
  else if (t == ${CUELLO}.0) c = dato(13).z > 1.5 ? dato(11).rgb * 0.7 : arriba.rgb * 0.82;
  else if (t == ${TORSO}.0) {
    if (y < (d5.w > 0.5 ? 1.04 : bajo)) c = abajo.rgb;
    else if (z > 0.0 && y > 1.445 + x * 0.55) c = piel.rgb;
    else if (arriba.w > 1.5 && z > 0.03 && x < 0.018 + 0.075 * smoothstep(1.05, 1.45, y)) c = dato(11).rgb;      // chaqueta abierta
  } else if (t == ${PIERNA}.0) {
    c = abajo.rgb;
    if (abajo.w > 1.5 || (abajo.w > 0.5 && y < 0.56)) c = piel.rgb;
    if (y > bajo) c = arriba.rgb;
    if (d5.z > 0.01 && y > falda) c = d5.w > 0.5 ? abajo.rgb : arriba.rgb;
    if (y < 0.055) c = zapato;
    c *= mix(1.0, 0.72, smoothstep(0.7, 0.92, y) * smoothstep(0.08, 0.0, x));                 // sombra entre los muslos
  } else if (t == ${PIE}.0) c = zapato * (y < 0.014 ? 1.5 : 1.0);
  else if (t == ${BRAZO}.0) { if (y < (arriba.w < 0.5 ? 1.2 : 0.885)) c = piel.rgb; }
  else if (t == ${FALDA}.0) { c = d5.w > 0.5 ? abajo.rgb : arriba.rgb; if (d5.w < 0.5 && arriba.w > 0.5 && z > 0.0) c *= 1.0 - 0.3 * smoothstep(0.09, 0.05, x); }
  else if (t == ${MELENA}.0) c = pelo.rgb;
  else if (t == ${MOCHILA}.0) c = dato(11).rgb * 0.16;
  else {
    float cara = smoothstep(-0.015, 0.06, z);
    c = piel.rgb * (y < 1.55 ? 0.8 : 1.0);
    if (piel.w > 0.5 && y > mix(1.575, 1.698 - x * 0.35, cara)) c = pelo.rgb;
  }
  // Arrugas de la tela: ondas suaves que se apagan de lejos
  float nit = 1.0 - smoothstep(0.004, 0.03, fwidth(y)), q = vQuien.x * 1.7;
  float o = sin(y * 46.0 + sin(vReposo.x * 31.0 + q) * 1.8 + z * 22.0 + q) + 0.6 * sin(y * 83.0 - vReposo.x * 40.0 + q * 2.0);
  return t == ${PIE}.0 || t == ${CABEZA}.0 || t >= ${BUSTO}.0 ? c : c * (1.0 + 0.05 * o * nit);
}`;

// Prepara un material estándar o de profundidad para la figura
export function vestir(mat, tex, tiempo, sombra = false) {
  mat.onBeforeCompile = s => {
    s.uniforms.tPersonas = { value: tex }; s.uniforms.uTiempo = tiempo;
    const atrib = 'attribute vec3 aHueso; attribute float aId;\n';
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + atrib + GLSL_POSE + (sombra ? '' : 'flat varying vec2 vQuien; varying vec3 vReposo;'));
    if (sombra) {
      // Quien anda no entra en el mapa de sombras (se actualiza a ratos): lleva sombra propia
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position, nP = vec3(0.0, 1.0, 0.0); posar(transformed, nP, aHueso, aId); if (dato(12, aId).z > 0.5) transformed = vec3(0.0);');
      return;
    }
    s.vertexShader = s.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, pFig = position; vQuien = vec2(aId, aHueso.x); vReposo = position; posar(pFig, objectNormal, aHueso, aId);')
      .replace('#include <begin_vertex>', 'vec3 transformed = pFig;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_COLOR)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = colorFigura();');
  };
  mat.customProgramCacheKey = () => 'persona' + sombra;
  return mat;
}
