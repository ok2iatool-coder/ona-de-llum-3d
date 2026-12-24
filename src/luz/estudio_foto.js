// Suma temporal: cada cuadro se dibuja desplazado menos de un píxel y se mezcla con los anteriores. Con la cámara en marcha
// la historia se recoloca con la profundidad y se recorta a lo que hay alrededor; quieta, la misma suma sigue creciendo y afina.
// El canal alfa dice qué es cada píxel: 1 quieto, 0 gente (sin historia), 0,993 por cada capa de hojas, 0,5 o menos agua (memoria muy corta).
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const material = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, fragmentShader, vertexShader: VERT, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const TOPE = 96, MEMORIA = 10, AMPLITUD = 0.8;               // cuadros en reposo, cuadros en marcha y desplazamiento en píxeles

export class PaseFoto extends Pass {
  constructor(renderer, camara, u = {}, profundidad = null) {
    super(); Object.assign(this, { camara, u, viento: null, permitido: true, ancho: 4, alto: 4, n: 0, i: 0, quieta: false });
    const ext = renderer.extensions, fino = ext.has('EXT_color_buffer_float') && ext.has('OES_texture_float_linear');
    const rt = () => new THREE.WebGLRenderTarget(4, 4, { type: fino ? THREE.FloatType : THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.a = rt(); this.b = rt(); this.quad = new FullScreenQuad(null);
    this.refP = new THREE.Vector3(1e9, 0, 0); this.refQ = new THREE.Quaternion(); this.refF = 0; this.previa = new THREE.Matrix4(); this.actual = new THREE.Matrix4();
    this.sumar = material({ tAhora: { value: null }, tAntes: { value: null }, tProf: { value: profundidad }, uGiro: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2(4, 4) }, uJit: { value: new THREE.Vector2() },
      uPrimero: { value: 1 }, uMueve: { value: 0 }, uTope: { value: TOPE }, uHojas: { value: MEMORIA } }, /* glsl */`
      varying vec2 vUv; uniform sampler2D tAhora, tAntes; uniform highp sampler2D tProf; uniform mat4 uGiro; uniform vec2 uRes, uJit; uniform float uPrimero, uMueve, uTope, uHojas;
      vec3 cerrar( vec3 c ){ return c / ( 1.0 + max( c.r, max( c.g, c.b ) ) ); }
      vec4 pesos( float t ){ float a = t * t, b = a * t; return 0.5 * vec4( - b + 2.0 * a - t, 3.0 * b - 5.0 * a + 2.0, - 3.0 * b + 4.0 * a + t, b - a ); }
      // Cuadro actual leído donde caería sin desplazar: lo que no tiene historia ni vibra ni se ablanda
      vec3 firme( ivec2 tope ){
        vec2 s = gl_FragCoord.xy - 0.5 - uJit, b = floor( s ), f = s - b; vec4 wx = pesos( f.x ), wy = pesos( f.y ); vec3 r = vec3( 0.0 );
        for ( int j = 0; j < 4; j ++ ) for ( int i = 0; i < 4; i ++ ) r += wx[ i ] * wy[ j ] * cerrar( texelFetch( tAhora, clamp( ivec2( b ) + ivec2( i - 1, j - 1 ), ivec2( 0 ), tope ), 0 ).rgb );
        return clamp( r, 0.0, 0.995 );
      }
      // Historia con filtro bicúbico en cinco lecturas: recolocarla cuadro tras cuadro no la emborrona
      vec3 historia( vec2 uv ){
        vec2 q = uv * uRes, c = floor( q - 0.5 ) + 0.5, f = q - c, w0 = f * ( - 0.5 + f * ( 1.0 - 0.5 * f ) ), w1 = 1.0 + f * f * ( - 2.5 + 1.5 * f ), w3 = f * f * ( - 0.5 + 0.5 * f ), w2 = 1.0 - w0 - w1 - w3, w = w1 + w2;
        vec2 m = ( c + w2 / w ) / uRes, a = ( c - 1.0 ) / uRes, z = ( c + 2.0 ) / uRes; float k0 = w.x * w.y, k1 = w0.x * w.y, k2 = w3.x * w.y, k3 = w.x * w0.y, k4 = w.x * w3.y;
        return max( ( textureLod( tAntes, m, 0.0 ).rgb * k0 + textureLod( tAntes, vec2( a.x, m.y ), 0.0 ).rgb * k1 + textureLod( tAntes, vec2( z.x, m.y ), 0.0 ).rgb * k2
          + textureLod( tAntes, vec2( m.x, a.y ), 0.0 ).rgb * k3 + textureLod( tAntes, vec2( m.x, z.y ), 0.0 ).rgb * k4 ) / ( k0 + k1 + k2 + k3 + k4 ), 0.0 );
      }
      void main(){
        ivec2 p = ivec2( gl_FragCoord.xy ), tope = textureSize( tAhora, 0 ) - 1, cual = p; vec4 q = texelFetch( tAhora, p, 0 ); vec3 c = cerrar( q.rgb );
        vec3 m = vec3( 0.0 ), m2 = vec3( 0.0 ); float menor = 1.0, d = 2.0;
        for ( int j = - 1; j <= 1; j ++ ) for ( int i = - 1; i <= 1; i ++ ) {
          ivec2 k = clamp( p + ivec2( i, j ), ivec2( 0 ), tope ); vec4 v = texelFetch( tAhora, k, 0 ); vec3 e = cerrar( v.rgb ); m += e; m2 += e * e; menor = min( menor, v.a );
          if ( uMueve > 0.5 ) { float z = texelFetch( tProf, k, 0 ).r; if ( z < d ) { d = z; cual = k; } }
        }
        bool agua = q.a < 0.51;
        if ( menor < 0.03 || agua ) c = firme( tope );
        if ( uPrimero > 0.5 || menor < 0.03 ) { gl_FragColor = vec4( c, menor < 0.03 ? 0.0 : 1.0 ); return; }
        vec4 h; vec2 uv = vUv;
        if ( uMueve > 0.5 ) {                                    // de dónde viene este punto: manda lo más cercano del vecindario
          vec2 uc = ( vec2( cual ) + 0.5 ) / uRes; vec4 a = uGiro * vec4( vec3( uc, d ) * 2.0 - 1.0, 1.0 );
          uv = vUv - ( uc + uJit / uRes - ( a.xy / a.w * 0.5 + 0.5 ) );
          if ( a.w <= 0.0 || any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) ) { gl_FragColor = vec4( c, 1.0 ); return; }
          h = vec4( historia( uv ), texelFetch( tAntes, clamp( ivec2( uv * uRes ), ivec2( 0 ), tope ), 0 ).a );
        } else h = texelFetch( tAntes, p, 0 );
        bool quieto = q.a > 0.996; float n = min( h.a + 1.0, quieto ? uTope : agua ? 3.0 : q.a > 0.75 ? uHojas : 5.0 );
        if ( ! quieto || uMueve > 0.5 ) {                         // recorte de la historia a la media y desviación de alrededor
          m /= 9.0; vec3 s = sqrt( max( m2 / 9.0 - m * m, 0.0 ) ) * ( agua ? 0.9 : quieto ? 1.25 : uMueve > 0.5 ? 1.6 : 4.0 ) + 0.002, o = h.rgb - m, r = abs( o ) / s; h.rgb = m + o / max( 1.0, max( r.r, max( r.g, r.b ) ) );
        }
        gl_FragColor = vec4( mix( h.rgb, c, 1.0 / n ), n );
      }`);
    this.sacar = material({ t: { value: null } }, /* glsl */`varying vec2 vUv; uniform sampler2D t;
      vec4 q( ivec2 o ){ return texelFetch( t, clamp( ivec2( gl_FragCoord.xy ) + o, ivec2( 0 ), textureSize( t, 0 ) - 1 ), 0 ); }
      void main(){
        // Devuelve el detalle que quita promediar; entra poco a poco y sin halos
        vec4 h = q( ivec2( 0 ) ); vec3 a = q( ivec2( 1, 0 ) ).rgb, b = q( ivec2( - 1, 0 ) ).rgb, d = q( ivec2( 0, 1 ) ).rgb, e = q( ivec2( 0, - 1 ) ).rgb, c = h.rgb;
        vec3 lo = min( c, min( min( a, b ), min( d, e ) ) ), hi = max( c, max( max( a, b ), max( d, e ) ) );
        c = clamp( c + ( c * 4.0 - a - b - d - e ) * mix( 0.27, 0.17, smoothstep( 11.0, 40.0, h.a ) ) * min( h.a / 9.0, 1.0 ), lo * 0.9, hi + ( 1.0 - hi ) * 0.08 );
        gl_FragColor = vec4( c / max( 1.0 - max( c.r, max( c.g, c.b ) ), 0.004 ), 1.0 ); }`);
  }
  setSize(w, h) { this.ancho = w; this.alto = h; this.romper(); if (this.permitido) { this.a.setSize(w, h); this.b.setSize(w, h); } }
  permitir(v) { if (v === this.permitido) return; this.permitido = this.enabled = v; if (v) { this.a.setSize(this.ancho, this.alto); this.b.setSize(this.ancho, this.alto); } else { this.a.setSize(4, 4); this.b.setSize(4, 4); this.captura(false); } this.romper(); }
  romper() { this.n = 0; }                                    // olvida lo acumulado (corte de plano, cambio de tamaño)
  // Foto explícita: para el viento mientras dure (su reloj se queda donde está) y las hojas suman como lo quieto
  captura(si) {
    const v = this.u.viento; if (!v || si === (this.viento !== null)) return;
    if (si) { this.viento = v.value; v.value = 0; } else { v.value = this.viento; this.viento = null; }
  }
  // Antes de dibujar: mira cuánto se ha movido la cámara y desplaza la proyección una fracción de píxel. Devuelve el turno del patrón
  preparar(cambia) {
    if (!this.permitido) return -1;
    const c = this.camara, u = this.sumar.uniforms, tol = 0.06 * c.fov * Math.PI / 180 / this.alto, paso = this.refP.distanceTo(c.position), giro = 1 - Math.abs(this.refQ.dot(c.quaternion));
    this.quieta = this.refF === c.fov && paso < 0.0008 + 1e-5 * Math.abs(c.position.y) && giro < tol * tol / 8 + 1e-14;
    if (paso > 25 || giro > 0.015 || Math.abs(this.refF - c.fov) > 6) this.romper();   // corte de plano (más de 25 m o 20° de golpe)
    this.actual.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const i = ++this.i % 64 + 1, x = (halton(i, 2) - 0.5) * AMPLITUD, y = (halton(i, 3) - 0.5) * AMPLITUD, e = c.projectionMatrix.elements;
    e[8] += 2 * x / this.ancho; e[9] += 2 * y / this.alto; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); u.uJit.value.set(x, y);
    if (!this.quieta) { u.uGiro.value.copy(this.previa).multiply(c.matrixWorld).multiply(c.projectionMatrixInverse); this.previa.copy(this.actual); this.refP.copy(c.position); this.refQ.copy(c.quaternion); this.refF = c.fov; }
    const corta = cambia ? 4 : MEMORIA; u.uMueve.value = this.quieta ? 0 : 1; u.uTope.value = this.quieta && !cambia ? TOPE : corta; u.uHojas.value = !this.quieta || cambia ? corta : this.viento !== null ? TOPE : 24;
    u.uPrimero.value = this.n ? 0 : 1; u.uRes.value.set(this.ancho, this.alto);
    return this.i;
  }
  render(renderer, escribir, leer) {
    const u = this.sumar.uniforms; u.tAhora.value = leer.texture; u.tAntes.value = this.a.texture;
    this.quad.material = this.sumar; renderer.setRenderTarget(this.b); this.quad.render(renderer);
    [this.a, this.b] = [this.b, this.a]; this.n++;
    this.sacar.uniforms.t.value = this.a.texture; this.quad.material = this.sacar; renderer.setRenderTarget(this.renderToScreen ? null : escribir); this.quad.render(renderer);
  }
}

// Marca en el alfa lo que se mueve. Se llama una vez, con todo cargado
export function marcarMoviles(ctx) {
  const vistos = new Set();
  const cadaUno = (raiz, f) => raiz?.traverse(o => { for (const m of [o.material].flat()) if (m && !vistos.has(m)) { vistos.add(m); f(m); } });
  cadaUno(ctx.modulos.personas?.grupo, m => {
    if (m.transparent) {                                        // sombras de la gente: rebajan el alfa de lo que pisan
      if (m.blending !== THREE.NormalBlending) return;
      Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
      return;
    }
    const antes = m.onBeforeCompile, clave = m.customProgramCacheKey();
    m.onBeforeCompile = (s, r) => { antes.call(m, s, r); s.fragmentShader = s.fragmentShader.replace(/}\s*$/, 'gl_FragColor.a = 0.0; }'); };
    m.customProgramCacheKey = () => clave + '|movil'; m.needsUpdate = true;
  });
  // Follaje: el alfa del sombreador es cobertura; en el destino solo queda una marca tenue de «se mece»
  cadaUno(ctx.escena, m => { if (m.userData.follaje) Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ConstantAlphaFactor, blendAlpha: 0.993 }); });
}
