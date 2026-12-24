// Especies: esqueleto procedural (tronco, ramas, cúmulos de follaje) y su geometría en tres niveles de detalle.
// Unidades en metros a escala 1; origen en la base del tronco.
import * as THREE from 'three';
import { azar } from '../nucleo/util.js';
import { CAPA } from './vegetacion_texturas.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const limita = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const suave = (a, b, v) => { const t = limita((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const AUREO = 2.399963;

// Acumulador de geometría. aDatos = (capa de textura, luz interior, amplitud del viento, tono propio)
// aCarta = (punto sobre el que encoge la hoja, código de detalle). Código: 100 si es mata + 10 · nivel + escala con la que pasa al nivel siguiente; -1 = fijo
class Malla {
  p = []; n = []; u = []; d = []; i = []; c = []; centro = null; codigo = -1;
  vert(p, n, u, v, capa, luz, viento, tono) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.d.push(capa, luz, viento, tono); const q = this.centro; q ? this.c.push(q.x, q.y, q.z, this.codigo) : this.c.push(0, 0, 0, -1); return this.p.length / 3 - 1; }
  // Tubo cónico por una lista de puntos {p, r}
  tubo(ps, lados, capa, repU, mPorRep, luz = 1, viento0 = 0, viento1 = 0) {
    let largo = 0, previo = null; const X = V(), Z = V(), T = V(), N = V(), P = V();
    ps.forEach((q, k) => {
      T.subVectors(ps[Math.min(k + 1, ps.length - 1)].p, ps[Math.max(k - 1, 0)].p).normalize();
      X.set(1, 0, 0).addScaledVector(T, -T.x).normalize(); Z.crossVectors(X, T).normalize();
      if (k) largo += q.p.distanceTo(ps[k - 1].p);
      const fila = [], t = k / (ps.length - 1);
      for (let j = 0; j <= lados; j++) {
        const a = j / lados * Math.PI * 2; N.copy(X).multiplyScalar(Math.cos(a)).addScaledVector(Z, Math.sin(a)); P.copy(q.p).addScaledVector(N, q.r);
        fila.push(this.vert(P, N, j / lados * repU, largo / mPorRep, capa, typeof luz === 'function' ? luz(t) : luz, viento0 + (viento1 - viento0) * t, 0.5));
      }
      if (previo) for (let j = 0; j < lados; j++) this.i.push(previo[j], fila[j], previo[j + 1], previo[j + 1], fila[j], fila[j + 1]);
      previo = fila;
    });
  }
  // Tarjeta centrada en c con ejes ex, ey (semiejes); normales redondeadas alrededor de 'foco'
  carta(c, ex, ey, foco, redondez, nBase, capa, luz, viento, tono, espejo, codigo = -1, luzPie = luz) {
    const P = V(), N = V(), id = []; this.centro = c; this.codigo = codigo;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      P.copy(c).addScaledVector(ex, a).addScaledVector(ey, b); N.subVectors(P, foco).normalize().multiplyScalar(redondez).addScaledVector(nBase, 1 - redondez).normalize();
      id.push(this.vert(P, N, 0.5 + a * (espejo ? -0.49 : 0.49), 0.5 + b * 0.49, capa, b < 0 ? luzPie : luz, viento, tono));
    }
    this.centro = null;
    this.i.push(id[0], id[1], id[2], id[0], id[2], id[3]);
  }
  geometria() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aDatos', new THREE.Float32BufferAttribute(this.d, 4)); g.setAttribute('aCarta', new THREE.Float32BufferAttribute(this.c, 4));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
const curvaRama = (a, b, r0, r1, n, sube, r) => {
  const m = a.clone().lerp(b, 0.5); m.y += sube; m.x += (r() - 0.5) * 0.12 * a.distanceTo(b); m.z += (r() - 0.5) * 0.12 * a.distanceTo(b);
  return Array.from({ length: n + 1 }, (_, k) => { const t = k / n, u = 1 - t; return { p: V().addScaledVector(a, u * u).addScaledVector(m, 2 * u * t).addScaledVector(b, t * t), r: r0 + (r1 - r0) * t }; });
};

// Escala con la que una hoja de este nivel llega al siguiente: 0 si allí ya no existe. Así el cambio de malla no se nota
const codigoDe = (nivel, k, total, frac, crece, mata) => nivel > 1 ? -1 : (mata ? 100 : 0) + 10 * nivel + (k < Math.round(total * frac[nivel + 1]) ? crece[nivel + 1] / crece[nivel] : 0);

/* Árbol de copa: el esqueleto se calcula una vez y cada nivel usa un subconjunto de tarjetas más grandes.
   o: alto, tronco (altura de la cruz), grosor, rx/ry (radios de copa), hc (centro de copa), cumulos, rc (radio del cúmulo),
   cartas (por cúmulo), tam (semilado), capa, plano (copa aparasolada), ramas (principales), pies (troncos),
   agrupa (0 a 1: cuánto se juntan los cúmulos en torno a cada rama y dejan hueco entre ellas), tuerce (tronco retorcido), puas (brotes que se escapan) */
