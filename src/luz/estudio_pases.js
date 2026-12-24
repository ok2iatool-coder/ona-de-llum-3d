// Pases de postproceso: escena con MSAA + oclusión ambiental propia, y salida AgX con ajuste de color.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const material = (uniforms, fragmentShader, defines = {}) => new THREE.ShaderMaterial({ uniforms, fragmentShader, defines, vertexShader: VERT, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
const LINEAL = 'uniform vec2 uPlanos; float lineal( float d ){ return uPlanos.x * uPlanos.y / ( uPlanos.y - d * ( uPlanos.y - uPlanos.x ) ); }';

export class PaseEscena extends Pass {
  constructor(escena, camara) {
    super();
    Object.assign(this, { escena, camara, oclusion: true, fuerza: 1, quad: new FullScreenQuad(null) });
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    const op = { type: THREE.UnsignedByteType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.aoA = new THREE.WebGLRenderTarget(4, 4, op); this.aoB = new THREE.WebGLRenderTarget(4, 4, op);
    const planos = { value: new THREE.Vector2(1, 9000) }, prof = { value: this.rt.depthTexture };
    // Horizontes en 3 cortes por píxel (GTAO) a media resolución
    this.matAO = material({ tProf: prof, uPlanos: planos, uTan: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2() }, uRadio: { value: 9 }, uFase: { value: 0 } }, /* glsl */`
      varying vec2 vUv; uniform sampler2D tProf; uniform vec2 uTan, uRes; uniform float uRadio, uFase; ${LINEAL}
      const float PI = 3.14159265;
      vec3 punto( vec2 uv ){ float z = lineal( textureLod( tProf, uv, 0.0 ).r ); return vec3( ( uv * 2.0 - 1.0 ) * uTan * z, - z ); }
      void main(){
        float d = textureLod( tProf, vUv, 0.0 ).r;
        if ( d >= 1.0 ) { gl_FragColor = vec4( 1.0 ); return; }
        vec3 P = punto( vUv ), V = normalize( - P ); vec2 px = 1.0 / uRes;
        vec3 r = punto( vUv + vec2( px.x, 0 ) ) - P, l = P - punto( vUv - vec2( px.x, 0 ) );
        vec3 u = punto( vUv + vec2( 0, px.y ) ) - P, b = P - punto( vUv - vec2( 0, px.y ) );
        vec3 N = normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( u.z ) < abs( b.z ) ? u : b ) );
        float z = - P.z, radPx = uRadio / z * uRes.y * 0.5 / uTan.y, lim = min( radPx, 150.0 ), R = uRadio * lim / radPx;
        if ( radPx < 1.5 ) { gl_FragColor = vec4( 1.0 ); return; }
        float n1 = fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) + uFase );
        float n2 = fract( n1 * 7.13 + 0.37 ), vis = 0.0;
        for ( int i = 0; i < CORTES; i ++ ) {
          float phi = ( float( i ) + n1 ) * PI / float( CORTES ); vec2 o = vec2( cos( phi ), sin( phi ) );
          vec3 D = vec3( o, 0.0 ), Do = D - dot( D, V ) * V, eje = normalize( cross( D, V ) );
          vec3 pn = N - eje * dot( N, eje ); float lp = max( length( pn ), 1e-4 );
          float n = sign( dot( Do, pn ) ) * acos( clamp( dot( pn, V ) / lp, 0.0, 1.0 ) );
          vec2 hc = vec2( cos( n + PI * 0.5 ), cos( n - PI * 0.5 ) );
          for ( int j = 0; j < PASOS; j ++ ) {
            float s = ( float( j ) + n2 ) / float( PASOS ); s = s * s * lim + 1.2; vec2 off = o * s * px;
            vec3 a = punto( vUv + off ) - P, c = punto( vUv - off ) - P; float la = length( a ), lc = length( c );
            float wa = clamp( 1.6 - 1.6 * la / R, 0.0, 1.0 ), wc = clamp( 1.6 - 1.6 * lc / R, 0.0, 1.0 );
            hc.x = max( hc.x, mix( cos( n + PI * 0.5 ), dot( a, V ) / la, wa ) );
            hc.y = max( hc.y, mix( cos( n - PI * 0.5 ), dot( c, V ) / lc, wc ) );
          }
          float h1 = acos( clamp( hc.x, - 1.0, 1.0 ) ), h0 = - acos( clamp( hc.y, - 1.0, 1.0 ) );
          vis += lp * 0.25 * ( ( cos( n ) + 2.0 * h0 * sin( n ) - cos( 2.0 * h0 - n ) ) + ( cos( n ) + 2.0 * h1 * sin( n ) - cos( 2.0 * h1 - n ) ) );
        }
        gl_FragColor = vec4( clamp( vis / float( CORTES ), 0.0, 1.0 ) );
      }`, { CORTES: 3, PASOS: 5 });
    // Desenfoque separable que respeta los saltos de profundidad
    this.matBlur = material({ tAO: { value: null }, tProf: prof, uPlanos: planos, uDir: { value: new THREE.Vector2() } }, /* glsl */`
      varying vec2 vUv; uniform sampler2D tAO, tProf; uniform vec2 uDir; ${LINEAL}
      void main(){
        float z = lineal( textureLod( tProf, vUv, 0.0 ).r ), s = 0.0, w = 0.0;
        float dz = ( lineal( textureLod( tProf, vUv + uDir, 0.0 ).r ) - lineal( textureLod( tProf, vUv - uDir, 0.0 ).r ) ) * 0.5;
        dz = clamp( dz, - z * 0.01, z * 0.01 );
        for ( int i = - 4; i <= 4; i ++ ) {
          vec2 q = vUv + uDir * float( i ); float e = lineal( textureLod( tProf, q, 0.0 ).r ) - z - dz * float( i );
          float k = exp( - float( i * i ) * 0.09 - abs( e ) / ( 0.35 + z * 0.0015 ) );
          s += k * textureLod( tAO, q, 0.0 ).r; w += k;
        }
        gl_FragColor = vec4( s / w );
      }`);
    this.matUnir = material({ tColor: { value: this.rt.texture }, tAO: { value: this.aoA.texture }, tProf: prof, uPlanos: planos, uResAO: { value: new THREE.Vector2() }, uFuerza: { value: 1 }, uInvVP: { value: new THREE.Matrix4() } }, /* glsl */`
      varying vec2 vUv; uniform sampler2D tColor, tAO, tProf; uniform vec2 uResAO; uniform float uFuerza; uniform mat4 uInvVP; ${LINEAL}
      void main(){
        vec4 t = texture2D( tColor, vUv ); vec3 c = max( t.rgb, 0.0 ); float d = textureLod( tProf, vUv, 0.0 ).r;
        // marca para el modo foto: la lámina de agua (y = 0) se mueve siempre
        if ( d < 1.0 ) { vec4 m = uInvVP * vec4( vec3( vUv, d ) * 2.0 - 1.0, 1.0 ); if ( abs( m.y / m.w ) < 0.03 + lineal( d ) * 0.0004 ) t.a *= 0.5; }
        #ifdef CON_AO
          if ( d < 1.0 ) {
            float z = lineal( d ), s = 0.0, w = 0.0; vec2 p = vUv * uResAO - 0.5, b = floor( p ), f = p - b;
            for ( int i = 0; i < 4; i ++ ) {
              vec2 o = vec2( i & 1, i >> 1 ), q = ( b + o + 0.5 ) / uResAO, g = mix( 1.0 - f, f, o );
              float k = ( g.x * g.y + 0.001 ) / ( 0.02 + abs( lineal( textureLod( tProf, q, 0.0 ).r ) - z ) / ( 0.3 + z * 0.002 ) );
              s += k * textureLod( tAO, q, 0.0 ).r; w += k;
            }
            float ao = pow( s / w, 1.35 ), l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
            ao = mix( 1.0, ao, uFuerza * ( 1.0 - smoothstep( 1.0, 2.6, l ) ) );       // lo que emite luz no se oscurece
            vec3 alb = clamp( c * 1.1, 0.0, 0.7 );                                    // rebote: lo claro se ensucia menos
            c *= max( vec3( ao ), ( ( ao * ( 2.04 * alb - 0.33 ) + ( 0.64 - 4.79 * alb ) ) * ao + ( 2.76 * alb + 0.69 ) ) * ao );
          }
        #endif
        gl_FragColor = vec4( min( c, 60.0 ), min( t.a, 1.0 ) );
      }`);
  }
  setSize(w, h) {
    this.rt.setSize(w, h);
    const a = Math.ceil(w / 2), b = Math.ceil(h / 2); this.aoA.setSize(a, b); this.aoB.setSize(a, b);
    this.matAO.uniforms.uRes.value.set(a, b); this.matUnir.uniforms.uResAO.value.set(a, b);
  }
  muestras(n) { if (this.rt.samples !== n) { this.rt.dispose(); this.rt.samples = n; } }
  render(renderer, escribir) {
    const { camara, quad } = this;
    renderer.setRenderTarget(this.rt); renderer.render(this.escena, camara);
    const con = this.oclusion && this.fuerza > 0.01;
    if (con) {
      const u = this.matAO.uniforms, t = Math.tan(camara.fov * Math.PI / 360);
      u.uFase.value = this.fase ?? 0; u.uPlanos.value.set(camara.near, camara.far); u.uTan.value.set(t * camara.aspect, t);
      const pasar = (m, a) => { quad.material = m; renderer.setRenderTarget(a); quad.render(renderer); };
      pasar(this.matAO, this.aoA);
      const b = this.matBlur.uniforms;
      b.tAO.value = this.aoA.texture; b.uDir.value.set(1 / this.aoA.width, 0); pasar(this.matBlur, this.aoB);
      b.tAO.value = this.aoB.texture; b.uDir.value.set(0, 1 / this.aoA.height); pasar(this.matBlur, this.aoA);
      this.matUnir.uniforms.uFuerza.value = this.fuerza;
    }
    this.matUnir.uniforms.uPlanos.value.set(camara.near, camara.far); this.matUnir.uniforms.uInvVP.value.multiplyMatrices(camara.matrixWorld, camara.projectionMatrixInverse);
    if (con !== ('CON_AO' in this.matUnir.defines)) { if (con) this.matUnir.defines.CON_AO = 1; else delete this.matUnir.defines.CON_AO; this.matUnir.needsUpdate = true; }
    quad.material = this.matUnir; renderer.setRenderTarget(this.renderToScreen ? null : escribir); quad.render(renderer);
  }
}

