// Reflejos del vidrio: sondas cúbicas capturadas delante de cada fachada, con corrección de paralaje en el sombreador.
// Solo se vuelven a capturar cuando cambia la luz, una cara por cuadro, y el resultado nuevo entra fundiéndose con el anterior.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GLSL_CIELO, MODOS, copiar, uniformesCielo } from './estudio_cielo.js';

// `pos`: punto de captura; `suelo`: cota donde cortan los rayos que bajan; `radio`: distancia supuesta de lo demás.
// `ciega`: cara que mira al propio edificio (nunca se consulta): se rellena solo con cielo, igual que la de arriba
const SONDAS = {
  norte: { pos: [-57, 6.5, -24], suelo: 2, radio: 130, ciega: 0 },
  sur: { pos: [-41, 6.5, 42], suelo: 2, radio: 130, ciega: 0 },
  alta: { pos: [-17, 25, 21], suelo: 14, radio: 120, ciega: -1 },
};
const NOMBRES = Object.keys(SONDAS), ARRIBA = 2;
const NIVELES = { alta: { cara: 512, seguido: true }, media: { cara: 256, seguido: false }, baja: { cara: 128, seguido: false } };
const FUNDIDO = 0.35;

export const GLSL_REFLEJO = /* glsl */`
  // El rayo se corta con el suelo o con una esfera lejana, y ese punto se mira desde la sonda
  vec3 haciaSonda( vec3 P, vec3 R, vec3 pos, float suelo, float radio ) {
    vec3 o = P - pos; float b = dot( o, R ), t = - b + sqrt( max( b * b - dot( o, o ) + radio * radio, 0.0 ) );
    if ( R.y < - 1e-3 ) t = min( t, ( suelo - P.y ) / R.y );
    return o + R * t;
  }
  vec3 sonda( samplerCube a, samplerCube b, float k, vec3 d ) {
    vec3 c = vec3( 0.0 );
    vec3 dx = dFdx( d ), dy = dFdy( d );
    if ( k < 0.999 ) c += ( 1.0 - k ) * textureGrad( a, d, dx, dy ).rgb;
    if ( k > 0.001 ) c += k * textureGrad( b, d, dx, dy ).rgb;
    return c;
  }`;

const creados = new WeakMap();
export function reflejos(ctx) {
  if (!creados.has(ctx)) creados.set(ctx, crear(ctx));
  return creados.get(ctx);
}

