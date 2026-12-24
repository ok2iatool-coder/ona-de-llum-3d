// Estudio: fondo continuo, sol/luna, entorno de reflejos, transiciones de luz y postproceso.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { MODOS, MODOS_DENTRO, copiar, mezclar, crearEntornos, uniformesCielo } from './estudio_cielo.js';
import { PaseEscena, PaseSalida } from './estudio_pases.js';
import { campoDistancias } from './estudio_campo.js';
import { crearSombras } from './estudio_sombras.js';
import { crearRebote, quitarSombraFija } from './estudio_rebote.js';
import { PaseFoto, marcarMoviles } from './estudio_foto.js';

const DURACION = 1.8, Y_SUELO = -13;
const NIVELES = {
  alta: { sombra: 4096, cercana: 4096, ao: true, bloom: true, muestras: 4, foto: true, dpr: 1.5 },
  media: { sombra: 2048, foto: true, ao: false, bloom: true, muestras: 4, dpr: 1.25 },
  baja: { sombra: 1024, ao: false, bloom: false, muestras: 4, dpr: 1 },
};

export async function crear(ctx) {
  const { renderer, escena, camara, u } = ctx, grupo = new THREE.Group();
  renderer.shadowMap.type = THREE.PCFShadowMap;            // la variante «soft» ya no existe en esta versión
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;                          // se pone a cero una vez por cuadro: cuenta sombras y reflejo

  const estado = copiar(MODOS.dia), entornos = crearEntornos(renderer);
  u.dirSol.value.copy(estado.dirSol);

  // --- Fondo: degradado según la dirección de la mirada, sin horizonte; de cerca del agua, cielo con nubes ---
  const uFondo = { uAlto: { value: estado.fondoAlto }, uBajo: { value: estado.fondoBajo }, uResplandor: { value: estado.resplandor }, uInv: { value: new THREE.Matrix4() }, uDirSol: { value: estado.dirSol }, uCielo: { value: 0 },
    uAltoSol: { value: estado.altoSol }, uAltoOp: { value: estado.altoOp }, uMedioSol: { value: estado.medioSol }, uMedioOp: { value: estado.medioOp }, uBajoSol: { value: estado.bajoSol }, uBajoOp: { value: estado.bajoOp }, uNubeLuz: { value: estado.nubeLuz }, uNubeSombra: { value: estado.nubeSombra } };
  const fondo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: uFondo, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4( position.xy, 1.0, 1.0 ); }',
    fragmentShader: /* glsl */`varying vec2 vP; uniform vec3 uAlto, uBajo, uResplandor, uDirSol; uniform mat4 uInv;
      uniform vec3 uAltoSol, uAltoOp, uMedioSol, uMedioOp, uBajoSol, uBajoOp, uNubeLuz, uNubeSombra; uniform float uCielo;
      float az( vec3 p ){ p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
      float ruido( vec3 x ){ vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); vec2 e = vec2( 0, 1 );
        return mix( mix( mix( az( i ), az( i + e.yxx ), f.x ), mix( az( i + e.xyx ), az( i + e.yyx ), f.x ), f.y ),
                    mix( mix( az( i + e.xxy ), az( i + e.yxy ), f.x ), mix( az( i + e.xyy ), az( i + e.yyy ), f.x ), f.y ), f.z ); }
      float capas( vec3 p ){ float s = 0.0, a = 0.5; for ( int i = 0; i < 6; i ++ ) { s += a * ruido( p ); p = p * 2.03 + 5.7; a *= 0.56; } return s; }
      vec3 cielo( vec3 d ) {
        vec2 h = normalize( d.xz + 1e-5 ); float e = max( d.y, 0.0 );
        float lado = smoothstep( - 0.35, 1.0, dot( h, normalize( uDirSol.xz ) ) );
        vec3 alto = mix( uAltoOp, uAltoSol, lado ), medio = mix( uMedioOp, uMedioSol, lado ), bajo = mix( uBajoOp, uBajoSol, lado );
        vec3 col = mix( mix( bajo, medio, smoothstep( 0.0, mix( 0.17, 0.25, lado ), e ) ), alto, smoothstep( 0.08, mix( 0.38, 0.52, lado ), e ) );
        // nubes finas y tendidas: ruido muy estirado en horizontal, solo a media altura
        vec3 p = vec3( h * 7.0, e * 30.0 ) + 11.0; p.z += 0.9 * ( ruido( p * 0.8 ) - 0.5 ) + 0.5 * ( ruido( p * 2.6 ) - 0.5 );
        float zona = smoothstep( 0.46, 0.74, ruido( vec3( h * 2.4 + 7.3, e * 9.0 + 1.7 ) ) ) * smoothstep( 0.05, 0.12, e ) * smoothstep( 0.46, 0.22, e );
        float n = capas( p ), n2 = capas( p + vec3( 0.0, 0.0, 0.42 ) );
        float m = smoothstep( 0.52, 0.82, n + 0.10 * zona ) * zona;
        vec3 nube = mix( uNubeSombra, uNubeLuz, clamp( 0.30 + ( n2 - n ) * 3.0 + 0.45 * lado, 0.0, 1.0 ) );
        return mix( col, nube, m * 0.62 );
      }
      void main(){
        vec4 a = uInv * vec4( vP, 1.0, 1.0 ), b = uInv * vec4( 0.0, 0.0, 1.0, 1.0 );
        vec3 d = normalize( a.xyz / a.w ); float y = d.y, c = normalize( b.xyz / b.w ).y;
        // parte sigue a la cámara y parte a la pantalla: el degradado se lee igual desde cualquier altura
        float t = smoothstep( - 0.62, 0.62, ( y - c ) * 1.15 + c * 0.35 );
        vec3 col = mix( uBajo, uAlto, t );
        vec2 q = ( vP - vec2( 0.0, - 0.62 ) ) * vec2( 0.62, 1.25 );
        // mirando hacia abajo el resplandor se calma: la maqueta no debe quedar a contraluz
        col = mix( col, uResplandor, ( 0.92 - 0.42 * smoothstep( - 0.12, - 0.45, c ) ) * exp( - dot( q, q ) * 2.1 ) );
        // con la cámara baja el fondo pasa a ser un cielo de verdad, ligado a la dirección de la mirada
        float k = uCielo * smoothstep( - 0.34, - 0.10, c );
        if ( k > 0.002 ) col = mix( col, cielo( d ), k );
        gl_FragColor = vec4( col, 1.0 );
      }`,
  }));
  fondo.frustumCulled = false; fondo.renderOrder = -1000; grupo.add(fondo);

  // --- Suelo: no se dibuja, solo recoge la sombra de contacto y el resplandor nocturno ---
  const { textura, caja } = campoDistancias(ctx.datos);
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(caja.z, caja.w).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { tCampo: { value: textura }, uCaja: { value: caja }, uDirSol: { value: estado.dirSol }, uSombra: { value: 0 }, uLuz: { value: estado.luzSuelo } },
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 vW; void main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`varying vec2 vW; uniform sampler2D tCampo; uniform vec4 uCaja; uniform vec3 uDirSol, uLuz; uniform float uSombra;
      float dist( vec2 p ){ return - texture2D( tCampo, ( p - uCaja.xy ) / uCaja.zw ).r; }
      void main(){
        float d = max( dist( vW ), 0.0 );
        float s = 0.62 * exp( - d / 5.0 ) + 0.38 * exp( - d / 34.0 );
        // sombra arrojada del bloque, muy difusa
        vec2 k = uDirSol.xz / max( uDirSol.y, 0.25 ); float a = 0.0;
        for ( int i = 1; i <= 5; i ++ ) { float h = float( i ) * 2.6; a += smoothstep( 4.0 + h, - 4.0 - h, dist( vW + k * h ) ); }
        s = 1.0 - ( 1.0 - s ) * ( 1.0 - a * 0.13 );
        vec2 e = ( vW - uCaja.xy ) / uCaja.zw; float b = smoothstep( 0.0, 0.16, min( min( e.x, 1.0 - e.x ), min( e.y, 1.0 - e.y ) ) );
        gl_FragColor = vec4( uLuz * ( exp( - d / 42.0 ) + 0.8 * exp( - d / 9.0 ) ) * b, s * uSombra * b );
      }`,
  }));
  suelo.position.set(caja.x + caja.z / 2, Y_SUELO, caja.y + caja.w / 2); suelo.renderOrder = -900; grupo.add(suelo);

  // --- Luces: el sol (con sus sombras) y una hemisférica suave. Capa 1 = también iluminan el reflejo ---
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  hemi.layers.enable(1); grupo.add(hemi);
  const sombras = crearSombras(ctx, grupo, estado.dirSol), { sol } = sombras;

  // --- Luz rebotada: solo donde hay margen; en móvil se queda la luz ambiente de siempre ---
  const ocultar = () => {                                     // lo que no debe salir en las vistas de cálculo
    const m = ctx.modulos, fuera = [];
    for (const o of [m.vegetacion?.grupo, m.personas?.grupo, m.interfaz?.grupo, fondo, suelo]) if (o?.visible) { o.visible = false; fuera.push(o); }
    return fuera;
  };
  const rebote = ctx.calidad.nivel === 'baja' || !renderer.extensions.has('EXT_color_buffer_float') ? null : crearRebote(ctx, grupo, estado, ocultar);

  // --- Postproceso ---
  const compositor = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
  const paseEscena = new PaseEscena(escena, camara), paseBloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0, 0.35, 1.1), paseSalida = new PaseSalida(), foto = new PaseFoto(renderer, camara, u, paseEscena.rt.depthTexture);
  compositor.addPass(paseEscena); compositor.addPass(foto); compositor.addPass(paseBloom); compositor.addPass(paseSalida);

  function redimensionar(w, h) { compositor.setPixelRatio(renderer.getPixelRatio()); compositor.setSize(w, h); }
  function ajustarNivel(n) {
    const q = NIVELES[n] || NIVELES.alta;
    sombras.nivel(q); foto.permitir(!!q.foto);
    paseEscena.oclusion = q.ao; paseEscena.muestras(Math.min(q.muestras, renderer.capabilities.maxSamples));
  }
  // Cambia la calidad en caliente. Los módulos que lo permitan reciben el aviso en su propio calidad()
  function calidad(n) {
    if (!NIVELES[n]) return ctx.calidad.nivel;
    ctx.calidad.nivel = n; ctx.calidad.dpr = NIVELES[n].dpr;
    ajustarNivel(n); ctx.modulos.agua?.calidad?.(n); ctx.medidas();
    return n;
  }
  ajustarNivel(ctx.calidad.nivel);
  { const t = renderer.getSize(new THREE.Vector2()); redimensionar(t.x, t.y); }

  // --- Aplicar y animar el ambiente ---
  const TIBIO_ALTO = new THREE.Color(1, 0.8, 0.58), TIBIO_BAJO = new THREE.Color(1, 0.7, 0.44);
  let desde = null, hacia = null, modoFinal = 'dia', avance = 1, pasoEntorno = 0, temporal = null, refrescos = 0;
  function aplicar() {
    u.noche.value = estado.noche; if (u.dentro) u.dentro.value = estado.dentro; u.dirSol.value.copy(estado.dirSol);
    sol.color.setRGB(estado.sol.x, estado.sol.y, estado.sol.z); sol.intensity = estado.fuerzaSol;
    hemi.color.setRGB(estado.hemiCielo.x, estado.hemiCielo.y, estado.hemiCielo.z); hemi.groundColor.setRGB(estado.hemiSuelo.x, estado.hemiSuelo.y, estado.hemiSuelo.z); hemi.intensity = estado.hemi;
    escena.environmentIntensity = estado.entorno;
    // Sin luz rebotada calculada (calidad baja), la sala de día recibe menos cielo y un rebote cálido parejo
    if (!rebote && estado.dentro > 0) {
      const k = estado.dentro * (1 - Math.min(1, estado.noche * 1.7)); escena.environmentIntensity *= 1 - 0.78 * k; hemi.intensity += 2.3 * k;
      hemi.color.lerp(TIBIO_ALTO, k); hemi.groundColor.lerp(TIBIO_BAJO, k);
    }
    uFondo.uCielo.value = estado.cielo;
    suelo.material.uniforms.uSombra.value = estado.sombraSuelo;
    paseEscena.fuerza = estado.oclusion; paseEscena.matAO.uniforms.uRadio.value = estado.radioAO;
    // el halo es solo para las luces: el umbral queda siempre por encima del fondo
    const f = estado.resplandor; paseBloom.threshold = Math.max(1.1, 1.15 * (0.2126 * f.x + 0.7152 * f.y + 0.0722 * f.z));
    paseBloom.strength = estado.bloom; paseBloom.enabled = estado.bloom > 0.004 && (NIVELES[ctx.calidad.nivel] || NIVELES.alta).bloom;
    const s = paseSalida.quad.material.uniforms; s.uExposicion.value = estado.exposicion; s.uAjuste.value.set(estado.contraste, estado.saturacion);
  }
  function ponerEntorno(rt, esTemporal) {
    escena.environment = rt.texture; if (temporal) temporal.dispose(); temporal = esTemporal ? rt : null;
  }
  // Clave de la luz rebotada: dentro, de día, el sol es otro y lleva la suya
  let enSala = false;
  const claveRebote = () => (enSala && modoFinal === 'dia' ? 'sala' : modoFinal);
  // Luz de la sala: `si` al entrar en el vestíbulo, `no` al salir. Vale con cualquier ambiente y sigue puesta si se cambia de uno a otro
  function dentro(si, inmediato = false) {
    si = !!si; if (si === enSala) { if (inmediato && avance < 1) ambiente(modoFinal, true); return; }
    enSala = si; ambiente(modoFinal, inmediato);
  }
  function ambiente(modo, inmediato) {
    if (!MODOS[modo]) return;
    modoFinal = modo; hacia = (enSala ? MODOS_DENTRO : MODOS)[modo]; sombras.sala(enSala);
    if (inmediato) { mezclar(estado, hacia, hacia, 1); avance = 1; aplicar(); ponerEntorno(entornos.fijo(modo, enSala), false); rebote?.fundir(claveRebote(), 1); sombras.ensuciar(); foto.romper(); return; }
    desde = copiar(estado); avance = 0; pasoEntorno = 0; rebote?.empezar();
  }
  function actualizar(dt) {
    if (avance >= 1) return;
    avance = Math.min(1, avance + dt / DURACION);
    const k = avance * avance * (3 - 2 * avance);
    mezclar(estado, desde, hacia, k); aplicar(); rebote?.fundir(claveRebote(), k);
    if (avance >= 1) { ponerEntorno(entornos.fijo(modoFinal, enSala), false); sombras.ensuciar(); }
    else if (avance > pasoEntorno + 0.09) { pasoEntorno = avance; ponerEntorno(entornos.generar(estado), true); sombras.ensuciar(); }
  }
  const refrescarSombras = () => sombras.refrescar();
  // Calcula la luz rebotada del ambiente puesto; lo llama el arranque con todo cargado
  let preparado = false;
  function preparar() {
    if (preparado) return; preparado = true; marcarMoviles(ctx); sombras.dosCaras(); if (rebote) quitarSombraFija(ctx.modulos.muelle?.grupo);
    // la gente ya lleva su sombra calculada: en el mapa, que no se rehace cada cuadro, quedaría clavada en el suelo
    ctx.modulos.personas?.grupo?.traverse(o => { if (o.isInstancedMesh) o.castShadow = false; });
  }
  function hornear() { preparar(); sombras.encuadrarTodo(); sombras.actualizar(); rebote?.hornear(claveRebote(), estado); sombras.ensuciar(); }
  // Al terminar la carga se preparan los otros entornos, para que el primer cambio de luz no dé un tirón
  addEventListener('maqueta:lista', () => {
    refrescos = 30; preparar();
    Object.keys(MODOS).forEach((m, i) => setTimeout(() => entornos.fijo(m), 600 + i * 300));
  });

  function dibujar(dt) {
    renderer.info.reset();
    camara.updateMatrixWorld();
    const n = foto.preparar(avance < 1);
    // el patrón de sombra y oclusión cambia en cada cuadro, y la suma temporal lo borra
    const fase = n > 0 ? n * 0.618034 % 1 : 0; sombras.fase(fase); paseEscena.fase = fase;
    // giro de la vista sin traslación: basta para el degradado
    uFondo.uInv.value.copy(camara.matrixWorld).setPosition(0, 0, 0).multiply(camara.projectionMatrixInverse);
    sombras.encuadrar();
    if (refrescos > 0 && --refrescos === 0) refrescarSombras();   // por si algún módulo termina tarde
    sombras.actualizar();
    ctx.modulos.agua?.reflejar?.();
    compositor.render(dt);
    if (n > 0) camara.updateProjectionMatrix();
  }
  aplicar(); ponerEntorno(entornos.fijo('dia'), false);
  paseBloom.render(renderer, compositor.writeBuffer, compositor.readBuffer, 0, false); renderer.setRenderTarget(null);   // compila sus programas ya

  return { grupo, ambiente, actualizar, redimensionar, dibujar, calidad, dentro, refrescarSombras, preparar, hornear, foto, rebote, sombras, pases: { escena: paseEscena, salida: paseSalida }, estado, uniformesCielo: () => uniformesCielo(estado), sol };
}
