// Gente del muelle: una figura articulada en el shader (dos niveles de detalle), sus objetos
// (bicis, perros, violonchelo…) y una sombra suave proyectada que acompaña a quien se mueve.
import * as THREE from 'three';
import * as F from '../edificio/forma.js';
import * as Z from './muelle_zonas.js';
import { azar, reflejable } from '../nucleo/util.js';
import { figura, figuraLejos, vestir, GLSL_POSE, TEXELES } from './personas_figura.js';
import { bicicleta, perro, violonchelo, silla, atril, microfono, carrito, estucheChelo } from './personas_props.js';
import { CAPAS, carriles, corros, ocupar, ocuparGrupo, preparar, sentados } from './personas_sitios.js';

const PEDALEO = 5.2;                                     // rad/s de las bielas, igual en todas las bicis
// ---------- vestuario ----------
// Ropa de entretiempo, oscura y neutra como en las imágenes, con algún toque de color: [tono, peso]
const reparte = l => l.flatMap(([c, n]) => Array(n).fill(c));
const TELAS = reparte([[0x14161a, 6], [0x1d222b, 7], [0x272d37, 5], [0x25272b, 5], [0x35383d, 4], [0x4b4e53, 3], [0x6e7072, 2], [0x8f8c86, 2], [0x8a755a, 3], [0x6a5642, 2], [0x3b332c, 3], [0x35382f, 2], [0x3c2228, 2], [0xb9b3a7, 1], [0xcfcac0, 3], [0x525a63, 2], [0x9c3a34, 2], [0x5b7590, 4]]);
const PANTALON = reparte([[0x121317, 6], [0x1c2028, 6], [0x282e38, 4], [0x2a2b2e, 4], [0x414954, 2], [0x4d4a45, 2], [0x7a6c57, 1], [0x35302a, 2]]);
const PIEL = [0xc6a18a, 0xba917a, 0xad806a, 0x9b6f58, 0x775342, 0x523a31, 0xccab98];
const PELO = [0x100d0c, 0x1c1410, 0x2c1e16, 0x432f20, 0x6b5236, 0x8a8682, 0xb5b0a8];
const ZAPATO = [0x101011, 0x141414, 0x211a16, 0x3d3027, 0x2a2c30, 0xa9a69f];
const CAMISA = [0xbdbab3, 0x9a9fa3, 0x747c84, 0x1f2125, 0x7d7263, 0x3a3f47, 0x2b2e34, 0x565a5e];
const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };

// ---------- posturas de pie: [cadera i,d, rodilla i,d], [hombro i,d, codo i,d], [separación i,d, giro i,d], cabeza ----------
const POSTURAS = {
  natural: { piernas: [0.06, -0.03, 0.14, 0.02], brazos: [0.04, -0.03, 0.2, 0.16], abre: [0.1, 0.1, 0.25, 0.25] },
  descanso: { piernas: [0.2, -0.05, 0.3, 0], brazos: [-0.12, 0.05, 0.75, 0.15], abre: [0.26, 0.09, 1.0, 0.2], lado: 0.09 },
  cruzados: { piernas: [0.05, -0.02, 0.1, 0.02], brazos: [0.36, 0.42, 1.62, 1.72], abre: [0.14, 0.14, 1.2, 1.12] },
  bolsillos: { piernas: [0.1, -0.04, 0.16, 0.02], brazos: [-0.22, -0.2, 0.62, 0.6], abre: [0.15, 0.15, 0.7, 0.7] },
  movil: { piernas: [0.08, -0.03, 0.16, 0.02], brazos: [0.5, 0.02, 1.62, 0.18], abre: [0.08, 0.09, 0.45, 0.2], cabeza: 0.45 },
  foto: { piernas: [0.08, -0.03, 0.12, 0.02], brazos: [1.02, 1.02, 1.15, 1.15], abre: [0.12, 0.12, 0.42, 0.42] },
  senala: { piernas: [0.12, -0.05, 0.12, 0.02], brazos: [0.02, 1.42, 0.2, 0.12], abre: [0.1, 0.25, 0.2, 0] },
  habla: { piernas: [0.12, -0.04, 0.2, 0.02], brazos: [0.42, 0.08, 1.25, 0.35], abre: [0.16, 0.1, 0.1, 0.3] },
};

