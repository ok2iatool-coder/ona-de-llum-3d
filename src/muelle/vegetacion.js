// Vegetación de la maqueta: un material con texturas de capas, instancias por especie y tres niveles de detalle por celdas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crearCapas, CAPA, PRIMERA_CORTEZA } from './vegetacion_texturas.js';
import { ESPECIES } from './vegetacion_especies.js';
import { plantar } from './vegetacion_plan.js';

const CELDA = 20;

// Trozos de shader comunes al material y a su versión de sombras
const V_PARS = /* glsl */`attribute vec4 aDatos, aCarta;
varying vec4 vDatos;
varying vec2 vUvH;
uniform float uReloj, uZoom, uPx;
uniform vec3 uOjo;
uniform vec4 uSaltos;
#ifdef USE_INSTANCING
  // Encoge o hace crecer cada hoja, una a una, hasta quedar como en la malla del nivel siguiente justo antes del cambio
  float escalaDetalle() {
    if ( aCarta.w < 0.0 ) return 1.0;
    float esMata = floor( aCarta.w * 0.01 + 0.0001 ), resto = aCarta.w - 100.0 * esMata, segundo = step( 9.9, resto );
    vec2 par = esMata > 0.5 ? uSaltos.zw : uSaltos.xy, celda = ( floor( instanceMatrix[3].xz / ${CELDA}.0 ) + 0.5 ) * ${CELDA}.0;
    float d = distance( vec3( celda.x, 8.0, celda.y ), uOjo ) * uZoom / mix( par.x, par.y, segundo ), turno = fract( sin( dot( aCarta.xyz, vec3( 12.99, 78.23, 37.72 ) ) ) * 4375.85 );
    return mix( 1.0, resto - 10.0 * segundo, smoothstep( 0.0, 0.1, d - 0.6 - 0.2 * turno ) );
  }
  // Viento común a toda la pieza: el tronco cede, cada rama se mece a su tiempo y la hoja tiembla
  vec3 vientoLocal( vec3 p ) {
    vec3 b = instanceMatrix[3].xyz; mat3 im = mat3( instanceMatrix ); float t = uReloj, f = b.x * 0.11 + b.z * 0.17, alto = max( p.y, 0.0 ) * length( im[1] );
    float racha = 0.6 + 0.4 * sin( t * 0.43 - b.x * 0.031 - b.z * 0.019 );
    vec3 w = vec3( 0.8, 0.0, 0.6 ) * ( 0.00042 * min( alto * alto, 260.0 ) * racha * ( 0.7 + sin( t * 1.05 + f ) ) );
    w += 0.016 * racha * smoothstep( 0.6, 3.5, alto ) * vec3( sin( t * 1.7 + f + dot( p, vec3( 0.9, 0.5, 1.1 ) ) ), 0.6 * sin( t * 1.3 + f * 1.7 + dot( p, vec3( 1.2, 0.3, - 0.8 ) ) ), cos( t * 1.5 + f + dot( p, vec3( - 0.7, 0.6, 1.0 ) ) ) );
    float hoja = aDatos.z * racha * ( aCarta.w > 99.0 ? min( 1.0, p.y * 1.3 ) : 1.0 );
    w += hoja * vec3( sin( t * 2.6 + f * 3.0 + p.x * 2.1 + p.y ) + 0.4, 0.5 * sin( t * 3.4 + f + p.z * 2.7 ), cos( t * 2.3 + f * 2.0 + p.z * 1.9 ) );
    return vec3( dot( im[0], w ) / dot( im[0], im[0] ), dot( im[1], w ) / dot( im[1], im[1] ), dot( im[2], w ) / dot( im[2], im[2] ) );
  }
#endif
`;
const V_BASE = (lejos = '') => `#include <begin_vertex>
vDatos = aDatos; vUvH = uv;
#ifdef USE_INSTANCING
  transformed = aCarta.xyz + ( transformed - aCarta.xyz ) * escalaDetalle();${lejos}
  transformed += vientoLocal( transformed );
#endif
`;
// De lejos, cuando la tarjeta mide unos pocos píxeles, pasa a ser una mancha maciza algo menor: su silueta la suaviza el propio dibujado y no centellea
const LEJOS = `
  if ( aCarta.w >= 0.0 ) {
    vec3 brazo = transformed - aCarta.xyz; float lado = 1.41 * length( brazo ) * length( instanceMatrix[1].xyz ), lejos = distance( instanceMatrix[3].xyz, uOjo );
    transformed = aCarta.xyz + brazo * mix( 1.0, 0.74, smoothstep( 0.07, 0.2, lejos / max( lado * uPx, 1e-3 ) ) );
  }`;