function arbol(o) {
  const r = azar(o.semilla), ramas = [], cartas = [], centro = V(0, o.hc, 0), cruz = [];
  const pies = o.pies || 1;
  for (let k = 0; k < pies; k++) {
    const a = k * AUREO + r(), sep = pies > 1 ? o.grosor * 1.6 : 0, abre = o.abre ?? 0.12;
    const base = V(Math.cos(a) * sep, -0.15, Math.sin(a) * sep), alto = V(Math.cos(a) * (sep * 2.2 + o.tronco * abre * (r() + 0.3)), o.tronco * (0.9 + 0.2 * r()), Math.sin(a) * (sep * 2.2 + o.tronco * abre * (r() + 0.3)));
    const ps = curvaRama(base, alto, o.grosor * (pies > 1 ? 0.7 : 1), o.grosor * 0.62, 6, 0, r); ps[0].r *= 1.55; ps[1].r *= 1.1;
    const sube = alto.clone().sub(ps[5].p).normalize(), R = ps[6].r;           // remate redondeado de la cruz
    ps.push({ p: alto.clone().addScaledVector(sube, R * 0.7), r: R * 0.72 }, { p: alto.clone().addScaledVector(sube, R * 1.1), r: 0.01 });
    if (o.tuerce) ps.forEach((q, i) => { const w = o.tuerce * o.grosor * Math.sin(Math.PI * Math.min(1, i / 6)); q.p.x += w * Math.sin(i * 1.5 + a * 3); q.p.z += w * Math.cos(i * 1.9 + a); q.r *= 1 + 0.12 * Math.sin(i * 2.3 + a); });
    ramas.push({ ps, nivel: 0 }); cruz.push(alto);
  }
  // Silueta irregular: cada copa se estira o encoge según la dirección y pierde algún cúmulo
  const f1 = r() * 6.283, f2 = r() * 6.283, irregular = o.irregular ?? 0.2, lobulo = (a, y) => 1 + irregular * (Math.sin(2 * a + f1) + 0.7 * Math.sin(3 * a + f2 + y * 2));
  const nr = o.ramas || 4, puntas = [], brazos = [], agrupa = o.agrupa ?? 0, bolas = [];
  for (let k = 0; k < nr; k++) {
    const ini = cruz[k % pies], a = k * AUREO * 1.02 + r() * 0.5, f = 0.42 + 0.2 * r();
    const fin = V(Math.cos(a) * o.rx * f, o.hc + o.ry * (o.plano ? -0.1 : 0.05 + 0.35 * r()) * (k % 2 ? 1 : 0.4), Math.sin(a) * o.rx * f);
    ramas.push({ ps: curvaRama(ini, fin, o.grosor * 0.52, o.grosor * 0.035, 5, -0.04 * o.alto, r), nivel: 1 }); puntas.push({ ini, fin });
    brazos.push({ a, largo: 1 + agrupa * (r() - 0.55) * 0.7, sube: agrupa * (r() - 0.5) * 0.55 });
  }
  for (let c = 0; c < o.cumulos; c++) {
    const t = (c + 0.5) / o.cumulos, y = 1 - 2 * t, h = Math.sqrt(1 - y * y); let a = c * AUREO + r() * 0.4;
    if (r() < (o.huecos ?? 0.14)) continue;
    let q = (c % 5 === 4 ? 0.34 : 0.72) * (0.82 + 0.38 * r()) * lobulo(a, y), alza = 0;
    if (agrupa) {                                             // se arrima a su rama y toma su largo y su altura
      let giro = 9, b = brazos[0]; for (const z of brazos) { const e = Math.atan2(Math.sin(a - z.a), Math.cos(a - z.a)); if (Math.abs(e) < Math.abs(giro)) { giro = e; b = z; } }
      a = b.a + giro * (1 - agrupa); q *= b.largo; alza = b.sube * h;
    }
    const pc = V(Math.cos(a) * h * q * o.rx, Math.min(0.86, y * q + alza) * o.ry, Math.sin(a) * h * q * o.rx);
    if (o.plano) { if (pc.y < 0) pc.y *= 0.3; } else if (pc.y < 0) pc.y *= o.faldon ?? 0.8;
    pc.add(centro);
    const rc = o.rc * (0.78 + 0.5 * r()), tono = r(); bolas.push({ pc, rc });
    let mejor = puntas[0]; for (const p of puntas) if (p.fin.distanceToSquared(pc) < mejor.fin.distanceToSquared(pc)) mejor = p;
    const nace = mejor.ini.clone().lerp(mejor.fin, 0.55 + 0.35 * r());
    ramas.push({ ps: curvaRama(nace, pc, o.grosor * 0.2, o.grosor * 0.05, 3, 0.12 * nace.distanceTo(pc), r), nivel: 2 });
    for (let j = 0; j < o.cartas; j++) {
      const yy = 1 - 2 * (j + 0.5) / o.cartas, hh = Math.sqrt(1 - yy * yy), aa = j * AUREO + c, dir = V(Math.cos(aa) * hh, yy, Math.sin(aa) * hh), pua = r() < (o.puas ?? 0.1) && yy > -0.4;
      const p = V(dir.x, dir.y * (o.achata ?? 0.8), dir.z).multiplyScalar(rc * (pua ? 1.02 + 0.28 * r() : 0.45 + 0.5 * r())).add(pc);
      const fuera = p.clone().sub(centro).divide(V(o.rx, o.ry, o.rx)).normalize();
      const nBase = dir.clone().multiplyScalar(0.5).addScaledVector(fuera, 0.7).add(V(0, 0.22, 0)).normalize();
      const cara = dir.clone().multiplyScalar(0.55).add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.7)).normalize();
      const arriba = p.clone().sub(pua ? pc : centro).normalize().multiplyScalar(0.8).add(V(r() - 0.5, r() * 0.7, r() - 0.5));
      const ex = V().crossVectors(arriba, cara).normalize(), ey = V().crossVectors(cara, ex), s = o.tam * (0.75 + 0.5 * r()) * (pua ? 0.85 : 1);
      cartas.push({ p, ex, ey, s, foco: pc, nBase, fuera, dir, tono: limita(tono * 0.6 + r() * 0.4), espejo: r() < 0.5, orden: r(), grano: 0.86 + 0.24 * r() });
    }
  }
  // Oclusión: cuánto follaje cruza la luz del cielo hasta cada hoja, en tres direcciones (arriba, en diagonal y hacia fuera)
  const D = V(), W = V();
  for (const c of cartas) {
    let cielo = 0;
    for (const [q, peso] of [[0, 0.42], [0.8, 0.36], [3, 0.22]]) {
      D.copy(c.fuera).multiplyScalar(q).add(V(0, 1, 0)).normalize(); let hondo = 0;
      for (const { pc, rc } of bolas) { W.subVectors(c.p, pc); const b = W.dot(D), e = b * b - W.lengthSq() + rc * rc; if (e > 0) { const f = Math.sqrt(e); hondo += Math.max(0, f - b) - Math.max(0, -f - b); } }
      cielo += peso * Math.exp(-(o.denso ?? 0.62) * hondo / o.rc);
    }
    c.luz = limita(0.1 + 1.05 * Math.pow(cielo, 0.75));
  }
  cartas.sort((a, b) => a.orden - b.orden);
  // `ligera`: en móvil el último nivel lleva menos hojas y más grandes
  return (nivel, ligera) => {
    const m = new Malla(), L = [[9, 6, 4], [6, 4, 3], [4, 3, 0]][nivel], frac = [1, o.medio ?? 0.68, ligera ? 0.24 : 0.38], crece = [1, 1.14, ligera ? 1.8 : 1.45];
    for (const { ps, nivel: n } of ramas) {
      if (!L[n]) continue;
      const q = nivel === 2 ? [ps[0], ps[Math.floor(ps.length / 2)], ps[n ? ps.length - 1 : 6]] : ps, rep = Math.max(1, Math.round(q[0].r * 5));
      m.tubo(q, L[n], CAPA.corteza, rep, 1.1, n === 0 ? 0.95 : n === 1 ? 0.7 : 0.5, 0, n === 2 ? 0.02 : 0);
    }
    const N = Math.round(cartas.length * frac[nivel]);
    for (let k = 0; k < N; k++) { const c = cartas[k], s = c.s * crece[nivel]; m.carta(c.p, c.ex.clone().multiplyScalar(s), c.ey.clone().multiplyScalar(s), c.foco, 0.3, c.nBase, o.capa, Math.min(1, c.luz * c.grano), 0.035, c.tono, c.espejo, codigoDe(nivel, k, cartas.length, frac, crece, false)); }
    return m.geometria();
  };
}

