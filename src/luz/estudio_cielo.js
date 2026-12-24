// Ambientes del estudio (día, atardecer, noche) y cielo procedural que solo se ve en los reflejos.
import * as THREE from 'three';

const dir = (x, alturaGrados, z) => { const e = alturaGrados * Math.PI / 180, h = Math.hypot(x, z); return new THREE.Vector3(x / h * Math.cos(e), Math.sin(e), z / h * Math.cos(e)); };
const c = (r, g, b) => new THREE.Vector3(r, g, b);       // color lineal
// Cielo de cámara baja, en colores de pantalla: alto, medio y bajo, cada uno hacia el sol y al lado contrario, y las nubes
const CIELO = ['altoSol', 'altoOp', 'medioSol', 'medioOp', 'bajoSol', 'bajoOp', 'nubeLuz', 'nubeSombra'];
const cieloDe = (...v) => Object.fromEntries(CIELO.map((k, i) => [k, c(...v[i])]));

// Dirección de día: ajustada al borde de la gran sombra de la ola sobre la explanada en la imagen aérea (sol al sur, ~50°).
// `cielo` = cuánto manda el cielo sobre el fondo de estudio cuando la cámara está baja; `oleaje` multiplica el relieve del agua.
export const MODOS = {
  dia: {
    noche: 0.05, exposicion: 1, dirSol: dir(-0.105, 50, 1), sol: c(1, 0.89, 0.745), fuerzaSol: 5.5,      // noche > 0: el vestíbulo tiene algo de luz propia también de día
    cenit: c(0.17, 0.3, 0.5), horizonte: c(0.72, 0.82, 0.93), suelo: c(0.5, 0.47, 0.43), halo: c(1, 0.86, 0.66), nubes: 0.55,
    entorno: 0.5, hemiCielo: c(0.8, 0.9, 1), hemiSuelo: c(0.75, 0.67, 0.57), hemi: 0.1,
    fondoAlto: c(210, 215, 220), fondoBajo: c(228, 229, 228), resplandor: c(238, 237, 233),      // colores en pantalla (sRGB 0-255)
    sombraSuelo: 0.5, luzSuelo: c(0, 0, 0), oclusion: 0.95, bloom: 0, contraste: 1.18, saturacion: 1.18,
    cielo: 0, oleaje: 1, ...cieloDe([210, 215, 220], [210, 215, 220], [220, 223, 225], [220, 223, 225], [230, 231, 230], [230, 231, 230], [240, 240, 240], [225, 228, 232]),
  },
  // Crepúsculo de la imagen del muelle sur: el sol ya casi no llega, manda el cielo y el interior es lo cálido
  atardecer: {
    noche: 0.6, exposicion: 1, dirSol: dir(-1, 12, -0.45), sol: c(1, 0.7, 0.56), fuerzaSol: 0.55,
    cenit: c(0.075, 0.135, 0.31), horizonte: c(0.66, 0.53, 0.62), suelo: c(0.13, 0.13, 0.16), halo: c(0.95, 0.5, 0.26), nubes: 0.6,
    entorno: 0.62, hemiCielo: c(0.6, 0.7, 1), hemiSuelo: c(0.5, 0.45, 0.5), hemi: 0.15,
    fondoAlto: c(96, 126, 188), fondoBajo: c(206, 201, 224), resplandor: c(250, 230, 216),
    sombraSuelo: 0.45, luzSuelo: c(0.02, 0.01, 0.008), oclusion: 0.9, bloom: 0.045, contraste: 1.15, saturacion: 1.25,
    // tomados de la imagen del muelle sur: hacia poniente y al lado opuesto, de arriba abajo; luego nube iluminada y nube en sombra
    cielo: 1, oleaje: 1.55, ...cieloDe([134, 152, 208], [72, 112, 172], [214, 208, 236], [150, 164, 212], [255, 232, 204], [244, 208, 200], [240, 184, 192], [160, 150, 188]),
  },
  // Hora azul del alzado oeste: la direccional es la claridad que queda a poniente
  noche: {
    noche: 1, exposicion: 1, dirSol: dir(-1, 26, 0.12), sol: c(0.8, 0.87, 1), fuerzaSol: 0.6,
    cenit: c(0.05, 0.085, 0.16), horizonte: c(0.17, 0.225, 0.33), suelo: c(0.05, 0.06, 0.08), halo: c(0.1, 0.12, 0.17), nubes: 0.5,
    entorno: 1.2, hemiCielo: c(0.45, 0.6, 1), hemiSuelo: c(0.3, 0.32, 0.42), hemi: 0.12,
    fondoAlto: c(84, 112, 154), fondoBajo: c(126, 150, 184), resplandor: c(150, 166, 191),
    sombraSuelo: 0.5, luzSuelo: c(0.004, 0.006, 0.01), oclusion: 0.85, bloom: 0.05, contraste: 1.12, saturacion: 1.12,
    cielo: 1, oleaje: 0.9, ...cieloDe([96, 128, 174], [74, 104, 148], [128, 158, 196], [94, 126, 168], [168, 184, 210], [124, 146, 182], [150, 164, 194], [88, 108, 146]),
  },
};

