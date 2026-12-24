// Vidrio de las fachadas: reflejo de la escena según las sondas de luz/reflejos.js, Fresnel, paños con inclinación propia,
// ondulación leve, tinte verdoso y juntas integradas al tamaño del píxel.
import * as THREE from 'three';
import { azar } from '../nucleo/util.js';
import { reflejos, GLSL_REFLEJO } from '../luz/reflejos.js';

// paños: { a, b: planta [x, z]; y0, y1: cotas en [a, b]; fuera: normal exterior [x, z]; vuelo: distancia al borde del techo exterior; borde: su cota; fase: [en a, en b] }
export function geometriaPanos(panos, semilla = 12) {
  const P = [], N = [], A = [], B = [], I = [], r = azar(semilla);
  panos.forEach((p, i) => {
    const L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]), id = r(), k = P.length / 3, [c, d] = p.fase || [0, 0];
    for (const [q, u, v] of [[p.a, 0, 0], [p.b, 1, 0], [p.b, 1, 1], [p.a, 0, 1]]) {
      P.push(q[0], (v ? p.y1 : p.y0)[u], q[1]); N.push(p.fuera[0], 0, p.fuera[1]); A.push(p.vuelo, p.borde, u, u ? d : c); B.push(L, id, v);
    }
    I.push(k, k + 1, k + 2, k, k + 2, k + 3);
  });
  const g = new THREE.BufferGeometry(), at = (n, a, t) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, t));
  at('position', P, 3); at('normal', N, 3); at('aux', A, 4); at('pano', B, 3); g.setIndex(I);
  return g;
}