// Palmera datilera/canaria: hojas pinnadas arqueadas en V, repartidas en ángulo áureo de la más joven (arriba) a la más vieja
function palmera(o) {
  return nivel => {
    const r = azar(o.semilla), m = new Malla(), H = o.alto, lados = [14, 8, 5][nivel], tramos = [12, 6, 3][nivel];
    const eje = t => V(o.curva * Math.sin(t * 1.5) * H * 0.05, -0.1 + t * (H + 0.1), o.curva * t * t * H * 0.02);
    const pts = []; for (let k = 0; k <= tramos; k++) { const t = k / tramos; pts.push({ p: eje(t), r: o.grosor * (1 + 0.5 * Math.exp(-t * 16) + 0.34 * suave(0.88, 1, t)) }); }
    m.tubo(pts, lados, CAPA.estipe, 2, o.grosor * 7, t => 1 - 0.45 * suave(0.82, 1, t));
    const cima = eje(1), nh = o.hojas, quedan = [1, 0.82, 0.64], seg = [9, 5, 3][nivel], gordo = [1.04, 1.08, 1.14][nivel];
    for (let k = 0; k < nh; k++) {
      const t = (k + 0.5) / nh, az = k * AUREO + r() * 0.3, L = o.largo * (0.72 + 0.3 * Math.sin(Math.PI * Math.min(1, t * 1.25 + 0.12))) * (0.92 + 0.16 * r());
      const elev = 1.42 - 1.85 * t ** 0.92 + (r() - 0.5) * 0.2, cae = (0.95 + 0.5 * r()) * (1 - 0.35 * t), giro = (r() - 0.5) * 0.7, suerte = r(), rango = (k * 37 % nh) / nh;
      if (rango >= quedan[nivel]) continue;                    // cada nivel usa un subconjunto de las mismas hojas
      const H0 = V(Math.cos(az), 0, Math.sin(az)), lat0 = V(-H0.z, 0, H0.x), p = cima.clone().addScaledVector(H0, o.grosor * 0.8).add(V(0, 0.32 * (0.5 - t), 0));
      const seca = t > 0.93, tono = seca ? 1.6 : limita(0.15 + 0.6 * t + 0.25 * suerte);
      let previo = null; m.centro = p.clone(); m.codigo = nivel > 1 ? -1 : 10 * nivel + (rango < quedan[nivel + 1] ? 1 : 0);
      for (let j = 0; j <= seg; j++) {
        const s = j / seg, e = elev - cae * s ** 1.4, dir = H0.clone().multiplyScalar(Math.cos(e)).add(V(0, Math.sin(e), 0));
        if (j) p.addScaledVector(dir, L / seg);
        const g2 = giro * s, nor = V().crossVectors(lat0, dir).normalize(); if (nor.y < 0 && Math.abs(e) < 1.5) nor.negate();
        const lat = lat0.clone().multiplyScalar(Math.cos(g2)).addScaledVector(nor, Math.sin(g2)), n2 = nor.clone().multiplyScalar(Math.cos(g2)).addScaledVector(lat0, -Math.sin(g2));
        const w = o.ancho * gordo * (s < 0.98 ? 1 : 0.9), alza = 0.34 * w * (1 - 0.7 * s), esf = p.clone().sub(cima).normalize(), luz = limita((0.42 + 0.58 * suave(0, 0.5, s)) * (1 - 0.35 * suave(0.45, 1, t)));
        const v = 0.01 + 0.98 * s, viento = 0.09 * s * s, fila = [];
        for (const q of [-1, 0, 1]) fila.push(m.vert(p.clone().addScaledVector(lat, q * w).addScaledVector(n2, Math.abs(q) * alza), n2.clone().multiplyScalar(0.75).addScaledVector(lat, -q * 0.3).addScaledVector(esf, 0.45).normalize(), 0.5 + q * 0.49, v, CAPA.palma, luz, viento, tono));
        if (previo) for (const a of [0, 1]) m.i.push(previo[a], previo[a + 1], fila[a], previo[a + 1], fila[a + 1], fila[a]);
        previo = fila;
      }
      m.centro = null;
    }
    return m.geometria();
  };
}