const F_PARS = 'uniform mediump sampler2DArray uCapas;\nvarying vec4 vDatos;\nvarying vec2 vUvH;\n';

const F_GRANO = `float mota( vec2 p, float n ) { vec3 q = fract( vec3( floor( p * n ).xyx + floor( vDatos.w * 97.0 ) ) * vec3( .1031, .1030, .0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
`;

function materiales(ctx, comunes) {
  const capas = { value: crearCapas(ctx.renderer) };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.36, depthWrite: false, depthFunc: THREE.EqualDepth });   // alphaTest solo lo usan las sombras
  mat.userData.follaje = true;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, comunes, { uCapas: capas, uNoche: ctx.u.noche, uDirSol: ctx.u.dirSol });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\ninvariant gl_Position;\nvarying float vFoco;\n' + V_PARS)
      .replace('#include <begin_vertex>', V_BASE(LEJOS) + `
        vFoco = 0.0;
        #ifdef USE_INSTANCING
          // Luz de jardín: focos bajos repartidos por grupos de unos 11 m
          vec2 grupo = floor( instanceMatrix[3].xz / 11.0 ); float suerte = fract( sin( dot( grupo, vec2( 12.99, 78.23 ) ) ) * 43758.5 );
          vFoco = ( 0.35 + 0.65 * smoothstep( 0.3, 0.9, suerte ) ) * exp( - position.y * 0.4 );
        #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNoche;\nuniform vec3 uDirSol;\nvarying float vFoco;\n' + F_PARS + F_GRANO)
      .replace('#include <map_fragment>', `
        bool esHoja = vDatos.x < ${PRIMERA_CORTEZA - 0.5};
        diffuseColor = texture( uCapas, vec3( vUvH, floor( vDatos.x + 0.5 ) ) );
        if ( esHoja ) {
          // Grano de hoja: motas de tamaño fijo ancladas a la tarjeta; se funden con su media antes de llegar al tamaño del píxel
          float porPix = max( length( dFdx( vUvH ) ), length( dFdy( vUvH ) ) );
          float grano = mix( mota( vUvH, 24.0 ), 0.5, smoothstep( 0.006, 0.018, porPix ) );
          if ( vDatos.x < ${CAPA.palma - 0.5} || vDatos.x > ${CAPA.abanico + 0.5} ) {
            diffuseColor.rgb *= mix( 0.7, 1.32, grano );
          }
          // Tono propio de cada brote: de verde frío a verde amarillento
          diffuseColor.rgb *= vColor.rgb * mix( vec3( 0.8, 0.93, 0.88 ), vec3( 1.16, 1.08, 0.84 ), min( vDatos.w, 1.0 ) );
          // Olivos y encinas llevan algún brote ocre, como en la aérea
          if ( vDatos.x < 1.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, dot( diffuseColor.rgb, vec3( 0.35, 0.55, 0.1 ) ) * vec3( 1.32, 1.0, 0.46 ), 0.75 * smoothstep( 0.6, 0.9, vDatos.w ) );
          float seco = smoothstep( 1.1, 1.6, vDatos.w );
          diffuseColor.rgb = mix( vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) ), diffuseColor.rgb, vDatos.x > ${CAPA.retama - 0.5} || abs( vDatos.x - ${CAPA.jacaranda}.0 ) < 0.5 || abs( vDatos.x - ${CAPA.lavanda}.0 ) < 0.5 ? 0.95 : 0.7 ) * ( vDatos.x < 1.5 ? vec3( 1.5, 1.5, 1.3 ) : vec3( 1.5, 1.46, 1.28 ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, dot( diffuseColor.rgb, vec3( 0.4, 0.5, 0.1 ) ) * vec3( 1.25, 0.94, 0.6 ), seco * 0.85 );
        }
        else diffuseColor.rgb *= 1.45;
        diffuseColor.rgb *= mix( 0.62, 1.0, vDatos.y );`)
      .replace('#include <color_fragment>', '')
      .replace('#include <alphatest_fragment>', '')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * vec3( 0.94, 0.92, 0.8 ) * ( 0.2 * vFoco * smoothstep( 0.25, 1.0, uNoche ) );
        // De día la copa se llena de luz rebotada; en la hora azul, de la del cielo. Dentro de la copa llega menos
        if ( esHoja ) totalEmissiveRadiance += diffuseColor.rgb * vec3( 1.0, 0.95, 0.8 ) * ( 0.14 * vDatos.y * ( 1.0 - smoothstep( 0.06, 0.4, uNoche ) ) );
        totalEmissiveRadiance += diffuseColor.rgb * vec3( 0.94, 0.96, 0.98 ) * ( 0.36 * smoothstep( 0.05, 0.35, uNoche ) * ( 1.0 - 0.45 * uNoche ) * ( esHoja ? 0.25 + 0.75 * vDatos.y : 0.6 ) );`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          // Transmisión: la hoja deja pasar luz cálida a contraluz. Una parte no espera a la sombra: es la que se filtra entre hojas
          if ( esHoja ) {
            vec3 sol = normalize( ( viewMatrix * vec4( uDirSol, 0.0 ) ).xyz );
            float detras = saturate( 0.25 - 0.75 * dot( normal, sol ) ), contra = pow( saturate( dot( - geometryViewDir, sol ) ), 4.0 );
            vec3 llega = mix( directLight.color, directionalLights[ 0 ].color, 0.22 ) * vDatos.y;
            reflectedLight.directDiffuse += llega * diffuseColor.rgb * vec3( 1.12, 1.12, 0.6 ) * RECIPROCAL_PI * ( 0.42 * detras + 0.85 * contra );
          }
        #endif
        if ( esHoja ) {
          float cielo = mix( 0.42, 1.12, vDatos.y );
          reflectedLight.indirectDiffuse *= cielo; reflectedLight.directSpecular *= 0.8 * vDatos.y; reflectedLight.indirectSpecular *= 0.4 * vDatos.y;
        }`);
  };
  // Primera pasada: recorta las hojas y deja solo su profundidad, con borde suavizado por cobertura
  const corte = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, alphaToCoverage: true });
  corte.onBeforeCompile = s => {
    Object.assign(s.uniforms, comunes, { uCapas: capas });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\ninvariant gl_Position;\nvarying vec3 vVista;\n' + V_PARS).replace('#include <begin_vertex>', V_BASE(LEJOS)).replace('#include <project_vertex>', '#include <project_vertex>\nvVista = - mvPosition.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vVista;\n' + F_PARS + F_GRANO).replace('#include <map_fragment>', `
        diffuseColor.a = 1.0;                                 // troncos y ramas son macizos
        if ( vDatos.x < ${PRIMERA_CORTEZA - 0.5} ) {
          float a = texture( uCapas, vec3( vUvH, floor( vDatos.x + 0.5 ) ) ).a, porPix = max( length( dFdx( vUvH ) ), length( dFdy( vUvH ) ) );
          bool tarjeta = vDatos.x < ${CAPA.palma - 0.5} || vDatos.x > ${CAPA.abanico + 0.5};   // las palmas son superficies de verdad
          if ( tarjeta ) {
            // Las tarjetas vistas de canto se desvanecen
            a *= smoothstep( 0.03, 0.3, abs( dot( normalize( cross( dFdx( vVista ), dFdy( vVista ) ) ), normalize( vVista ) ) ) );
            // Cerca, el grano recorta algo las especies de dibujo más tupido; de lejos, la tarjeta es una mancha redonda e irregular
            float grano = mix( mota( vUvH, 24.0 ), 0.5, smoothstep( 0.006, 0.018, porPix ) );
            if ( vDatos.x > 1.5 && vDatos.x != ${CAPA.frondoso}.0 && vDatos.x != ${CAPA.lentisco}.0 && vDatos.x < ${CAPA.tipuana - 0.5} ) a *= smoothstep( 0.06, 0.34, grano + 0.4 * smoothstep( 0.46, 0.14, distance( vUvH, vec2( 0.5 ) ) ) );
            vec2 q = vUvH - 0.5; float g = atan( q.y, q.x ), radio = 0.41 + 0.07 * sin( g * 3.0 + vDatos.w * 40.0 ) + 0.04 * sin( g * 5.0 + vDatos.w * 90.0 );
            a *= mix( 1.0, smoothstep( radio + 0.09, radio - 0.09, length( q ) ), smoothstep( 0.03, 0.09, porPix ) );
          }
          // Borde de un píxel de ancho a cualquier distancia, sin tramas ni sorteos, que al moverse la cámara centellean
          a = saturate( ( a - 0.4 ) / clamp( fwidth( a ), 0.06, 0.4 ) + 0.5 );
          if ( tarjeta ) a = mix( a, 1.0, smoothstep( 0.07, 0.2, porPix ) );
          if ( a < 0.1 ) discard;
          diffuseColor.a = a;
        }`);
  };
  const prof = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: 0.36 });
  prof.onBeforeCompile = s => {
    Object.assign(s.uniforms, comunes, { uCapas: capas });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + V_PARS).replace('#include <begin_vertex>', V_BASE());
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + F_PARS)
      .replace('#include <map_fragment>', 'diffuseColor.a = texture( uCapas, vec3( vUvH, floor( vDatos.x + 0.5 ) ) ).a;');
  };
  return { mat, prof, corte };
}

// Tierra de los alcorques sueltos y de la jardinera propia, con su cinta de piedra
function tierras({ alcorques, bancales }) {
  const piezas = [], pinta = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(c); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
  for (const [x, z] of alcorques) piezas.push(pinta(new THREE.CircleGeometry(0.8, 14).rotateX(-Math.PI / 2).translate(x, 2.035, z), 0x5d5040));
  for (const { p, y } of bancales) {
    const forma = q => new THREE.Shape(q.map(([x, z]) => new THREE.Vector2(x, -z))), cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length;
    piezas.push(pinta(new THREE.ExtrudeGeometry(forma(p), { depth: y - 1.94, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, 1.9, 0), 0x5d5040));
    const borde = forma(p); borde.holes.push(forma(p.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz); return [x + (cx - x) / l * 0.16, z + (cz - z) / l * 0.16]; })));
    piezas.push(pinta(new THREE.ExtrudeGeometry(borde, { depth: y - 1.86, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, 1.9, 0), 0xb8b0a2));
  }
  for (const g of piezas) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  const m = new THREE.Mesh(mergeGeometries(piezas), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); m.receiveShadow = true; return m;
}

export async function crear(ctx) {
  const nivel = ctx.calidad.nivel, baja = nivel === 'baja', grupo = new THREE.Group(), quieto = matchMedia('(prefers-reduced-motion: reduce)');
  ctx.u.viento ??= { value: 1 };                             // 1 = sopla, 0 = todo se queda parado donde esté
  const comunes = { uReloj: { value: 0 }, uZoom: { value: 1 }, uPx: { value: 1000 }, uOjo: { value: new THREE.Vector3() }, uSaltos: { value: new THREE.Vector4() } }, { mat, prof, corte } = materiales(ctx, comunes);
  const plan = plantar({ jardineras: ctx.modulos.edificio?.jardinerasSur, franjaBorde: ctx.modulos.edificio?.franjaBorde, ...(baja ? { densidad: 0.38, arboles: 0.7 } : nivel === 'media' ? { densidad: 0.75 } : {}) });
  const SALTOS = { alta: [120, 420], media: [75, 260], baja: [35, 120] }[nivel];                       // árboles
  const SALTOS_M = { alta: [80, 300], media: [50, 180], baja: [22, 80] }[nivel];                     // matas

  comunes.uSaltos.value.set(...(baja ? [SALTOS[0], SALTOS[0], SALTOS_M[0], SALTOS_M[0]] : [...SALTOS, ...SALTOS_M]));

  // Instancias de cada especie, agrupadas por celdas
  const celdas = new Map(), lotes = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), A = new THREE.Color(), B = new THREE.Color();
  // Cada pie lleva siempre el mismo ejemplar; con menos calidad hay menos moldes distintos
  const moldes = Object.entries(ESPECIES).flatMap(([nombre, esp]) => { const g = [].concat(esp.gen).slice(0, baja ? 1 : nivel === 'media' ? 2 : 3); return g.map((gen, i) => [nombre, { ...esp, gen }, p => p.e === nombre && Math.floor(Math.abs(p.x * 7.3 + p.z * 3.1)) % g.length === i]); });
  for (const [nombre, esp, suyo] of moldes) {
    const suyos = plan.lista.filter(suyo); if (!suyos.length) continue;
    const porCelda = new Map();
    for (const p of suyos) {
      const k = Math.floor(p.x / CELDA) + ',' + Math.floor(p.z / CELDA);
      if (!celdas.has(k)) celdas.set(k, { c: new THREE.Vector3((Math.floor(p.x / CELDA) + 0.5) * CELDA, 8, (Math.floor(p.z / CELDA) + 0.5) * CELDA), d: 0 });
      if (!porCelda.has(k)) porCelda.set(k, []); porCelda.get(k).push(p);
    }
    const matrices = new Float32Array(suyos.length * 16), colores = new Float32Array(suyos.length * 3), tramos = []; let i = 0;
    for (const [k, ps] of porCelda) {
      tramos.push({ celda: celdas.get(k), ini: i, n: ps.length, nivel: -1 });
      for (const p of ps) {
        const inclina = esp.arbol ? 0.035 : 0.1; E.set((p.tono - 0.5) * inclina, p.giro, (p.luz - 1) * inclina * 3);
        M.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(E), S.set(p.s, p.sy, p.s)).toArray(matrices, i * 16);
        A.setRGB(...esp.tinte[0]).lerp(B.setRGB(...esp.tinte[1]), p.tono).multiplyScalar(p.luz).toArray(colores, i * 3); i++;
      }
    }
    const malla = (geo, n) => {
      const m = new THREE.InstancedMesh(geo, mat, n); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = prof; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0; m.name = nombre; m.renderOrder = 2;
      const c = m.userData.corte = new THREE.InstancedMesh(geo, corte, 0); c.instanceMatrix = m.instanceMatrix; c.count = 0; c.frustumCulled = false; c.renderOrder = 1; c.name = nombre + '-corte'; m.add(c); return m;
    };
    const geos = baja ? [esp.gen(1, true), esp.gen(2, true)] : [esp.gen(0), esp.gen(1), esp.gen(2)];
    const mallas = geos.map(g => malla(g, suyos.length)); grupo.add(...mallas);
    lotes.push({ mallas, matrices, colores, tramos, saltos: esp.arbol ? SALTOS : SALTOS_M });
    // Copia sencilla, visible solo en el reflejo del agua (capa 1)
    const orilla = [...porCelda.values()].flat().flatMap((p, j) => (p.orilla ? [j] : []));
    if (orilla.length && !baja) {
      const m = malla(geos[geos.length - 1], orilla.length); m.castShadow = false; m.layers.set(1); m.userData.corte.layers.set(1); m.count = m.userData.corte.count = orilla.length;
      orilla.forEach((j, n) => { m.instanceMatrix.array.set(matrices.subarray(j * 16, j * 16 + 16), n * 16); m.instanceColor.array.set(colores.subarray(j * 3, j * 3 + 3), n * 3); });
      grupo.add(m);
    }
  }
  if (plan.alcorques.length + plan.bancales.length) grupo.add(tierras(plan));

  // Reparte las celdas entre los niveles según su distancia aparente (cuenta el zoom)
  const antes = new THREE.Vector3(1e9, 0, 0); let zoom = 0;
  function repartir(forzar) {
    const cam = ctx.camara, v = cam.view, z = Math.tan(cam.fov * Math.PI / 360) / 0.3153 * (v?.enabled ? v.height / v.fullHeight : 1);
    comunes.uOjo.value.copy(cam.position); comunes.uZoom.value = z; comunes.uPx.value = ctx.renderer.domElement.height / (2 * 0.3153 * z);
    if (!forzar && antes.distanceToSquared(cam.position) < 9 && Math.abs(z - zoom) < 0.03) return;
    antes.copy(cam.position); zoom = z;
    for (const c of celdas.values()) c.d = c.c.distanceTo(cam.position) * z;
    for (const l of lotes) {
      let cambia = false; const ult = l.mallas.length - 1;
      for (const t of l.tramos) {
        // Histéresis de un 5 % para que no parpadee en la frontera
        let n = t.celda.d < l.saltos[0] ? 0 : t.celda.d < l.saltos[1] ? 1 : 2; if (baja) n = n ? 1 : 0;
        if (t.nivel >= 0 && n !== t.nivel) { const s = l.saltos[Math.min(n, t.nivel)]; if (Math.abs(t.celda.d - s) < s * 0.05) n = t.nivel; }
        n = Math.min(n, ult); if (n !== t.nivel) { t.nivel = n; cambia = true; }
      }
      if (!cambia) continue;
      l.mallas.forEach((m, n) => {
        let k = 0;
        for (const t of l.tramos) if (t.nivel === n) { m.instanceMatrix.array.set(l.matrices.subarray(t.ini * 16, (t.ini + t.n) * 16), k * 16); m.instanceColor.array.set(l.colores.subarray(t.ini * 3, (t.ini + t.n) * 3), k * 3); k += t.n; }
        m.count = m.userData.corte.count = k; m.visible = k > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
      });
    }
  }
  repartir(true);
  // El viento mueve su propio reloj: al pararlo, las hojas se quedan donde están. La sombra se queda fija: rehacerla obliga a dibujar otra vez todo el parque
  let parado = true;
  function soplar(dt) {
    const v = quieto.matches ? 0 : Math.min(1, Math.max(0, ctx.u.viento.value)); comunes.uReloj.value += dt * v;
    if (v ? false : !parado) { ctx.modulos.luz?.refrescarSombras?.(); }
    parado = !v;
  }
  // Lo que la gente debe rodear a cota del muelle: troncos y jardineras
  const obstaculos = [...plan.lista.filter(p => p.x < -36 && p.x > -56 && p.z > -110 && p.z < -70 && p.y < 2.2 && !ESPECIES[p.e].arbol && p.e !== 'tapizante').map(p => ({ x: p.x, z: p.z, r: 0.9 })), ...plan.lista.filter(p => ESPECIES[p.e].arbol && p.y < 2.2).map(p => ({ x: p.x, z: p.z, r: 0.5 })), ...plan.lista.filter(p => p.y > 2.05 && p.y < 2.3 && !ESPECIES[p.e].arbol && p.e !== 'tapizante' && p.z > 40 && p.z < 100).map(p => ({ x: p.x, z: p.z, r: 0.5 }))];
  return { grupo, plan: plan.lista, obstaculos, actualizar: dt => { repartir(false); soplar(dt); } };
}