for (const m of Object.values(MODOS)) Object.assign(m, { dentro: 0, radioAO: 4 });

// Desde dentro del vestíbulo. De día, sol bajo de tarde que entra por el vidrio de poniente y cielo azul; al atardecer
// y de noche, la misma luz con la exposición que pide la sala
export const MODOS_DENTRO = {
  dia: {
    ...MODOS.dia, dentro: 1, radioAO: 2.4, oclusion: 0.8, exposicion: 1.2, dirSol: dir(-1, 14, 0.42), sol: c(1, 0.8, 0.56), fuerzaSol: 10,
    cenit: c(0.15, 0.3, 0.62), horizonte: c(0.62, 0.77, 0.96), halo: c(1, 0.82, 0.58), nubes: 0.35, entorno: 0.62, contraste: 1.14, saturacion: 1.0,
    cielo: 1, ...cieloDe([104, 164, 226], [84, 146, 214], [156, 200, 238], [136, 186, 232], [226, 234, 238], [206, 224, 238], [244, 244, 242], [206, 220, 234]),
  },
  atardecer: { ...MODOS.atardecer, dentro: 1, radioAO: 2.4, oclusion: 0.75, exposicion: 1.08 },
  noche: { ...MODOS.noche, dentro: 1, radioAO: 2.4, oclusion: 0.75, exposicion: 0.95 },
};

// Salida de color (AgX + ajuste) calculada en JS: sirve para despejar qué luz hay que dar al fondo
// para que en pantalla salga exactamente el color elegido. Debe coincidir con PaseSalida.
const mul = (m, v) => [0, 1, 2].map(i => m[i] * v[0] + m[i + 3] * v[1] + m[i + 6] * v[2]);   // por columnas, como GLSL
const A2020 = [0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.088, 0.0433, 0.0113, 0.8956], DE2020 = [1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187];
const ENTRA = [0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859];
const SALE = [1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405];
const lim = v => Math.min(1, Math.max(0, v));
function aPantalla(col, m) {
  let v = mul(ENTRA, mul(A2020, col.map(x => x * m.exposicion))).map(x => {
    x = lim((Math.log2(Math.max(x, 1e-10)) + 12.47393) / 16.5);
    return 15.5 * x ** 6 - 40.14 * x ** 5 + 31.96 * x ** 4 - 6.868 * x ** 3 + 0.4298 * x * x + 0.1191 * x - 0.00232;
  });
  v = mul(DE2020, mul(SALE, v).map(x => Math.max(0, x) ** 2.2)).map(lim).map(x => x <= 0.0031308 ? x * 12.92 : 1.055 * x ** 0.41666 - 0.055);
  v = v.map(x => { const s = lim((x - 0.46) * m.contraste + 0.46); return s + (s * s * (3 - 2 * s) - s) * 0.18; });
  const l = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  return v.map(x => Math.max(0, l + (x - l) * m.saturacion));
}
function desdePantalla(o, m) {
  const meta = [o.x / 255, o.y / 255, o.z / 255]; let e = meta.map(x => Math.log(x * x + 0.01));
  const f = q => aPantalla(q.map(Math.exp), m), H = 1e-3;
  for (let it = 0; it < 60; it++) {
    const y = f(e), r = meta.map((x, i) => x - y[i]), J = new THREE.Matrix3(), c0 = [0, 1, 2].map(i => f(e.map((x, j) => x + (i === j ? H : 0))).map((x, j) => (x - y[j]) / H));
    J.set(c0[0][0], c0[1][0], c0[2][0], c0[0][1], c0[1][1], c0[2][1], c0[0][2], c0[1][2], c0[2][2]).invert();
    const d = new THREE.Vector3(...r).applyMatrix3(J); e = e.map((x, i) => x + Math.min(0.6, Math.max(-0.6, d.getComponent(i))));
  }
  return new THREE.Vector3(...e.map(Math.exp));
}
for (const m of [...Object.values(MODOS), ...Object.values(MODOS_DENTRO)]) for (const k of ['fondoAlto', 'fondoBajo', 'resplandor', ...CIELO]) m[k] = desdePantalla(m[k], m);