// Washingtonia: estipe alto y fino, hojas de abanico y faldón seco
function washingtonia(o) {
  return nivel => {
    const r = azar(o.semilla), m = new Malla(), H = o.alto, tramos = [10, 5, 3][nivel], pts = [];
    const eje = t => V(o.curva * t * t * 0.5, -0.1 + t * (H + 0.1), o.curva * Math.sin(t * 2) * 0.2);
    for (let k = 0; k <= tramos; k++) { const t = k / tramos; pts.push({ p: eje(t), r: o.grosor * (1 - 0.32 * t + 0.6 * Math.exp(-t * 14)) }); }
    m.tubo(pts, [12, 7, 4][nivel], CAPA.estipeLiso, 1, 1.6, t => 1 - 0.4 * suave(0.85, 1, t));
    const cima = eje(1), nh = [46, 32, 18][nivel], k0 = [1, 1.12, 1.4][nivel];
    for (let k = 0; k < nh; k++) {
      const t = (k + 0.5) / nh, seca = t > 0.76, az = k * AUREO, e = seca ? -1.0 - 0.42 * r() : 1.35 - 2.1 * (t / 0.76) + (r() - 0.5) * 0.25, R = (seca ? 0.8 : 1.02) * o.radio * (0.9 + 0.2 * r());
      const H0 = V(Math.cos(az), 0, Math.sin(az)), lat = V(-H0.z, 0, H0.x), dir = H0.clone().multiplyScalar(Math.cos(e)).add(V(0, Math.sin(e), 0)), nor = V().crossVectors(lat, dir).normalize(); if (nor.y < 0) nor.negate();
      const ini = cima.clone().add(V(0, seca ? -0.35 - 0.9 * r() : 0.1, 0)).addScaledVector(H0, 0.12), w = R * 0.56 * k0, tono = seca ? 1.8 : limita(0.2 + 0.7 * t), filas = [];
      for (let j = 0; j <= 2; j++) {
        const s = j / 2, p = ini.clone().addScaledVector(dir, R * s).addScaledVector(V(0, -1, 0), (seca ? 0 : 0.26) * R * s * s);
        filas.push([-1, 0, 1].map(q => m.vert(p.clone().addScaledVector(lat, q * w).addScaledVector(nor, Math.abs(q) * -0.16 * R * s), nor.clone().multiplyScalar(0.6).addScaledVector(dir, 0.4).addScaledVector(lat, q * 0.4).normalize(), 0.5 + q * 0.49, 0.01 + 0.98 * s, CAPA.abanico, (0.5 + 0.5 * s) * (seca ? 0.72 : 1 - 0.3 * t), 0.06 * s, tono)));
      }
      for (let j = 0; j < 2; j++) for (const a of [0, 1]) m.i.push(filas[j][a], filas[j][a + 1], filas[j + 1][a], filas[j][a + 1], filas[j + 1][a + 1], filas[j + 1][a]);
    }
    return m.geometria();
  };
}

