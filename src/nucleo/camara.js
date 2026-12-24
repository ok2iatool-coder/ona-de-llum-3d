// Cámara de la maqueta: órbita con inercia, zoom hacia el puntero, desplazamiento, límites,
// encuadres que se adaptan a la pantalla, transiciones y vuelo inicial.
import * as THREE from 'three';
import { dentro } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const RAD = Math.PI / 180, limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const mezcla = (a, b, k) => a + (b - a) * k;
const suave = t => t * t * t * (t * (6 * t - 15) + 10);                        // aceleración y frenada nulas en los extremos
const vueltaCorta = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const ARRIBA = V(0, 1, 0);

// Volúmenes que la cámara no atraviesa: [contorno, alto]. `alturas.otros` añade los que no son huellas del mapa
const volumenes = (datos, alturas) => [...Object.entries(datos.huellas).map(([k, p]) => [p, alturas[k] ?? 12]), ...(alturas.otros ?? [])];

// Mapa de alturas mínimas: volúmenes sólidos ensanchados con una falda inclinada,
// de modo que al rodear el edificio la cámara sube con suavidad en vez de saltar.
function mapaAlturas(ctx, alturas) {
  const { forma, datos } = ctx, P = 2.5, X0 = -300, Z0 = -300, NX = 240, NZ = 370, FALDA = 1.8;
  const h = new Float32Array(NX * NZ), casas = volumenes(datos, alturas);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = X0 + i * P, z = Z0 + j * P;
    let y = dentro(datos.contorno, x, z) ? forma.SUELO : 0;
    y = Math.max(y, forma.alturaCubierta(x, z) ?? 0);
    if (dentro(forma.PABELLON.techo, x, z) || dentro(forma.PABELLON.base, x, z)) y = forma.PABELLON.yTecho;
    for (const [p, alto] of casas) if (dentro(p, x, z)) y = Math.max(y, alto);
    h[j * NX + i] = y;
  }
  const r = P * FALDA, d = r * Math.SQRT2;
  const pasa = (i, j, s) => {                                                   // transformada de distancia en dos pasadas
    const k = j * NX + i; let y = h[k];
    const ve = (a, b, c) => { if (a >= 0 && a < NX && b >= 0 && b < NZ) y = Math.max(y, h[b * NX + a] - c); };
    ve(i - s, j, r); ve(i, j - s, r); ve(i - s, j - s, d); ve(i + s, j - s, d); h[k] = y;
  };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) pasa(i, j, 1);
  for (let j = NZ - 1; j >= 0; j--) for (let i = NX - 1; i >= 0; i--) pasa(i, j, -1);
  return (x, z) => {
    const u = limitar((x - X0) / P, 0, NX - 1.001), v = limitar((z - Z0) / P, 0, NZ - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * NX + i;
    return mezcla(mezcla(h[k], h[k + 1], a), mezcla(h[k + NX], h[k + NX + 1], a), b);
  };
}

// ¿Está este punto dentro de algo opaco? Prueba analítica para ocultar los marcadores.
function crearTapado(ctx, alturas) {
  const { forma, datos } = ctx, casas = volumenes(datos, alturas);
  const cima = Math.max(forma.PABELLON.yTecho, ...casas.map(c => c[1]));
  const solido = (x, y, z) => {
    if (y < 0) return true;
    const c = forma.alturaCubierta(x, z);
    if (c !== null) {
      if (y < c - 0.4 && (y > c - forma.GROSOR || x > forma.bordeOeste(z).x + 9)) return true;
      if (y > forma.PABELLON.yBase && y < forma.PABELLON.yTecho - 0.4 && dentro(forma.PABELLON.base, x, z)) return true;
    }
    for (const [p, alto] of casas) if (y < alto - 0.5 && dentro(p, x, z)) return true;
    return false;
  };
  return (de, a) => {
    const d = de.distanceTo(a), n = 56;
    // Solo importa el tramo en el que el rayo va por debajo del volumen más alto
    const alto = cima + 2, t0 = de.y > alto ? (de.y - alto) / (de.y - a.y) : 0, t1 = 1 - Math.min(0.5, 3 / d);
    for (let i = 0; i < n; i++) {
      const t = mezcla(t0, t1, i / (n - 1));
      if (t <= t1 && solido(mezcla(de.x, a.x, t), mezcla(de.y, a.y, t), mezcla(de.z, a.z, t))) return true;
    }
    return false;
  };
}