// Mezcla b sobre a en «salida» (números y vectores; la dirección del sol se normaliza aparte)
export function mezclar(salida, a, b, k) {
  for (const n of Object.keys(b)) {
    if (typeof b[n] === 'number') salida[n] = a[n] + (b[n] - a[n]) * k;
    else (salida[n] ||= new THREE.Vector3()).lerpVectors(a[n], b[n], k);
  }
  salida.dirSol.y = Math.max(salida.dirSol.y, 0.12); salida.dirSol.normalize();
  return salida;
}
export const copiar = m => mezclar({}, m, m, 0);

export const GLSL_CIELO = /* glsl */`
uniform vec3 uCenit, uHorizonte, uSueloCielo, uHalo, uDirSol;
vec3 cieloLiso( vec3 d ) {
  float h = max( d.y, 0.0 ), cs = max( dot( d, uDirSol ), 0.0 );
  vec3 a = mix( uHorizonte, uCenit, 1.0 - pow( 1.0 - h, 2.4 ) );
  vec2 p = normalize( d.xz + 1e-5 ), q = normalize( uDirSol.xz );
  float lado = 0.5 + 0.5 * dot( p, q );
  a += uHalo * ( 0.30 * lado * lado * exp( - h * 4.5 ) + 0.28 * pow( cs, 7.0 ) );
  return mix( a, uSueloCielo, smoothstep( 0.03, - 0.22, d.y ) );
}`;

export function uniformesCielo(estado) {
  return { uCenit: { value: estado.cenit }, uHorizonte: { value: estado.horizonte }, uSueloCielo: { value: estado.suelo }, uHalo: { value: estado.halo }, uDirSol: { value: estado.dirSol } };
}

// Generador de entornos PMREM: guarda el definitivo de cada modo y crea intermedios en las transiciones
export function crearEntornos(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer), escena = new THREE.Scene(), cache = {};
  const u = { ...uniformesCielo(copiar(MODOS.dia)), uNubes: { value: 0 }, uSolColor: { value: new THREE.Vector3() } };
  const cupula = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: /* glsl */`varying vec3 vD; uniform float uNubes; uniform vec3 uSolColor; ${GLSL_CIELO}
      float az( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float ruido( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( az( i ), az( i + vec2( 1, 0 ) ), f.x ), mix( az( i + vec2( 0, 1 ) ), az( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main(){
        vec3 d = normalize( vD ), col = cieloLiso( d );
        if ( d.y > 0.02 ) {
          vec2 p = d.xz / ( d.y + 0.22 ) * vec2( 1.1, 2.0 ); float n = 0.0, a = 0.5;
          for ( int i = 0; i < 5; i ++ ) { n += a * ruido( p ); p = p * 2.07 + 7.3; a *= 0.5; }
          float m = smoothstep( 0.46, 0.8, n ) * smoothstep( 0.02, 0.25, d.y ) * uNubes;
          col = mix( col, uHorizonte * 1.15 + uHalo * 0.35 * pow( max( dot( d, uDirSol ), 0.0 ), 3.0 ), m );
        }
        // disco solar suavizado: da un brillo especular difuso; el brillo nítido lo pone la direccional
        col += uSolColor * pow( max( dot( d, uDirSol ), 0.0 ), 260.0 );
        gl_FragColor = vec4( col, 1.0 );
      }`,
  }));
  escena.add(cupula);
  function generar(e) {
    u.uCenit.value = e.cenit; u.uHorizonte.value = e.horizonte; u.uSueloCielo.value = e.suelo; u.uHalo.value = e.halo; u.uDirSol.value = e.dirSol; u.uNubes.value = e.nubes;
    u.uSolColor.value.copy(e.sol).multiplyScalar(e.fuerzaSol * 0.9);
    return pmrem.fromScene(escena, 0, 0.1, 100);
  }
  return { generar, fijo: (modo, dentro = false) => (cache[modo + dentro] ||= generar((dentro ? MODOS_DENTRO : MODOS)[modo])) };
}