// Mata: cúpula irregular de tarjetas. tipo 'cupula' (arbusto), 'haz' (lavanda, gramíneas) o 'manto' (tapizante)
function mata(o) {
  const r = azar(o.semilla), n = o.cartas, foco = V(0, o.alto * 0.25, 0), cartas = [], frac = [1, 0.5, 0.24], crece = [1, 1.25, 1.55];
  const f1 = r() * 6.283, f2 = r() * 6.283, bulto = a => 1 + 0.16 * Math.sin(2 * a + f1) + 0.12 * Math.sin(3 * a + f2);   // planta irregular
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n, a = k * AUREO + r() * 0.5, orden = r();
    if (o.tipo === 'haz') {
      const d = Math.sqrt(t) * o.radio * 0.55, incl = 0.12 + 0.5 * t, H0 = V(Math.cos(a), 0, Math.sin(a)), g = a + Math.PI / 2 + (r() - 0.5) * 1.6, h = o.alto * (0.85 + 0.3 * r()) / 2;
      const ey = H0.clone().multiplyScalar(Math.sin(incl)).add(V(0, Math.cos(incl), 0)).multiplyScalar(h), ex = V(Math.cos(g), 0, Math.sin(g)).multiplyScalar(o.tam);
      cartas.push({ p: H0.clone().multiplyScalar(d).add(ey).add(V(0, -0.05, 0)), ex, ey, red: 0.35, nBase: V(H0.x * 0.4, 0.9, H0.z * 0.4), luz: 0.95, pie: 0.36, viento: 0.075, orden });
      continue;
    }
    if (o.tipo === 'cuelga') {
      const u = r(), w = (r() - 0.5) * 1.5, p = V(-0.45 + 1.35 * u, 0.24 * (1 - Math.abs(w)) - 0.62 * Math.max(0, u - 0.4) ** 1.4, w * o.radio), cara = V(0.4 + u * 0.7, 1 - 0.5 * u, w * 0.5).add(V(r() - 0.5, r() - 0.5, r() - 0.5)).normalize();
      const ex = V().crossVectors(V(1, -0.6, r() - 0.5), cara).normalize(), ey = V().crossVectors(cara, ex), s = o.tam * (0.75 + 0.45 * r());
      cartas.push({ p, ex: ex.multiplyScalar(s), ey: ey.multiplyScalar(s), red: 0.4, nBase: V(0.5, 0.8, w * 0.4).normalize(), luz: limita(0.6 + 0.4 * r()), viento: 0.02, orden });
      continue;
    }
    const manto = o.tipo === 'manto', y = manto ? 0.55 + 0.45 * r() : 1 - 1.02 * t, h = manto ? Math.sqrt(t) : Math.sqrt(Math.max(0, 1 - y * y)), q = (0.6 + 0.36 * r()) * (manto ? 1 : 0.86 + 0.14 * bulto(a));
    const dir = V(Math.cos(a) * h, y, Math.sin(a) * h), R = o.radio * (manto ? 0.9 : q) * bulto(a), p = V(dir.x * R, Math.max(o.tam * 0.42, y * o.alto * (manto ? 0.6 : q)), dir.z * R);
    const cara = manto ? V((r() - 0.5) * 0.9, 1, (r() - 0.5) * 0.9).normalize() : dir.clone().add(V(r() - 0.5, r() * 0.6, r() - 0.5).multiplyScalar(1.2)).normalize();
    const arriba = manto ? V(r() - 0.5, 0, r() - 0.5) : V(dir.x * 0.6 + (r() - 0.5) * 0.6, 0.9, dir.z * 0.6 + (r() - 0.5) * 0.6);
    const ex = V().crossVectors(arriba, cara).normalize(), ey = V().crossVectors(cara, ex), s = o.tam * (0.8 + 0.4 * r()), hondo = manto ? 1 : 0.55 + 0.45 * suave(0.6, 0.95, q);
    cartas.push({ p, ex: ex.multiplyScalar(s), ey: ey.multiplyScalar(s), red: 0.5, nBase: dir.clone().add(V(0, 0.5, 0)).normalize(), luz: limita((0.34 + 0.75 * p.y / o.alto) * hondo * (0.85 + 0.3 * r()) + (manto ? 0.25 : 0.06)), viento: manto ? 0.006 : 0.025, orden });
  }
  cartas.sort((a, b) => a.orden - b.orden); cartas.forEach(c => { c.tono = r(); c.espejo = r() < 0.5; });
  return nivel => {
    const m = new Malla(), N = Math.max(3, Math.round(n * frac[nivel])), s = crece[nivel];
    for (let k = 0; k < N; k++) { const c = cartas[k]; m.carta(c.p, c.ex.clone().multiplyScalar(s), c.ey.clone().multiplyScalar(o.tipo === 'haz' ? 1 : s), foco, c.red, c.nBase, o.capa, c.luz, c.viento, c.tono, c.espejo, codigoDe(nivel, k, n, frac, crece, true), c.pie ?? c.luz); }
    return m.geometria();
  };
}
// Varios ejemplares de una misma especie: otra semilla y otras proporciones, dentro del mismo volumen
const ejemplares = (o, ...cambios) => cambios.map(c => arbol({ ...o, ...c }));