export async function crear(ctx) {
  const parte = { alta: 1, media: 0.66, baja: 0.26 }[ctx.calidad.nivel] ?? 1, r = azar(9176);
  const elige = a => a[r() * a.length | 0], entre = (a, b) => a + (b - a) * r();
  const gente = [], cosas = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), ARRIBA = new THREE.Vector3(0, 1, 0);

  // Crea una persona con aspecto al azar y la postura indicada
  function persona(p) {
    const mujer = p.mujer ?? r() < 0.5, nino = p.talla ? p.talla < 0.8 : false, mayor = !nino && r() < 0.16;
    const talla = p.talla ?? (mujer ? entre(0.915, 0.985) : entre(0.965, 1.055));
    const vestido = p.falda ?? (mujer && !p.deporte && !p.sentada && r() < 0.26 ? entre(0.42, 0.68) : 0);
    const abrigo = !vestido && !p.deporte && !p.sentada && !nino && r() < 0.3 ? entre(0.3, 0.55) : 0;
    const corta = p.corta ?? (!abrigo && !vestido && r() < 0.1), chaqueta = !corta && r() < 0.5, faldon = !vestido && !abrigo && !corta && !p.sentada && !p.deporte && r() < 0.62 ? entre(0.13, 0.2) : 0;
    const cuello = corta || p.deporte ? 0 : r() < 0.16 ? 2 : abrigo || r() < 0.55 ? 1 : 0, medias = vestido && r() < 0.75;
    const arriba = lin(p.arriba ?? elige(TELAS)), abajo = lin(p.abajo ?? (medias ? 0x141418 : elige(PANTALON)));
    const tono = entre(0.85, 1.12), piernas = p.piernas ?? [0, 0, 0, 0], brazos = p.brazos ?? [0, 0, 0.2, 0.2], abre = p.abre ?? [0.1, 0.1, 0.25, 0.25], sep = p.sep ?? [0.035, 0.035];
    const pelo = lin(p.pelo ?? (mayor ? elige([0x9a9691, 0xc9c4bb]) : elige(PELO.slice(0, 5))));
    const d = [
      ...piernas, sep[0], sep[1], p.inclina ?? (mayor ? 0.1 : 0.01), p.baja ?? -9,
      ...brazos, ...abre, p.gira ?? 0, p.cabeza ?? 0, p.modo ?? 0, p.fase ?? r() * 6.283,
      p.zancada ?? 0, p.ritmo ?? 0, vestido || abrigo || faldon, vestido && r() < 0.5 ? 1 : 0,
      ...arriba.map(c => c * tono), corta ? 0 : chaqueta ? 2 : 1, ...abajo, vestido ? (medias ? 0 : 2) : p.corto ?? (corta && !mujer && r() < 0.2) ? 1 : 0,
      ...lin(p.piel ?? elige(PIEL)), p.melena ?? (mujer ? (r() < (mayor ? 0 : 0.55) ? 2 : r() < 0.6 ? 3 : 1) : r() < 0.07 ? 0 : 1), ...pelo, nino ? 1.25 : 1,
      ...lin(p.zapato ?? elige(ZAPATO)), p.mochila ?? (!p.sentada && !vestido && r() < 0.14) ? 1 : 0, ...lin(p.camisa ?? elige(CAMISA)), nino ? 1.05 : entre(mujer ? 0.88 : 0.97, mujer ? 1.05 : 1.16),
      p.giroPierna?.[0] ?? 0, p.giroPierna?.[1] ?? 0, p.sentada ? 0 : 1, p.acompana ?? 0,
      p.cadera ?? 0, p.torsion ?? 0, cuello, mujer && !nino ? 1 : 0,
    ];
    const q = { id: gente.length, datos: d, talla, x: p.x ?? 0, y: p.y ?? 0, z: p.z ?? 0, giro: p.giro ?? 0, m: new THREE.Matrix4(), luz: [0, 0, 0], pend: [0, 0], cosas: [] };
    gente.push(q); return q;
  }
  const deco = (q, tipo, x = 0, z = 0, giro = 0) => { const c = { tipo, dueno: q, x, z, giro }; cosas.push(c); return c; };
  const espejo = P => { const c = a => [a[1], a[0], a[3], a[2]]; return r() < 0.5 ? P : { ...P, piernas: c(P.piernas), brazos: c(P.brazos), abre: c(P.abre) }; };
  const vibra = (a, k) => a.map(v => v + entre(-k, k));
  const quieta = (nom, o = {}) => {                            // el peso cae en la pierna estirada: cadera, hombros y cabeza se compensan
    const { lado, ...P } = espejo(POSTURAS[nom]), s = P.piernas[2] < P.piernas[3] ? 1 : -1, k = s * entre(0.008, 0.045);
    const flexion = entre(0.05, 0.28), piernas = P.piernas.map((v, i) => i === (s > 0 ? 1 : 0) ? Math.max(v, 0.02) + flexion * 0.5 : i === (s > 0 ? 3 : 2) ? Math.max(v, 0.05) + flexion : v);
    return { ...P, piernas, brazos: vibra(P.brazos, 0.07), abre: vibra(P.abre, 0.05).map(v => Math.max(0.05, v)), sep: lado ? [lado, lado] : [entre(0.03, 0.1), entre(0.03, 0.1)], cadera: k, torsion: entre(-0.16, 0.16), inclina: entre(-0.03, 0.06), cabeza: entre(-0.04, 0.12), giroPierna: [entre(0.05, 0.35), entre(0.05, 0.35)], ...(P.cabeza ? { cabeza: P.cabeza } : {}), ...o };
  };

  // ---------- corros y parejas quietas ----------
  const calle = ctx.modulos.muelle || {}, bancos = calle.bancos || [];
  preparar(ctx.modulos); ocuparGrupo(calle.grupo); ocuparGrupo(ctx.modulos.vecinos?.grupo);
  ocuparGrupo(ctx.modulos.edificio?.grupo);                     // vidrio, portales y pilares tal como están construidos
  for (const o of ctx.modulos.vegetacion?.obstaculos || []) ocupar(o.x, o.z, o.r ?? 0.6);
  const vias = carriles();
  for (const c of corros(vias, parte * 0.47, Math.round(38 * Math.max(parte, 0.4)))) {
    const y = (x, z) => CAPAS[c.capa].y(x, z), dir = a => [Math.sin(a), Math.cos(a)];
    const pon = (x, z, giro, P) => { const q = persona({ ...P, x, z, y: y(x, z), giro }); q.capa = c.capa; return q; };
    const fila = c.fachada !== undefined && r() < 0.3;             // algunos contemplan el vestíbulo; el resto charla en corro
    if (fila) c.giro = c.fachada + entre(-0.4, 0.4);
    if (fila || (c.n === 2 && r() < 0.35)) {                      // en fila, mirando lo mismo
      const [sx, sz] = dir(c.giro + Math.PI / 2);
      for (let i = 0; i < c.n; i++) { const k = (i - (c.n - 1) / 2) * entre(0.58, 0.72); pon(c.x + sx * k, c.z + sz * k, c.giro + entre(-0.2, 0.2), quieta(elige(['natural', 'bolsillos', 'descanso']), { gira: (i ? -1 : 1) * entre(0, 0.6) })); }
    } else if (c.n === 1) {
      const q = pon(c.x, c.z, c.giro, quieta(elige(['movil', 'movil', 'natural', 'foto', 'bolsillos', 'descanso'])));
      if ((c.perro || r() < 0.2) && c.capa === 'suelo') { deco(q, 'perroQuieto', 0.5, 0.9); }
    } else {
      const nino = c.n > 2 && r() < 0.35;
      for (let i = 0; i < c.n; i++) {
        const a = c.giro + (i + entre(-0.12, 0.12)) / c.n * Math.PI * 2, rr = c.rad * (c.n === 2 ? 0.72 : 0.95), [dx, dz] = dir(a);
        pon(c.x + dx * rr, c.z + dz * rr, a + Math.PI + entre(-0.35, 0.35), quieta(elige(['habla', 'cruzados', 'bolsillos', 'descanso', 'natural', 'natural', 'habla']), nino && i === c.n - 1 ? { talla: entre(0.58, 0.74), falda: 0 } : { gira: entre(-0.4, 0.4) }));
      }
      if (c.perro) deco(gente[gente.length - 1], 'perroQuieto', 0.6, 0.5);
      if (c.n > 3 && r() < 0.2) { const q = gente[gente.length - 1]; deco(q, 'carritoQuieto', 0.75, 0.1, 0.4); }
    }
  }
  // ---------- sentados en el canto del muelle, piernas colgando ----------
  const enBorde = i => ({ sentada: true, baja: 0.835, inclina: entre(-0.12, 0.3), piernas: [entre(1.38, 1.5), entre(1.38, 1.5), entre(1.2, 1.62), entre(1.2, 1.62)], sep: [entre(0.03, 0.14), entre(0.03, 0.14)], gira: i ? -entre(0, 0.7) : entre(0, 0.7),
    ...(r() < 0.45 ? { brazos: [-0.42, -0.42, 0.05, 0.05], abre: [0.2, 0.2, 0, 0], inclina: -0.2 } : { brazos: [0.55, 0.6, 0.95, 0.9], abre: [0.08, 0.08, 0.6, 0.55] }) });
  for (const g of sentados(Math.round(28 * parte))) for (let i = 0; i < g.n; i++) {
    const k = (i - (g.n - 1) / 2) * entre(0.56, 0.66), dentro = 0.2;
    persona({ ...enBorde(i), x: g.x + g.dx * k - Math.sin(g.giro) * dentro, z: g.z + g.dz * k - Math.cos(g.giro) * dentro, y: F.SUELO, giro: g.giro + entre(-0.12, 0.12) });
  }

  // En las gradas que bajan al agua: cada uno en el canto de su escalón, con los pies en el siguiente
  const G = Z.GRADAS, haciaAgua = Math.atan2(-0.9597, 0.2809);
  for (const [a, i, n] of [[-3.4, 0, 2], [1.6, 1, 2], [-1.2, 2, 1], [3.8, 0, 1]].slice(0, Math.ceil(4 * parte + 0.5))) for (let k = 0; k < n; k++) {
    const [x, z] = Z.deGradas(a + k * 0.64, (i + 1) * G.huella - 0.2);
    persona({ ...enBorde(k), brazos: [0.95, 0.95, 0.75, 0.75], abre: [0.06, 0.06, 0.55, 0.55], inclina: entre(0.1, 0.32), piernas: [entre(1.4, 1.48), entre(1.4, 1.48), entre(1.35, 1.5), entre(1.35, 1.5)], x, z, y: G.cotas[i], giro: haciaAgua + entre(-0.12, 0.12) });
  }
  // En el banco corrido del recodo, mirando a la explanada (la pareja medida en la imagen)
  const frente = Z.FRENTE_BANCO;
  for (const [zb, n] of [[132.4, 2]]) for (let k = 0; k < n; k++) {
    const z = zb + k * 0.78; let i = 0; while (i < frente.length - 2 && z > frente[i + 1][1]) i++;
    const [ax, az] = frente[i], [bx, bz] = frente[i + 1], l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l;
    persona({ sentada: true, baja: 0.385 - (Z.COTA_BANCO - F.SUELO - 0.44), x: ax + (bx - ax) * (z - az) / (bz - az) - nx * 0.24, z: z - nz * 0.24, y: F.SUELO, giro: Math.atan2(nx, nz) + entre(-0.15, 0.15), inclina: entre(0.05, 0.3),
      piernas: [entre(1.42, 1.52), entre(1.42, 1.52), entre(1.3, 1.55), entre(1.3, 1.55)], sep: [0.08, 0.08], brazos: [0.55, 0.5, 0.85, 0.95], abre: [0.06, 0.06, 0.5, 0.55], cabeza: entre(0, 0.2), gira: k ? 0.45 : -0.45 });
  }
  // En los bancos
  for (const b of bancos) {
    if (r() > 0.42 * Math.max(parte, 0.35)) continue;
    const lado = r() < 0.5 ? 1 : -1, n = 1 + (r() * 2.3 | 0), giro = b.giro + (lado > 0 ? 0 : Math.PI), o = entre(-0.5, 0.5);
    for (let i = 0; i < n; i++) {
      const k = o + (i - (n - 1) / 2) * 0.62;
      persona({ sentada: true, baja: 0.385, x: b.x + Math.cos(b.giro) * k + Math.sin(giro) * 0.06, z: b.z - Math.sin(b.giro) * k + Math.cos(giro) * 0.06, y: F.SUELO, giro: giro + entre(-0.15, 0.15), inclina: entre(0, 0.35),
        piernas: [entre(1.42, 1.52), entre(1.42, 1.52), entre(1.3, 1.6), entre(1.3, 1.6)], sep: [0.07, 0.07], brazos: r() < 0.4 ? [0.75, 0.55, 1.35, 0.9] : [0.55, 0.5, 0.85, 0.95], abre: [0.06, 0.06, 0.5, 0.55], cabeza: entre(-0.05, 0.35), gira: n > 1 ? (i ? -0.5 : 0.5) : 0 });
    }
  }

  // ---------- músicos en su pontón y público en las plataformas ----------
  {
    const T = Z.PONTON, negro = 0x0b0b0d, rumbo = 0.62, base = { corta: false, camisa: 0xe8e5de, zapato: 0x0c0c0d, mochila: 0, y: T.cota };
    const en = (a, b) => ({ x: T.x + a * Math.cos(T.giro) + b * Math.sin(T.giro), z: T.z - a * Math.sin(T.giro) + b * Math.cos(T.giro) });
    const canta = persona({ ...base, ...en(-0.8, 0), mujer: true, falda: 0.95, arriba: negro, abajo: negro, melena: 2, pelo: 0x1a110c, talla: 0.97, giro: rumbo + 0.12, brazos: [0.5, 0.75, 1.0, 1.15], abre: [0.4, 0.3, -0.2, 0.1], cabeza: -0.1 });
    deco(canta, 'micro', 0, 0.42);
    const chelo = persona({ ...base, ...en(1.1, -0.35), mujer: false, falda: 0, sentada: true, arriba: negro, abajo: negro, talla: 1.02, giro: rumbo - 0.5, baja: 0.36, piernas: [1.42, 1.42, 1.42, 1.42], sep: [0.42, 0.42],
      brazos: [0.8, 0.75, 1.8, 0.85], abre: [0.42, 0.5, 0.25, 0.55], inclina: 0.08, cabeza: 0.22, gira: -0.2 });
    deco(chelo, 'silla', 0, 0); deco(chelo, 'chelo', 0.02, 0.56); deco(chelo, 'atril', 0.3, 1.15);
    const cabe = (x, z) => Z.PLATAFORMAS.some(p => Z.firmada(p, x, z) > 0.5);
    [[2.2, 5.2, 1], [2.9, 5.4, 1], [-1.6, 4.6, 0], [-2.2, 11.2, 1], [-1.5, 11.4, 1], [2.6, 10.6, 0]].slice(0, Math.round(6 * Math.max(parte, 0.5))).forEach(([a, b, s]) => {
      const [x, z] = Z.deGradas(a, b), giro = Math.atan2(T.x - x, T.z - z) + entre(-0.3, 0.3); if (!cabe(x, z)) return;
      if (!s) persona({ ...quieta(elige(['natural', 'cruzados', 'bolsillos'])), x, z, y: Z.COTA_PLATAFORMA, giro });
      else persona({ sentada: true, baja: 0.82, x, z, y: Z.COTA_PLATAFORMA, giro, inclina: 0.3, piernas: [2.42, 2.36, 1.78, 1.72], sep: [0.08, 0.1], brazos: [1.15, 1.2, 0.5, 0.45], abre: [0.05, 0.05, 0.6, 0.6] });
    });
  }

  // ---------- los que andan ----------
  const grupos = [], quienes = Math.round(104 * parte), pesos = vias.reduce((s, v) => s + v.peso * Math.sqrt(v.largo), 0);
  for (const via of vias) {
    let quedan = Math.max(1, Math.round(quienes * via.peso * Math.sqrt(via.largo) / pesos)), s = r() * via.largo;
    const vel = via.tipo === 'bici' ? 2.9 : via.tipo === 'correr' ? 2.6 : entre(0.95, 1.2), fin = s + via.largo - 4;
    if (via.tipo !== 'andar') quedan = Math.max(1, Math.round(via.largo / 90 * parte));
    while (quedan > 0 && s < fin) {
      const g = { via, s, vel, miembros: [] }, a = r();
      const anda = (o, lat, atras = 0) => {
        const corre = via.tipo === 'correr', z = corre ? 0.7 : 0.37, talla = o.talla ?? entre(0.93, 1.04);
        const q = persona({ modo: 1, zancada: z, ritmo: 6.283 * vel / (4 * 0.85 * Math.sin(z) * talla * (corre ? 1.18 : 1)), inclina: corre ? 0.14 : 0.03, brazos: corre ? [0.12, 0.12, 1.5, 1.5] : [0, 0, 0.12, 0.12], abre: corre ? [0.14, 0.14, 0.35, 0.35] : [0.09, 0.09, 0.15, 0.15], sep: [0.0, 0.0], ...o, talla });
        g.miembros.push({ q, lat, atras }); return q;
      };
      if (via.tipo === 'bici') {
        const q = persona({ modo: 2, ritmo: PEDALEO, fase: 0, talla: 1, falda: 0, baja: -0.05, inclina: 0.42, brazos: [1.04, 1.04, 0.42, 0.42], abre: [0.1, 0.1, 0.15, 0.15], sep: [0.02, 0.02], cabeza: -0.3, acompana: 2, deporte: true });
        g.miembros.push({ q, lat: 0, atras: 0 }); deco(q, elige(['bici1', 'bici2', 'bici3']), 0, 0.2); s += entre(14, 60); quedan--;
      } else if (via.tipo === 'correr') { anda({ deporte: true, falda: 0, corta: true, corto: r() < 0.6, mochila: 0 }, 0); s += entre(9, 40); quedan--; }
      else if (a < 0.3) { anda({}, 0); quedan--; }
      else if (a < 0.4 && via.capa === 'suelo') { const q = anda({ acompana: 1, mochila: 0 }, 0); deco(q, 'perroAnda', 0.5, 0.9); quedan--; }
      else if (a < 0.47 && via.capa === 'suelo') { anda({ modo: 1, brazos: [0.72, 0.72, 0.55, 0.55], falda: 0, mochila: 0, acompana: 3 }, 0); deco(g.miembros[0].q, 'carrito', 0, 0.42); if (r() < 0.7) { anda({}, -0.66); quedan--; } quedan--; }
      else if (a < 0.6 && via.peso >= 0.8) {                       // con niño de la mano
        const t = entre(0.58, 0.72), tres = r() < 0.6, w = tres ? 0.44 : 0.27; anda({ mujer: r() < 0.6 }, w); anda({ talla: t, falda: 0, mochila: 0, abre: [0.1, 0.1, 0.1, 0.1] }, w - 0.54, 0.05); if (tres) { anda({}, w - 1.1, 0); quedan--; } quedan -= 2;
      } else { anda({ mujer: true }, 0.31); anda({ mujer: r() < 0.35 }, -0.31, entre(-0.12, 0.12)); quedan -= 2; if (r() < 0.18 && via.peso >= 1) { anda({}, 0.1, 1.05); quedan--; } }
      grupos.push(g); s += entre(3.2, 5) + r() * r() * via.largo / Math.max(4, quedan * 0.5);
    }
  }

  // ---------- dentro del vestíbulo (interior.js dice dónde hay alguien) ----------
  const sala = ctx.modulos.interior;
  if (sala?.publico) {
    const cuenta = sala.publico.filter((_, i) => parte > 0.5 || i % 2 === 0);
    for (const c of cuenta) {
      const p = { x: c.x, y: c.y, z: c.z, giro: c.giro }; let q;
      if (c.tipo === 'sentada') q = persona({ ...p, sentada: true, baja: 0.42, inclina: entre(0, 0.3), piernas: [entre(1.42, 1.52), entre(1.42, 1.52), entre(1.3, 1.6), entre(1.3, 1.6)], sep: [0.07, 0.07], brazos: r() < 0.5 ? [0.75, 0.55, 1.35, 0.9] : [0.55, 0.5, 0.85, 0.95], abre: [0.06, 0.06, 0.5, 0.55], cabeza: entre(0, 0.35), gira: c.vecino * -0.5 });
      else if (c.tipo === 'escalera') q = persona({ ...p, ...quieta('natural'), piernas: [0.42, -0.06, 0.62, 0.05], mochila: 0, falda: 0 });
      else if (c.tipo === 'asoma') q = persona({ ...p, ...quieta(elige(['natural', 'cruzados'])), brazos: [0.95, 0.9, 0.95, 1.05], abre: [0.1, 0.1, 0.5, 0.5], inclina: 0.16, falda: 0 });
      else q = persona({ ...p, ...quieta(elige(c.charla ? ['habla', 'cruzados', 'bolsillos', 'natural'] : ['movil', 'bolsillos', 'natural'])) });
      q.dentro = true; if (c.chelo) deco(q, 'estuche', 0.78, 0.18, -0.25);
    }
    if (parte > 0.5) for (const eje of sala.paseos) {
      const via = Z.curva([...eje, eje[0]], 10).filter((_, i, a) => i < a.length - 1); via.largo = via.reduce((s, a, i) => { const b = via[(i + 1) % via.length]; return s + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0); via.capa = 'dentro';
      for (let k = 0, s = 3; s < via.largo - 6; k++, s += entre(12, 24)) {
        const vel = 1.05, g = { via, s, vel, miembros: [] };
        for (const lat of k % 2 ? [0] : [0.31, -0.31]) { const talla = entre(0.94, 1.04), q = persona({ modo: 1, zancada: 0.37, ritmo: 6.283 * vel / (4 * 0.85 * Math.sin(0.37) * talla), inclina: 0.03, brazos: [0, 0, 0.12, 0.12], abre: [0.09, 0.09, 0.15, 0.15], sep: [0, 0], talla }); q.dentro = true; g.miembros.push({ q, lat, atras: 0 }); }
        grupos.push(g);
      }
    }
  }

  // ---------- textura con los datos de cada persona ----------
  const N = gente.length, buf = new Float32Array(TEXELES * N * 4);
  gente.forEach((q, i) => buf.set(q.datos, i * TEXELES * 4));
  const tex = new THREE.DataTexture(buf, TEXELES, N, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;

  // ---------- mallas ----------
  const grupo = new THREE.Group();
  const mat = vestir(new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0 }), tex, ctx.u.tiempo);
  const matSombra = vestir(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), tex, ctx.u.tiempo, true);
  // Luz cálida que sale del vestíbulo de noche (sin luces reales)
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = s => {
    base(s); s.uniforms.uNoche = ctx.u.noche;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aLuz; varying vec3 vLuz, vNorMundo;').replace('vec3 transformed = pFig;', 'vec3 transformed = pFig; vLuz = aLuz; vNorMundo = mat3(instanceMatrix) * objectNormal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNoche; varying vec3 vLuz, vNorMundo;')
      // Ropa algo más clara que la real, y más de día y de lejos: las figuras no deben leerse como siluetas negras
      .replace('diffuseColor.rgb = colorFigura();', 'diffuseColor.rgb = colorFigura(); diffuseColor.rgb = mix(diffuseColor.rgb * 1.15, pow(diffuseColor.rgb, vec3(.56)) * 1.25, mix(.45, 1., smoothstep(20., 130., length(vViewPosition))) * (1. - .55 * smoothstep(.1, .5, uNoche)));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat cal = max(0.0, dot(normalize(vNorMundo), normalize(vec3(vLuz.x, 0.35, vLuz.y)))) * 0.8 + 0.2; totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.66, 0.36) * cal * vLuz.z * uNoche;');
  };
  const instancia = geo => {
    const m = new THREE.InstancedMesh(geo, mat, N); m.customDepthMaterial = matSombra; m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aId', new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aLuz', new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    grupo.add(m); return m;
  };
  const fina = instancia(figura(true)), cerca = instancia(figura(false)), lejos = instancia(figuraLejos());
  const manto = crearSombras(ctx, N, tex); grupo.add(manto);
  const objetos = crearObjetos(ctx, cosas); grupo.add(objetos.fijos, objetos.moviles);
  for (const m of [fina, cerca, lejos]) reflejable(m);

  // ---------- colocación ----------
  function situar(q) {
    V1.set(q.x, q.y, q.z); Q.setFromAxisAngle(ARRIBA, q.giro); V2.setScalar(q.talla); q.m.compose(V1, Q, V2);
    const z = Math.max(-81, Math.min(84, q.z)), dx = Z.vidrioX(z) - q.x, dz = z - q.z, d = Math.hypot(dx, dz) || 1;
    q.luz[0] = dx / d; q.luz[1] = dz / d; q.luz[2] = q.dentro ? 0.55 : q.y < 3 && dx > 0 ? 1.4 * Math.exp(-d / 9) : 0;
    for (const c of q.cosas) objetos.poner(c, q);
  }
  const pendiente = (q, capa) => { if (capa === 'suelo') return; const y = CAPAS[capa].y, h = 0.4; q.pend[0] = THREE.MathUtils.clamp((y(q.x + h, q.z) - y(q.x - h, q.z)) / (2 * h), -0.3, 0.3); q.pend[1] = THREE.MathUtils.clamp((y(q.x, q.z + h) - y(q.x, q.z - h)) / (2 * h), -0.3, 0.3); };
  for (const c of cosas) c.dueno.cosas.push(c);
  for (const q of gente) { if (q.capa) pendiente(q, q.capa); situar(q); }

  const P = [0, 0, 0, 0];
  function enVia(v, s) {                                       // posición y rumbo suaves a lo largo del carril
    const n = v.length - 1, t = ((s / v.largo) % 1 + 1) % 1 * n, i = t | 0, f = t - i, a = v[i], b = v[(i + 1) % n], c = v[(i + 3) % n], z = v[(i - 2 + n) % n];
    P[0] = a[0] + (b[0] - a[0]) * f; P[1] = a[1] + (b[1] - a[1]) * f; P[2] = c[0] - z[0]; P[3] = c[1] - z[1]; const l = Math.hypot(P[2], P[3]) || 1; P[2] /= l; P[3] /= l;
  }
  function andar(dt) {
    for (const g of grupos) {
      g.s += g.vel * dt;
      for (const m of g.miembros) {
        enVia(g.via, g.s - m.atras); const q = m.q; q.x = P[0] + P[3] * m.lat; q.z = P[1] - P[2] * m.lat;
        q.y = CAPAS[g.via.capa].y(q.x, q.z); q.giro = Math.atan2(P[2], P[3]); pendiente(q, g.via.capa); situar(q);
      }
    }
  }
  const tronco = new THREE.Frustum(), esfera = new THREE.Sphere(new THREE.Vector3(), 1.3), alto = new THREE.Vector2();
  function repartir() {                                          // quién se dibuja con detalle
    ctx.camara.updateMatrixWorld(); M.multiplyMatrices(ctx.camara.projectionMatrix, ctx.camara.matrixWorldInverse); tronco.setFromProjectionMatrix(M);
    ctx.renderer.getDrawingBufferSize(alto);
    const pix = alto.y / (2 * Math.tan(ctx.camara.fov * Math.PI / 360)), lim = pix / (parte < 0.5 ? 24 : 15), limFina = parte < 0.5 ? 0 : pix * 1.75 / 120, cam = ctx.camara.position; let f = 0, a = 0, b = 0;
    for (const q of gente) {
      const d = Math.hypot(q.x - cam.x, q.y + 1 - cam.y, q.z - cam.z); if (d < 3) continue;       // la cámara libre no atraviesa a nadie
      esfera.center.set(q.x, q.y + 0.9, q.z);
      const det = d < lim && tronco.intersectsSphere(esfera), m = !det ? lejos : d < limFina ? fina : cerca, i = !det ? b++ : d < limFina ? f++ : a++;
      q.m.toArray(m.instanceMatrix.array, i * 16); m.geometry.attributes.aId.array[i] = q.id; m.geometry.attributes.aLuz.array.set(q.luz, i * 3);
    }
    [[fina, f], [cerca, a], [lejos, b]].forEach(([m, n]) => { m.count = n; m.visible = n > 0; });
    for (const m of [fina, cerca, lejos]) for (const t of [m.instanceMatrix, m.geometry.attributes.aId, m.geometry.attributes.aLuz]) t.needsUpdate = true;
  }
  function mantos() { const g = manto.geometry.attributes; for (const q of gente) { q.m.toArray(manto.instanceMatrix.array, q.id * 16); g.aPend.array.set(q.pend, q.id * 2); } manto.instanceMatrix.needsUpdate = g.aPend.needsUpdate = true; }
  andar(0); repartir(); mantos();

  return {
    grupo, total: N, vias, gente,
    actualizar(dt) { andar(dt); repartir(); mantos(); manto.material.userData.fuerza.value = 1 - THREE.MathUtils.smoothstep(ctx.u.noche.value, 0.2, 0.75); },
  };
}

