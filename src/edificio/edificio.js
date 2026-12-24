// La cubierta-parque «Ona de Llum»: superficie, losa de borde, sotobosque de pliegues, rampa, muros y vidrio.
import * as THREE from 'three';
import { crearPuertas } from './puertas.js';
import * as F from './forma.js';
import { reflejable, sombra } from '../nucleo/util.js';
import { materialVidrio, geometriaPanos } from './vidrio.js';
import { sala, ceramicaDentro, pilarDentro } from './dentro.js';
import { reflejos } from '../luz/reflejos.js';
import { Malla, linea, suave, mezcla, conAux, texturaPavimento, texturaTierra, texturaHormigon, texturasCeramica, texturaRuido } from './edificio_base.js';

const { SUELO, alturaCubierta, alturaBase, GRADAS, bordeOla, bordeRampa, bordeEste, bordeOeste, bordeInteriorRampa, zona, VIDRIO } = F;
const PANEL = 2.7;                                   // ancho de cada pliegue del canto
const TECHO = 1.2;                                   // profundidad de la cara inferior (aristas de los pliegues) bajo la cubierta
const MODULO = 5.43, PIE_PILAR = [-33.2, 5.2];       // ritmo de pilares y uno de los medidos, que fija la fase
const FIN_VIDRIO = 57, FIN_PORTICO = 81.6;           // al sur del vidrio: machón, pórtico abierto con luz y muro ciego
const FONDO = [[-20.5, -100], [-18.5, -92], VIDRIO[0]];                         // muro liso bajo la ola, al norte del vidrio
const MURO_SUR = [VIDRIO[VIDRIO.length - 1], [12.5, 92.5], [18.5, 104], [25, 118]];
const COLUMNAS = [64.5, 70.5, 79.8];           // z de las columnas del pórtico
const PORTALES = [31, -48.5];                        // z aproximada de las dos entradas
// Franja plantada pegada al canto (el paseo queda detrás)
const FRANJA = { z0: 24, z1: 124, ancho: 3.1 };
const anchoFranja = z => FRANJA.ancho * suave(FRANJA.z0, FRANJA.z0 + 9, z) * (1 - suave(FRANJA.z1 - 9, FRANJA.z1, z));
// Jardineras a cota de suelo delante del tramo sur (en sentido horario, vistas desde arriba)
const JARDINERAS = [
  [[-3.2, 62.6], [-1.6, 67], [0.6, 72], [3, 77], [5, 81.4], [6.4, 81.2], [5.6, 77], [4.2, 71.6], [2.8, 67], [1, 62.8]],
  [[8.6, 93.4], [7, 98], [6.6, 101.5], [7.2, 105], [8.6, 106.2], [9.9, 103], [11.3, 99.2], [12.4, 95.6], [11.2, 92.8]],
];
const { OCULOS } = F;
const FONDO_PATIO = [3.4, 3, 3.4];                   // lo bastante hondos para que desde lejos solo se vean las paredes

// Altura de la cubierta sin nulos: fuera de los bordes usa el punto más próximo
function altura(x, z) {
  z = Math.min(F.Z_SUR, Math.max(F.Z_NORTE, z));
  return alturaCubierta(Math.min(bordeEste(z).x, Math.max(bordeOeste(z).x, x)), z);
}
// La losa y su techo no siguen el relieve de las gradas
function losa(x, z) {
  z = Math.min(F.Z_SUR, Math.max(F.Z_NORTE, z));
  return alturaBase(Math.min(bordeEste(z).x, Math.max(bordeOeste(z).x, x)), z);
}
const interpola = ps => z => { let i = 0; while (i < ps.length - 2 && z > ps[i + 1][1]) i++; const [a, b] = [ps[i], ps[i + 1]], t = Math.min(1, Math.max(0, (z - a[1]) / (b[1] - a[1]))); return mezcla(a[0], b[0], t); };
const xCierre = interpola([...FONDO, ...VIDRIO.slice(1), ...MURO_SUR.slice(1)]);
// Baño de luz del vestíbulo: pleno dentro, cae en unos metros hacia fuera
const bano = (x, z) => { const d = (x - xCierre(z)) * 0.85; return d > 0 ? 1 : Math.exp(d / 4.2); };
// Cara inferior media de la losa (sin pliegues): para que otros módulos rematen contra ella
export const alturaSoffit = (x, z) => { const h = alturaBase(x, z); return h === null ? null : h - TECHO; };

const bordeEnLinea = (f, z0, z1) => { const p = []; for (let z = z0; z <= z1 + 1e-6; z += 0.5) p.push([f(z).x, z]); return linea(p); };

// Límite este y altura de la lengua inferior: enrasa con la cubierta donde se separan y luego pasa por debajo
function lengua(z) {
  const w = bordeOeste(z), r = bordeRampa(z);
  const xi = z <= F.Z_CRUCE ? w.x : mezcla(w.x + 1.6, bordeInteriorRampa(z), suave(-102, -92, z));
  return { r, xi, y(x) {
    let y = r.y;
    if (w.y < r.y) y = mezcla(w.y, r.y, suave(0, 7, w.x - x));
    return x > w.x + 0.05 ? Math.min(y, w.y - 0.3) : y;
  } };
}

// El pavimento arranca por detrás del bisel del canto (si no, asomaría por fuera)
const escalaOla = z => suave(-117, -108, z) * (1 - suave(120, 134, z)), escalaRampa = z => suave(-173, -164, z) * (1 - suave(-78, -68, z));
const inicioRampa = z => bordeRampa(z).x + 0.38 + 0.4 * escalaRampa(z);
// El canto es algo más grueso en la punta que vuela sobre el vidrio
const canto = z => 1 + 0.22 * suave(-70, -25, z) * (1 - suave(5, 50, z));
const inicioCubierta = z => z >= F.Z_CRUCE ? bordeOla(z).x + (z > F.Z_CRUCE ? 0.5 + 0.35 * escalaOla(z) : 0) : z <= -130 ? inicioRampa(z) : Math.max(bordeOeste(z).x, inicioRampa(z));