// Tintes [r,g,b] multiplicativos (lineales): 'a' y 'b' son los extremos de la variación entre ejemplares
export const ESPECIES = {
  palmera: { gen: palmera({ semilla: 11, alto: 9, grosor: 0.27, hojas: 84, largo: 4.1, ancho: 0.54, curva: 1 }), tinte: [[0.52, 0.51, 0.4], [0.72, 0.65, 0.48]], arbol: true },
  washingtonia: { gen: washingtonia({ semilla: 12, alto: 13.5, grosor: 0.24, radio: 1.55, curva: 0.8 }), tinte: [[0.9, 0.95, 0.85], [1.1, 1.05, 0.95]], arbol: true },
  pino: { gen: arbol({ semilla: 13, agrupa: 0.35, alto: 8.5, tronco: 4.6, grosor: 0.24, rx: 3.9, ry: 1.7, hc: 6.7, cumulos: 26, rc: 1.05, cartas: 34, tam: 0.44, capa: CAPA.pino, plano: true, ramas: 6, achata: 0.62 }), tinte: [[0.85, 0.92, 0.85], [1.08, 1.05, 0.9]], arbol: true },
  olivo: { gen: ejemplares({ alto: 5, tronco: 1.3, grosor: 0.21, rx: 2.4, ry: 1.6, hc: 3.3, cumulos: 26, rc: 0.74, cartas: 52, tam: 0.27, irregular: 0.2, medio: 0.8, capa: CAPA.olivo, ramas: 5, faldon: 0.72, agrupa: 0.5, tuerce: 0.26, huecos: 0.1, achata: 0.7, puas: 0.16 },
    { semilla: 14 }, { semilla: 114, tronco: 1.05, ramas: 4, agrupa: 0.6, ry: 1.45, rx: 2.6 }, { semilla: 214, tronco: 1.5, ramas: 6, rx: 2.2, ry: 1.7, irregular: 0.28 }), tinte: [[0.78, 0.84, 0.76], [1.06, 1.05, 0.92]], arbol: true },
  olivo2: { gen: ejemplares({ alto: 5.4, tronco: 1.2, grosor: 0.17, rx: 2.5, ry: 1.5, hc: 3.15, cumulos: 27, rc: 0.72, cartas: 50, tam: 0.27, irregular: 0.24, medio: 0.8, capa: CAPA.olivo, ramas: 6, pies: 3, faldon: 0.75, agrupa: 0.5, tuerce: 0.3, achata: 0.7, huecos: 0.1, puas: 0.16 },
    { semilla: 24 }, { semilla: 124, pies: 2, ramas: 5, abre: 0.3 }), tinte: [[0.82, 0.92, 0.84], [1.08, 1.08, 0.94]], arbol: true },
  encina: { gen: ejemplares({ alto: 5.4, tronco: 1.7, grosor: 0.2, rx: 2.4, ry: 1.7, hc: 3.7, cumulos: 28, rc: 0.78, cartas: 54, tam: 0.26, irregular: 0.18, medio: 0.8, capa: CAPA.encina, ramas: 5, faldon: 0.7, agrupa: 0.42, huecos: 0.1, achata: 0.72, puas: 0.13 },
    { semilla: 15 }, { semilla: 115, ramas: 4, tronco: 1.45, rx: 2.6, ry: 1.5, agrupa: 0.55 }, { semilla: 215, ramas: 6, tronco: 1.85, rx: 2.15, ry: 1.8, irregular: 0.28 }), tinte: [[0.72, 0.84, 0.74], [1.04, 1.06, 0.84]], arbol: true },
  frondoso: { gen: arbol({ semilla: 16, agrupa: 0.25, alto: 8.2, tronco: 1.9, grosor: 0.42, rx: 4.4, ry: 3.3, hc: 5.0, cumulos: 44, rc: 1.35, cartas: 36, tam: 0.52, irregular: 0.13, capa: CAPA.frondoso, ramas: 7, faldon: 0.85 }), tinte: [[0.78, 0.86, 0.82], [1.06, 1.04, 0.88]], arbol: true },
  jacaranda: { gen: arbol({ semilla: 17, agrupa: 0.5, alto: 7, tronco: 2.2, grosor: 0.2, rx: 3.3, ry: 2.2, hc: 4.9, cumulos: 26, rc: 0.9, cartas: 31, tam: 0.42, irregular: 0.26, capa: CAPA.jacaranda, ramas: 6, faldon: 0.6 }), tinte: [[0.84, 0.74, 0.98], [0.98, 0.86, 1.1]], arbol: true },
  tipuana: { gen: arbol({ semilla: 18, agrupa: 0.45, alto: 6.5, tronco: 1.9, grosor: 0.2, rx: 3.0, ry: 2.1, hc: 4.4, cumulos: 26, rc: 0.9, cartas: 34, tam: 0.40, irregular: 0.26, capa: CAPA.tipuana, ramas: 5, faldon: 0.65 }), tinte: [[1.08, 1.16, 0.88], [1.35, 1.3, 0.92]], arbol: true },
  // Arbolito de alcorque: copa redonda y clara sobre tronco visible
  alineacion: { gen: arbol({ semilla: 19, alto: 5.2, tronco: 2.0, grosor: 0.13, rx: 2.15, ry: 1.45, hc: 3.8, cumulos: 24, rc: 0.62, cartas: 34, tam: 0.3, irregular: 0.24, capa: CAPA.encina, ramas: 5, faldon: 0.55, agrupa: 0.45, huecos: 0.1 }), tinte: [[0.88, 0.98, 0.84], [1.12, 1.1, 0.84]], arbol: true },
  // Arbolito de la plaza: copa ancha, tendida y calada
  plaza: { gen: ejemplares({ alto: 7.2, tronco: 2.1, grosor: 0.17, rx: 3.9, ry: 2.3, hc: 4.75, cumulos: 50, rc: 0.86, cartas: 46, tam: 0.24, irregular: 0.2, huecos: 0.16, medio: 1, capa: CAPA.encina, ramas: 7, faldon: 0.62, agrupa: 0.5, achata: 0.66, puas: 0.16 },
    { semilla: 41 }, { semilla: 141, ramas: 5, agrupa: 0.6, rx: 4.1, ry: 2.0, irregular: 0.28 }, { semilla: 241, ramas: 6, rx: 3.6, ry: 2.5, tronco: 1.8, irregular: 0.32 }), tinte: [[1.0, 1.06, 0.84], [1.2, 1.14, 0.86]], arbol: true },
  // Arbolito joven de la rampa: copa estrecha y ligera
  esbelto: { gen: arbol({ semilla: 42, agrupa: 0.25, alto: 5.3, tronco: 1.35, grosor: 0.08, rx: 1.5, ry: 1.85, hc: 3.4, cumulos: 24, rc: 0.56, cartas: 28, tam: 0.22, irregular: 0.2, huecos: 0.16, medio: 1, capa: CAPA.frondoso, ramas: 6, faldon: 0.9 }), tinte: [[1.3, 1.36, 1.05], [1.55, 1.5, 1.1]], arbol: true },
  // Ficus viejo: copa enorme de cúmulos apretados
  ficus: { gen: arbol({ semilla: 43, agrupa: 0.18, alto: 11.6, tronco: 2.3, grosor: 0.62, denso: 0.26, rx: 7.8, ry: 5.0, hc: 6.7, cumulos: 110, rc: 1.75, cartas: 56, tam: 0.44, irregular: 0.1, huecos: 0.05, medio: 1, capa: CAPA.frondoso, ramas: 9, faldon: 0.95 }), tinte: [[1.14, 1.12, 0.84], [1.32, 1.24, 0.88]], arbol: true },
  naranjo: { gen: arbol({ semilla: 20, alto: 3.1, tronco: 1.15, grosor: 0.075, rx: 1.05, ry: 1.05, hc: 2.1, cumulos: 14, rc: 0.42, cartas: 28, tam: 0.24, irregular: 0.24, capa: CAPA.naranjo, ramas: 4, faldon: 0.75 }), tinte: [[0.85, 0.92, 0.86], [1.1, 1.05, 0.9]], arbol: true },
  // Madroño de varios troncos: copa tendida y densa sobre pies desnudos (jardineras del alzado sur)
  madrono: { gen: arbol({ semilla: 21, agrupa: 0.35, alto: 4.4, tronco: 1.25, grosor: 0.095, rx: 2.0, ry: 1.5, hc: 2.95, cumulos: 40, rc: 0.62, cartas: 22, tam: 0.27, capa: CAPA.madrono, ramas: 9, pies: 5, abre: 0.5, faldon: 0.6, irregular: 0.2, huecos: 0.22 }), tinte: [[1.0, 1.08, 0.94], [1.24, 1.2, 0.98]], arbol: true },
  // Arbolito alto de hoja grande y copa abierta
  laurel: { gen: arbol({ semilla: 23, agrupa: 0.3, alto: 6.6, tronco: 1.9, grosor: 0.1, rx: 1.6, ry: 2.2, hc: 4.35, cumulos: 46, rc: 0.66, cartas: 17, tam: 0.29, capa: CAPA.madrono, ramas: 10, pies: 2, abre: 0.3, faldon: 0.9, irregular: 0.28, huecos: 0.28 }), tinte: [[1.0, 1.08, 0.9], [1.24, 1.2, 0.94]], arbol: true },
  albizia: { gen: arbol({ semilla: 25, agrupa: 0.4, alto: 6, tronco: 1.9, grosor: 0.15, rx: 3.2, ry: 1.5, hc: 4.5, cumulos: 24, rc: 0.85, cartas: 30, tam: 0.42, capa: CAPA.albizia, plano: true, ramas: 7, achata: 0.7, irregular: 0.22 }), tinte: [[0.95, 0.98, 0.92], [1.05, 1.04, 0.94]], arbol: true },

  lentisco: { gen: mata({ semilla: 31, tipo: 'cupula', radio: 0.95, alto: 1.15, cartas: 44, tam: 0.33, capa: CAPA.lentisco }), tinte: [[0.8, 0.88, 0.8], [1.1, 1.06, 0.86]] },
  romero: { gen: mata({ semilla: 32, tipo: 'cupula', radio: 0.75, alto: 0.8, cartas: 30, tam: 0.3, capa: CAPA.olivo }), tinte: [[0.8, 0.82, 0.7], [1.02, 0.99, 0.84]] },
  santolina: { gen: mata({ semilla: 33, tipo: 'cupula', radio: 0.62, alto: 0.6, cartas: 26, tam: 0.26, capa: CAPA.santolina }), tinte: [[0.9, 0.9, 0.86], [1.12, 1.06, 0.9]] },
  adelfa: { gen: mata({ semilla: 34, tipo: 'cupula', radio: 1.05, alto: 1.7, cartas: 46, tam: 0.42, capa: CAPA.adelfa }), tinte: [[0.84, 0.86, 0.72], [1.06, 1.0, 0.84]] },
  // Matas grandes de los macizos: retama amarilla y jara blanca
  retama: { gen: mata({ semilla: 44, tipo: 'cupula', radio: 1.15, alto: 1.6, cartas: 54, tam: 0.38, capa: CAPA.retama }), tinte: [[0.62, 0.72, 0.6], [0.84, 0.86, 0.66]] },
  jara: { gen: mata({ semilla: 45, tipo: 'cupula', radio: 1.1, alto: 1.5, cartas: 50, tam: 0.38, capa: CAPA.jara }), tinte: [[0.9, 0.95, 0.9], [1.1, 1.06, 1.0]] },
  lavanda: { gen: mata({ semilla: 35, tipo: 'haz', radio: 0.6, alto: 0.72, cartas: 20, tam: 0.36, capa: CAPA.lavanda }), tinte: [[0.95, 0.92, 0.9], [1.2, 1.1, 1.05]] },
  graminea: { gen: mata({ semilla: 36, tipo: 'haz', radio: 0.55, alto: 0.95, cartas: 16, tam: 0.42, capa: CAPA.graminea }), tinte: [[0.85, 0.9, 0.8], [1.15, 1.06, 0.9]] },
  // Romero rastrero que cuelga sobre el canto: se tumba hacia +x
  colgante: { gen: mata({ semilla: 38, tipo: 'cuelga', radio: 0.6, alto: 0.5, cartas: 22, tam: 0.27, capa: CAPA.olivo }), tinte: [[0.76, 0.88, 0.82], [1.0, 1.04, 0.96]] },
  tapizante: { gen: mata({ semilla: 37, tipo: 'manto', radio: 1.35, alto: 0.34, cartas: 26, tam: 0.42, capa: CAPA.tapizante }), tinte: [[0.8, 0.86, 0.78], [1.16, 1.06, 0.86]] },
};