export class PaseSalida extends Pass {
  constructor() {
    super();
    this.quad = new FullScreenQuad(material({ tColor: { value: null }, uExposicion: { value: 1 }, uAjuste: { value: new THREE.Vector2(1, 1) }, uTiempo: { value: 0 } }, /* glsl */`
      varying vec2 vUv; uniform sampler2D tColor; uniform float uExposicion, uTiempo; uniform vec2 uAjuste;
      #define toneMappingExposure 1.0
      ${THREE.ShaderChunk.tonemapping_pars_fragment.replace('uniform float toneMappingExposure;', '')}
      void main(){
        vec3 c = AgXToneMapping( texture2D( tColor, vUv ).rgb * uExposicion );
        c = mix( pow( c, vec3( 0.41666 ) ) * 1.055 - 0.055, c * 12.92, vec3( lessThanEqual( c, vec3( 0.0031308 ) ) ) );
        // contraste en S alrededor del gris medio y algo más de saturación en los tonos medios
        vec3 s = clamp( ( c - 0.46 ) * uAjuste.x + 0.46, 0.0, 1.0 ); c = mix( s, s * s * ( 3.0 - 2.0 * s ), 0.18 );
        c = max( mix( vec3( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ), c, uAjuste.y ), 0.0 );
        vec2 v = vUv - 0.5; c *= 1.0 - 0.07 * smoothstep( 0.12, 0.62, dot( v, v ) * 1.25 );
        // tramado: evita bandas en el degradado del fondo
        float g = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
        gl_FragColor = vec4( c + ( g - 0.5 ) / 255.0, 1.0 );
      }`));
  }
  render(renderer, escribir, leer) {
    this.quad.material.uniforms.tColor.value = leer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : escribir); this.quad.render(renderer);
  }
}