// ---------- Superficie superior ----------
// Máscara camino/plantado: cobertura a 0,5 m desenfocada, así el sombreador recupera la distancia al borde
const MASCARA = { x0: -52, z0: -178, nx: 304, nz: 632, paso: 0.5, ancho: 1.5 };
function esCamino(x, z) {
  z = Math.min(F.Z_SUR - 0.01, Math.max(F.Z_NORTE + 0.01, z));
  const w = bordeOeste(z).x;
  const f = anchoFranja(z); if (f > 0 && x < w + f) return false;
  const u = zona(x, z); if (u === 'grada') return true;
  if (F.enOculo(x, z, 1.8)) return false;                          // la tierra llega al brocal de los patios
  if (x < w) return z < F.Z_VESTIBULO && z > -168 ? x >= bordeRampa(z).x : true;
  return zona(Math.max(w + 0.02, Math.min(bordeEste(z).x - 0.02, x)), z) !== 'plantado';
}
function crearMascara() {
  const { x0, z0, nx, nz, paso } = MASCARA, gx = nx / 2 + 1, gz = nz / 2 + 1, burdo = new Uint8Array(gx * gz), c = new Float32Array(nx * nz);
  for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) burdo[j * gx + i] = esCamino(x0 + i, z0 + j) ? 1 : 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = i >> 1, b = j >> 1; let s = 0;
    for (let q = -1; q <= 2; q++) for (let p = -1; p <= 2; p++) s += burdo[Math.min(gz - 1, Math.max(0, b + q)) * gx + Math.min(gx - 1, Math.max(0, a + p))];
    if (s === 0 || s === 16) { c[j * nx + i] = s / 16; continue; }
    let k = 0; for (const u of [0.125, 0.375]) for (const v of [0.125, 0.375]) k += esCamino(x0 + i * paso + u, z0 + j * paso + v) ? 0.25 : 0;
    c[j * nx + i] = k;
  }
  // Desenfoque de caja 3x3 (1,5 m)
  const t = new Float32Array(nx * nz), o = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) t[j * nx + i] = (c[j * nx + Math.max(0, i - 1)] + c[j * nx + i] + c[j * nx + Math.min(nx - 1, i + 1)]) / 3;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) o[j * nx + i] = (t[Math.max(0, j - 1) * nx + i] + t[j * nx + i] + t[Math.min(nz - 1, j + 1) * nx + i]) / 3;
  const tex = new THREE.DataTexture(Uint8Array.from(o, v => v * 255 + 0.5), nx, nz, THREE.RedFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;
  return { tex, valores: o };
}
// Contorno de la máscara como polilíneas [x,z] (cuadrados en marcha), con el lado plantado a la izquierda
function contornos({ valores }) {
  const { x0, z0, nx, nz, paso } = MASCARA, sig = new Map(), pt = new Map();
  const V = (i, j) => valores[j * nx + i] - 0.5, clave = (i, j, h) => (j * nx + i) * 2 + h;
  const corte = (i, j, h) => { const k = clave(i, j, h); if (!pt.has(k)) { const a = V(i, j), b = h ? V(i, j + 1) : V(i + 1, j), t = a / (a - b); pt.set(k, [x0 + (i + 0.5 + (h ? 0 : t)) * paso, z0 + (j + 0.5 + (h ? t : 0)) * paso]); } return k; };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const m = (V(i, j) > 0 ? 1 : 0) | (V(i + 1, j) > 0 ? 2 : 0) | (V(i + 1, j + 1) > 0 ? 4 : 0) | (V(i, j + 1) > 0 ? 8 : 0);
    if (!m || m === 15) continue;
    const n = () => corte(i, j, 0), e = () => corte(i + 1, j, 1), s = () => corte(i, j + 1, 0), o = () => corte(i, j, 1), une = (a, b) => sig.set(a, b);
    switch (m) {
      case 1: une(n(), o()); break; case 2: une(e(), n()); break; case 3: une(e(), o()); break; case 4: une(s(), e()); break;
      case 5: une(n(), o()); une(s(), e()); break; case 6: une(s(), n()); break; case 7: une(s(), o()); break; case 8: une(o(), s()); break;
      case 9: une(n(), s()); break; case 10: une(e(), n()); une(o(), s()); break; case 11: une(e(), s()); break; case 12: une(o(), e()); break;
      case 13: une(n(), e()); break; case 14: une(o(), n()); break;
    }
  }
  const llegadas = new Set(sig.values()), lineas = [], sigue = k => { const l = []; while (k !== undefined && l.length < 9999) { l.push(pt.get(k)); const q = sig.get(k); sig.delete(k); k = q; } return l; };
  for (const k of [...sig.keys()]) if (!llegadas.has(k)) lineas.push(sigue(k));
  for (const k of [...sig.keys()]) if (sig.has(k)) lineas.push(sigue(k));
  return lineas.filter(l => l.length > 6);
}
function superficie(baja) {
  const m = new Malla(), nx = baja ? 34 : 72, paso = baja ? 2 : 1, info = (u, v, p) => [[p[0], p[2]], [1, 0]];
  const zs = F.Z_SUR - F.Z_NORTE;
  m.parche(nx, zs / paso, (u, v) => { const z = F.Z_NORTE + v * zs, w = inicioCubierta(z), e = bordeEste(z).x, x = mezcla(w, e, u); return [x, altura(x, z), z]; }, info, true);
  // Lengua inferior (z -130..-68)
  const fin = F.Z_VESTIBULO, ini = -130;
  m.parche(baja ? 12 : 26, (fin - ini) / paso, (u, v) => { const z = ini + v * (fin - ini), l = lengua(z), a = inicioRampa(z), x = mezcla(a, Math.max(l.xi, a + 0.02), u); return [x, l.y(x), z]; },
    (u, v, p) => { const w = bordeOeste(p[2]).x, d = p[0] - w; return [[p[0], p[2]], [p[2] > -104 ? 1 - 0.55 * suave(-1, 3, d) : 1, p[2] > -100 ? 0.5 * bano(p[0], p[2]) * suave(-2, 1, d) : 0]]; }, true);
  // Banda de tierra bajo el vuelo de la rampa: prolonga el macizo del muelle hasta el muro de lamas
  m.parche(3, 92 / paso, (u, v) => { const z = -166 + v * 92, r = bordeRampa(z).x; return [mezcla(r - 0.1, r + 2, u), SUELO + 0.17 * suave(0, 0.2, u) - 0.02, z]; }, (u, v, p) => [[p[0], p[2]], [mezcla(0.9, 0.55, u), 0.12 * u, 1]], true);
  for (const p of JARDINERAS) {
    const b = m.p.length / 3, t = THREE.ShapeUtils.triangulateShape(p.map(([x, z]) => new THREE.Vector2(x, z)), []);
    for (const [x, z] of p) m.vertice([x, COTA_TIERRA, z], [0, 1, 0], [x, z], [0.8, 0.12, 1]);
    for (const [i, j, k] of t) { const [A, B, C] = [p[i], p[j], p[k]], arriba = (B[1] - A[1]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[1] - A[1]) > 0; m.i.push(b + i, ...(arriba ? [b + j, b + k] : [b + k, b + j])); }
  }
  return m.geometria();
}
function materialSuelo(ctx, mascara, aniso, n) {
  const mat = new THREE.MeshStandardMaterial({ name: 'cubierta', roughness: 0.9 });
  const pav = texturaPavimento(n, aniso), tierra = texturaTierra(n / 2, aniso), ruido = texturaRuido();
  conAux(mat, ctx, { luz: 0.8, extra: s => {
    Object.assign(s.uniforms, { uMasc: { value: mascara }, uPav: { value: pav }, uTierra: { value: tierra }, uRuido: { value: ruido } });
    s.fragmentShader = s.fragmentShader.replace('void main() {', `
      uniform sampler2D uMasc,uPav,uTierra,uRuido; float gTierra;
      void main() {`)
      .replace('#include <map_fragment>', `
        vec2 p=vMundo.xz;
        float dist=(texture2D(uMasc,(p-vec2(${MASCARA.x0.toFixed(1)},${MASCARA.z0.toFixed(1)}))/vec2(${(MASCARA.nx * MASCARA.paso).toFixed(1)},${(MASCARA.nz * MASCARA.paso).toFixed(1)})).r-.5)*${MASCARA.ancho.toFixed(1)};
        float n1=texture2D(uRuido,p/97.).r, n2=texture2D(uRuido,p.yx/31.+.37).r, n3=texture2D(uRuido,p/11.).r;
        vec3 pav=texture2D(uPav,p/16.).rgb*mix(.86,1.1,n1*.6+n2*.4);
        pav=mix(pav,pav*vec3(1.03,.985,.92),n2);
        vec3 tie=texture2D(uTierra,p/9.).rgb; vec3 tie2=texture2D(uTierra,p.yx/23.).rgb;
        tie=mix(tie,tie2,.4); tie*=mix(vec3(1.18,1.02,.82),vec3(.74,.86,.66),smoothstep(.35,.65,n2*.6+n3*.4))*mix(.8,1.2,n1);
        float a=fwidth(dist)+.004;
        gTierra=vAux.z>.9 ? 1. : 1.-smoothstep(-a,a,dist);
        diffuseColor.rgb=mix(pav*(1.-.22*(1.-smoothstep(0.,.3,dist))),tie,gTierra);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.82,1.,gTierra);');
    recorte(s);
  } });
  return mat;
}

// ---------- Losa de borde ----------
// Barre un perfil [entrada hacia dentro, altura respecto a la cubierta, desfase del panel] a lo largo de un borde
function barrerPerfil(m, eje, yDe, perfil, { panel, escala, aux, grosor = () => 1, paso = 1.7 }) {
  for (let k = 0; k < perfil.length - 1; k++) {
    const A = perfil[k], B = perfil[k + 1], largo = Math.hypot(B[0] - A[0], B[1] - A[1]);
    m.parche(Math.ceil(eje.largo / paso), 1, (u, v) => {
      const q = eje.en(u * eje.largo), e = escala(q.z), g = grosor(q.z), d = mezcla(A[0], B[0], v) * (0.4 + 0.6 * e) * g, h = mezcla(A[1], B[1], v) * g;
      return [q.x + q.nx * d, yDe(q.z) + (h > 0 ? h * e : h), q.z + q.nz * d];
    }, (u, v, p) => [[u * eje.largo, v * largo + k * 0.9], aux(k, v, p, (u * eje.largo - mezcla(A[2] || 0, B[2] || 0, v)) / panel)], true);
  }
}
function losaOla(horm, cer, baja) {
  const eje = bordeEnLinea(bordeOla, F.Z_CRUCE - 1, F.Z_SUR), yB = z => bordeOla(z).y, escala = escalaOla;
  const NARIZ = -0.5, PIE = -1.85, VUELTA = 1.15, SESGO = 2.4, FLECHA = 0.3;       // SESGO: cuánto se desplaza la junta hacia el sur
  // Bisel superior liso, con juntas en diagonal contraria, y pequeño remate hacia la cubierta
  barrerPerfil(horm, eje, yB, [[1.6, -0.1], [1.57, 0.44, 0], [1.42, 0.5, 1.6], [0, NARIZ, 0]],
    { panel: PANEL, escala, grosor: canto, aux: (k, v, p, j) => k === 0 ? [0.8, 0.2 * (1 - v)] : k === 2 ? [1.08, 0.02, j] : [1, 0] });
  const n = Math.floor(eje.largo / PANEL), nu = baja ? 4 : 8, arco = u => 1 - (2 * u - 1) ** 2;
  for (let k = 0; k < n; k++) {
    // Faldón plegado: paneles casi planos de la nariz al festón, con la arista en diagonal
    const pie = (u, d, h) => { const q = eje.en((k + u) * PANEL + SESGO), g = canto(q.z); return [q.x + q.nx * d * g, yB(q.z) + h * g + arco(u) * FLECHA, q.z + q.nz * d * g]; };
    horm.parche(nu, 4, (u, v) => {
      const a = eje.en((k + u) * PANEL), b = pie(u, VUELTA, PIE), h = yB(a.z) + NARIZ * canto(a.z);
      return [mezcla(a.x, b[0], v), mezcla(h, b[1], v), mezcla(a.z, b[2], v)];
    }, (u, v, p) => [[(k + u) * PANEL + SESGO * v, 7 + v * 1.8], [mezcla(0.92, 0.74, v), 0.2 * v * v * bano(p[0], p[2]) + 0.01, k + u]], true);
    // Trasdós del faldón: sube hasta la cara inferior para que desde fuera no asome el techo
    const azul = p => (1 - suave(-6, 12, p[2])) * (1 - suave(-1.5, 0.2, p[0] - xCierre(p[2])));
    cer.parche(nu, 1, (u, v) => { if (!v) return pie(u, VUELTA, PIE); const q = eje.en((k + u) * PANEL + SESGO), d = (VUELTA + 0.4) * canto(q.z), x = q.x + q.nx * d, z = q.z + q.nz * d; return [x, losa(x, z) - TECHO + arco(u) * FLECHA, z]; },
      (u, v, p) => [[(k + u) * PANEL, v - 1], [0.5, 0.9 * bano(p[0], p[2]), azul(p)]], true);
    // Techo de pliegues tendidos hacia el interior. aux.z = parte cerámica vista desde fuera (el resto se lee como luz dorada)
    // El fondo se interpola entre juntas, para que los paños vecinos compartan arista
    const fondo = j => { const z = eje.en(j * PANEL + SESGO).z; return (xCierre(z) - bordeOla(z).x + (z < VIDRIO[0][1] - 17 || z > FIN_VIDRIO + 5 ? 8 : 28)) / 0.9; }, D0 = fondo(k), D1 = fondo(k + 1);
    cer.parche(nu, baja ? 7 : 16, (u, v) => {
      const q = eje.en((k + u) * PANEL + SESGO), d = (VUELTA + 0.4) * canto(q.z) + (v * v * 0.5 + v * 0.5) * mezcla(D0, D1, u), x = q.x + q.nx * d, z = q.z + q.nz * d;
      return [x, losa(x, z) - TECHO + arco(u) * mezcla(FLECHA, 0.4, suave(0, 0.3, v)), z];
    }, (u, v, p) => {
      const d = v * mezcla(D0, D1, u), l = bano(p[0], p[2]);
      return [[(k + u) * PANEL, d], [mezcla(0.62, 0.34, suave(0, 12, d)), l * mezcla(1.1, 0.7, arco(u)), azul(p)]];
    }, true);
  }
}
function losaRampa(m, baja) {
  const eje = bordeEnLinea(bordeRampa, F.Z_NORTE, F.Z_VESTIBULO), yB = z => bordeRampa(z).y, escala = escalaRampa;
  // Losa lisa y gruesa que remonta como peto (2 m de canto, sin pliegues), y sofito que se recoge hasta las costillas
  barrerPerfil(m, eje, yB, [[1.32, -0.05], [1.3, 0.92], [1.12, 0.97], [0, -0.85], [0.95, -1.1], [2.75, -1.1]],
    { panel: PANEL * 4, escala, aux: (k, v) => k === 0 ? [0.8, 0.3 * (1 - v)] : k === 3 ? [0.75 - 0.2 * v, 0.25 * v] : k === 4 ? [0.45, 1] : k === 2 ? [0.9, -0.2] : [1.02, 0.02] });
  // Costillas anchas cada 3 m, con el paño rebajado casi un metro tras ellas: así se lee el fondo en sombra
  const visible = z => yB(z) - 1 - SUELO, FONDO_R = 1.85, COSTILLA = { paso: 3, ini: 0.1, ancho: 0.4, d0: 0.98 };
  m.parche(Math.ceil(eje.largo / 2), 4, (u, v) => { const q = eje.en(u * eje.largo); return [q.x + q.nx * FONDO_R, mezcla(SUELO - 0.1, Math.max(SUELO, yB(q.z) - 1), v), q.z + q.nz * FONDO_R]; },
    (u, v) => [[u * eje.largo, v * 4], [1.25 - 0.35 * v, 0.55 + 0.75 * v]], false);
  for (let a = COSTILLA.ini + COSTILLA.paso; a < eje.largo - 2; a += COSTILLA.paso) {
    const q = eje.en(a), c = (COSTILLA.d0 + FONDO_R) / 2; if (visible(q.z) < 0.3) continue;
    m.caja(q.x + q.nx * c, q.z + q.nz * c, q.nx, q.nz, (FONDO_R - COSTILLA.d0) / 2, COSTILLA.ancho, SUELO - 0.1, yB(q.z) - 1.03, (x, y, z, cara) => cara === 3 ? [1.5, 0.12] : [1.25, 0.45]);
  }
  // Antepecho y cara interior de la lengua, bajo el vuelo de la ola
  const zi = -95, zf = -69, lat = (d, h) => (u, v) => { const z = mezcla(zi, zf, u), l = lengua(z), e = 1 - suave(-80, -69, z); return [l.xi + d(v), h(v, l.r.y, e), z]; };
  const luzI = (u, v, p) => [[p[2], p[1]], [0.55, 0.45 * bano(p[0], p[2])]];
  m.parche(20, 1, lat(() => 0.02, (v, y, e) => v ? y + 0.45 * e : SUELO - 0.1), luzI, true);
  m.parche(20, 1, lat(v => 0.02 - 0.32 * v, (v, y, e) => y + 0.45 * e), luzI, true);
  m.parche(20, 1, lat(() => -0.3, (v, y, e) => v ? y - 0.05 : y + 0.45 * e), luzI, true);
}
// Muro este: albardilla, faja, junta en sombra, paño en talud y banco corrido al pie
function muroEste(m) {
  const eje = bordeEnLinea(bordeEste, F.Z_NORTE, F.Z_SUR), H = z => bordeEste(z).y - SUELO, abre = z => suave(0.7, 2.4, H(z));
  const punto = (d, h) => ({ d, h }), pie = z => 0.35 + 0.17 * H(z);
  const filas = [
    [z => punto(-0.75, -0.05), z => punto(-0.72, 0.38)], [z => punto(-0.72, 0.38), z => punto(-0.05, 0.42)], [z => punto(-0.05, 0.42), z => punto(0, 0.37)],
    [z => punto(0, 0.37), z => punto(0, -0.5)], [z => punto(0, -0.5), z => punto(-0.22, -0.52)], [z => punto(-0.22, -0.52), z => punto(-0.22, -0.72)],
    [z => punto(-0.22, -0.72), z => punto(-0.02, -0.74)],
    [z => punto(-0.02, -0.74), z => punto(pie(z), Math.min(-0.74, 0.46 * abre(z) - H(z)))],
    [z => punto(pie(z), 0.46 * abre(z) - H(z)), z => punto(pie(z) + 0.75 * abre(z), 0.44 * abre(z) - H(z))],
    [z => punto(pie(z) + 0.75 * abre(z), 0.44 * abre(z) - H(z)), z => punto(pie(z) + 0.7 * abre(z), -0.1 - H(z))],
  ];
  const ao = [0.9, 1, 1, 1, 0.5, 0.35, 0.8, 0.9, 1, 0.85], luz = [0.4, 0, 0, 0, 0, 0, 0.1, 0.12, 0.25, 0.1];
  filas.forEach(([A, B], k) => m.parche(150, k === 7 ? 5 : 1, (u, v) => {
    const q = eje.en(u * eje.largo), a = A(q.z), b = B(q.z), d = mezcla(a.d, b.d, v); return [q.x - q.nx * -d, bordeEste(q.z).y + mezcla(a.h, b.h, v), q.z - q.nz * -d];
  }, (u, v, p) => { const s = u * eje.largo; return [[s, p[1]], [ao[k], luz[k], k === 7 || k === 3 || k === 8 ? s / 4.5 : 0.5, k === 7 ? (p[1] - 2.46) / 1.35 : 0.5]]; }, false));
}

// ---------- Piezas pequeñas de piedra ----------
function bordillo(m, pts, y, ancho, alto, aux = [1, 0.02]) {
  const e = linea(pts), n = Math.max(1, Math.ceil(e.largo / 0.9)), w = ancho;
  const cara = (d0, h0, d1, h1) => m.parche(n, 1, (u, v) => { const q = e.en(u * e.largo), d = mezcla(d0, d1, v), x = q.x + q.nx * d, z = q.z + q.nz * d; return [x, y(q.x, q.z) + mezcla(h0, h1, v), z]; },
    (u, v) => [[u * e.largo, v * alto + d0], [...aux, u * e.largo / 1.5]], true);
  cara(w, -0.12, w, alto); cara(w, alto, 0, alto); cara(0, alto, 0, -0.12);
}
// Tira de asientos de largo dado sobre una polilínea, con sombra al pie
function banco(m, eje, a0, a1, y, lado) {
  const al = 0.46, w = 0.5, cara = (d0, h0, d1, h1, ao) => m.parche(Math.ceil((a1 - a0) / 0.8), 1, (u, v) => { const q = eje.en(mezcla(a0, a1, u)), d = mezcla(d0, d1, v) * lado; return [q.x + q.nx * d, y(q.x, q.z) + mezcla(h0, h1, v), q.z + q.nz * d]; },
    (u) => { const s = mezcla(a0, a1, u); return [[s, d0], [ao, 0.05, s / 2]]; }, lado > 0);
  cara(w, -0.1, w, al, 0.9); cara(w, al, 0, al, 1); cara(0, al, 0, 0.3, 1); cara(0, 0.3, 0.12, 0.28, 0.5); cara(0.12, 0.28, 0.12, -0.1, 0.5);
  for (const a of [a0, a1]) { const q = eje.en(a), c = 0.27 * lado, h = y(q.x, q.z); m.caja(q.x + q.nx * c, q.z + q.nz * c, q.nx, q.nz, 0.25, 0.05, h - 0.1, h + al + 0.004, () => [0.95, 0]); }
}
function piezas(m, lineas, baja) {
  const alto = (x, z) => altura(x, z), sirve = ([x, z]) => z > F.Z_NORTE + 0.8 && z < F.Z_SUR - 0.8 && x > bordeOeste(z).x + 1.4 && x < bordeEste(z).x - 0.9;
  for (const l of lineas) {
    let t = [];
    const cierra = () => {
      if (t.length > 6) {
        const pts = t.filter((_, i) => i % 2 === 0 || i === t.length - 1).map((p, i, a) => i && i < a.length - 1 ? [(a[i - 1][0] + 2 * p[0] + a[i + 1][0]) / 4, (a[i - 1][1] + 2 * p[1] + a[i + 1][1]) / 4] : p);
        bordillo(m, pts, alto, -0.16, 0.17);
      }
      t = [];
    };
    for (const p of l) if (sirve(p)) t.push(p); else cierra();
    cierra();
  }
  // Remates norte y sur de las zonas plantadas
  const w = bordeOeste(F.Z_SUR).x + 7, e = bordeEste(F.Z_SUR).x;
  bordillo(m, [[w, F.Z_SUR], [(w + e) / 2, F.Z_SUR], [e, F.Z_SUR]], alto, 0.3, 0.3);
  bordillo(m, [[-3, F.Z_NORTE], [1, F.Z_NORTE], [bordeEste(F.Z_NORTE).x, F.Z_NORTE]], alto, 0.3, 0.3);
  for (const g of GRADAS) gradas(m, g, baja);
}
// Escalones largos: huellas pavimentadas y tabicas de hormigón, desde el pie hasta el borde alto
function gradas(m, g, baja) {
  const x0 = g.linea[0][0], x1 = g.linea.at(-1)[0], n = baja ? 12 : 30, sen = -Math.sqrt(1 - g.cos ** 2) * Math.sign(g.linea.at(-1)[1] - g.linea[0][1]);
  const en = (u, s) => { const x = mezcla(x0, x1, u); return [x + sen * s, g.z(x) + g.cos * s]; };            // s: distancia al borde alto
  const cota = (u, i) => { const a = altura(...en(u, 0)), b = altura(...en(u, -g.n * g.huella)); return mezcla(a, b, i / g.n) + 0.04; };
  for (let i = 0; i < g.n; i++) {
    const s0 = -i * g.huella + (i ? 0 : 0.35), s1 = -(i + 1) * g.huella, P = (u, s, y) => { const q = en(u, s); return [q[0], y, q[1]]; }, L = x1 - x0;
    m.parche(n, 1, (u, v) => P(u, mezcla(s0, s1, v), cota(u, i)), (u, v) => [[u * L, v], [mezcla(0.8, 1.05, v), 0, u * L / 2.4]], false);
    m.parche(n, 1, (u, v) => P(u, s1, mezcla(cota(u, i), cota(u, i + 1) - 0.12, v)), (u, v) => [[u * L, v * 0.5], [mezcla(0.95, 0.6, v), -0.12, u * L / 2.4]], false);
    // Muretes laterales de contención, un poco por encima de la huella
    for (const u of [0, 1]) { const [x, z] = en(u, (s0 + s1) / 2), y = cota(u, i); m.caja(x, z, sen, g.cos, (s0 - s1) / 2 + 0.02, 0.16, y - 1.2, y + 0.22, () => [1, 0]); }
  }
}
// Contorno de un patio desplazado g metros hacia fuera, con ingletes
function contornoPatio(i, g, c = OCULOS[i].contorno) {
  const n = c.length, nor = k => { const a = c[(k + n) % n], b = c[(k + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), o = OCULOS[i], s = Math.sign((a[0] - o.x) * (b[1] - a[1]) - (a[1] - o.z) * (b[0] - a[0])); return [(b[1] - a[1]) / l * s, -(b[0] - a[0]) / l * s]; };
  return c.map((p, k) => { const a = nor(k - 1), b = nor(k), q = g / (1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * q, p[1] + (a[1] + b[1]) * q]; });
}
// Bajo el patio oeste asoma el techo de la ola: por fuera del muro del vestíbulo el fondo es somero
const X_SOMERO = -22.6;
function oculos(m) {
  OCULOS.forEach((o, i) => {
    // El patio oeste se parte en dos fondos por X_SOMERO: se añaden al contorno los puntos de corte
    const cont = o.contorno.flatMap((p, k) => { const q = o.contorno[(k + 1) % o.contorno.length], t = (X_SOMERO - p[0]) / (q[0] - p[0]); return i === 1 && t > 0 && t < 1 ? [p, [X_SOMERO, mezcla(p[1], q[1], t)]] : [p]; });
    const n = cont.length, base = losa(o.x, o.z), fondoDe = somero => somero ? (x, z) => losa(x, z) - 0.72 : () => base - FONDO_PATIO[i];
    const antihorario = cont.reduce((s, p, k) => { const q = cont[(k + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0;
    // Brocal facetado: cara exterior, coronación y pared interior; una pieza por lado para que las aristas queden vivas
    const E = contornoPatio(i, 0.34, cont), I = cont, H = 0.3;
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n, hondo = fondoDe(i === 1 && (I[k][0] + I[j][0]) / 2 < X_SOMERO), L = Math.hypot(I[j][0] - I[k][0], I[j][1] - I[k][1]), nu = Math.max(1, Math.ceil(L / 1.2));
      const P = (A, u) => [mezcla(A[k][0], A[j][0], u), mezcla(A[k][1], A[j][1], u)], tira = (A, a, B, b, nv, aux) => m.parche(nu, nv, (u, v) => { const p = P(A, u), q = P(B, u); return [mezcla(p[0], q[0], v), mezcla(a(...p), b(...q), v), mezcla(p[1], q[1], v)]; }, (u, v, p) => [[k * 3.7 + u * L, p[1]], aux(v, u)], antihorario);
      const arriba = (x, z) => altura(x, z) + H;
      tira(E, (x, z) => altura(x, z) - 0.2, E, arriba, 1, v => [mezcla(0.75, 1, v), 0]);
      tira(E, arriba, I, arriba, 1, () => [1.1, 0]);
      tira(I, arriba, I, hondo, 4, v => [mezcla(0.95, 0.5, v), -0.1 - 0.14 * v]);
    }
    // Fondo plano en abanico y, en el patio partido, el murete entre los dos niveles
    const suelo = (pts, y, tono = -0.42) => {
      const b = m.p.length / 3; for (const [x, z] of pts) m.vertice([x, y(x, z), z], [0, 1, 0], [x, z], [0.6, tono]);
      for (let k = 1; k < pts.length - 1; k++) m.i.push(b, ...(antihorario ? [b + k + 1, b + k] : [b + k, b + k + 1]));
    };
    if (i !== 1) return suelo(cont, fondoDe(false));
    suelo(cont.filter(p => p[0] >= X_SOMERO), fondoDe(false)); suelo(cont.filter(p => p[0] <= X_SOMERO), fondoDe(true), -0.66);
    const [za, zb] = cont.filter(p => p[0] === X_SOMERO).map(p => p[1]).sort((p, q) => p - q);
    m.caja(X_SOMERO - 0.1, (za + zb) / 2, 0, 1, (zb - za) / 2, 0.1, base - FONDO_PATIO[i], (x, z) => losa(x, z) - 0.72, () => [0.8, -0.2]);
  });
}

// ---------- Cierre: muros, pórtico, pilares y vidrio ----------
function muros(m, metal) {
  const alto = (x, z) => losa(x, z) - 0.8, tibio = (y, k = 1) => k * mezcla(1.1, 0.45, suave(2, 10, y));
  // luz(h, s): baño de luz según la altura sobre el suelo y la distancia recorrida
  const muro = (pts, d, luz, junta) => { const e = linea(pts); m.parche(Math.ceil(e.largo / 0.9), 9, (u, v) => { const q = e.en(u * e.largo), x = q.x + q.nx * d, z = q.z + q.nz * d; return [x, mezcla(SUELO - 0.1, alto(x, z), v), z]; },
    (u, v, p) => [[u * e.largo, p[1]], [0.34, luz(p[1] - SUELO, u * e.largo), junta ? u * e.largo / junta : 0.5]], false); };
  // Al norte, lienzos de 4,1 m con distinto tono, más claros hacia el vidrio y apagados bajo el techo
  const TONO = [0.5, 0.72, 0.56, 0.8, 0.62, 0.95, 0.74, 1.05, 0.86, 1.1, 1], largoF = linea(FONDO).largo;
  muro(FONDO, 0, (h, s) => mezcla(0.5, 1, s / largoF) * TONO[Math.min(10, Math.floor(s / 4.1))] * (0.14 + 0.8 * Math.exp(-(((h - 1.5) / 3.6) ** 2))), 4.1);
  // Al sur, luz rasante desde el suelo, en abanicos que se apagan hacia arriba
  muro(MURO_SUR, 0, (h, s) => 0.12 + (0.4 + 0.6 * Math.cos(Math.PI * s / 5.6) ** 2) * 0.95 * Math.exp(-h / 2.4));
  // Muro grueso entre dos puntos, visto por las dos caras
  const tabique = (a, b, w, luz) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 3); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; m.caja(mezcla(a[0], b[0], t), mezcla(a[1], b[1], t), (b[0] - a[0]) / L, (b[1] - a[1]) / L, L / n / 2, w, SUELO - 0.1, alto, (x, y) => [0.55, tibio(y, luz)]); } };
  const en = (z, d) => [xCierre(z) + d, z];
  // Machón macizo tras el último vidrio y fondo del pórtico, con un vano muy encendido
  tabique(en(FIN_VIDRIO + 0.2, 0.3), en(62.6, 0.3), 0.2, 0.62);
  tabique(en(FIN_VIDRIO + 0.4, 0.3), en(FIN_VIDRIO + 0.4, 6.2), 0.15, 0.8);
  tabique(en(62.5, 0.3), en(62.5, 6.2), 0.15, 1.1); tabique(en(FIN_PORTICO, 0), en(FIN_PORTICO, 6.2), 0.2, 1.2);
  tabique(en(62.5, 6), en(73, 6), 0.15, 0.8); tabique(en(73, 6), en(FIN_PORTICO, 6), 0.15, 0.3);
  const [ax, az] = en(68.5, 5.82), [bx, bz] = en(73.5, 5.82), L = Math.hypot(bx - ax, bz - az); m.caja((ax + bx) / 2, (az + bz) / 2, (bx - ax) / L, (bz - az) / L, L / 2, 0.03, SUELO, SUELO + 3, () => [0.7, 2.3]);
  for (const z of COLUMNAS) { const [x] = en(z, 0), [x1] = en(z + 1, 0), [x0] = en(z - 1, 0), l = Math.hypot(x1 - x0, 2); pilar(m, x, z, (x1 - x0) / l, 2 / l, 0.31, 0.27, (y, cara) => [0.45, 0.2, 0.35, 0.7, 1.1, 1.2, 1.1, 0.7][cara]); }
  // Un exento más, fuera, en el quiebro entre vidrio y muro
  pilar(m, 1.5 - 1.6, 57.8, 0.45, 0.89, 0.34, 0.34, (y, cara) => [0.3, 0.12, 0.25, 0.5, 0.9, 1, 0.9, 0.5][cara]);
  // Portón gris del extremo ciego
  const s = linea(MURO_SUR), q = s.en(11.6); metal.caja(q.x - q.nx * 0.02, q.z - q.nz * 0.02, q.tx, q.tz, 0.75, 0.06, SUELO, alto(q.x, q.z) - 0.5, () => [0.7, 0]);
}
// Pilar de hormigón: prisma con las aristas achaflanadas. (tx,tz) sigue la fachada; semiancho a, semifondo b
function pilar(m, x, z, tx, tz, a, b, luz) {
  const nx = tz, nz = -tx, c = 0.13, e = [[-a, -b + c], [-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c]].map(([p, q]) => [x + tx * p + nx * q, z + tz * p + nz * q]);
  const y1 = losa(x, z) - 0.8, tramos = [SUELO - 0.1, mezcla(SUELO, y1, 0.5), y1];
  for (let k = 0; k < 8; k++) {
    const A = e[k], B = e[(k + 1) % 8], l = Math.hypot(B[0] - A[0], B[1] - A[1]), n = [(B[1] - A[1]) / l, 0, -(B[0] - A[0]) / l], base = m.p.length / 3;
    for (const y of tramos) for (const [q, u] of [[A, 0], [B, l]]) m.vertice([q[0], y, q[1]], n, [u + k * 0.6 + x, y], [k < 4 || k === 7 ? 1 : 0.65, luz(y, k) * mezcla(0.6, 1.05, suave(2, 13, y))]);
    for (const j of [0, 2]) m.i.push(base + j, base + j + 3, base + j + 1, base + j, base + j + 2, base + j + 3);
  }
}
// Remate del fondo del vestíbulo contra los pliegues del techo, para que no quede rendija
function cortina(m) {
  const luz = [0.45, 0.8], tira = (P, n) => m.parche(n, 1, (u, v) => { const [x, z] = P(u); return [x, losa(x, z) - mezcla(3.4, 0.75, v), z]; }, (u, v) => [[u * n * 2, v * 2], luz], false);
  const z0 = VIDRIO[0][1] + 0.05, z1 = FIN_VIDRIO;
  tira(u => { const z = mezcla(z0, z1, u); return [xCierre(z) + 25.9, z]; }, 50); tira(u => [mezcla(xCierre(z0) + 0.2, xCierre(z0) + 25.9, u), z0], 10);
}
function cierreVidrio(horm, metal, pil, portales) {
  const curva = new THREE.CatmullRomCurve3(VIDRIO.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const eje = linea(curva.getSpacedPoints(400).map(p => [p.x, p.z]).filter(p => p[1] <= FIN_VIDRIO)), panos = [];
  const techo = (x, z) => losa(x, z) - 0.82, oscuro = () => [0.7, 0.12], arcoEn = (x, z) => { let m = 0, d = 1e9; for (let a = 0; a <= eje.largo; a += 0.1) { const q = eje.en(a), r = Math.hypot(q.x - x, q.z - z); if (r < d) { d = r; m = a; } } return m; };
  // Paños de suelo a techo a tope, tres por módulo de pilares; la junta la dibuja el sombreador
  const s0 = arcoEn(...PIE_PILAR) % MODULO, hoja = MODULO / 3, cortes = [0]; for (let a = s0 % hoja; a < eje.largo - 0.2; a += hoja) if (a > 0.2) cortes.push(a); cortes.push(eje.largo);
  for (let i = 0; i < cortes.length - 1; i++) {
    const A = eje.en(cortes[i]), B = eje.en(cortes[i + 1]), L = Math.hypot(B.x - A.x, B.z - A.z), fuera = [-(B.z - A.z) / L, (B.x - A.x) / L];
    // Distancia en perpendicular hasta el canto de la ola: lo que tapa el voladizo en el reflejo
    const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2; let vuelo = 0; while (vuelo < 40 && mx + fuera[0] * vuelo > bordeOla(mz + fuera[1] * vuelo).x) vuelo += 0.25;
    panos.push({ a: [A.x, A.z], b: [B.x, B.z], y0: [SUELO + 0.01, SUELO + 0.01], y1: [techo(A.x, A.z), techo(B.x, B.z)], fuera, vuelo, borde: bordeOla(mz + fuera[1] * vuelo).y - 1.9, fase: [(cortes[i] - s0) / MODULO, (cortes[i + 1] - s0) / MODULO] });
  }
  // Pilares justo por dentro del vidrio
  const pilares = []; for (let a = s0; a < eje.largo - 1; a += MODULO) { pilares.push(a); const q = eje.en(a); pilar(pil, q.x + q.nx * 0.6, q.z + q.nz * 0.6, q.tx, q.tz, 0.31, 0.25, (y, cara) => [0.3, 0.1, 0.2, 0.42, 0.7, 0.9, 0.7, 0.42][cara]); }
  // Entradas: van centradas en el módulo de pilares más cercano; las construye puertas.js
  for (const z of PORTALES) {
    const c = arcoEn(xCierre(z), z), med = pilares.reduce((m, a) => Math.abs(a + MODULO / 2 - c) < Math.abs(m + MODULO / 2 - c) ? a : m, pilares[0]);
    const A = eje.en(med), B = eje.en(med + MODULO); portales.push({ a: [A.x, A.z], b: [B.x, B.z], fuera: [-(A.nx + B.nx) / 2, -(A.nz + B.nz) / 2] });
    // Tras las puertas el paso queda libre: la fachada de vidrio empieza encima del dintel
    panos.forEach((q, i) => { const m = (cortes[i] + cortes[i + 1]) / 2; if (m > med && m < med + MODULO) q.y0 = [SUELO + 3.06, SUELO + 3.06]; });
  }
  return geometriaPanos(panos);
}
// Jardineras del tramo sur: bordillo fino y tierra a cota de suelo; las plantas las pone vegetación
const COTA_TIERRA = SUELO + 0.09;
function jardineras(m) {
  for (const p of JARDINERAS) { const n = p.length; for (let i = 0; i < n; i++) { const [a, b] = p[i], [c, d] = p[(i + 1) % n], l = Math.hypot(c - a, d - b); m.caja((a + c) / 2, (b + d) / 2, (c - a) / l, (d - b) / l, l / 2 + 0.05, 0.05, SUELO - 0.1, SUELO + 0.14, () => [0.95, 0.12]); } }
}
export async function crear(ctx) {
  const baja = ctx.calidad.nivel === 'baja', aniso = Math.min(baja ? 4 : 16, ctx.renderer.capabilities.getMaxAnisotropy());
  const grupo = new THREE.Group(), mascara = crearMascara();
  const horm = new Malla(), cer = new Malla(), metal = new Malla(), pil = new Malla(), vest = sala(ctx);
  losaOla(horm, cer, baja); losaRampa(horm, baja); muroEste(horm); muros(horm, metal); cortina(horm); jardineras(horm); oculos(horm); piezas(horm, contornos(mascara), baja);
  const portales = [], vid = cierreVidrio(horm, metal, pil, portales), puertas = crearPuertas(ctx, portales, SUELO); grupo.add(puertas.grupo);

  const mapaH = texturaHormigon(baja ? 512 : 1024, aniso); mapaH.repeat.setScalar(1 / 5);
  const [mapaC, normC] = texturasCeramica(baja ? 512 : 1024, aniso); for (const t of [mapaC, normC]) t.repeat.setScalar(1 / 10.24);
  const hormigon = (nombre, mas) => conAux(new THREE.MeshStandardMaterial({ name: nombre, color: 0xeae4e1, map: mapaH, roughness: 0.78 }), ctx, { juntas: true, luz: 1.25, tinte: '1.,.72,.45', extra: s => {
    // Al atardecer lo que mira hacia arriba recoge el cielo malva: el bisel queda claro y el faldón en sombra
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float crep=smoothstep(.2,.55,uNoche)*(1.-.72*smoothstep(.62,1.,uNoche)); vec3 Nw=inverseTransformDirection(normal,viewMatrix);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.27,.255,.36)*crep*smoothstep(-.15,.75,Nw.y)*vAux.x; }`);
    mas?.(s);
  } }), mHorm = hormigon('hormigon'), mPil = hormigon('hormigon-pilar', s => pilarDentro(s, vest.u));
  // El techo es cerámico; desde fuera, tras el vidrio y hacia el sur, solo se percibe el baño dorado
  const uDentro = { value: 0 };
  const mCer = conAux(new THREE.MeshStandardMaterial({ name: 'ceramica', map: mapaC, normalMap: normC, roughness: 0.24 }), ctx, { luz: 1, tinte: 'mix(vec3(.45,.6,.64),vec3(1.15,.74,.38),oro)', extra: s => {
    s.uniforms.uDentro = uDentro;
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uDentro; float oro;\nvoid main() {' + dentroPatios(0.1, [1, 2], `&&q.x>${X_SOMERO.toFixed(1)}`))
      .replace('#include <map_fragment>', '#include <map_fragment>\noro=(1.-vAux.z)*(1.-uDentro); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.6,.52,.42),oro);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.8,oro);')
      // Al techo interior no le llega sol directo (los pliegues que convergen podrían captarlo)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directDiffuse*=vAux.z; reflectedLight.directSpecular*=vAux.z;');
    ceramicaDentro(s, vest.u);
  } });
  const mMetal = conAux(new THREE.MeshStandardMaterial({ name: 'metal', color: 0xb3aea4, metalness: 0.45, roughness: 0.45 }), ctx, { luz: 1 });

  const malla = (g, m, nombre) => { const o = new THREE.Mesh(g.isBufferGeometry ? g : g.geometria(), m); o.name = nombre; grupo.add(o); return o; };
  sombra(malla(superficie(baja), materialSuelo(ctx, mascara.tex, aniso, baja ? 1024 : 2048), 'cubierta'), false, true);
  reflejable(sombra(malla(horm, mHorm, 'hormigon')));
  reflejable(sombra(malla(pil, mPil, 'pilares')));
  reflejable(sombra(malla(cer, mCer, 'soffit')));
  // La cubierta es una piel sin grosor: una copia ligera e invisible, medio metro más abajo, da su sombra
  const tapa = malla(superficie(true), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.DoubleSide }), 'sombra');
  tapa.position.y = -0.5; tapa.castShadow = true; tapa.customDepthMaterial = profundidad();
  sombra(malla(metal, mMetal, 'carpinteria'));
  const v = reflejable(sombra(malla(vid, materialVidrio(ctx, { nombre: 'vidrio', sondas: ['norte', 'sur'], paso: [-6, 26], modulo: MODULO, sala: vest.u }), 'vidrio'), false, false)); v.renderOrder = 5;

  return {
    grupo, alturaSoffit, vidrio: v,
    // Polígonos plantables que construye el edificio: tramo sur a cota de suelo y franja tras el bisel de la ola
    jardinerasSur: JARDINERAS.map(contorno => ({ contorno, y: COTA_TIERRA })),
    franjaBorde: { z0: FRANJA.z0, z1: FRANJA.z1, x0: z => bordeOla(z).x + 1.7, x1: z => bordeOla(z).x + anchoFranja(z), y: altura },
    actualizar(dt) {
      reflejos(ctx).actualizar(dt); vest.actualizar(); puertas.actualizar();
      // La cerámica se descubre entera al entrar bajo la cubierta
      const c = ctx.camara.position, bajo = c.z > F.Z_CRUCE && c.z < F.Z_SUR && c.y < altura(c.x, c.z) - 0.5;
      uDentro.value = bajo ? suave(0, 7, c.x - bordeOla(c.z).x) : 0;
    },
  };
}
// Descarta en el sombreador lo que cae dentro de los patios (polígonos convexos: un semiplano por lado)
function dentroPatios(orla, cuales = [0, 1, 2], extra = '') {
  const f = v => v.toFixed(4);
  return cuales.map(i => {
    const o = OCULOS[i], c = contornoPatio(i, orla), n = c.length;
    const lados = c.map((a, k) => { const b = c[(k + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let x = (b[1] - a[1]) / l, z = -(b[0] - a[0]) / l, d = x * a[0] + z * a[1]; if (x * o.x + z * o.z > d) { x = -x; z = -z; d = -d; } return `dot(q,vec2(${f(x)},${f(z)}))<${f(d)}`; });
    return `{ vec2 q=vMundo.xz; if(distance(q,vec2(${f(o.x)},${f(o.z)}))<${f(o.radio + 1)}${extra}&&${lados.join('&&')}) discard; }`;
  }).join('');
}
function recorte(s) { s.fragmentShader = s.fragmentShader.replace('void main() {', 'void main() {' + dentroPatios(0.12)); }
function profundidad() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.customProgramCacheKey = () => 'edificio-prof';
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundo=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;'); recorte(s);
  };
  return m;
}