// Objetos en dos lotes: los quietos entran en el mapa de sombras; los que se mueven, no
function crearObjetos(ctx, cosas) {
  const geos = { estuche: () => estucheChelo(), bici1: () => bicicleta(0x23303a), bici2: () => bicicleta(0x3d4a44), bici3: () => bicicleta(0xb9b4a6), perroAnda: () => perro(0x5a3f28, true), perroQuieto: () => perro(0x2a2522, false), micro: microfono, silla, atril, chelo: violonchelo, carrito: () => carrito(0x3c4650), carritoQuieto: () => carrito(0x4c4a46) };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 });
  mat.onBeforeCompile = s => {
    s.uniforms.uTiempo = ctx.u.tiempo;
    const gira = v => `{ float c = cos(ang), sn = sin(ang); ${v}.yz = vec2(${v}.y * c + ${v}.z * sn, ${v}.z * c - ${v}.y * sn); }`;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aAnim; uniform float uTiempo;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nfloat ang = aAnim.z < 0.0 ? -uTiempo * ${PEDALEO.toFixed(2)} : aAnim.z * sin(uTiempo * 9.0 + aAnim.w);\n${gira('objectNormal')}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.yz -= aAnim.xy;\n${gira('transformed')}\ntransformed.yz += aAnim.xy;`);
  };
  const lote = (lista, mueve) => {
    const usados = [...new Set(lista.map(c => c.tipo))], gs = usados.map(t => geos[t]()), n = k => gs.reduce((s, g) => s + (k ? g.index.count : g.attributes.position.count), 0);
    if (!lista.length) return new THREE.Group();
    const m = new THREE.BatchedMesh(lista.length, n(0), n(1), mat); m.sortObjects = false; m.frustumCulled = false; m.castShadow = !mueve; m.receiveShadow = true;
    const ids = Object.fromEntries(usados.map((t, i) => [t, m.addGeometry(gs[i])])); for (const c of lista) { c.malla = m; c.inst = m.addInstance(ids[c.tipo]); }
    return m;
  };
  const MOVIL = /^(bici|perroAnda|carrito$)/, A = new THREE.Matrix4(), B = new THREE.Matrix4();
  return {
    fijos: lote(cosas.filter(c => !MOVIL.test(c.tipo)), false), moviles: lote(cosas.filter(c => MOVIL.test(c.tipo)), true),
    poner(c, q) { A.makeRotationY(q.giro).setPosition(q.x, q.y, q.z); B.makeRotationY(c.giro).setPosition(c.x, 0, c.z); c.malla.setMatrixAt(c.inst, A.multiply(B)); },
  };
}

// Sombra analítica: proyecta las articulaciones sobre el suelo según el sol y las dibuja como cápsulas suaves,
// más una mancha de contacto bajo los pies.
function crearSombras(ctx, N, tex) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const fuerza = { value: 1 };
  const mat = new THREE.ShadowMaterial({ color: 0x0b0d14, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  mat.userData.fuerza = fuerza;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tPersonas: { value: tex }, uTiempo: ctx.u.tiempo, uSol: ctx.u.dirSol, uFuerza: fuerza });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aId; attribute vec2 aPend; uniform vec3 uSol;
      ${GLSL_POSE}
      flat varying vec4 s0, s1, s2, s3, s4, s5, s6; flat varying vec3 vGrosor; varying vec2 vG;
      vec2 cae(vec3 p) { p = mat3(instanceMatrix) * p; vec3 l = vec3(uSol.x, max(uSol.y, 0.24), uSol.z); return p.xz - max((p.y - dot(aPend, p.xz)) / (l.y - dot(aPend, l.xz)), 0.0) * l.xz; }
      vec2 proy(vec3 rep, vec3 h) {                     // punto del cuerpo -> suelo (relativo a los pies)
        vec3 n = vec3(0.0, 1.0, 0.0), p = rep; posar(p, n, h, aId); p = mat3(instanceMatrix) * p;
        vec3 l = vec3(uSol.x, max(uSol.y, 0.24), uSol.z); float t = (p.y - dot(aPend, p.xz)) / (l.y - dot(aPend, l.xz)); return p.xz - max(t, 0.0) * l.xz;
      }`)
      .replace('#include <begin_vertex>', `
      vec2 pI = proy(vec3(0.096, 0.03, 0.03), vec3(1.0, 1.0, 1.0)), pD = proy(vec3(-0.096, 0.03, 0.03), vec3(1.0, 1.0, -1.0));
      vec2 rI = proy(vec3(0.092, 0.5, 0.0), vec3(1.0, 0.5, 1.0)), rD = proy(vec3(-0.092, 0.5, 0.0), vec3(1.0, 0.5, -1.0));
      vec2 cad = proy(vec3(0.0, 0.95, 0.0), vec3(0.0)), cab = proy(vec3(0.0, 1.65, 0.0), vec3(3.0, 0.0, 0.0));
      vec2 hI = proy(vec3(0.17, 1.38, 0.0), vec3(0.0)), hD = proy(vec3(-0.17, 1.38, 0.0), vec3(0.0));
      vec2 cI = proy(vec3(0.19, 1.145, 0.0), vec3(2.0, 0.5, 1.0)), cD = proy(vec3(-0.19, 1.145, 0.0), vec3(2.0, 0.5, -1.0));
      vec2 mI = proy(vec3(0.19, 0.8, 0.0), vec3(2.0, 1.0, 1.0)), mD = proy(vec3(-0.19, 0.8, 0.0), vec3(2.0, 1.0, -1.0));
      s0 = vec4(pI, pD); s1 = vec4(rI, rD); s2 = vec4(cad, cab); s3 = vec4(hI, hD); s4 = vec4(cI, cD); s5 = vec4(mI, mD);
      float escala = length(instanceMatrix[0].xyz), compa = dato(12, aId).w; vGrosor = vec3(dato(12, aId).z > 0.5 ? escala : 0.0, dato(5, aId).z, compa);
      s6 = compa < 0.5 ? vec4(0.0) : compa < 1.5 ? vec4(cae(vec3(0.5, 0.3, 1.1)), cae(vec3(0.5, 0.3, 0.68))) : compa < 2.5 ? vec4(cae(vec3(0.0, 0.05, 0.82)), cae(vec3(0.0, 0.05, -0.24))) : vec4(cae(vec3(0.0, 0.6, 0.85)), cae(vec3(0.0, 0.6, 1.15)));
      vec2 e = normalize(cab + vec2(1e-4)), f = vec2(-e.y, e.x);
      float mas = compa > 0.5 ? 1.0 : 0.0, largo = length(cab) + 0.4 + mas, medio = 0.95 + mas * 0.8;
      vG = e * mix(-0.75 - mas, largo, uv.y) + f * (uv.x - 0.5) * 2.0 * medio;
      vec3 base = instanceMatrix[3].xyz, transformed = base + vec3(vG.x, dot(aPend, vG) + 0.045, vG.y);
      if (vGrosor.x < 0.01) transformed = base;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * objectNormal;')
      .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(transformed, 1.0); gl_Position = projectionMatrix * mvPosition;')
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(transformed, 1.0);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uFuerza; flat varying vec4 s0, s1, s2, s3, s4, s5, s6; flat varying vec3 vGrosor; varying vec2 vG;
      float cap(vec2 a, vec2 b, float ra, float rb) { vec2 d = b - a; float t = clamp(dot(vG - a, d) / max(dot(d, d), 1e-5), 0.0, 1.0); return length(vG - a - d * t) - mix(ra, rb, t); }
      float une(float a, float b) { float h = max(0.06 - abs(a - b), 0.0) / 0.06; return min(a, b) - h * h * 0.015; }         // mínimo suave: articulaciones sin huecos`)
      .replace(/gl_FragColor = vec4\([^;]*;/, `
      float g = vGrosor.x, falda = step(0.01, vGrosor.y);
      vec2 cuello = 0.5 * (s3.xy + s3.zw), nuca = mix(cuello, s2.zw, 0.72);
      float d = min(une(cap(s0.xy, s1.xy, 0.052, 0.06), cap(s1.xy, s2.xy, 0.062, 0.095)), une(cap(s0.zw, s1.zw, 0.052, 0.06), cap(s1.zw, s2.xy, 0.062, 0.095)));
      if (falda > 0.5) d = une(d, cap(s2.xy, mix(s2.xy, 0.5 * (s1.xy + s1.zw), clamp(vGrosor.y / 0.45, 0.0, 1.4)), 0.13, 0.155));
      d = une(d, cap(s2.xy, cuello, 0.125, 0.13)); d = une(d, cap(s3.xy, s3.zw, 0.06, 0.06));                                     // tronco y hombros
      d = une(d, une(cap(cuello, s2.zw, 0.075, 0.062), cap(nuca, s2.zw, 0.08, 0.092)));                                          // cuello y cabeza
      float bI = une(cap(s3.xy, s4.xy, 0.055, 0.045), cap(s4.xy, s5.xy, 0.045, 0.036)), bD = une(cap(s3.zw, s4.zw, 0.055, 0.045), cap(s4.zw, s5.zw, 0.045, 0.036));
      d = une(d, une(bI, bD));
      float c = vGrosor.z; if (c > 0.5) d = min(d, cap(s6.xy, s6.zw, c < 1.5 ? 0.15 : c < 2.5 ? 0.05 : 0.2, c < 1.5 ? 0.13 : c < 2.5 ? 0.05 : 0.2));
      float pen = 0.018 + 0.022 * length(vG) + fwidth(vG.x) * 0.7;
      float sol = (1.0 - smoothstep(-pen, pen, d)) * uFuerza * 0.7 * getShadowMask();
      float a = length(vG - s0.xy) / g, b = length(vG - s0.zw) / g, contacto = 0.42 * max(exp(-a * a * 26.0), exp(-b * b * 26.0)) + 0.16 * exp(-dot(vG, vG) * 5.0);
      gl_FragColor = vec4(color, max(sol, contacto));`);
  };
  const m = new THREE.InstancedMesh(geo, mat, N); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.renderOrder = 2;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aId', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N }, (_, i) => i), 1));
  geo.setAttribute('aPend', new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage));
  return m;
}
