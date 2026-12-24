// Agua del puerto: bloque translúcido con superficie rizada, reflejo plano real y canto de corte limpio.
// Con la cámara a ras, la lámina continúa más allá del bloque y se funde con el fondo: el corte no se ve como un muro.
import * as THREE from 'three';
import { plano, azar, dentro } from '../nucleo/util.js';
import { GLSL_CIELO, MODOS, copiar, uniformesCielo } from './estudio_cielo.js';
import { GLSL_LEER } from './estudio_rebote.js';
import { campoDistancias, distancia, siluetaPlaca } from './estudio_campo.js';

const SOBRA = 1.22, Y_BLOQUE = -11, Y_BASE = -13, Y_LECHO = -9.7;
const NIVELES = { alta: { espejo: 0.5, muestras: 2, tomas: 7, escalas: 4 }, media: { espejo: 0.34, muestras: 0, tomas: 5, escalas: 4 }, baja: { espejo: 0, muestras: 0, tomas: 0, escalas: 3 } };

// Tesela periódica de olas: RG = pendiente (rms 1), B = pendiente², A = altura. Los niveles de mipmap de B
// guardan la rugosidad que se pierde al alejarse: así no hay moiré y el brillo se ensancha solo.
function texturaOlas(n) {
  const az = azar(7), tabla = new Float32Array(n), h = new Float32Array(n * n), d = new Float32Array(n * n * 4);
  for (let i = 0; i < n; i++) tabla[i] = Math.sin(i / n * Math.PI * 2);
  for (let o = 0; o < 64; o++) {
    const m = 2.5 * Math.pow(15, Math.pow(az(), 0.8)), ang = (az() + az() + az() - 1.5) * 1.5;
    const kx = Math.round(Math.cos(ang) * m), kz = Math.round(Math.sin(ang) * m), k = Math.hypot(kx, kz); if (!k) continue;
    const a = Math.pow(k, -1.55) * (0.5 + az()), f = Math.floor(az() * n);
    for (let j = 0, p = 0; j < n; j++) for (let i = 0; i < n; i++, p++) h[p] += a * tabla[(((kx * i + kz * j + f) % n) + n) % n];
  }
  let s2 = 0; const e = n - 1; let rms = 0;
  for (let p = 0; p < n * n; p++) rms += h[p] * h[p]; rms = Math.sqrt(rms / (n * n));
  for (let p = 0; p < n * n; p++) { const q = h[p] / rms; h[p] = q + 0.16 * q * q; }     // crestas más agudas que los senos
  for (let j = 0, p = 0; j < n; j++) for (let i = 0; i < n; i++, p += 4) {
    const x = h[j * n + ((i + 1) & e)] - h[j * n + ((i - 1) & e)], z = h[((j + 1) & e) * n + i] - h[((j - 1) & e) * n + i];
    d[p] = x; d[p + 1] = z; d[p + 3] = h[j * n + i]; s2 += x * x + z * z;
  }
  const c = 1 / Math.sqrt(s2 / (n * n)), b = new Uint16Array(n * n * 4), f16 = THREE.DataUtils.toHalfFloat;
  for (let p = 0; p < d.length; p += 4) { const x = d[p] * c, z = d[p + 1] * c; b[p] = f16(x); b[p + 1] = f16(z); b[p + 2] = f16(x * x + z * z); b[p + 3] = f16(d[p + 3]); }
  const t = new THREE.DataTexture(b, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// Volumen del agua: luz que entra por arriba, se tiñe y se apaga con la profundidad. Lo comparten superficie y canto.
const GLSL_VOLUMEN = /* glsl */`
uniform vec3 uLuzAgua, uAbsorcion, uDispersion, uArena;
uniform sampler2D tOlas;
// p: punto de entrada; T: rayo refractado; L: luz que llega a la superficie; tope: recorrido máximo
vec3 volumen( vec3 p, vec3 T, vec3 L, float tope ) {
  float baja = max( - T.y, 0.0 ), hondo = max( - p.y, 0.0 ), fino = 1.0 - smoothstep( 0.15, 0.9, length( fwidth( p.xz ) ) );
  float alLecho = baja > 0.001 ? ( p.y - ( ${Y_LECHO.toFixed(2)} ) ) / baja : 1e4;
  float t = clamp( alLecho, 0.0, tope );
  vec3 k = uAbsorcion * ( 1.0 + baja );
  vec3 col = uDispersion * exp( - uAbsorcion * hondo ) * ( 1.0 - exp( - k * t ) ) / k;
  if ( alLecho < tope ) {
    vec2 q = p.xz + T.xz * t;
    float g = texture2D( tOlas, q / 47.0 ).a * 0.5 + texture2D( tOlas, q.yx / 13.0 ).a * 0.3;
    col += uArena * ( 1.0 + 0.32 * g * fino ) * exp( - uAbsorcion * ( t - ( ${Y_LECHO.toFixed(2)} ) ) );
  }
  return col * L;
}`;

export async function crear(ctx) {
  const { renderer, escena, camara, u, datos } = ctx, grupo = new THREE.Group(), placa = datos.placa, silueta = siluetaPlaca(datos);
  let nivel = NIVELES[ctx.calidad.nivel] || NIVELES.alta;
  const estado = ctx.modulos.luz?.estado || copiar(MODOS.dia), { textura, caja } = campoDistancias(datos);
  const olas = texturaOlas(ctx.calidad.nivel === 'baja' ? 256 : 512);
  const volumen = {
    uLuzAgua: { value: new THREE.Vector3(1, 1, 1) }, uLuzDirecta: { value: new THREE.Vector3() },
    uAbsorcion: { value: new THREE.Vector3(0.36, 0.140, 0.112) }, uDispersion: { value: new THREE.Vector3(0.0100, 0.0094, 0.0098) }, uArena: { value: new THREE.Vector3(0.062, 0.058, 0.046) },
    tOlas: { value: olas }, uTiempo: u.tiempo, uSol: { value: new THREE.Vector3() },
  };

  // --- Reflejo plano ---
  const espejo = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: nivel.muestras, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const camEspejo = new THREE.PerspectiveCamera(), matEspejo = new THREE.Matrix4(), corte = new THREE.Plane(), c4 = new THREE.Vector4(), q4 = new THREE.Vector4();
  camEspejo.layers.set(1);
  const mirar = new THREE.Vector3(), pos = new THREE.Vector3(), arriba = new THREE.Vector3(), rot = new THREE.Matrix4(), claro = new THREE.Color(), cero = new THREE.Vector3(), gris = new THREE.Vector3();

  // --- Superficie ---
  const uSup = THREE.UniformsUtils.merge([THREE.UniformsLib.lights]);
  Object.assign(uSup, uniformesCielo(estado), volumen, {
    uNoche: u.noche, uOleaje: { value: 1 }, uExt: { value: 0 }, uTierra: { value: lineaTierra(datos.corte, datos.contorno) },
    tCampo: { value: textura }, uCaja: { value: caja }, tEspejo: { value: espejo.texture }, tProfEspejo: { value: espejo.depthTexture },
    uMatEspejo: { value: matEspejo }, uPosEspejo: { value: new THREE.Vector3() }, uInvEspejo: { value: camEspejo.projectionMatrixInverse }, uEspejo: { value: 0 }, uEjeEspejo: { value: new THREE.Vector3() }, uAltoEspejo: { value: 1 },
  });
  const crearMaterial = extra => new THREE.ShaderMaterial({ ...extra,
    uniforms: uSup, lights: true, defines: { TOMAS: nivel.tomas, ESCALAS: nivel.escalas, ...extra.defines },
    vertexShader: /* glsl */`varying vec3 vW;
      #include <common>
      #include <shadowmap_pars_vertex>
      void main(){
        vec3 transformedNormal = normalMatrix * vec3( 0.0, 1.0, 0.0 );
        vec4 worldPosition = modelMatrix * vec4( position, 1.0 ), mvPosition = viewMatrix * worldPosition;
        vW = worldPosition.xyz;
        #include <shadowmap_vertex>
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: /* glsl */`varying vec3 vW;
      #include <common>
      #include <packing>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      ${GLSL_LEER}
      ${GLSL_CIELO}
      ${GLSL_VOLUMEN}
      uniform vec3 uLuzDirecta, uSol, uPosEspejo, uEjeEspejo; uniform float uTiempo, uNoche, uEspejo, uAltoEspejo, uOleaje, uExt; uniform vec3 uTierra; uniform mat4 uInvEspejo;
      uniform sampler2D tCampo, tEspejo, tProfEspejo; uniform vec4 uCaja; uniform mat4 uMatEspejo;
      vec2 pend, giro; float vari, alt, pie;
      void olas( vec2 p, float L, float ang, vec2 v, float a ) {
        float c = cos( ang ), s = sin( ang ); mat2 R = mat2( c, s, - s, c );
        vec4 t = texture2D( tOlas, ( R * ( p + giro ) + v * uTiempo ) / L );
        // cuando la ola ocupa pocos píxeles deja de dibujarse y pasa a ser rugosidad: no se ve la tesela
        float k = 1.0 - 0.94 * smoothstep( 0.10, 0.85, pie * ( 1.0 + 6.0 / L ) / max( 1.0, 0.9 * uOleaje ) );
        pend += a * k * ( t.xy * R ); vari += a * a * max( mix( 1.0, t.z, k ) - k * k * dot( t.xy, t.xy ), 0.0 ); alt += a * k * t.w;
      }
      vec3 normalDe( vec2 s ){ return normalize( vec3( - s.x, 1.0, - s.y ) ); }
      vec4 espejar( vec3 R, float D, float lod ) {
        vec4 q = uMatEspejo * vec4( vW + R * D, 1.0 ); vec2 uv = q.xy / q.w;
        vec4 c = textureLod( tEspejo, clamp( uv, 0.002, 0.998 ), lod );
        return c * smoothstep( - 0.08, 0.02, uv.y ) * smoothstep( 1.08, 0.94, uv.y );
      }
      void main(){
        vec3 aCam = cameraPosition - vW; float lejos = length( aCam ); vec3 V = aCam / lejos;
        vec2 campo = texture2D( tCampo, ( vW.xz - uCaja.xy ) / uCaja.zw ).rg;
        float alfa = 1.0;
        #ifdef FUERA
          // crece desde el bloque hacia fuera, se desvanece a lo lejos y del lado de la ciudad, donde el corte es de tierra
          float llega = 300.0 * uExt; alfa = smoothstep( - llega, - 0.43 * llega, campo.r ) * smoothstep( 6.0, - 26.0, dot( vW.xz, uTierra.xy ) - uTierra.z );
          if ( alfa < 0.004 ) discard;
        #endif
        // rachas: zonas más lisas y más rizadas, a escala de la dársena
        float r1 = textureLod( tOlas, vW.xz / 1310.0 + uTiempo * 0.0003, 3.5 ).a, r2 = textureLod( tOlas, vW.zx / 540.0 - uTiempo * 0.0006, 3.0 ).a;
        // tamaño real del píxel sobre el agua (el lado corto) y deformación lenta que rompe la repetición
        pie = min( length( dFdx( vW.xz ) ), length( dFdy( vW.xz ) ) ); giro = 8.0 * vec2( sin( vW.z / 83.0 + sin( vW.x / 131.0 ) ), sin( vW.x / 97.0 + 1.7 * sin( vW.z / 149.0 ) ) );
        float racha = clamp( 0.86 + 0.24 * r1 + 0.15 * r2, 0.38, 1.45 );
        racha *= uOleaje * mix( 0.72, 1.0, smoothstep( 0.0, 9.0, campo.g ) );          // al abrigo del muro, más calma
        olas( vW.xz, 43.0, 0.55, vec2( 0.85, 0.2 ), 0.050 * racha );
        olas( vW.xz, 17.3, - 0.35, vec2( 0.62, - 0.18 ), 0.066 * racha );
        olas( vW.xz, 6.7, 1.15, vec2( 0.4, 0.13 ), 0.064 * racha * mix( 1.0, uOleaje, 0.5 ) );
        #if ESCALAS > 3
          olas( vW.xz, 2.3, - 1.0, vec2( 0.24, 0.1 ), 0.050 * racha * mix( 1.0, uOleaje, 0.8 ) );
          olas( vW.xz, 0.83, 2.1, vec2( 0.13, 0.05 ), 0.030 * racha );
        #else
          vari += 0.0025 * racha * racha;
        #endif
        vec3 N = normalDe( pend ); float sigma = sqrt( vari );
        float NV = max( dot( N, V ), 0.035 );
        float F = 0.02 + 0.98 * pow( 1.0 - NV, 5.0 * exp( - 2.69 * sigma ) ) / ( 1.0 + 22.7 * pow( sigma, 1.5 ) );
        float sombra = getShadowMask();

        // cielo reflejado
        vec3 R = reflect( - V, N ); R.y = abs( R.y ) + 0.35 * sigma; R = normalize( R );
        vec3 refl = cieloLiso( R );
        // edificio y muelle reflejados: varias tomas estiradas en la dirección de la mirada
        #if TOMAS > 0
        if ( uEspejo > 0.5 ) {
          vec3 R0 = reflect( - V, vec3( 0, 1, 0 ) ); vec4 q0 = uMatEspejo * vec4( vW, 1.0 );
          float az = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5;
          // distancia a lo reflejado, promediada en los alrededores para que no se marquen siluetas
          vec2 uv0 = q0.xy / q0.w; float z0 = dot( vW - uPosEspejo, uEjeEspejo ), iD = 0.0;
          for ( int i = - 4; i <= 4; i ++ ) {
            vec2 q = clamp( uv0 + vec2( ( i & 1 ) == 0 ? 0.006 : - 0.006, float( i ) * 0.0085 ), 0.0, 1.0 );
            float dz = textureLod( tProfEspejo, q, 0.0 ).r, Di = 70.0;
            if ( dz < 1.0 ) { vec4 v = uInvEspejo * vec4( vec3( q, dz ) * 2.0 - 1.0, 1.0 ); Di = clamp( ( - v.z / v.w / z0 - 1.0 ) * lejos, 0.25, 260.0 ); }
            float g = 5.0 - abs( float( i ) ); iD += g / Di;
          }
          float D = 25.0 / iD;
          vec2 mira = normalize( V.xz + 1e-4 ); vec4 s = vec4( 0.0 ); float w = 0.0;
          float ancho = sigma * 1.5 + 0.006, lod = clamp( log2( 1.0 + ancho * D / ( lejos + D ) * uAltoEspejo * 0.9 ), 0.6, 4.5 );
          for ( int i = 0; i < TOMAS; i ++ ) {
            float t = ( float( i ) + az * 0.2 ) / float( TOMAS - 1 ) * 2.0 - 1.0, g = exp( - 1.6 * t * t );
            vec3 Ri = reflect( - V, normalDe( pend + mira * t * ancho * 1.35 ) ); Ri.y = max( Ri.y, 0.012 );
            s += g * espejar( Ri, D, lod ); w += g;
          }
          s /= w;
          // de noche las luces del vestíbulo dejan vetas largas de oro, rotas por el rizo
          float oro = max( s.r - s.b, 0.0 ) * min( uNoche * 1.5, 1.0 ), giroV = atan( mira.x, mira.y );
          float veta = 0.6 * textureLod( tOlas, vec2( giroV * 1.9, 0.31 + uTiempo * 0.0012 + lejos * 0.0002 ), 1.0 ).a + 0.5 * textureLod( tOlas, vec2( giroV * 4.7, 0.77 - uTiempo * 0.002 + lejos * 0.0005 ), 1.0 ).a;
          s.rgb += oro * vec3( 1.10, 0.66, 0.26 ) * clamp( mix( 0.42, 0.85, uNoche * uNoche ) + 0.7 * veta + 2.2 * alt, - 0.35, 2.0 );
          refl = refl * ( 1.0 - min( s.a, 1.0 ) ) + s.rgb;
        }
        #endif

        // cuerpo de agua: más claro junto al canto, por donde también entra luz, y en las crestas
        vec3 T = refract( - V, N, 0.752 ); float borde = max( campo.r, 0.0 );
        vec3 luz = uLuzAgua + uLuzDirecta * mix( 0.35, 1.0, sombra );
        #if NUM_LIGHT_PROBE_GRIDS > 0
          // luz cálida que sale del vestíbulo y entra en el agua cercana
          if ( uNoche > 0.1 ) { vec3 rbA; mat3 rbB; float rbC, rbK = leerRebote( vec3( vW.x, 1.6, vW.z ), vec3( 0.0, 1.0, 0.0 ), rbA, rbB, rbC ); luz += rbK * uNoche * 1.6 * max( rbA.r - rbA.b, 0.0 ) * vec3( 1.0, 0.62, 0.28 ); }
        #endif
        vec3 cuerpo = volumen( vec3( vW.x, 0.0, vW.z ), T, luz, 60.0 ) * ( 1.0 + 0.9 * clamp( alt, - 0.3, 0.3 ) + 0.20 * r1 + 0.10 * r2 );
        cuerpo *= 1.0 + 0.35 * exp( - max( campo.g, 0.0 ) / 22.0 );          // menos fondo junto al muelle
        cuerpo += luz * vec3( 0.005, 0.0105, 0.0115 ) * exp( - borde / 1.9 ) * ( 1.0 - uExt );
        cuerpo *= 1.0 - 0.45 * exp( - max( campo.g, 0.0 ) / 1.3 );
        cuerpo = mix( vec3( dot( cuerpo, vec3( 0.25, 0.55, 0.2 ) ) ), cuerpo, 0.74 ) * 0.88 * ( 1.0 + 0.9 * uNoche * ( 1.0 - uExt ) );          // agua de puerto: petróleo, no turquesa
        vec3 col = mix( cuerpo, refl, F );

        // brillo del sol (o de la luna) con la rugosidad real de cada distancia
        vec3 H = normalize( V + uDirSol ); float nh = max( dot( N, H ), 1e-3 ), a2 = 0.0011 + 2.0 * vari, c2 = nh * nh;
        float D2 = exp( ( c2 - 1.0 ) / ( c2 * a2 ) ) / ( PI * a2 * c2 * c2 ), Fs = 0.02 + 0.98 * pow( 1.0 - max( dot( V, H ), 0.0 ), 5.0 );
        col += uSol * sombra * mix( 1.0, 0.12, uNoche ) * min( 0.55 * D2 * Fs / ( 4.0 * max( NV, 0.12 ) ), mix( 1.3, 0.3, uNoche ) );

        // arista viva del bloque
        #ifndef FUERA
        float px = max( length( fwidth( vW.xz ) ), 1e-4 ), g = max( 0.16, px * 0.9 );
        col += ( uHorizonte * 0.42 + uLuzAgua * 0.05 ) * ( 1.0 - smoothstep( g * 0.4, g, borde ) ) * min( 1.0, 0.16 / ( px * 0.9 ) + 0.35 ) * ( 1.0 - uExt );
        #endif
        gl_FragColor = vec4( col, alfa );
      }`,
  });
  const matSup = crearMaterial({}), matFuera = crearMaterial({ transparent: true, defines: { FUERA: 1 } });
  const { x: cx, y: cz, z: cw, w: ch } = caja;
  const fuera = new THREE.Mesh(plano([[cx, cz], [cx + cw, cz], [cx + cw, cz + ch], [cx, cz + ch]], 0, [silueta]), matFuera);
  fuera.receiveShadow = true; fuera.name = 'lamina'; fuera.renderOrder = -850; fuera.visible = false; grupo.add(fuera);
  const sup = new THREE.Mesh(plano(placa, 0), matSup); sup.receiveShadow = true; sup.name = 'superficie'; grupo.add(sup);

  // --- Canto del bloque ---
  const matCanto = new THREE.ShaderMaterial({
    uniforms: { ...uniformesCielo(estado), ...volumen, uFondoBajo: { value: estado.fondoBajo }, uNoche: u.noche }, side: THREE.DoubleSide,
    vertexShader: 'attribute float largo; varying vec3 vW, vN; varying float vS; void main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; vN = normal; vS = largo; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`varying vec3 vW, vN; varying float vS; uniform vec3 uLuzDirecta, uSol, uFondoBajo; uniform float uTiempo, uNoche;
      ${GLSL_CIELO}
      ${GLSL_VOLUMEN}
      void main(){
        vec3 V = normalize( cameraPosition - vW ), N = normalize( vN ); float NV = max( dot( N, V ), 0.0 ), hondo = - vW.y;
        float px = fwidth( vW.y );
        vec3 T = refract( - V, N, 0.752 ), luz = uLuzAgua + uLuzDirecta + vec3( 0.02, 0.035, 0.04 ) * uNoche;     // de noche la resina guarda algo de luz
        // perfil del lecho en el corte
        float perfil = ${Y_LECHO.toFixed(2)} + 0.22 * texture2D( tOlas, vec2( vS / 260.0, 0.31 ) ).a + 0.035 * texture2D( tOlas, vec2( vS / 60.0, 0.77 ) ).a;
        vec3 agua = volumen( vW, T, luz, 90.0 );
        // luz que entra de lado por la propia cara y se queda en los primeros metros
        float cara = 0.5 + 0.5 * dot( N, normalize( vec3( uDirSol.x, 0.0, uDirSol.z ) ) );
        agua += luz * vec3( 0.0150, 0.0225, 0.0240 ) * exp( - vec3( 0.52, 0.25, 0.215 ) * hondo ) * mix( 0.72, 1.12, cara );
        agua += luz * vec3( 0.0018, 0.0026, 0.0030 );
        agua += vec3( 0.0010, 0.0022, 0.0030 ) * uNoche;
        agua = mix( vec3( dot( agua, vec3( 0.25, 0.55, 0.2 ) ) ), agua, 0.8 ) * mix( 0.62, 0.9, uNoche );          // petróleo profundo, no turquesa
        // haces muy tenues de la superficie
        float haz = texture2D( tOlas, vec2( vS / 31.0 + uTiempo * 0.004, hondo * 0.004 ) ).a + texture2D( tOlas, vec2( vS / 11.0 - uTiempo * 0.007, hondo * 0.006 + 0.4 ) ).a;
        agua *= 1.0 + 0.032 * haz * exp( - hondo / 3.5 );
        float grano = texture2D( tOlas, vec2( vS, vW.y * 2.0 ) / 9.0 ).a;
        vec3 tierra = uArena * luz * 0.20 * ( 1.0 + 0.10 * grano ) * mix( 0.6, 1.0, smoothstep( ${Y_BLOQUE.toFixed(1)}, perfil, vW.y ) );
        tierra += vec3( 0.0040, 0.0046, 0.0052 ) * uNoche;
        vec3 col = mix( tierra, agua, smoothstep( - 0.07 - px, 0.07 + px, vW.y - perfil ) );
        // cara pulida: Fresnel sobre el estudio
        float F = min( 0.035 + 0.965 * pow( 1.0 - NV, 5.0 ), 0.42 ); vec3 R = reflect( - V, N );
        col = mix( col, mix( uFondoBajo * 0.4, cieloLiso( vec3( R.x, abs( R.y ), R.z ) ), smoothstep( - 0.25, 0.25, R.y ) ), F );
        // arista superior nítida, nunca más fina que un píxel
        float g = max( 0.17, px * 1.1 );
        col += ( uHorizonte * 0.5 + luz * 0.03 ) * ( 1.0 - smoothstep( g * 0.55, g, hondo ) ) * min( 1.0, 0.17 / px + 0.25 );
        gl_FragColor = vec4( col, 1.0 );
      }`,
  });
  // El tramo del corte de tierra lo dibuja el módulo del muelle: aquí se deja libre, con un relleno oscuro detrás
  const borde = conTierra(silueta, datos.contorno);
  const canto = new THREE.Mesh(pared(borde.puntos, 0, Y_BLOQUE, borde.saltos), matCanto); grupo.add(canto);

  // --- Base fina oscura, remetida para que el bloque parezca flotar ---
  const dentroBase = remeter(silueta, 1.6);
  const base = new THREE.Mesh(pared(dentroBase, Y_BLOQUE + 0.02, Y_BASE), new THREE.MeshStandardMaterial({ color: 0x26282b, roughness: 0.55, metalness: 0.2, side: THREE.DoubleSide }));
  grupo.add(base);
  const fondo = new THREE.Mesh(plano(silueta, Y_BLOQUE), new THREE.MeshBasicMaterial({ color: 0x05080a, side: THREE.BackSide })); grupo.add(fondo);

  // Luz media que recibe el agua, según el ambiente
  function luces() {
    uSup.uOleaje.value = estado.oleaje ?? 1;
    const e = estado, n = e.dirSol.y;
    volumen.uLuzAgua.value.copy(e.cenit).multiplyScalar(0.55).addScaledVector(e.horizonte, 0.55).multiplyScalar(e.entorno * 2.2);
    { const q = volumen.uLuzAgua.value, l = q.x * 0.3 + q.y * 0.5 + q.z * 0.2; q.lerp(gris.set(l, l, l), 0.6).addScaledVector(gris.set(0.024, 0.036, 0.042), e.noche); }   // de noche el bloque guarda un punto de luz propia
    volumen.uSol.value.copy(e.sol).multiplyScalar(e.fuerzaSol);
    volumen.uLuzDirecta.value.copy(volumen.uSol.value).multiplyScalar(n * 0.62);
  }

  // Dibuja la capa 1 vista desde debajo del agua. Lo llama el módulo luz justo antes de cada cuadro.
  function reflejar() {
    uSup.uEspejo.value = 0;
    // de cerca del agua la lámina se prolonga; al subir vuelve a ser un bloque cortado
    const k = 1 - THREE.MathUtils.smoothstep(camara.position.y, 9, 24); uSup.uExt.value = k;
    fuera.visible = k > 0.004; matFuera.depthWrite = k > 0.05;
    if (!nivel.espejo || camara.position.y <= 0.05 || ctx.u.dentro?.value > 0.5) return;   // desde dentro del vestíbulo basta el reflejo del cielo
    camara.updateMatrixWorld();
    pos.setFromMatrixPosition(camara.matrixWorld); rot.extractRotation(camara.matrixWorld);
    mirar.set(0, 0, -1).applyMatrix4(rot); arriba.set(0, 1, 0).applyMatrix4(rot);
    camEspejo.position.set(pos.x, -pos.y, pos.z); camEspejo.up.set(arriba.x, -arriba.y, arriba.z);
    camEspejo.lookAt(pos.x + mirar.x, -pos.y - mirar.y, pos.z + mirar.z); camEspejo.updateMatrixWorld();
    camEspejo.near = camara.near; camEspejo.far = camara.far; camEspejo.projectionMatrix.copy(camara.projectionMatrix);
    camEspejo.projectionMatrix.elements[0] /= SOBRA; camEspejo.projectionMatrix.elements[5] /= SOBRA;     // margen: las olas miran más allá del encuadre
    matEspejo.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(camEspejo.projectionMatrix).multiply(camEspejo.matrixWorldInverse);
    uSup.uPosEspejo.value.copy(camEspejo.position); uSup.uEjeEspejo.value.set(mirar.x, -mirar.y, mirar.z);
    // plano cercano oblicuo sobre la lámina de agua (Lengyel)
    corte.set(cero.set(0, 1, 0), -0.02).applyMatrix4(camEspejo.matrixWorldInverse);
    const p = camEspejo.projectionMatrix, e = p.elements; c4.set(corte.normal.x, corte.normal.y, corte.normal.z, corte.constant);
    q4.set((Math.sign(c4.x) + e[8]) / e[0], (Math.sign(c4.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    c4.multiplyScalar(2 / c4.dot(q4)); e[2] = c4.x; e[6] = c4.y; e[10] = c4.z + 1; e[14] = c4.w;
    camEspejo.projectionMatrixInverse.copy(p).invert();

    const rt = renderer.getRenderTarget(), pend = renderer.shadowMap.needsUpdate, alfa = renderer.getClearAlpha(), vis = grupo.visible;
    renderer.getClearColor(claro); renderer.setClearColor(0, 0); renderer.shadowMap.needsUpdate = false; grupo.visible = false;
    renderer.setRenderTarget(espejo); renderer.clear(); renderer.render(escena, camEspejo);
    renderer.setRenderTarget(rt); renderer.setClearColor(claro, alfa); renderer.shadowMap.needsUpdate = pend; grupo.visible = vis;
    uSup.uEspejo.value = 1;
  }
  function redimensionar() {
    const t = renderer.getDrawingBufferSize(new THREE.Vector2()), k = nivel.espejo || 0.01;
    espejo.setSize(Math.max(4, Math.round(t.x * k)), Math.max(4, Math.round(t.y * k))); uSup.uAltoEspejo.value = espejo.height;
  }
  function calidad(n) {
    nivel = NIVELES[n] || NIVELES.alta;
    if (espejo.samples !== nivel.muestras) { espejo.dispose(); espejo.samples = nivel.muestras; }
    for (const m of [matSup, matFuera]) { Object.assign(m.defines, { TOMAS: nivel.tomas, ESCALAS: nivel.escalas }); m.needsUpdate = true; }
    redimensionar();
  }
  redimensionar(); luces();

  return {
    grupo, calidad, reflejar, redimensionar, materiales: { superficie: matSup, canto: matCanto },
    actualizar() { luces(); if (!ctx.modulos.luz) reflejar(); },
  };
}

// Tira vertical que sigue el contorno; las esquinas de más de 25° quedan vivas
function pared(p, y1, y0, saltos = null) {
  const n = p.length, P = [], N = [], L = [], I = [], area = p.reduce((s, a, i) => { const b = p[(i + 1) % n]; return s + a[0] * b[1] - b[0] * a[1]; }, 0), signo = area > 0 ? 1 : -1;
  const nor = i => { const a = p[(i + n) % n], b = p[(i + 1 + n) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l * signo, -(b[0] - a[0]) / l * signo]; };
  const media = (a, b, propia) => { if (a[0] * b[0] + a[1] * b[1] < 0.9) return propia; const x = a[0] + b[0], z = a[1] + b[1], l = Math.hypot(x, z); return [x / l, z / l]; };
  let s = 0;
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n], m = nor(i), na = media(nor(i - 1), m, m), nb = media(m, nor(i + 1), m), l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = P.length / 3;
    if (saltos?.has(i)) { s += l; continue; }
    P.push(a[0], y1, a[1], a[0], y0, a[1], b[0], y1, b[1], b[0], y0, b[1]);
    N.push(na[0], 0, na[1], na[0], 0, na[1], nb[0], 0, nb[1], nb[0], 0, nb[1]); L.push(s, s, s + l, s + l); s += l;
    I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('largo', new THREE.Float32BufferAttribute(L, 1)); g.setIndex(I);
  return g;
}
// Desplaza el contorno hacia dentro una distancia corta
function remeter(p, d) {
  const n = p.length, area = p.reduce((s, a, i) => { const b = p[(i + 1) % n]; return s + a[0] * b[1] - b[0] * a[1]; }, 0), signo = area > 0 ? 1 : -1;
  return p.map((b, i) => {
    const a = p[(i - 1 + n) % n], c = p[(i + 1) % n], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
    const n1 = [-u[1] / lu * signo, u[0] / lu * signo], n2 = [-v[1] / lv * signo, v[0] / lv * signo], m = [n1[0] + n2[0], n1[1] + n2[1]], k = 2 * d / (m[0] ** 2 + m[1] ** 2);
    return [b[0] + m[0] * k, b[1] + m[1] * k];
  });
}
// Parte el borde de la placa donde llega la tierra y dice qué tramos ya cierra el muelle (ahí no hay canto de agua)
function conTierra(p, contorno) {
  const puntos = [], saltos = new Set(), n = p.length;
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const t = contorno.filter(q => Math.abs(dx * (q[1] - a[1]) - dz * (q[0] - a[0])) / l < 1).map(q => ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / l / l).filter(k => k * l > 0.3 && (1 - k) * l > 0.3).sort((u, v) => u - v);
    const cortes = [0, ...t, 1];
    for (let k = 0; k < cortes.length - 1; k++) {
      const m = (cortes[k] + cortes[k + 1]) / 2;
      const x = a[0] + dx * m, z = a[1] + dz * m;
      if (dentro(contorno, x, z) || distancia(contorno, x, z) < 1) saltos.add(puntos.length);
      puntos.push([a[0] + dx * cortes[k], a[1] + dz * cortes[k]]);
    }
  }
  return { puntos, saltos };
}
// Recta del corte de tierra como (normal hacia la ciudad, distancia)
function lineaTierra(corte, contorno) {
  const a = corte[0], b = corte[corte.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l;
  const c = contorno.reduce((s, q) => [s[0] + q[0] / contorno.length, s[1] + q[1] / contorno.length], [0, 0]);
  if (nx * (c[0] - a[0]) + nz * (c[1] - a[1]) > 0) { nx = -nx; nz = -nz; }
  return new THREE.Vector3(nx, nz, nx * a[0] + nz * a[1]);
}