export function crearCamara(ctx, cfg, alturas, { margenes, alTocar } = {}) {
  const { camara, lienzo, forma } = ctx;
  const suelo = mapaAlturas(ctx, alturas), tapado = crearTapado(ctx, alturas), MARGEN = 1.5;
  const altoMin = (x, z) => suelo(x, z) + MARGEN;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  // Estado: objetivo t, giro az, ángulo desde la vertical po, distancia d y campo de visión
  const act = { t: V(), az: 0, po: 1, d: 500, fov: 30, dentro: false }, meta = { t: V(), az: 0, po: 1, d: 500, fov: 30, dentro: false };
  // Dentro del vestíbulo la cámara camina: el objetivo va a medio metro del ojo y girar es mirar alrededor
  const D_OJO = 0.5, libre = (x, z) => ctx.modulos.interior?.libre?.(x, z, 0.7) ?? true;
  const velo = document.createElement('div'); velo.style.cssText = 'position:fixed;inset:0;background:#0d1013;opacity:0;pointer-events:none;transition:opacity .32s ease;z-index:1'; lienzo.after(velo);
  let cambio = 0, cruzando = false, luzDentro = false;
  const inercia = { az: 0, po: 0, x: 0, z: 0 };
  let paso = null, vuelo = null, fin = null;

  const copiar = (a, b) => { a.t.copy(b.t); a.az = b.az; a.po = b.po; a.d = b.d; a.fov = b.fov; a.dentro = !!b.dentro; };
  const situar = (s, v = V()) => v.setFromSphericalCoords(s.d, s.po, s.az).add(s.t);
  function estado(pos, t, fov) {
    const e = new THREE.Spherical().setFromVector3(pos.clone().sub(t));
    return { t: t.clone(), az: e.theta, po: e.phi, d: e.radius, fov };
  }

  // ---- Encuadres ----
  const bordes = () => {                                                        // márgenes de la interfaz, en tangentes normalizadas
    const m = margenes?.() ?? { arriba: 0, abajo: 0, izq: 0, der: 0 }, w = innerWidth, h = innerHeight;
    return { i: -1 + 2 * m.izq / w, d: 1 - 2 * m.der / w, b: -1 + 2 * m.abajo / h, a: 1 - 2 * m.arriba / h, asp: w / h };
  };
  function ejes(dir) {                                                          // dir: de la escena hacia la cámara
    const f = dir.clone().negate().normalize(), r = f.clone().cross(ARRIBA).normalize();
    return { f, r, u: r.clone().cross(f) };
  }
  // Dirección fija: distancia y centro exactos para que quepan todos los puntos
  function encuadrarDir(puntos, dir, fov, holgura = 1) {
    const B = bordes(), e = ejes(dir), tv = Math.tan(fov * RAD / 2), th = tv * B.asp;
    let mx = -1e9, nx = 1e9, my = -1e9, ny = 1e9, zs = 0;
    for (const p of puntos) {
      const x = p.dot(e.r), y = p.dot(e.u), z = p.dot(e.f); zs += z / puntos.length;
      mx = Math.max(mx, x - B.d * th * z); nx = Math.min(nx, x - B.i * th * z);
      my = Math.max(my, y - B.a * tv * z); ny = Math.min(ny, y - B.b * tv * z);
    }
    const D = Math.max((mx - nx) / (th * (B.d - B.i)), (my - ny) / (tv * (B.a - B.b))) * holgura;
    let cx = (mx - B.d * th * D + nx - B.i * th * D) / 2, cy = (my - B.a * tv * D + ny - B.b * tv * D) / 2;
    for (let k = 0; k < 12; k++) {                                              // centra lo proyectado en el hueco libre
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const p of puntos) { const z = p.dot(e.f) + D, x = (p.dot(e.r) - cx) / z, y = (p.dot(e.u) - cy) / z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      cx += ((x0 + x1) / 2 - th * (B.i + B.d) / 2) * (zs + D); cy += ((y0 + y1) / 2 - tv * (B.a + B.b) / 2) * (zs + D);
    }
    const pos = V().addScaledVector(e.r, cx).addScaledVector(e.u, cy).addScaledVector(e.f, -D);
    // El objetivo queda a la altura del muelle, para que al orbitar la pieza gire sobre sí misma
    let d = zs + D; if (e.f.y < -0.12) d = limitar((pos.y - 6) / -e.f.y, d * 0.6, d * 1.4);
    d = limitar(d, cfg.distMin, cfg.distMax);
    return estado(pos, pos.clone().addScaledVector(e.f, d), fov);
  }
  // Cámara fija: giro y campo de visión para que quepan los puntos, dentro de unos límites
  function encuadrarPos(puntos, pos, [fMin, fMax]) {
    const B = bordes(), c = puntos.reduce((s, p) => s.addScaledVector(p, 1 / puntos.length), V());
    // El giro horizontal es la bisectriz de los puntos extremos: estable incluso con ángulos muy abiertos
    const g0 = Math.atan2(c.x - pos.x, c.z - pos.z), gs = puntos.map(p => vueltaCorta(Math.atan2(p.x - pos.x, p.z - pos.z) - g0));
    const giro = g0 + (Math.min(...gs) + Math.max(...gs)) / 2;
    let dir = V(), subida = 0, fov = fMin;
    for (let k = 0; k < 16; k++) {
      dir.set(-Math.sin(giro) * Math.cos(subida), -Math.sin(subida), -Math.cos(giro) * Math.cos(subida));
      const e = ejes(dir); let x = 0, y0 = 1e9, y1 = -1e9;
      for (const p of puntos) {
        const v = p.clone().sub(pos), z = Math.max(1, v.dot(e.f)), y = v.dot(e.u) / z;
        x = Math.max(x, Math.abs(v.dot(e.r) / z)); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      const tv = Math.max((y1 - y0) / (B.a - B.b), x / (B.asp * Math.min(B.d, -B.i)));
      fov = limitar(2 * Math.atan(tv) / RAD, fMin, fMax);
      subida += ((y0 + y1) / 2 - Math.tan(fov * RAD / 2) * (B.a + B.b) / 2) * 0.6;
    }
    return estado(pos, pos.clone().addScaledVector(dir, -limitar(pos.distanceTo(c), cfg.distMin, cfg.distMax)), fov);
  }
  // Cámara fija que mira a un punto y abarca siempre el mismo ángulo a lo ancho (`ancho`, en grados)
  function encuadrarHacia(punto, pos, ancho, [fMin, fMax], apoyo) {
    const B = bordes(), fov = limitar(2 * Math.atan(2 * Math.tan(ancho * RAD / 2) / (B.asp * (B.d - B.i))) / RAD, fMin, fMax);
    if (!apoyo) return encuadrarPos([punto], pos, [fov, fov]);
    // `apoyo`: ese punto queda justo sobre la barra inferior, así lo que hay por debajo no se ve
    const lejos = Math.hypot(punto.x - pos.x, punto.z - pos.z), a = Math.atan2(punto.x - pos.x, punto.z - pos.z);
    const s = Math.atan2(apoyo.y - pos.y, Math.hypot(apoyo.x - pos.x, apoyo.z - pos.z)) - Math.atan(B.b * Math.tan(fov * RAD / 2));
    return estado(pos, pos.clone().add(V(Math.sin(a), Math.tan(s), Math.cos(a)).multiplyScalar(lejos)), fov);
  }
  const vec = ([x, y, z]) => V(x, y === 'techo' ? forma.PABELLON.yTecho : y ?? forma.alturaCubierta(x, z) ?? forma.SUELO, z);
  function resolver(vista) {                                                    // vista de proyecto.js -> estado de cámara
    const v = innerHeight > innerWidth ? { ...vista, ...vista.vertical } : vista;
    if (v.dentro) {
      const p = V(...v.pos), B = bordes(), fov = limitar(2 * Math.atan(Math.tan(v.ancho * RAD / 2) / B.asp) / RAD, ...v.campo);
      return Object.assign(estado(p, p.clone().add(V(...v.hacia).sub(p).setLength(D_OJO)), fov), { dentro: true });
    }
    if (v.ancla) {
      const c = vec(v.ancla), q = v.radio, e = ejes(V(...v.dir));
      return encuadrarDir([[1, 0], [-1, 0], [0, 0.62], [0, -0.62]].map(([a, b]) => c.clone().addScaledVector(e.r, a * q).addScaledVector(e.u, b * q)), V(...v.dir), 32);
    }
    const fija = () => { const p = vec(v.pos); p.y = Math.max(p.y + (v.ojo ?? 0), altoMin(p.x, p.z)); return p; };
    if (v.hacia) return encuadrarHacia(vec(v.hacia), fija(), v.ancho, v.campo, v.apoyo && vec(v.apoyo));
    const pts = v.encuadre === 'placa' ? [...ctx.datos.placa, ...ctx.datos.contorno].flatMap(([x, z]) => [V(x, 0, z), V(x, -8, z)]) : v.encuadre.map(vec);
    if (v.dir) return encuadrarDir(pts, V(...v.dir), v.fov, v.holgura);
    return encuadrarPos(pts, fija(), v.campo);
  }

  // ---- Movimiento ----
  function parar() { inercia.az = inercia.po = inercia.x = inercia.z = 0; }
  function irA(vista, { inmediato = false, tras } = {}) {
    const b = resolver(vista), turno = ++cambio; vuelo = null; parar(); fin = tras ?? null;
    if (!inmediato && !!b.dentro !== act.dentro) {                               // entrar o salir: fundido, sin atravesar paredes
      paso = null; copiar(meta, act); cruzando = true; velo.style.opacity = 1;
      setTimeout(() => { if (turno !== cambio) return; irA(vista, { inmediato: true, tras }); setTimeout(() => { velo.style.opacity = 0; cruzando = false; }, 160); }, 340);
      return;
    }
    if (cruzando) { cruzando = false; velo.style.opacity = 0; }
    if (inmediato || quieto.matches) { copiar(meta, b); copiar(act, b); paso = null; fin?.(); fin = null; return; }
    const a = { ...act, t: act.t.clone() }, giro = vueltaCorta(b.az - a.az);
    b.az = a.az + giro;
    const viaje = situar(a).distanceTo(situar(b)) / Math.max(60, Math.min(a.d, b.d) + 0.25 * Math.max(a.d, b.d));
    copiar(meta, b);
    paso = { a, b, s: 0, dur: limitar(1.3 + 0.55 * viaje + 0.35 * Math.abs(giro), 1.4, 3.4), arco: limitar(0.12 * viaje + 0.16 * Math.abs(giro), 0, 0.55) };
  }
  function avanzarPaso(dt) {
    const { a, b, dur, arco } = paso; paso.s = Math.min(1, paso.s + dt / dur);
    const e = suave(paso.s), k = Math.sin(Math.PI * e);
    act.t.lerpVectors(a.t, b.t, e); act.az = mezcla(a.az, b.az, e); act.fov = mezcla(a.fov, b.fov, e);
    act.d = Math.exp(mezcla(Math.log(a.d), Math.log(b.d), e)) * (1 + 0.25 * arco * k);
    const po = mezcla(a.po, b.po, e); act.po = po - Math.min(arco * k, Math.max(0, po - 0.35));
    if (paso.s >= 1) { paso = null; const f = fin; fin = null; f?.(); }
  }

  // Vuelo: curva de Hermite por claves con tiempos desiguales; sale y llega parado
  function volar(def, vistaFinal, tras) {
    const b = resolver(vistaFinal), pf = situar(b);
    const ks = [...def.claves.map(([t, p, o, f]) => [t, ...p, ...o, f]), [def.duracion, ...pf.toArray(), ...b.t.toArray(), b.fov]];
    const tang = ks.map((k, i) => k.map((_, c) => {
      if (i === 0) return (ks[1][c] - k[c]) / (ks[1][0] - k[0]) * 0.5;
      if (i === ks.length - 1) return 0;
      const h0 = k[0] - ks[i - 1][0], h1 = ks[i + 1][0] - k[0];
      return ((k[c] - ks[i - 1][c]) / h0 * h1 + (ks[i + 1][c] - k[c]) / h1 * h0) / (h0 + h1);
    }));
    vuelo = { ks, tang, t: 0, b }; paso = null; parar(); fin = tras; avanzarVuelo(0);
  }
  function avanzarVuelo(dt) {
    const { ks, tang, b } = vuelo; vuelo.t = Math.min(ks.at(-1)[0], vuelo.t + dt);
    let i = 0; while (i < ks.length - 2 && vuelo.t > ks[i + 1][0]) i++;
    const h = ks[i + 1][0] - ks[i][0], s = (vuelo.t - ks[i][0]) / h, s2 = s * s, s3 = s2 * s;
    const v = c => ks[i][c] * (2 * s3 - 3 * s2 + 1) + h * tang[i][c] * (s3 - 2 * s2 + s) + ks[i + 1][c] * (3 * s2 - 2 * s3) + h * tang[i + 1][c] * (s3 - s2);
    copiar(act, estado(V(v(1), v(2), v(3)), V(v(4), v(5), v(6)), v(7)));
    if (vuelo.t >= ks.at(-1)[0]) { vuelo = null; copiar(act, b); copiar(meta, b); const f = fin; fin = null; f?.(); }
  }

  // El usuario toma el mando: la cámara sigue desde donde está
  function tomar() { if (paso || vuelo) { paso = vuelo = null; fin = null; copiar(meta, act); } alTocar?.(); }
  // Lleva la meta dentro de los límites (radio, alturas, ángulos)
  const PASO_V = V();
  function andar(adelante, lado) {                                              // metros por el suelo de la sala; al tocar algo, resbala
    const p = situar(meta), s = Math.sin(meta.az), c = Math.cos(meta.az), n = Math.max(1, Math.ceil(Math.hypot(adelante, lado) / 0.3));
    for (let i = 0; i < n; i++) {
      const dx = (-s * adelante + c * lado) / n, dz = (-c * adelante - s * lado) / n;
      if (libre(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; meta.t.x += dx; meta.t.z += dz; }
      else if (libre(p.x + dx, p.z)) { p.x += dx; meta.t.x += dx; }
      else if (libre(p.x, p.z + dz)) { p.z += dz; meta.t.z += dz; }
    }
  }
  function mirarDentro(px, py) {
    const k = 2.1 / Math.min(innerHeight, 900) * Math.tan(meta.fov * RAD / 2) / Math.tan(30 * RAD), p = situar(meta);
    meta.az += px * k; meta.po = limitar(meta.po + py * k, 0.75, 2.45); meta.d = D_OJO; meta.t.copy(p).sub(PASO_V.setFromSphericalCoords(D_OJO, meta.po, meta.az));
  }
  function acotar() {
    if (meta.dentro) return;
    const [cx, cz] = cfg.centro, dx = meta.t.x - cx, dz = meta.t.z - cz, r = Math.hypot(dx, dz);
    if (r > cfg.radio) { meta.t.x = cx + dx * cfg.radio / r; meta.t.z = cz + dz * cfg.radio / r; }
    meta.t.y = limitar(meta.t.y, ...cfg.yObjetivo); meta.d = limitar(meta.d, cfg.distMin, cfg.distMax * 2); meta.po = limitar(meta.po, 0.06, 1.75);
    const p = V();
    for (let i = 0; i < 4; i++) {
      situar(meta, p); const falta = altoMin(p.x, p.z) - p.y;
      if (falta <= 0.01) break;
      const c = (p.y + falta - meta.t.y) / meta.d;
      if (c < 0.98) meta.po = Math.acos(limitar(c, -1, 0.98)); else { meta.po = 0.2; meta.d = Math.max(meta.d, (p.y + falta - meta.t.y) / 0.98); }
    }
  }
  function girar(px, py) {
    if (meta.dentro) return mirarDentro(px, py);
    const k = 2.6 / Math.min(innerHeight, 900); meta.az -= px * k; meta.po -= py * k * 0.8; acotar();
  }
  function desplazar(px, py) {                                                  // la escena acompaña al puntero
    if (meta.dentro) return andar(py * 0.022, -px * 0.014);
    const m = 2 * meta.d * Math.tan(meta.fov * RAD / 2) / innerHeight, s = Math.sin(meta.az), c = Math.cos(meta.az);
    const elev = Math.PI / 2 - meta.po, rasante = 1 - THREE.MathUtils.smoothstep(elev, 0.08, 0.4), av = -py * m * Math.min(2.5, 1 / Math.max(0.05, Math.sin(elev))) * (1 - rasante);
    meta.t.x += -px * m * c + av * s; meta.t.z += px * m * s + av * c; meta.t.y += py * m * rasante; acotar();
  }
  // Altura del sólido en un punto: agua, muelle, cubierta, pabellón o edificio vecino
  const casas = volumenes(ctx.datos, alturas);
  const cima = Math.max(forma.PABELLON.yTecho, ...casas.map(c => c[1]));
  function solidoEn(x, z) {
    const c = forma.alturaCubierta(x, z);
    if (c !== null) return dentro(forma.PABELLON.techo, x, z) || dentro(forma.PABELLON.base, x, z) ? forma.PABELLON.yTecho : c;
    for (const [p, alto] of casas) if (dentro(p, x, z)) return alto;
    return dentro(ctx.datos.contorno, x, z) ? forma.SUELO : 0;
  }
  const rayo = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function bajoPuntero(x, y) {                                                  // primer punto de la maqueta bajo el puntero
    rayo.setFromCamera(ndc.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camara);
    const o = rayo.ray.origin, d = rayo.ray.direction, p = V(), lejos = meta.d * 2.5;
    // Se empieza a 1 m: a ras de agua, el propio ojo no cuenta como punto señalado
    let t = Math.max(1, d.y < 0 ? (o.y - cima - 2) / -d.y : 0);
    for (let i = 0; i < 260 && t < lejos; i++) {
      p.copy(o).addScaledVector(d, t);
      const alto = p.y - solidoEn(p.x, p.z);
      if (alto < 0.2) return p;
      t += limitar(alto * 0.6, 0.5, 4);                                         // paso corto: no salta el pabellón ni los vecinos
    }
    return o.clone().addScaledVector(d, meta.d);
  }
  function acercar(f, x, y) {                                                   // escala alrededor del punto señalado
    if (meta.dentro) return andar(-Math.log(f) * 5, 0);
    // Con teleobjetivo se limita por lo que abarca el cuadro, no por los metros
    const tele = Math.max(1, Math.tan(15 * RAD) / Math.tan(meta.fov * RAD / 2));
    const d = limitar(meta.d * f, cfg.distMin * tele, cfg.distMax * tele), k = d / meta.d; if (Math.abs(k - 1) < 1e-5) return;
    if (x !== undefined && (k < 1 || meta.d < 420)) { const p = bajoPuntero(x, y); meta.t.sub(p).multiplyScalar(k).add(p); }
    else if (k > 1) { const v = Math.min(1, (k - 1) * 1.2); meta.t.x = mezcla(meta.t.x, cfg.centro[0], v); meta.t.z = mezcla(meta.t.z, cfg.centro[1], v); }  // al alejarse, la pieza vuelve al centro
    meta.d = d;
    if (meta.fov < 30) {                                                        // el campo vuelve poco a poco a 30° sin cambiar el tamaño en pantalla
      const fov = mezcla(meta.fov, 30, Math.min(1, Math.abs(1 - k) * 0.9)); meta.d *= Math.tan(meta.fov * RAD / 2) / Math.tan(fov * RAD / 2); meta.fov = fov;
    }
    acotar();
  }

  // ---- Entrada: ratón, lápiz, dedos, rueda y teclado ----
  const dedos = new Map(); let pellizco = null, ultimo = 0, recorrido = 0;
  const par = () => { const [a, b] = [...dedos.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
  lienzo.addEventListener('contextmenu', e => e.preventDefault());
  // Los marcadores también valen como punto de apoyo: un gesto que empieza sobre uno mueve la cámara
  const vale = e => e.target === lienzo || !!e.target.closest?.('.marcador');
  addEventListener('pointerdown', e => {
    if (vuelo || !vale(e)) return;                                                          // durante el vuelo, el clic solo lo corta (lo gestiona la interfaz)
    if (e.target === lienzo) try { lienzo.setPointerCapture(e.pointerId); } catch { /* puntero ya soltado */ }
    if (!dedos.size) recorrido = 0;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY, mover: e.button === 2 || e.button === 1 || e.shiftKey });
    parar(); pellizco = dedos.size === 2 ? par() : null; ultimo = performance.now();
  });
  addEventListener('pointermove', e => {
    const p = dedos.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; recorrido += Math.abs(dx) + Math.abs(dy);
    p.x = e.clientX; p.y = e.clientY;
    if (recorrido < 4) return;                                                  // un toque quieto no mueve la cámara
    if (paso || !lienzo.classList.contains('asido')) { tomar(); lienzo.classList.add('asido'); }
    const ahora = performance.now(), dt = Math.max(8, ahora - ultimo) / 1000; ultimo = ahora;
    const sigue = (k, v) => { inercia[k] = mezcla(inercia[k], limitar(v / dt, -800, 800), 0.35); };
    if (dedos.size >= 2) {
      const q = par();
      if (pellizco) { if (q.d > 10 && pellizco.d > 10) acercar(pellizco.d / q.d, q.x, q.y); desplazar(q.x - pellizco.x, q.y - pellizco.y); }
      pellizco = q; parar();
    } else if (p.mover) { desplazar(dx, dy); sigue('x', dx); sigue('z', dy); }
    else { girar(dx, dy); sigue('az', dx); sigue('po', dy); }
  });
  const soltar = e => {
    if (!dedos.delete(e.pointerId)) return;
    pellizco = dedos.size === 2 ? par() : null;
    if (performance.now() - ultimo > 80 || quieto.matches) parar();             // si se detuvo antes de soltar, no hay deriva
    if (!dedos.size) lienzo.classList.remove('asido');
  };
  addEventListener('pointerup', soltar); addEventListener('pointercancel', soltar);
  addEventListener('wheel', e => {
    if (!vale(e)) return; e.preventDefault(); if (vuelo) return; tomar();
    const u = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1;
    acercar(Math.exp(limitar(e.deltaY * u, -240, 240) * (e.ctrlKey ? 0.008 : 0.0016)), e.clientX, e.clientY);
  }, { passive: false });
  lienzo.addEventListener('dblclick', e => { if (vuelo) return; tomar(); acercar(0.55, e.clientX, e.clientY); });

  const teclas = new Set(), USO = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-', '='];
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || !USO.includes(e.key) || vuelo || document.documentElement.classList.contains('cargando')) return;
    e.preventDefault(); tomar(); parar(); teclas.add(e.key); teclas.mayus = e.shiftKey;
  });
  addEventListener('keyup', e => { teclas.delete(e.key); if (e.key === '*' || e.key === '_') teclas.clear(); });
  addEventListener('blur', () => { teclas.clear(); dedos.clear(); lienzo.classList.remove('asido'); });
  function teclado(dt) {
    const k = c => +teclas.has(c), x = k('ArrowLeft') - k('ArrowRight'), y = k('ArrowUp') - k('ArrowDown'), z = k('-') - Math.max(k('+'), k('='));
    if (meta.dentro) { if (x) girar(x * 380 * dt, 0); if (y || z) andar((y - z) * 3.2 * dt, 0); return; }
    if (x || y) (teclas.mayus ? desplazar : girar)(x * 380 * dt, y * 380 * dt);
    if (z) acercar(Math.exp(z * 1.3 * dt));
  }

  const pos = V();
  function actualizar(dt) {
    if (vuelo) avanzarVuelo(dt);
    else if (paso) avanzarPaso(dt);
    else {
      if (teclas.size) teclado(dt);
      if (!dedos.size) {
        const { az, po, x, z } = inercia;
        if (Math.abs(az) + Math.abs(po) > 2) girar(az * dt, po * dt);
        if (Math.abs(x) + Math.abs(z) > 2) desplazar(x * dt, z * dt);
        const f = Math.exp(-dt * 5); for (const k in inercia) inercia[k] *= f;
      }
      const k = quieto.matches ? 1 : 1 - Math.exp(-dt * 11);
      act.t.lerp(meta.t, k); act.az = mezcla(act.az, meta.az, k); act.po = mezcla(act.po, meta.po, k); act.d = mezcla(act.d, meta.d, k); act.fov = mezcla(act.fov, meta.fov, k);
    }
    situar(act, pos);
    if (act.dentro !== luzDentro && (ctx.modulos.luz || ctx.u.dentro)) { luzDentro = act.dentro; if (ctx.modulos.luz?.dentro) ctx.modulos.luz.dentro(luzDentro, true); else if (ctx.u.dentro) ctx.u.dentro.value = +luzDentro; }
    const min = act.dentro ? -99 : vuelo ? 1.2 : altoMin(pos.x, pos.z);
    pos.y = Math.max(pos.y, min);
    camara.position.copy(pos); camara.lookAt(act.t); camara.fov = act.fov;
    // Plano cercano: fino a ras de suelo, amplio de lejos para no perder precisión de profundidad
    const libre = Math.max(0.5, pos.y - min + MARGEN);
    camara.near = limitar(Math.min(act.d * 0.05, libre * 0.4), 0.35, 12); if (act.dentro) camara.near = 0.12;
    camara.updateProjectionMatrix(); camara.updateMatrixWorld();
    if (act.dentro) camara.getWorldDirection(ctx.objetivo).multiplyScalar(14).add(pos); else ctx.objetivo.copy(act.t);
  }

  return {
    actualizar, irA, volar, ancla: vec, tapado: (de, a) => act.dentro || tapado(de, a),
    colocar: vista => irA(vista, { inmediato: true }),
    get dentro() { return act.dentro; },
    get volando() { return !!vuelo; }, get enPaso() { return !!paso; }, get fueArrastre() { return recorrido >= 4; },
    estado: () => ({ pos: camara.position.toArray(), objetivo: act.t.toArray(), dist: act.d, fov: act.fov, near: camara.near, az: act.az, po: act.po }),
  };
}
