// Vestíbulo visible tras el vidrio: tres niveles con galerías macizas, escaleras en diagonal y muro de fondo encendido.
// Se fusiona en una malla con color, luz y sombra horneados por vértice. El pabellón de la cubierta vive en pabellon.js.
import * as THREE from 'three';
import { azar, reflejable, sombra } from '../nucleo/util.js';
import { alturaBase, dentroPoligono, PABELLON, VIDRIO, SUELO } from './forma.js';

const mezcla = (a, b, t) => a + (b - a) * t;
const suave = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const C = h => new THREE.Color(h);

// Acabado de cada superficie (tercer dato de aLuz)
// PARED y PARED_L (ladrillo) reciben focos en abanico: su uv es [recorrido, distancia al techo]. TECHO lleva focos empotrados y SUELO_L, sus charcos de luz
const LISO = 0, LADRILLO = 1, TERRAZO = 2, MADERA = 3, PARED = 4, PARED_L = 5, TECHO = 6, SUELO_L = 7, CORCHO_L = 8;

// ---------------------------------------------------------------- malla con luz horneada
class Malla {
  constructor() { this.p = []; this.n = []; this.c = []; this.l = []; this.uv = []; this.tipo = LISO; this.coords = null; }
  // luz y ao pueden ser número o función (x, y, z)
  vertice(v, n, col, luz, ao) {
    this.p.push(v[0], v[1], v[2]); this.n.push(n[0], n[1], n[2]); this.c.push(col.r, col.g, col.b);
    const t = this.t || [v[0] / 5, v[2] / 5]; this.uv.push(t[0], t[1]);
    this.l.push(typeof luz === 'function' ? luz(...v) : luz, typeof ao === 'function' ? ao(...v) : ao, this.tipo);
  }
  tri(a, b, c, col, luz = 0, ao = 1) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], m = Math.hypot(...n);
    if (m < 1e-7) return;
    for (let i = 0; i < 3; i++) n[i] /= m;
    [a, b, c].forEach((v, i) => { this.t = this.coords?.[this.orden[i]]; this.vertice(v, n, col, luz, ao); });
  }
  quad(a, b, c, d, col, luz, ao) { this.orden = [0, 1, 2]; this.tri(a, b, c, col, luz, ao); this.orden = [0, 2, 3]; this.tri(a, c, d, col, luz, ao); }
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
    g.setAttribute('aLuz', new THREE.Float32BufferAttribute(this.l, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}

// Material estándar + luz cálida horneada (aLuz.x), oclusión del ambiente (aLuz.y) y acabado (aLuz.z)
function material(ctx, opciones, dia, noche, grano = 0.06, espejo = null) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...opciones });
  m.onBeforeCompile = s => {
    s.uniforms.uNoche = ctx.u.noche; s.uniforms.uDentro = ctx.u.dentro; if (espejo) Object.assign(s.uniforms, espejo);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aLuz; varying vec3 vLuz; varying vec3 vPos; varying vec2 vPared;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vLuz = aLuz; vPos = position; vPared = uv;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uNoche, uDentro; ${espejo ? 'uniform sampler2D tEspejo; uniform float uEspejo; uniform mat4 uMatEspejo;' : ''} varying vec3 vLuz; varying vec3 vPos; varying vec2 vPared;
      float azar3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float ruido(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(mix(azar3(i), azar3(i + vec3(1,0,0)), f.x), mix(azar3(i + vec3(0,1,0)), azar3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(azar3(i + vec3(0,0,1)), azar3(i + vec3(1,0,1)), f.x), mix(azar3(i + vec3(0,1,1)), azar3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      // Reparto de la luz: abanicos de foco en las paredes, focos empotrados en los techos y charcos en el suelo
      float reparto() {
        float res = 1.;
        if (vLuz.z > 3.5 && vLuz.z < 5.5) {
          const float PASO = 2.9; float s = vPared.x / PASO, d = max(vPared.y, 0.), pl = step(7., vPos.y) + step(10.83, vPos.y), sum = 0.;
          for (int i = -1; i <= 1; i++) {
            float k = floor(s) + float(i), a = azar3(vec3(k, pl, 7.)), x = (s - k - .5 - (a - .5) * .25) * PASO, w = .3 + .42 * d;
            sum += (a < .16 ? .12 : .55 + .75 * a) * exp(-x * x / (w * w)) / (.45 + .55 * d);
          }
          float tramo = ruido(vec3(vPared.x * .085, pl * 5.3, 2.));
          res = mix(.42, .72, tramo) * (1. - .3 * smoothstep(1., 4., d)) + mix(.65, 1.25, tramo) * sum * smoothstep(0., .5, d + .25);
        } else if (vLuz.z > 5.5 && vLuz.z < 6.5) {
          vec2 q = vPos.xz / 2.6, c = floor(q) + .5; float r = length(q - c) * 2.6, px = length(fwidth(vPos.xz)) * .7 + 1e-4;
          res = .85 + 7. * (1. - smoothstep(.09, .09 + px, r)) * min(1., .02 / (px * px));
        } else if (vLuz.z > 6.5 && vLuz.z < 7.5) {
          vec2 q = vPos.xz / 3.4; float sum = 0.;
          for (int i = 0; i < 4; i++) { vec2 c = floor(q - .5) + vec2(i & 1, i >> 1); float a = azar3(vec3(c, 4.)); vec2 d = q - c - .5 - (vec2(a, fract(a * 7.)) - .5) * .4; sum += (.35 + a) * exp(-dot(d, d) * 7.); }
          res = .62 + .85 * sum;
        }
        return res;
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float px = length(fwidth(vPos)), cerca = 1. - smoothstep(.02, .07, px);
        float g = (ruido(vPos * .7) - .5) + (ruido(vPos * vec3(6., 9., 6.)) - .5) * (1. - smoothstep(.05, .2, px));
        diffuseColor.rgb *= 1. + g * ${grano.toFixed(3)};
        if ((vLuz.z > .5 && vLuz.z < 1.5) || (vLuz.z > 4.5 && vLuz.z < 5.5)) {          // ladrillo fino en hiladas de 9 cm
          float h = vPos.y / .09, f = abs(fract(h) - .5);
          diffuseColor.rgb *= mix(1., (1. - .3 * smoothstep(.36, .47, f)) * (.93 + .14 * azar3(vec3(floor(h), floor(vPos.z / .42 + floor(h) * .5), 3.))), cerca);
        } else if (vLuz.z > 1.5 && vLuz.z < 2.5) {  // terrazo rosado
          float t = ruido(vPos * 38.);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.35, 1.4, 1.42), smoothstep(.68, .76, t) * .6 * cerca) * (1. - .22 * smoothstep(.3, .22, t) * cerca);
        } else if (vLuz.z > 7.5) {                                  // corcho oscuro: grano claro y poros
          float t = ruido(vPos * 55.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.21, .135, .085), smoothstep(.56, .74, t) * .75 * cerca) * (1. - .6 * smoothstep(.36, .24, ruido(vPos * 34. + 9.)) * cerca);
        } else if (vLuz.z > 2.5 && vLuz.z < 3.5) diffuseColor.rgb *= 1. + (ruido(vec3(vPos.x * 22., vPos.y * 1.2, vPos.z * 22.)) - .5) * .3 * cerca;
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float k = mix(${dia.toFixed(3)}, ${noche.toFixed(3)}, smoothstep(.08, .6, uNoche)), luz = vLuz.x * reparto() * mix(1., .16, uDentro * (1. - smoothstep(.05, .4, uNoche)));
        vec3 calida = mix(vec3(1., .52, .15), vec3(1., .73, .35), clamp(luz * .85, 0., 1.)); calida = mix(vec3(1., .84, .66), calida, smoothstep(.08, .6, uNoche));
        totalEmissiveRadiance += diffuseColor.rgb * calida * luz * k; }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      float dd = uDentro * (1. - smoothstep(.05, .4, uNoche)); reflectedLight.indirectDiffuse *= mix(vLuz.y, 1., .4 * dd) * (1. - .42 * smoothstep(.08, .6, uNoche)) * mix(mix(vec3(1.14, .97, .8), vec3(1.), smoothstep(.3, 1., vLuz.y)), vec3(.97, 1., 1.07), dd); reflectedLight.indirectSpecular *= vLuz.y;
      ${espejo ? `if (uEspejo > .5) {
        vec4 h = uMatEspejo * vec4(vPos, 1.); vec2 e = h.xy / h.w + (vec2(ruido(vPos * 9.), ruido(vPos * 9. + 5.)) - .5) * .0025; float c1 = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
        vec3 r = textureLod(tEspejo, e, 1.6).rgb * .6 + textureLod(tEspejo, e, 3.6).rgb * .4;
        reflectedLight.indirectSpecular = min(r, vec3(4.)) * (.04 + .44 * pow(c1, 4.)) * (.88 + .24 * ruido(vPos * 1.7)); }` : ''}`);
  };
  m.customProgramCacheKey = () => `interior_${dia}_${noche}_${grano}_${!!espejo}`;
  return m;
}

// ---------------------------------------------------------------- vestíbulo
// Cotas y puntos triangulados con las imágenes del muelle sur y del alzado oeste
const DIA = 0.4, NOCHE = 1.35;                                // emisión de día y plena; la plena llega ya al atardecer
const PISO1 = 7.2, PISO2 = 11.3;                              // suelo de las galerías
const PETO = 1.15, CANTO = 0.85;                              // el antepecho macizo sube y baja desde el suelo: 2 m en total
const FONDO = 23, Z_INI = -54, Z_FIN = 36;                                 // muro de fondo, paralelo al vidrio, hasta esta z
const vidrioEn = z => { let i = 1; while (i < VIDRIO.length - 1 && z > VIDRIO[i][1]) i++; const [a, b] = VIDRIO[i - 1], [c, d] = VIDRIO[i]; return mezcla(a, c, Math.min(1, Math.max(0, (z - b) / (d - b)))); };
// Punto a distancia d por dentro del vidrio, medida en perpendicular
const tras = (z, d) => { const a = Math.max(VIDRIO[0][1], z - 5), b = Math.min(VIDRIO.at(-1)[1], z + 5), dx = vidrioEn(b) - vidrioEn(a), l = Math.hypot(dx, b - a); return [vidrioEn(z) + (b - a) / l * d, z - dx / l * d]; };
const techo = (x, z) => (alturaBase(x, z) ?? 6) - 1.1;    // el muro entra en la losa: nunca queda una rendija

// Muro de fondo en planta, de norte a sur
const MURO = []; for (let z = Z_INI; z < 30; z += 3) MURO.push(tras(z, FONDO));
for (let z = 31; z <= Z_FIN; z += 2.5) MURO.push(tras(z, FONDO));
MURO.push([9.6, 33], [-0.4, 44.8], [2.9, 57.2]);
// En la planta alta el muro se adelanta: así llega hasta el techo sin dejar ver la cerámica desde el muelle
const MURO_ALTO = []; for (let z = Z_INI; z <= -12; z += 3) MURO_ALTO.push(tras(z, z < -16 ? FONDO : 9.8));
MURO_ALTO.push([-25.5, -1.6], [-11.5, 0], [-5.6, 14.5], [-3.4, 26.9], tras(30.5, FONDO), ...MURO.slice(-6));
// Frentes de las galerías [x, z, hueco de escalera hasta el siguiente punto], de muro a muro
const FRENTE1 = [tras(-53.6, 18), tras(-41, 17), tras(-26.5, 15.4), [...tras(-23.4, 12.2), 0], tras(-15.5, 4.2), tras(-9, 3.6), tras(-1, 3.7), [-26.9, 9.6], [-20.8, 9.4, 1], [-18.2, 8], [-12.4, 18.6], [-2.1, 44.4], [1.3, 56], [2.7, 56.3]];
FRENTE1[2][2] = 1;
const FRENTE2 = [tras(-27, FONDO), tras(-21.5, 14.5), tras(-13, 6.6), tras(-7, 4.2), [-27.2, 8.2], [-17.6, 5.4, 1], [-14.8, 4.3], [-9.8, 17], [-7.4, 27], tras(33, FONDO)];
const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
// Escaleras: borde que da al vidrio (arranque arriba), dirección de bajada, lado de la huella, cotas, contrahuellas y huella
const ESCALERAS = [
  { a: [-20.8, 9.4], dir: unit([-20.8, 9.4], [-14.8, 20.3]), lado: 1, y1: PISO1, y0: SUELO + 0.06, n: 32, huella: 0.325, ancho: 2.7 },
  { a: [-17.6, 5.4], dir: unit([-17.6, 5.4], [-12.3, 19]), lado: 1, y1: PISO2, y0: PISO1, n: 25, huella: 0.42, ancho: 2.7 },
  { a: tras(-23.6, 12.3), dir: unit(tras(-23.6, 12.3), tras(-36, 10.2)), lado: -1, y1: PISO1, y0: SUELO + 0.06, n: 32, huella: 0.3, ancho: 2.9 },
];
const DESCANSO = 2.1;
// Plano de una escalera: punto(s, w) en planta y cota de la línea de huellas a la distancia s
function trazado(e) {
  const m = Math.ceil((e.n - 1) / 2), s1 = m * e.huella, s2 = s1 + DESCANSO, largo = s2 + (e.n - 2 - m) * e.huella, dy = (e.y1 - e.y0) / e.n, yd = e.y1 - dy * (m + 1);
  const lat = [e.dir[1] * e.lado, -e.dir[0] * e.lado];
  return { m, s1, s2, largo, dy, punto: (s, w) => [e.a[0] + e.dir[0] * s + lat[0] * w, e.a[1] + e.dir[1] * s + lat[1] * w],
    y: s => s < s1 ? mezcla(e.y1, yd, s / s1) : s < s2 ? yd : mezcla(yd, e.y0 + dy, (s - s1 - DESCANSO) / (largo - s2)) };
}
// Longitud acumulada de una polilínea y punto a cada fracción
function camino(p) {
  const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return { largo: s.at(-1), en(a) { let i = 1; while (i < p.length - 1 && a > s[i]) i++; const t = Math.min(1, Math.max(0, (a - s[i - 1]) / (s[i] - s[i - 1]))), d = unit(p[i - 1], p[i]); return { x: mezcla(p[i - 1][0], p[i][0], t), z: mezcla(p[i - 1][1], p[i][1], t), giro: Math.atan2(d[1], d[0]), nx: -d[1], nz: d[0] }; } };
}

function vestibulo(ctx, alta) {
  const m = new Malla(), CREMA = C(0xe6d8c4), TONO = C(0xe2cca6), GRIS = C(0xcfc6b8), ROSA = C(0xcf9d88), PELDANO = C(0xcbbfae), CORCHO = C(0x4a3323), ROBLE = C(0x6f5a43), LATON = C(0xa8823c);
  const laton = new Malla(), asientos = [], con = (tipo, f) => { m.tipo = tipo; f(); m.tipo = LISO; };
  const prof = (x, z) => x - vidrioEn(z);
  const ao = (x, y, z) => mezcla(0.72, 0.3, suave(0, 26, prof(x, z)));      // la claridad del día se apaga hacia el fondo

  // Muro de fondo por plantas: baño de luz que nace bajo cada forjado y cae hacia el suelo
  const muro = camino(MURO), alto = camino(MURO_ALTO), CAIDA = [0, 0.18, 0.45, 0.9, 1.6, 2.6, 4];
  const bano = (d, base) => base + 0.5 * Math.exp(-d / 1.3) + 1.2 * Math.exp(-d / 0.32);
  const pared = (via, plantas, lisa) => {
    const nu = Math.ceil(via.largo / (alta ? 1.6 : 3));
    for (const [y0, y1] of plantas) {
      const filas = CAIDA.map((c, i) => i === CAIDA.length - 1 ? 1 : c), alzado = p => (y1 ?? techo(p.x, p.z)) - y0;
      const y = (p, k) => k === filas.length - 1 ? y0 : Math.max(y0, y0 + alzado(p) - CAIDA[k] * Math.min(1, alzado(p) / 4.4));
      con(lisa || y0 > SUELO ? PARED : PARED_L, () => {
        for (let i = 0; i < nu; i++) for (let k = 0; k < filas.length - 1; k++) {
          const a = via.en(via.largo * i / nu), b = via.en(via.largo * (i + 1) / nu), q = [[a, k], [b, k], [b, k + 1], [a, k + 1]].map(([p, j]) => [p.x, y(p, j), p.z]);
          m.coords = [[a, k, i], [b, k, i + 1], [b, k + 1, i + 1], [a, k + 1, i]].map(([p, j, n]) => [via.largo * n / nu, (y1 ?? techo(p.x, p.z)) - y(p, j)]);
          m.quad(...q, lisa || y0 > SUELO ? TONO : GRIS, (x, yy, z) => lisa ? mezcla(0.4, 1, suave(-57, -37, z)) * (0.12 + 0.6 * suave(5, 0, techo(x, z) - 1 - yy)) : bano((y1 ?? techo(x, z)) - yy, y1 ? 0.2 : 0.46), ao);
        }
        m.coords = null;
      });
    }
  };
  pared(muro, [[SUELO, PISO1 - 0.45], [PISO1, PISO2 - 0.45]]); pared(alto, [[PISO2 - 0.5, null]]);
  // Al norte, un muro liso cierra la sala (el tramo sur lo cierra edificio.js)
  pared(camino([tras(VIDRIO[0][1], 0.3), tras(-55.4, 0.9), tras(Z_INI, 1.6), tras(Z_INI, FONDO)]), [[SUELO, null]], true);

  // Línea de luz continua en la garganta de cada forjado
  const linea = (y, a0, a1) => {
    const N = Math.ceil(muro.largo / (alta ? 1.6 : 3)), e = 0.07, P = i => { const p = muro.en(muro.largo * i / N); return [p.x + p.nx * e, p.z + p.nz * e]; };   // mismos cortes que el muro
    for (let i = Math.ceil(a0 / muro.largo * N); i < Math.floor(a1 / muro.largo * N); i++) { const [a, b] = P(i), [c, d] = P(i + 1); m.quad([a, y, b], [c, y, d], [c, y + 0.13, d], [a, y + 0.13, b], C(0xffe9c4), 3, 0.5); }
  };
  linea(PISO1 - 0.62, 1, muro.largo - 1); linea(PISO2 - 0.62, 1, muro.largo - 30);

  // Galerías: antepecho macizo facetado de 2 m, abierto hacia arriba, con la cara inferior inclinada
  const galeria = (F, y) => {
    const v = F.map(p => [p[0], p[1]]), nor = v.slice(0, -1).map((p, i) => { const d = unit(p, v[i + 1]); return [-d[1], d[0]]; });
    const en = d => v.map((p, i) => { const a = nor[Math.max(0, i - 1)], b = nor[Math.min(nor.length - 1, i)], k = d / Math.max(0.5, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]; });
    const perfil = [[-0.26, 0], [-0.2, PETO], [0.16, PETO], [0.2, PETO - 0.05], [0, -CANTO], [-1.5, -0.5]], lineas = perfil.map(([d]) => en(d));
    for (let i = 0; i < v.length - 1; i++) for (let k = F[i][2] ? 3 : 0; k < 5; k++) {
      const h = j => F[i][2] ? Math.min(0, perfil[j][1]) : perfil[j][1], a = lineas[k], b = lineas[k + 1];
      const P = (L, w, j) => [mezcla(L[i][0], L[i + 1][0], w), y + h(j), mezcla(L[i][1], L[i + 1][1], w)];
      m.parche((u, w) => { const p = P(a, u, k), q = P(b, u, k + 1); return p.map((c, s) => mezcla(c, q[s], w)); }, 6, 1, CREMA, k === 0 ? 0.55 : k === 4 ? 0.42 : k === 3 ? (x, yy) => 0.16 - 0.05 * (yy - y) : 0.24, ao);
    }
    // Suelo y techo de la galería, hasta el muro de fondo
    const fondo = [], c0 = cercano(F[0]), c1 = cercano(F.at(-1)); for (let i = 0; i <= 24; i++) { const p = muro.en(mezcla(c1, c0, i / 24)); fondo.push([p.x, p.z]); }
    const T = Malla.detalle; Malla.detalle = 1;
    m.poligono([...v, ...fondo], y, C(0xcdb79c), 0.5, 0.35);
    con(TECHO, () => m.poligono([...lineas[5], ...fondo], y - 0.5, CREMA, (x, yy, z) => 0.4 + 0.6 * Math.exp(-distMuro(x, z) / 3), 0.35));
    Malla.detalle = T;
  };
  const distMuro = (x, z) => { let d = 1e9; for (let i = 1; i < MURO.length; i++) { const [a, b] = [MURO[i - 1], MURO[i]], ex = b[0] - a[0], ez = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))); d = Math.min(d, Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t)); } return d; };
  const cercano = ([x, z]) => { let k = 0, d = 1e9; for (let a = 0; a <= muro.largo; a += 0.25) { const p = muro.en(a), e = Math.hypot(p.x - x, p.z - z); if (e < d) d = e, k = a; } return k; };
  galeria(FRENTE1, PISO1); galeria(FRENTE2, PISO2);

  // Escaleras de dos tramos con descanso y zancas macizas que continúan el antepecho
  for (const e of ESCALERAS) {
    const { m: k0, s1, s2, largo, dy, punto, y } = trazado(e), en3 = (s, w, h) => { const [x, z] = punto(s, w); return [x, h, z]; };
    let s = 0, h = e.y1;
    for (let i = 0; i < e.n; i++) {
      const fin = i === e.n - 1 ? s : s + (i === k0 ? DESCANSO : e.huella);   // tras cada contrahuella, una huella
      m.quad(en3(s, 0, h), en3(s, e.ancho, h), en3(s, e.ancho, h - dy), en3(s, 0, h - dy), PELDANO, 0.3, 0.45);
      h -= dy;
      if (fin > s) m.quad(en3(s, 0, h), en3(s, e.ancho, h), en3(fin, e.ancho, h), en3(fin, 0, h), PELDANO, 0.5, 0.6);
      s = fin;
    }
    const cortes = [-0.12, s1, s2, largo + 0.35], arriba = q => y(Math.min(largo, Math.max(0, q))) + PETO, abajo = q => Math.max(e.y0 - 0.05, y(Math.min(largo, Math.max(0, q))) - CANTO);
    for (const [w0, sg] of [[0, -1], [e.ancho, 1]]) for (let j = 0; j < 3; j++) {
      const w1 = w0 + sg * 0.34, wb = w0 + sg * 0.2, S = u => mezcla(cortes[j], cortes[j + 1], u);
      const cara = (wa, ha, wc, hc, col, l) => m.parche((u, v) => { const q = S(u), a = en3(q, wa, ha(q)), b = en3(q, wc, hc(q)); return a.map((c, i) => mezcla(c, b[i], v)); }, 6, 2, col, l, ao);
      con(TERRAZO, () => cara(w0, q => abajo(q), w0, arriba, ROSA, 0.24));
      cara(w0, arriba, w1, arriba, CREMA, 0.5);
      cara(w1, arriba, wb, abajo, CREMA, sg < 0 ? 0.24 : 0.3);
      if (j === 2) m.quad(en3(cortes[3], w0, e.y0 - 0.05), en3(cortes[3], wb, e.y0 - 0.05), en3(cortes[3], w1, arriba(largo)), en3(cortes[3], w0, arriba(largo)), CREMA, 0.4, 0.6);
      const r0 = Math.max(0, cortes[j]), r1 = Math.min(largo, cortes[j + 1]);
      laton.barra(en3(r0, w0 - sg * 0.08, y(r0) + 0.9), en3(r1, w0 - sg * 0.08, y(r1 - 1e-6) + 0.9), 0.03, LATON, 0.6, 0.8);
    }
    for (let j = 0; j < 3; j++) m.parche((u, v) => { const q = mezcla(cortes[j], cortes[j + 1], u); return en3(q, mezcla(-0.2, e.ancho + 0.2, v), abajo(q)); }, 6, 2, CREMA, 0.36, 0.4);
  }

  // Puertas de roble, ventanas altas y pasos encendidos en el muro de fondo
  const r = azar(21), hueco = (a, y, w, h, encendido, via = muro) => {
    const p = via.en(a), P = (s, t, d) => [p.x + Math.cos(p.giro) * s + p.nx * d, t, p.z + Math.sin(p.giro) * s + p.nz * d];
    const placa = (s0, s1, t0, t1, d, col, l) => m.quad(P(s0, t0, d), P(s1, t0, d), P(s1, t1, d), P(s0, t1, d), col, l, 0.4);
    // Bloque en relieve sobre el muro: frente y cantos
    const bloque = (s0, s1, t0, t1, d0, d1, col, l) => { placa(s0, s1, t0, t1, d1, col, l * 1.5); for (const [A, B] of [[[s0, t0], [s0, t1]], [[s1, t1], [s1, t0]], [[s0, t1], [s1, t1]]]) m.quad(P(A[0], A[1], d0), P(A[0], A[1], d1), P(B[0], B[1], d1), P(B[0], B[1], d0), col, l * 0.7, 0.4); };
    // Puerta doble de roble: cerco profundo, hojas de listones, zócalo y tiradores de latón, y mirilla vertical
    const puerta = (c, an, al, d) => {
      const K = C(0x8a6242), y0 = y + 0.02, e = 0.1;
      bloque(c - an / 2 - e, c - an / 2, y0, y0 + al + e, d - 0.1, d + 0.13, K, 0.4); bloque(c + an / 2, c + an / 2 + e, y0, y0 + al + e, d - 0.1, d + 0.13, K, 0.4); bloque(c - an / 2, c + an / 2, y0 + al, y0 + al + e, d - 0.1, d + 0.13, K, 0.4);
      placa(c - an / 2, c + an / 2, y0, y0 + al, d, C(0x17110c), 0.05);
      for (const l of [-1, 1]) {
        const s0 = l < 0 ? c - an / 2 + 0.012 : c + 0.006, s1 = l < 0 ? c - 0.006 : c + an / 2 - 0.012, n = 6, q = (s1 - s0) / n;
        for (let i = 0; i < n; i++) if ((l < 0 ? n - 1 - i : i) !== 1) con(MADERA, () => bloque(s0 + q * i + 0.004, s0 + q * (i + 1) - 0.004, y0 + 0.16, y0 + al - 0.012, d, d + 0.045, ROBLE, 0.55));
        else { con(MADERA, () => { bloque(s0 + q * i + 0.004, s0 + q * (i + 1) - 0.004, y0 + 0.16, y0 + 0.95, d, d + 0.045, ROBLE, 0.55); bloque(s0 + q * i + 0.004, s0 + q * (i + 1) - 0.004, y0 + 1.95, y0 + al - 0.012, d, d + 0.045, ROBLE, 0.55); }); placa(s0 + q * i + 0.02, s0 + q * (i + 1) - 0.02, y0 + 0.95, y0 + 1.95, d + 0.02, C(0xffe2b8), 1.1); }
        bloque(s0 + 0.004, s1 - 0.004, y0 + 0.01, y0 + 0.155, d, d + 0.05, C(0x9a7a48), 0.5);
        const h = c + l * 0.075; laton.barra(P(h, y0 + 0.7, d + 0.12), P(h, y0 + 1.6, d + 0.12), 0.016, LATON, 0.6, 0.9); for (const t of [0.8, 1.5]) laton.barra(P(h, y0 + t, d + 0.04), P(h, y0 + t, d + 0.12), 0.01, LATON, 0.5, 0.8);
      }
    };
    if (encendido) { placa(-w / 2, w / 2, y + 0.02, y + h, 0.14, C(0xffe6c0), (a, t) => 0.6 + 1.1 * ((t - y) / h) ** 1.5); if (h > 4) puerta(0, 1.6, 2.3, 0.2); }
    else puerta(0, w, h, 0.12);
  };
  for (const [y, a0, a1, cada] of [[SUELO + 0.06, 12, muro.largo - 68, 10], [PISO1, 20, muro.largo - 68, 12], [PISO2, 26, alto.largo - 40, 13]])
    for (let a = a0; a < a1; a += cada * (0.75 + r() * 0.5)) hueco(a, y, 1.5 + r() * 0.7, 2.35, false, y === PISO2 ? alto : muro);
  for (const da of [55, 47]) hueco(muro.largo - da, SUELO + 0.06, 1.7, 2.35, false);
  // Pasos encendidos y ventanas cuadradas que se ven desde el muelle sur
  for (const [y, da, w] of [[SUELO + 0.06, 63.6, 2.4], [SUELO + 0.06, 60.4, 2.4], [PISO1, 63.6, 2.4], [PISO1, 60.4, 2.4]]) hueco(muro.largo - da, y, w, y > 5 ? 3.2 : 4.3, true);
  for (const da of [9.8, 5.4]) hueco(muro.largo - da, PISO1 + 0.9, 1.4, 1.2, true);

  // Bancos curvos de corcho junto al vidrio
  for (const [z0, d] of [[-37.6, 3], [-29, 2.6], [-12, 2.4], [-3, 6.5], [7, 2.6], [24, 3], [31, 5.5], [38, 2.4]]) {
    const [x0, z1] = tras(z0, d), g0 = Math.atan2(-1, 3) + (r() - 0.5) * 0.7 + (r() < 0.5 ? Math.PI : 0), R = 2.9;
    const P = (a, q) => [x0 + Math.cos(g0) * -R + Math.cos(g0 + a) * q, z1 + Math.sin(g0) * -R + Math.sin(g0 + a) * q], N = 8, A = 0.4;
    const tramo = (a, b, h0, h1, e) => m.prisma([P(a, R - e), P(a, R + e), P(b, R + e), P(b, R - e)], SUELO + h0, SUELO + h1, CORCHO, 0.16, ao); m.tipo = CORCHO_L;
    for (let i = 0; i < N; i++) tramo(mezcla(-A, A, i / N), mezcla(-A, A, (i + 1) / N), 0.36, 0.5, 0.27);
    for (const c of [-0.33, 0.33]) tramo(c - 0.055, c + 0.055, 0.06, 0.36, 0.24);
    m.tipo = LISO; { const c0 = P(0, R), t0 = P(0.05, R), dx = t0[0] - c0[0], dz = t0[1] - c0[1], l = Math.hypot(dx, dz), v = Math.sin(z0 * 7) > 0 ? 1 : -1; asientos.push({ giro: Math.atan2(dz * v, -dx * v), en: s => [c0[0] + dx / l * s, c0[1] + dz / l * s] }); }
  }

  const g = new THREE.Group(), obra = new THREE.Mesh(m.geometria(), material(ctx, { roughness: 0.8 }, DIA, NOCHE));
  const pasamanos = new THREE.Mesh(laton.geometria(), material(ctx, { roughness: 0.32, metalness: 0.85 }, 0.1, 0.4, 0));
  sombra(obra); sombra(pasamanos); g.add(obra, pasamanos);
  // Suelo de terrazo pulido, del vidrio al muro
  const s = new Malla(), zs = u => mezcla(VIDRIO[0][1], 57, u);
  s.tipo = SUELO_L; s.parche((u, v) => { const [a, b] = tras(zs(u), 0.05), p = muro.en(muro.largo * u); return [mezcla(a, p.x, v), SUELO + 0.06, mezcla(b, p.z, v)]; }, 50, 12, C(0xffffff), (x, y, z) => 0.3 + 0.3 * suave(1, 20, prof(x, z)), ao);
  const suelo = new THREE.Mesh(s.geometria()), espejo = espejoSuelo(ctx, suelo, SUELO + 0.06);
  suelo.material = material(ctx, { roughness: 0.3, map: terrazo(ctx) }, DIA, NOCHE * 0.42, 0.05, espejo.u);
  suelo.receiveShadow = true; g.add(suelo);
  reflejable(g);
  return { grupo: g, espejo, asientos };
}

function terrazo(ctx) {
  const T = 1024, c = document.createElement('canvas'), x = c.getContext('2d'), r = azar(5); c.width = c.height = T;
  x.fillStyle = '#bb987c'; x.fillRect(0, 0, T, T);
  const tonos = ['#9a5f45', '#e6d3bc', '#7d5443', '#cf9878', '#efe2cf', '#5e463b', '#a8745a'];
  for (let i = 0; i < 12000; i++) {
    const a = r() * T, b = r() * T, q = 0.8 + r() ** 5 * 7.5, n = 5; x.fillStyle = tonos[r() * tonos.length | 0]; x.globalAlpha = 0.25 + r() * 0.45;
    for (const dx of [-T, 0, T]) for (const dz of [-T, 0, T]) { if (a + dx < -9 || a + dx > T + 9 || b + dz < -9 || b + dz > T + 9) continue; x.beginPath(); for (let k = 0; k < n; k++) x.lineTo(a + dx + Math.cos(k * 1.26 + i) * q, b + dz + Math.sin(k * 1.26 + i) * q * (0.6 + (i % 5) * 0.1)); x.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy());
  return t;
}

// ---------------------------------------------------------------- quién hay dentro (lo dibuja muelle/personas.js)
// { x, y, z, giro, tipo: 'pie' | 'asoma' | 'escalera' | 'sentada', chelo }
function publico(asientos) {
  const r = azar(77), o = [], pon = (tipo, x, y, z, giro, mas) => o.push({ tipo, x, y, z, giro, ...mas }), PISO = SUELO + 0.06;
  for (const [i, a] of asientos.entries()) {
    if (i % 5 === 3) continue;
    const n = i % 3 === 1 ? 1 : 2; for (let k = 0; k < n; k++) { const q = a.en((k - (n - 1) / 2) * 0.72); pon('sentada', q[0], PISO, q[1], a.giro + (r() - 0.5) * 0.3, { chelo: k === 0 && i % 2 === 0, vecino: n > 1 ? (k ? 1 : -1) : 0 }); }
  }
  let g = 0; for (let k = 0; k < 400 && g < 15; k++) {
    const z = mezcla(-46, 40, r()), d = 3 + r() * 13, [x, zz] = tras(z, d); if (!libreDentro(x, zz, 1.1) || Math.hypot(x - OJO[0], zz - OJO[1]) < 11 || o.some(q => Math.hypot(q.x - x, q.z - zz) < 3)) continue;
    const n = 1 + (r() * 2.7 | 0), a0 = r() * 6.28; g++;
    for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.28, e = n > 1 ? 0.52 : 0; pon('pie', x + Math.sin(a) * e, PISO, zz + Math.cos(a) * e, a + Math.PI + (r() - 0.5) * 0.5, { charla: n > 1 }); }
  }
  for (const [F, y, grupos] of [[FRENTE1, PISO1, 11], [FRENTE2, PISO2, 7]]) for (let i = 0; i < grupos; i++) {
    let j; do j = r() * (F.length - 2) | 0; while (F[j][2] || Math.hypot(F[j][0] - F[j + 1][0], F[j][1] - F[j + 1][1]) < 4);
    const a = F[j], b = F[j + 1], [dx, dz] = unit(a, b), l = Math.hypot(b[0] - a[0], b[1] - a[1]), s0 = 1 + r() * (l - 3), k = 1 + (r() * 3 | 0);
    for (let q = 0; q < k && s0 + q * 0.8 < l - 0.7; q++) { const s = s0 + q * 0.8; pon('asoma', a[0] + dx * s + dz * 0.5, y, a[1] + dz * s - dx * 0.5, Math.atan2(-dz, dx) + (r() - 0.5) * 0.7); }
  }
  for (const [e, ss] of [[ESCALERAS[0], [1.6, 2.2, 6.2, 8.6]], [ESCALERAS[1], [1.8, 8]], [ESCALERAS[2], [2.4, 3.1, 8.2]]]) ss.forEach((s, i) => {
    const t = trazado(e), m = t.m, q = s < t.s1 ? Math.floor(s / e.huella) : s < t.s2 ? m : m + Math.floor((s - t.s2) / e.huella) + 1, [x, z] = t.punto(s, 0.75 + (i * 0.93) % (e.ancho - 1.3));
    pon('escalera', x, e.y1 - t.dy * (q + 1), z, Math.atan2(e.dir[0], e.dir[1]) + (i % 3 === 2 ? Math.PI : 0));
  });
  return o;
}
// Planta baja transitable: del vidrio al muro de fondo, sin las escaleras (salvo donde se cabe por debajo)
const OJO = tras(-49, 7.5);
export function libreDentro(x, z, m = 0.6) {
  if (z < -56 || z > 54) return false;
  for (const e of ESCALERAS) {
    if (e.y0 > SUELO + 1) continue;
    const t = trazado(e), [ox, oz] = t.punto(0, 0), [lx, lz] = t.punto(0, 1), dx = x - ox, dz = z - oz, s = dx * e.dir[0] + dz * e.dir[1], w = dx * (lx - ox) + dz * (lz - oz);
    if (w > -0.4 - m && w < e.ancho + 0.4 + m && s > -0.3 && s < t.largo + 0.4 + m && t.y(Math.min(t.largo, Math.max(0, s))) - CANTO < SUELO + 2.5) return false;
  }
  return dentroPoligono(SALA, x, z) && distPoligono(SALA, x, z) > m;
}
const SALA = [...VIDRIO.filter(([, z]) => z > -54 && z < 55).map(([, z]) => tras(z, 1.1)), [0, 55], ...MURO.slice().reverse(), tras(-54, 23), tras(-54, 1.1)];
function distPoligono(p, x, z) { let d = 1e9; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], ex = b[0] - a[0], ez = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t)); } return d; }
// Recorridos de quien pasea por la sala
export const PASEOS = [
  [[-32, 5], [-22, 4.8], [-10, 5.4], [-2, 7], [-2, 10], [-10, 11.5], [-17, 9.5], [-24, 6.4], [-31, 6.3]],
  [[-34, 2.3], [-24, 1.9], [-10, 1.9], [2, 1.9], [14, 2.1], [24, 2.2], [24, 3.2], [14, 3.4], [2, 3.2], [-10, 3], [-24, 2.8], [-33, 3.2]],
].map(l => l.map(([z, d]) => tras(z, d)));

// ---------------------------------------------------------------- reflejo del suelo pulido (solo con la cámara dentro)
function espejoSuelo(ctx, suelo, y) {
  const { renderer, escena, camara } = ctx, rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 });
  const cam = new THREE.PerspectiveCamera(), pos = new THREE.Vector3(), mira = new THREE.Vector3(), plano = new THREE.Plane(), c4 = new THREE.Vector4(), q4 = new THREE.Vector4(), claro = new THREE.Color(), t = new THREE.Vector2();
  cam.layers.set(1); cam.matrixWorldAutoUpdate = true;
  const u = { tEspejo: { value: rt.texture }, uEspejo: { value: 0 }, uMatEspejo: { value: new THREE.Matrix4() } };
  return { u, dibujar() {
    const si = ctx.u.dentro.value > 0.5 && ctx.calidad.nivel !== 'baja'; u.uEspejo.value = si ? 1 : 0; if (!si) return;
    renderer.getDrawingBufferSize(t); const w = Math.max(4, t.x >> 1), h = Math.max(4, t.y >> 1); if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    camara.updateMatrixWorld(); pos.setFromMatrixPosition(camara.matrixWorld); camara.getWorldDirection(mira);
    cam.position.set(pos.x, 2 * y - pos.y, pos.z); cam.up.set(0, -1, 0); cam.lookAt(pos.x + mira.x, 2 * y - pos.y - mira.y, pos.z + mira.z); cam.updateMatrixWorld();
    cam.near = camara.near; cam.far = 900; cam.projectionMatrix.copy(camara.projectionMatrix);
    u.uMatEspejo.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    plano.set(mira.set(0, 1, 0), -y - 0.01).applyMatrix4(cam.matrixWorldInverse); const p = cam.projectionMatrix, e = p.elements; c4.set(plano.normal.x, plano.normal.y, plano.normal.z, plano.constant);
    q4.set((Math.sign(c4.x) + e[8]) / e[0], (Math.sign(c4.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c4.multiplyScalar(2 / c4.dot(q4)); e[2] = c4.x; e[6] = c4.y; e[10] = c4.z + 1; e[14] = c4.w; cam.projectionMatrixInverse.copy(p).invert();
    const antes = renderer.getRenderTarget(), pend = renderer.shadowMap.needsUpdate, alfa = renderer.getClearAlpha(); renderer.getClearColor(claro);
    const cielo = ctx.modulos.luz?.estado?.resplandor; renderer.setClearColor(cielo ? new THREE.Color(cielo.x, cielo.y, cielo.z) : 0x9db8cc, 1); renderer.shadowMap.needsUpdate = false; suelo.visible = false;
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(escena, cam); renderer.setRenderTarget(antes);
    renderer.setClearColor(claro, alfa); renderer.shadowMap.needsUpdate = pend; suelo.visible = true;
  } };
}

// Proyección en planta del vuelo del pabellón, por si su módulo no la da: la base crecida un metro
function vueloBase() {
  const b = PABELLON.base, cx = b.reduce((s, p) => s + p[0], 0) / 4, cz = b.reduce((s, p) => s + p[1], 0) / 4;
  return b.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz); return [x + (x - cx) / l * 1.3, z + (z - cz) / l * 1.3]; });
}

export async function crear(ctx) {
  const alta = ctx.calidad.nivel !== 'baja', grupo = new THREE.Group();
  ctx.u.dentro ??= { value: 0 };                             // 1 con la cámara dentro del vestíbulo
  Malla.detalle = alta ? 1 : 0.6;
  const sala = vestibulo(ctx, alta); grupo.add(sala.grupo);
  let pab = null;
  try { pab = await (await import('./pabellon.js')).crearPabellon(ctx); if (pab?.grupo) grupo.add(pab.grupo); } catch (e) { console.error('[maqueta] pabellón:', e); }
  return {
    grupo, vueloPabellon: pab?.vueloPabellon ?? vueloBase(),
    publico: publico(sala.asientos), paseos: PASEOS, libre: libreDentro,
    ambiente: (modo, inmediato) => pab?.ambiente?.(modo, inmediato), actualizar: (dt, t) => { pab?.actualizar?.(dt, t); sala.espejo.dibujar(); },
  };
}
