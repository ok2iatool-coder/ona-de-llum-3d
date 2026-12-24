// Luz indirecta: rejilla de sondas alrededor del edificio, calculada en la GPU a partir de la propia escena.
// La escena se fotografía desde arriba, desde abajo y desde poniente; esas vistas (color y profundidad) bastan para
// lanzar rayos desde cada sonda y saber qué luz le llega del cielo, del suelo soleado, del techo y del vestíbulo.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GLSL_CIELO, uniformesCielo } from './estudio_cielo.js';
import { GLSL_SONDAS, ReceptorDatos } from './estudio_sombras.js';

const MIN = new THREE.Vector3(-130, 0.4, -152), N = new THREE.Vector3(64, 14, 104), PASO = new THREE.Vector3(3, 2.4, 3);
const MAX = MIN.clone().add(PASO.clone().multiply(N)), CH = THREE.ShaderChunk;

const GLSL_LEER = GLSL_SONDAS + /* glsl */`
#if NUM_LIGHT_PROBE_GRIDS > 0 && ! defined( CON_REBOTE )
  #define CON_REBOTE
  // Radiancia media (a) y su gradiente por eje; devuelve cuánto manda la rejilla. El peso de a descarta las sondas enterradas
  float leerRebote( vec3 p, vec3 n, out vec3 a, out mat3 b, out float cielo ) {
    vec3 paso = ( probesMax[ 0 ] - probesMin[ 0 ] ) / probesResolution[ 0 ], uvw = ( p + n * paso * 0.8 - probesMin[ 0 ] ) / ( probesMax[ 0 ] - probesMin[ 0 ] );
    vec3 e = min( uvw, 1.0 - uvw ) * probesResolution[ 0 ];
    float k = smoothstep( 0.5, 6.0, min( e.x, e.z ) ) * smoothstep( 1.0, 0.88, uvw.y ); a = vec3( 0.0 ); b = mat3( 0.0 ); cielo = 1.0;
    if ( k <= 0.0 ) return 0.0;
    float y = clamp( uvw.y * probesResolution[ 0 ].y, 0.5, probesResolution[ 0 ].y - 0.5 ) / ( probesResolution[ 0 ].y * 4.0 );
    vec4 t0 = textureLod( probesSH[ 0 ], vec3( uvw.xz, y ), 0.0 ), t1 = textureLod( probesSH[ 0 ], vec3( uvw.xz, y + 0.25 ), 0.0 );
    vec4 t2 = textureLod( probesSH[ 0 ], vec3( uvw.xz, y + 0.5 ), 0.0 ), t3 = textureLod( probesSH[ 0 ], vec3( uvw.xz, y + 0.75 ), 0.0 );
    float w = max( t0.a, 1e-3 ); a = t0.rgb / w; b = mat3( t1.rgb, t2.rgb, t3.rgb ) / w; cielo = t1.a / w;
    return k * smoothstep( 0.02, 0.2, t0.a ) * probesIntensity[ 0 ];
  }
#endif
`;
CH.lightprobes_pars_fragment = GLSL_LEER;
// La luz del entorno pasa a ser la que de verdad llega a cada punto; los brillos mates pierden el cielo tapado y ganan lo de alrededor
CH.lights_fragment_begin = CH.lights_fragment_begin.replace(/#if NUM_LIGHT_PROBE_GRIDS > 0[\s\S]*?#endif/, '');
CH.lights_fragment_maps += /* glsl */`
#if NUM_LIGHT_PROBE_GRIDS > 0 && defined( RE_IndirectDiffuse ) && defined( CON_REBOTE )
{
  vec3 rbP = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz, rbN = normalize( ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz ), rbA; mat3 rbB; float rbC;
  float rbK = leerRebote( rbP, rbN, rbA, rbB, rbC );
  if ( rbK > 0.0 ) {
    irradiance = mix( irradiance, max( PI * rbA + 2.0944 * ( rbB * rbN ), 0.55 * rbA ), rbK );
    #if defined( RE_IndirectSpecular ) && defined( STANDARD )
      vec3 rbR = ( vec4( reflect( - geometryViewDir, geometryNormal ), 0.0 ) * viewMatrix ).xyz;
      float rbV = clamp( rbC * 1.25, 0.0, 1.0 );
      radiance = mix( radiance, radiance * rbV + max( rbA + rbB * rbR, 0.25 * rbA ) * ( 1.0 - rbV ), rbK * smoothstep( 0.2, 0.5, material.roughness ) );
    #endif
  }
}
#endif`;
export { GLSL_LEER };

const VERT = 'void main(){ gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const RAYOS = 128;

// El suelo del muelle traía su propio oscurecido bajo el voladizo, a ojo; con la luz rebotada calculada sobra y lo dejaba casi negro
export function quitarSombraFija(raiz) {
  const vistos = new Set();
  raiz?.traverse(o => { for (const m of [o.material].flat()) if (m?.isMeshStandardMaterial && !vistos.has(m)) {
    vistos.add(m); const antes = m.onBeforeCompile, clave = m.customProgramCacheKey();
    m.onBeforeCompile = (s, r) => { antes.call(m, s, r); if (s.fragmentShader.includes('float cieloTapado')) s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n#if NUM_LIGHT_PROBE_GRIDS > 0\n  cieloTapado = 0.0;\n#endif\n'); };
    m.customProgramCacheKey = () => clave + '|rebote'; m.needsUpdate = true;
  } });
}

export function crearRebote(ctx, grupo, estado, ocultar) {
  const { renderer, escena } = ctx, datos = new ReceptorDatos(0);
  datos.boundingBox.set(MIN.clone(), MAX.clone()); datos.resolution.copy(N); datos.intensity = 0; grupo.add(datos);
  const cubo = new THREE.WebGL3DRenderTarget(N.x, N.z, N.y * 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  datos.texture = cubo.texture;                             // siempre puesta: con otra cuenta de rejillas habría que recompilar todo

  // --- Vistas de la escena ---
  const vista = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) });
  const camara = (w, h, pos, mira, arriba, fondo) => { const c = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.05, fondo); c.position.set(...pos); c.up.set(...arriba); c.lookAt(...mira); c.updateMatrixWorld(); return c; };
  const cx = (MIN.x + MAX.x) / 2, cz = (MIN.z + MAX.z) / 2, w = MAX.x - MIN.x, h = MAX.z - MIN.z, alto = 36;
  const camaras = [
    camara(w, h, [cx, 60, cz], [cx, 0, cz], [0, 0, -1], 75),          // desde arriba, todo
    camara(w, h, [cx, 60, cz], [cx, 0, cz], [0, 0, -1], 75),          // desde arriba, sin el edificio
    camara(w, h, [cx, 2.15, cz], [cx, 9, cz], [0, 0, -1], 40),        // desde el suelo hacia arriba, solo el edificio
    camara(h, alto, [-78, alto / 2, cz], [0, alto / 2, cz], [0, 1, 0], 145),   // desde poniente
  ];

  const uniforms = { ...uniformesCielo(estado), t0: { value: null }, t1: { value: null }, t2: { value: null }, t3: { value: null }, z0: { value: null }, z1: { value: null }, z2: { value: null }, z3: { value: null },
    uMin: { value: MIN }, uMax: { value: MAX }, uPasoR: { value: PASO }, uN: { value: N }, uEntorno: { value: 1 }, uHemiC: { value: new THREE.Vector3() }, uHemiS: { value: new THREE.Vector3() }, uLuces: { value: 1 } };
  const trazar = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: VERT, fragmentShader: /* glsl */`
    precision highp sampler2D; layout( location = 0 ) out vec4 o0; layout( location = 1 ) out vec4 o1; layout( location = 2 ) out vec4 o2; layout( location = 3 ) out vec4 o3;
    uniform sampler2D t0, t1, t2, t3, z0, z1, z2, z3; uniform vec3 uMin, uMax, uPasoR, uN, uHemiC, uHemiS; uniform float uEntorno, uLuces;
    ${GLSL_CIELO}
    // Planta (vistas 0 y 1; la 2 es su espejo) y alzado de poniente (vista 3)
    vec2 enPlanta( vec3 p ){ return vec2( ( p.x - uMin.x ) / ( uMax.x - uMin.x ), 1.0 - ( p.z - uMin.z ) / ( uMax.z - uMin.z ) ); }
    vec2 enAlzado( vec3 p ){ return vec2( ( p.z - uMin.z ) / ( uMax.z - uMin.z ), p.y / 36.0 ); }
    // x = cara de arriba, y = suelo sin edificio, z = cara de abajo del edificio, w = fondo visto desde poniente
    vec4 cotas( vec3 p ){
      vec2 a = enPlanta( p ); float d = textureLod( z2, vec2( 1.0 - a.x, a.y ), 0.0 ).r;
      return vec4( 59.95 - 74.95 * textureLod( z0, a, 0.0 ).r, 59.95 - 74.95 * textureLod( z1, a, 0.0 ).r, d < 1.0 ? 2.2 + 39.95 * d : 1e3, - 77.95 + 144.95 * textureLod( z3, enAlzado( p ), 0.0 ).r );
    }
    // 0 = aire, 1 = suelo o vecinos, 2 = losa del edificio, 3 = detrás de la fachada
    int que( vec3 p, vec4 c ){
      return p.y < c.y ? 1 : p.y < c.x && c.x > c.y + 0.3 && ( p.y > c.z || c.z > 900.0 ) ? 2 : c.z < 900.0 && p.y < c.z && p.x > c.w ? 3 : 0;
    }
    vec3 rayo( vec3 P, vec3 d, out float libre ){
      vec3 q = P, p = P; float t = 0.5; int k = 0; vec4 c = vec4( 0.0 );
      for ( int i = 0; i < 64; i ++ ) {
        p = P + d * t; if ( p.y > 36.0 || p.x < uMin.x || p.z < uMin.z || p.x > uMax.x || p.z > uMax.z ) break;
        c = cotas( p ); k = que( p, c ); if ( k > 0 ) break;
        q = p; t += max( 0.6, t * 0.055 );
      }
      libre = k == 0 ? 1.0 : 0.0; vec2 a = enPlanta( p );
      vec3 cielo = cieloLiso( d ) * uEntorno + mix( uHemiS, uHemiC, d.y * 0.5 + 0.5 );
      vec3 arriba = textureLod( t0, a, 0.0 ).rgb, suelo = textureLod( t1, a, 0.0 ).rgb, techo = textureLod( t2, vec2( 1.0 - a.x, a.y ), 0.0 ).rgb * uLuces, frente = textureLod( t3, enAlzado( p ), 0.0 ).rgb * uLuces;
      vec3 losa = q.y >= c.x ? arriba : c.z < 900.0 && q.y <= c.z ? techo : d.x > 0.0 ? frente : arriba * 0.6;
      return k == 0 ? cielo : k == 1 ? suelo * ( q.y >= c.y ? 1.0 : 0.6 ) : k == 2 ? losa : frente * ( d.x > 0.0 ? 1.0 : 0.5 );
    }
    void main(){
      ivec2 px = ivec2( gl_FragCoord.xy ); int nx = int( uN.x ); bool vale = false;
      vec3 P0 = uMin + ( vec3( px.x % nx, px.x / nx, px.y ) + 0.5 ) * uPasoR, P = P0;
      // una sonda enterrada se asoma al hueco más cercano, siempre dentro de su propia celda
      for ( int i = 0; i < 7; i ++ ) {
        float s = ( i & 1 ) == 0 ? 0.45 : - 0.45; P = P0 + ( i == 0 ? vec3( 0.0 ) : i < 3 ? vec3( 0.0, s, 0.0 ) : i < 5 ? vec3( s, 0.0, 0.0 ) : vec3( 0.0, 0.0, s ) ) * uPasoR;
        vec4 c = cotas( P ); c.w += 0.4; if ( que( P, c ) == 0 ) { vale = true; break; }
      }
      o0 = o1 = o2 = o3 = vec4( 0.0 ); if ( ! vale ) return;
      float cielo = 0.0;
      for ( int i = 0; i < ${RAYOS}; i ++ ) {
        float y = 1.0 - ( float( i ) + 0.5 ) * 2.0 / ${RAYOS}.0, r = sqrt( 1.0 - y * y ), f = float( i ) * 2.399963; vec3 d = vec3( cos( f ) * r, y, sin( f ) * r );
        float libre; vec3 L = min( rayo( P, d, libre ), 6.0 );
        o0.rgb += L; o1.rgb += L * d.x; o2.rgb += L * d.y; o3.rgb += L * d.z; cielo += y > 0.0 ? libre : 0.0;
      }
      const float I = 1.0 / ${RAYOS}.0; o0 = vec4( o0.rgb * I, 1.0 ); o1 = vec4( o1.rgb * 3.0 * I, cielo * 2.0 * I ); o2.rgb *= 3.0 * I; o3.rgb *= 3.0 * I;
    }` }));

  // --- Resultado de cada ambiente: cuatro imágenes con todas las capas en fila ---
  const plano = () => new THREE.WebGLRenderTarget(N.x * N.y, N.z, { count: 4, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  const hechos = {}, partida = plano();
  const mezclar = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tA: { value: null }, tB: { value: null }, uK: { value: 1 }, uX: { value: 0 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: VERT,
    fragmentShader: 'uniform sampler2D tA, tB; uniform float uK; uniform int uX; void main(){ ivec2 p = ivec2( gl_FragCoord.xy ) + ivec2( uX, 0 ); gl_FragColor = mix( texelFetch( tA, p, 0 ), texelFetch( tB, p, 0 ), uK ); }' }));
  const guardar = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tCubo: { value: cubo.texture } }, glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: VERT,
    fragmentShader: `precision highp sampler3D; uniform sampler3D tCubo; layout( location = 0 ) out vec4 o0; layout( location = 1 ) out vec4 o1; layout( location = 2 ) out vec4 o2; layout( location = 3 ) out vec4 o3;
      void main(){ ivec2 p = ivec2( gl_FragCoord.xy ); ivec3 q = ivec3( p.x % ${N.x}, p.y, p.x / ${N.x} ), c = ivec3( 0, 0, ${N.y} ); o0 = texelFetch( tCubo, q, 0 ); o1 = texelFetch( tCubo, q + c, 0 ); o2 = texelFetch( tCubo, q + 2 * c, 0 ); o3 = texelFetch( tCubo, q + 3 * c, 0 ); }` }));

  function mostrar(a, b, k) {
    const rt = renderer.getRenderTarget(), u = mezclar.material.uniforms; u.uK.value = k;
    for (let s = 0; s < 4; s++) for (let y = 0; y < N.y; y++) { u.tA.value = a.textures[s]; u.tB.value = b.textures[s]; u.uX.value = y * N.x; renderer.setRenderTarget(cubo, s * N.y + y); mezclar.render(renderer); }
    renderer.setRenderTarget(rt); datos.intensity = 1;
  }

  // El programa que traza los rayos es largo de compilar: se encarga ya, en paralelo con el resto de la carga
  {
    const rt = renderer.getRenderTarget(), prueba = plano(), malla = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), trazar.material);
    renderer.setRenderTarget(prueba); renderer.compile(malla, new THREE.PerspectiveCamera()); renderer.setRenderTarget(rt); prueba.dispose(); malla.geometry.dispose();
  }

  // Las galerías altas quedan fuera del alcance de las vistas: heredan la luz de la sala a la que se asoman, solo en horizontal
  const rellenar = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t0: { value: null }, t1: { value: null }, t2: { value: null }, t3: { value: null } }, glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: VERT,
    fragmentShader: `uniform sampler2D t0, t1, t2, t3; layout( location = 0 ) out vec4 o0; layout( location = 1 ) out vec4 o1; layout( location = 2 ) out vec4 o2; layout( location = 3 ) out vec4 o3;
      void main(){
        ivec2 p = ivec2( gl_FragCoord.xy ); o0 = texelFetch( t0, p, 0 ); o1 = texelFetch( t1, p, 0 ); o2 = texelFetch( t2, p, 0 ); o3 = texelFetch( t3, p, 0 );
        if ( o0.a > 0.0 ) return;
        int c = p.x / ${N.x}; float n = 0.0; const ivec2 V[ 4 ] = ivec2[ 4 ]( ivec2( - 1, 0 ), ivec2( 1, 0 ), ivec2( 0, - 1 ), ivec2( 0, 1 ) );
        for ( int i = 0; i < 4; i ++ ) { ivec2 q = p + V[ i ]; if ( q.x < 0 || q.y < 0 || q.y >= ${N.z} || q.x / ${N.x} != c ) continue;
          vec4 a = texelFetch( t0, q, 0 ); if ( a.a <= 0.0 ) continue; float w = i == 0 ? 3.0 : 1.0; n += w;
          o0.rgb += a.rgb / a.a * w; o1 += texelFetch( t1, q, 0 ) / a.a * w; o2.rgb += texelFetch( t2, q, 0 ).rgb / a.a * w; o3.rgb += texelFetch( t3, q, 0 ).rgb / a.a * w; }
        if ( n > 0.0 ) { float k = 0.25 * 0.9 / n; o0 = vec4( o0.rgb * k, 0.25 ); o1 *= k; o2 *= k; o3 *= k; }
      }` }));

  // Calcula el rebote con la luz que haya puesta en ese momento
  function hornear(modo, e) {
    const m = ctx.modulos, rt = renderer.getRenderTarget(), edificio = [m.edificio?.grupo, m.interior?.grupo].filter(Boolean); if (!edificio.length) return;
    const vistas = [vista(384, 624), vista(384, 624), vista(384, 624), vista(624, 72)]; let salida = hechos[modo] ||= plano(), otra = modo === 'sala' ? plano() : null;
    const claro = renderer.getClearColor(new THREE.Color()), alfa = renderer.getClearAlpha(); renderer.setClearColor(0, 1);
    uniforms.uLuces.value = 1 + 0.7 * Math.min(1, e.noche * 1.6);      // de noche el vestíbulo pesa algo más: la exposición baja lo apagaba
    uniforms.uEntorno.value = e.entorno; uniforms.uHemiC.value.copy(e.hemiCielo).multiplyScalar(e.hemi / Math.PI); uniforms.uHemiS.value.copy(e.hemiSuelo).multiplyScalar(e.hemi / Math.PI);
    vistas.forEach((v, i) => { uniforms['t' + i].value = v.texture; uniforms['z' + i].value = v.depthTexture; });
    for (let vuelta = 0; vuelta < 2; vuelta++) {                       // la segunda recoge ya la luz de la primera
      datos.intensity = vuelta;
      const fuera = ocultar(); const quita = o => { if (o?.visible) { o.visible = false; fuera.push(o); } };
      edificio.forEach(g => g.traverse(o => { if (o.isMesh && o.material.transparent) quita(o); }));
      const dibujar = i => { renderer.setRenderTarget(vistas[i]); renderer.clear(); renderer.render(escena, camaras[i]); };
      dibujar(0); dibujar(3);
      const resto = escena.children.filter(o => o.visible && !edificio.includes(o) && o !== grupo); resto.forEach(o => { o.visible = false; });
      dibujar(2); resto.forEach(o => { o.visible = true; }); edificio.forEach(o => { o.visible = false; });
      dibujar(1); edificio.forEach(o => { o.visible = true; }); fuera.forEach(o => { o.visible = true; });
      renderer.setRenderTarget(salida); salida.scissorTest = true;
      for (let y = 0; y < N.y; y++) { salida.scissor.set(y * N.x, 0, N.x, N.z); renderer.setRenderTarget(salida); trazar.render(renderer); }
      salida.scissorTest = false;
      if (otra) for (let i = 0; i < 8; i++) { salida.textures.forEach((t, k) => { rellenar.material.uniforms['t' + k].value = t; }); renderer.setRenderTarget(otra); rellenar.render(renderer); [salida, otra] = [otra, salida]; }
      mostrar(salida, salida, 1);
    }
    hechos[modo] = salida; otra?.dispose();
    vistas.forEach(v => { v.depthTexture.dispose(); v.dispose(); });
    renderer.setClearColor(claro, alfa); renderer.setRenderTarget(rt);
  }
  return {
    datos, hornear,
    // Al cambiar de luz se parte de lo que se está viendo
    empezar() { const rt = renderer.getRenderTarget(); renderer.setRenderTarget(partida); guardar.render(renderer); renderer.setRenderTarget(rt); },
    fundir(modo, k) { if (hechos[modo]) mostrar(k < 1 ? partida : hechos[modo], hechos[modo], k); },
  };
}