// f0: reflejo de frente. sondas: una o dos; con dos se funden entre las cotas z de `paso`. modulo: ritmo de pilares que se transparentan desde arriba
export function materialVidrio(ctx, { nombre, sondas, paso = [0, 1], modulo = 0, f0 = 0.085, sala = { value: 0 } }) {
  const r = reflejos(ctx), u = { uNoche: ctx.u.noche, uK: r.mezcla, uSala: sala, uHorizonte: { value: r.estado.horizonte } }, f = v => v.toFixed(3);
  const lee = sondas.map((n, i) => {
    const s = r.sondas[n]; [u[`t${i}a`], u[`t${i}b`]] = r.uniformes[n];
    return `sonda(t${i}a,t${i}b,uK,haciaSonda(vMundo,R,vec3(${s.pos.map(f).join()}),${f(s.suelo)},${f(s.radio)}))`;
  });
  return new THREE.ShaderMaterial({ name: nombre, uniforms: u, side: THREE.DoubleSide, transparent: true, premultipliedAlpha: true, depthWrite: false,
    vertexShader: /* glsl */`attribute vec4 aux; attribute vec3 pano; varying vec4 vAux; varying vec3 vPano, vMundo, vN; flat varying float vId;
      void main(){ vId = pano.y; vAux = aux; vPano = pano; vN = normal; vMundo = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( vMundo, 1.0 ); }`,
    fragmentShader: /* glsl */`varying vec4 vAux; varying vec3 vPano, vMundo, vN; flat varying float vId; uniform float uNoche, uK, uSala; uniform vec3 uHorizonte;
      ${sondas.map((_, i) => `uniform samplerCube t${i}a, t${i}b;`).join('\n')}
      ${GLSL_REFLEJO}
      float az( float n ){ return fract( sin( n * 91.7 + 3.1 ) * 43758.5 ); }
      // parte del píxel que cubre una línea de semiancho w a distancia d (filtro de caja)
      float cubre( float d, float w, float px ){ return clamp( ( min( d + px * 0.5, w ) - max( d - px * 0.5, - w ) ) / px, 0.0, 1.0 ); }
      void main(){
        vec3 V = normalize( cameraPosition - vMundo ), N0 = normalize( vN ), T = vec3( - N0.z, 0.0, N0.x ); float fuera = step( 0.0, dot( V, N0 ) );
        float id = vId, dia = 1.0 - smoothstep( 0.0, 0.5, uNoche ), h1 = az( id ), h2 = az( id + 1.3 ), h3 = az( id + 2.7 );
        // Cada paño se inclina unas décimas de grado, está algo abombado y tiene la onda del templado
        vec2 q = vec2( ( vAux.z - 0.5 ) * vPano.x, vMundo.y );
        float tx = ( h1 - 0.5 ) * 0.017 + ( vAux.z - 0.5 ) * ( h3 - 0.5 ) * 0.018 + 0.0016 * sin( q.y * 1.9 + h2 * 6.3 + q.x * 0.7 );
        float ty = ( h2 - 0.5 ) * 0.011 + ( vPano.z - 0.5 ) * ( h1 - 0.5 ) * 0.012 + 0.0014 * sin( q.y * 2.6 + h3 * 6.3 ) + 0.001 * sin( q.x * 4.1 + q.y * 0.8 + h1 * 6.3 );
        vec3 N = normalize( N0 + T * tx + vec3( 0.0, ty, 0.0 ) ); if ( fuera < 0.5 ) N = - N;
        float c = clamp( dot( N, V ), 0.0, 1.0 ), F = ${f(f0)} + ${f(1 - f0)} * pow( 1.0 - c, 5.0 );
        // Al atardecer el horizonte brilla más que la sala: de frente se atenúa para que se lea el interior; en rasante queda entero
        float crep = smoothstep( 0.2, 0.55, uNoche ) * ( 1.0 - smoothstep( 0.65, 0.95, uNoche ) );
        F *= mix( 1.0, mix( 0.2, 1.0, smoothstep( 0.66, 0.92, 1.0 - c ) ), crep );
        vec3 R = reflect( - V, N ), refl;
        if ( fuera > 0.5 ) {
          float w = ${sondas.length > 1 ? `smoothstep( ${f(paso[0])}, ${f(paso[1])}, vMundo.z )` : '0.0'};
          refl = ${sondas.length > 1 ? `( 1.0 - w ) * ${lee[0]} + w * ${lee[1]}` : lee[0]};
          // Los rayos que suben y no libran el borde del voladizo dan en su cara inferior
          float sale = max( dot( R, N0 ), 0.02 ), alBorde = vMundo.y + R.y * vAux.x / sale, da = smoothstep( vAux.y - 0.15, vAux.y + 0.15, alBorde );
          float lejos = ( vAux.y - vMundo.y ) / max( R.y, 0.02 ) * sale;
          vec3 techo = uHorizonte * mix( 0.05, 0.14, clamp( lejos / max( vAux.x, 0.1 ), 0.0, 1.0 ) ) + vec3( 0.55, 0.33, 0.14 ) * smoothstep( 0.05, 0.6, uNoche ) * exp( - max( lejos, 0.0 ) / 4.0 );
          refl = mix( refl, techo, da );
        } else { refl = mix( vec3( 0.10, 0.10, 0.095 ), vec3( 0.42, 0.27, 0.13 ), smoothstep( 0.05, 0.6, uNoche ) ); F = min( F, mix( 0.45, 0.16, uSala ) ); }

        // Cuerpo del vidrio: casi transparente de frente, más verde cuanto más se atraviesa; desde arriba, de día, se lee petróleo oscuro
        float alto = smoothstep( 0.08, 0.35, V.y ) * fuera, grosor = 1.0 - pow( 0.93 - 0.05 * h3, 1.0 / max( c, 0.12 ) );
        float cuerpo = mix( 0.05, mix( mix( 0.12, 0.42, grosor ), 0.93, alto ), dia );
        // Con la cámara dentro el vidrio casi desaparece: queda el canto verde
        float dentro = uSala * ( 1.0 - fuera ); cuerpo = mix( cuerpo, 0.012 + 0.05 * grosor, dentro );
        ${modulo ? `{ // solo transparentan los pilares, medio metro por detrás
          float sent = sign( dFdx( vAux.w ) * dot( dFdx( vMundo ), T ) ), wp = vAux.w + sent * dot( - V, T ) * 0.6 / max( 0.15, abs( dot( V, N0 ) ) ) / ${f(modulo)};
          float dp = abs( fract( wp + 0.5 ) - 0.5 ) * ${f(modulo)}, pil = 1.0 - smoothstep( 0.3, 0.42 + fwidth( vMundo.y ) * 0.5, dp );
          cuerpo = mix( cuerpo, 0.4, pil * alto * dia ); }` : ''}
        vec3 tono = mix( vec3( 0.075, 0.135, 0.125 ), vec3( 0.021, 0.042, 0.045 ), alto ) * ( 0.82 + 0.36 * h2 ) * ( 0.35 + 0.65 * dia );
        vec3 col = tono * cuerpo * ( 1.0 - F ) + refl * F; float a = 1.0 - ( 1.0 - cuerpo ) * ( 1.0 - F );

        // Junta: silicona oscura muy fina y, a cada lado, el canto pulido verde
        float d = min( vAux.z, 1.0 - vAux.z ) * vPano.x, px = max( fwidth( vAux.z ) * vPano.x, 1e-4 );
        float canto = cubre( d, 0.014, px ), sil = cubre( d, 0.005, px );
        vec3 verde = vec3( 0.045, 0.105, 0.088 ) * ( 0.25 + 0.75 * dia ) + vec3( 0.13, 0.17, 0.10 ) * ( 1.0 - dia ) + refl * vec3( 0.12, 0.22, 0.19 );
        verde = mix( verde, vec3( 0.10, 0.34, 0.26 ) * ( 0.3 + 0.7 * dia ), dentro );
        col = mix( col, verde, canto * 0.65 ); a = mix( a, 1.0, canto * 0.65 );
        col = mix( col, vec3( 0.012, 0.018, 0.017 ), sil ); a = mix( a, 1.0, sil );
        gl_FragColor = vec4( col, a );
      }` });
}