function crear(ctx) {
  const { renderer, escena } = ctx, estado = ctx.modulos.luz?.estado || copiar(MODOS.dia);
  let nivel = null, q = null, toma = null;                    // toma: destino con antialiasing donde se dibuja cada cara
  const mezcla = { value: 0 }, juegos = [{}, {}], uniformes = {};
  const camaras = new THREE.CubeCamera(0.3, 3000, new THREE.WebGLCubeRenderTarget(4)); camaras.coordinateSystem = renderer.coordinateSystem; camaras.updateCoordinateSystem();
  const pasar = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: 'varying vec2 vUv; uniform sampler2D t; void main(){ gl_FragColor = vec4( clamp( texture2D( t, vUv ).rgb, 0.0, 24.0 ), 1.0 ); }' }));

  // Cielo de las capturas: el físico de día y, con cámara baja al atardecer y de noche, el mismo que se ve de fondo
  const e = k => ({ value: estado[k] || estado.horizonte });
  const cielo = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    uniforms: { ...uniformesCielo(estado), uCielo: { value: 0 }, uNubes: { value: 0 }, uAltoSol: e('altoSol'), uAltoOp: e('altoOp'), uMedioSol: e('medioSol'), uMedioOp: e('medioOp'), uBajoSol: e('bajoSol'), uBajoOp: e('bajoOp'), uNubeLuz: e('nubeLuz'), uNubeSombra: e('nubeSombra') },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); }',
    fragmentShader: /* glsl */`varying vec3 vD; ${GLSL_CIELO}
      uniform vec3 uAltoSol, uAltoOp, uMedioSol, uMedioOp, uBajoSol, uBajoOp, uNubeLuz, uNubeSombra; uniform float uCielo, uNubes;
      float az( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float ruido( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( az( i ), az( i + vec2( 1, 0 ) ), f.x ), mix( az( i + vec2( 0, 1 ) ), az( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main(){
        vec3 d = normalize( vD ), fis = cieloLiso( d ); vec2 h = normalize( d.xz + 1e-5 ); float e = max( d.y, 0.0 );
        vec2 p = d.xz / ( e + 0.16 ) * vec2( 1.3, 2.3 ); float n = 0.0, a = 0.5;
        for ( int i = 0; i < 5; i ++ ) { n += a * ruido( p ); p = p * 2.07 + 7.3; a *= 0.5; }
        float m = smoothstep( 0.44, 0.74, n ) * smoothstep( 0.02, 0.14, d.y );
        fis = mix( fis, uHorizonte * 1.15, m * uNubes );
        float lado = smoothstep( - 0.35, 1.0, dot( h, normalize( uDirSol.xz ) ) );
        vec3 alto = mix( uAltoOp, uAltoSol, lado ), medio = mix( uMedioOp, uMedioSol, lado ), bajo = mix( uBajoOp, uBajoSol, lado );
        vec3 vis = mix( mix( bajo, medio, smoothstep( 0.0, mix( 0.17, 0.25, lado ), e ) ), alto, smoothstep( 0.08, mix( 0.38, 0.52, lado ), e ) );
        vis = mix( vis, mix( uNubeSombra, uNubeLuz, 0.3 + 0.6 * lado ), m * 0.5 * smoothstep( 0.6, 0.25, e ) );
        vis = mix( vis, uSueloCielo, smoothstep( 0.0, - 0.1, d.y ) );
        gl_FragColor = vec4( mix( fis, vis, uCielo ), 1.0 );
      }` }));
  cielo.frustumCulled = false; cielo.renderOrder = -2000; cielo.visible = false; escena.add(cielo);
  const soloCielo = new THREE.Scene(), cielo2 = cielo.clone(); cielo2.visible = true; soloCielo.add(cielo2);

  for (const n of NOMBRES) uniformes[n] = [{ value: null }, { value: null }];
  function preparar() {
    nivel = ctx.calidad.nivel; q = NIVELES[nivel] || NIVELES.alta;
    toma?.dispose(); for (const j of juegos) for (const n of NOMBRES) j[n]?.dispose();
    toma = new THREE.WebGLRenderTarget(q.cara, q.cara, { type: THREE.HalfFloatType, samples: 4 });
    const conR11 = renderer.extensions.has('EXT_color_buffer_float');       // 4 bytes por píxel en vez de 8
    juegos.forEach((j, i) => { for (const n of NOMBRES) {
      j[n] = new THREE.WebGLCubeRenderTarget(q.cara, { format: conR11 ? THREE.RGBFormat : THREE.RGBAFormat, type: conR11 ? THREE.UnsignedInt101111Type : THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false });
      uniformes[n][i].value = j[n].texture;
    } });
    rellenar(); hecha = '';
  }

  const ocultos = [];
  function dibujarCara(rt, nombre, cara, entera) {
    const s = SONDAS[nombre], m = ctx.modulos, tex = rt.texture, previo = renderer.getRenderTarget(), sombra = renderer.shadowMap.needsUpdate;
    camaras.position.set(...s.pos); camaras.updateMatrixWorld(true);
    renderer.shadowMap.needsUpdate = false;
    for (const c of [cielo, cielo2]) { c.material.uniforms.uCielo.value = estado.cielo ?? 0; c.material.uniforms.uNubes.value = estado.nubes ?? 0.5; }
    renderer.setRenderTarget(toma);
    if (entera && cara !== s.ciega && cara !== ARRIBA) {
      // Fuera el propio vidrio y lo de dentro, la gente (de cerca saldría deformada), la interfaz y el fondo de estudio, que depende de la pantalla
      ocultos.length = 0; const quita = o => { if (o?.visible) { o.visible = false; ocultos.push(o); } };
      quita(m.interior?.grupo); quita(m.personas?.grupo); quita(m.interfaz?.grupo); quita(m.edificio?.vidrio);
      m.luz?.grupo?.children.forEach(o => { if (o.isMesh && o.renderOrder <= -900) quita(o); });
      const a = m.agua?.materiales?.superficie?.uniforms, espejo = a?.uEspejo?.value, ext = a?.uExt?.value, lamina = m.agua?.grupo?.getObjectByName('lamina'), habia = lamina?.visible;
      if (a) { a.uEspejo.value = 0; a.uExt.value = 1; } if (lamina) lamina.visible = true;
      cielo.visible = true;
      renderer.render(escena, camaras.children[cara]);
      cielo.visible = false; for (const o of ocultos) o.visible = true;
      if (a) { a.uEspejo.value = espejo; a.uExt.value = ext; } if (lamina) lamina.visible = habia;
    } else renderer.render(soloCielo, camaras.children[cara]);
    // Los niveles reducidos se rehacen solo con la última cara
    tex.generateMipmaps = cara === 5; pasar.material.uniforms.t.value = toma.texture;
    renderer.setRenderTarget(rt, cara); pasar.render(renderer);
    renderer.setRenderTarget(previo); renderer.shadowMap.needsUpdate = sombra;
  }
  function rellenar() { for (const j of juegos) for (const n of NOMBRES) for (let c = 0; c < 6; c++) dibujarCara(j[n], n, c, false); }

  // Firma de la luz: si no cambia, no se captura nada
  const firma = () => [estado.noche, estado.fuerzaSol, estado.dirSol.x, estado.dirSol.y, estado.entorno].map(v => (+v).toFixed(3)).join();
  let activo = 0, paso = -1, meta = 0, hecha = '', enCurso = '', anterior = '', lista = false, pendiente = 0;
  addEventListener('maqueta:lista', () => { lista = true; pendiente = 1.2; });      // una segunda vuelta cuando todo ha terminado de colocarse
  function actualizar(dt) {
    if (nivel !== ctx.calidad.nivel) preparar();
    if (pendiente > 0 && (pendiente -= dt) <= 0) hecha = '';
    const d = meta - mezcla.value;
    if (d) mezcla.value = Math.abs(d) <= dt / FUNDIDO ? meta : mezcla.value + Math.sign(d) * dt / FUNDIDO;
    const f = firma(), quieta = f === anterior; anterior = f;
    if (!lista) return;
    if (paso < 0) { if (d || f === hecha || !(q.seguido || quieta)) return; paso = 0; enCurso = f; }
    const n = NOMBRES[Math.floor(paso / 6)]; dibujarCara(juegos[1 - activo][n], n, paso % 6, true);
    if (++paso === NOMBRES.length * 6) { paso = -1; hecha = enCurso; activo = 1 - activo; meta = activo; }
  }
  preparar();
  return { actualizar, mezcla, uniformes, sondas: SONDAS, estado };
}
