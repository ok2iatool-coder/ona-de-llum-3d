// Sombras del sol: un mapa amplio y otro ceñido a lo que se mira, con penumbra que crece con la distancia al objeto.
// Los trozos de sombreador de three se cambian aquí una sola vez, antes de que se compile ningún material.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const CH = THREE.ShaderChunk, DOBLE = 'defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF ) && NUM_DIR_LIGHT_SHADOWS > 1 && NUM_LIGHT_PROBE_GRIDS > 1';
// La rejilla 0 de sondas es la luz rebotada y la 1 lleva los datos de estas sombras (ver ReceptorDatos)
export const GLSL_SONDAS = /* glsl */`
#if NUM_LIGHT_PROBE_GRIDS > 0 && ! defined( CON_SONDAS )
  #define CON_SONDAS
  uniform highp sampler3D probesSH[ NUM_LIGHT_PROBE_GRIDS ];
  uniform vec3 probesMin[ NUM_LIGHT_PROBE_GRIDS ], probesMax[ NUM_LIGHT_PROBE_GRIDS ], probesResolution[ NUM_LIGHT_PROBE_GRIDS ];
  uniform float probesIntensity[ NUM_LIGHT_PROBE_GRIDS ];
#endif
`;
const GLSL_SOL = /* glsl */`
#if ${DOBLE}
  // medida: ancho, alto y fondo del mapa en metros
  float sombraCascada( sampler2DShadow mapa, vec3 c, vec3 dx, vec3 dy, vec3 medida, float lado, int capa, float phi ) {
    vec2 porM = 1.0 / medida.xy; float bias = 0.05 / medida.z;
    // pendiente del plano que recibe: evita que una superficie rasante se dé sombra a sí misma
    float det = dx.x * dy.y - dx.y * dy.x; vec2 g = vec2( 0.0 );
    if ( abs( det ) > 1e-14 ) g = vec2( dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z ) / det;
    g *= porM * medida.z; float lg = length( g ); g *= min( 1.0, 9.0 / max( lg, 1e-4 ) ) / medida.z;   // por metro de desplazamiento
    float texel = medida.x / lado; bias += texel * clamp( lg - 1.0, 0.0, 5.0 ) * 0.8 / medida.z;   // y holgura de un téxel en lo muy inclinado
    float suma = 0.0, n = 0.0, res = float( textureSize( probesSH[ 1 ], 0 ).x );
    for ( int i = 0; i < 8; i ++ ) {
      vec2 o = vogelDiskSample( i, 8, phi ) * 0.35;
      float z = texelFetch( probesSH[ 1 ], ivec3( clamp( ( c.xy + o * porM ) * res, 0.0, res - 1.0 ), capa ), 0 ).r;
      if ( z < c.z + dot( o, g ) - bias * 3.0 ) { suma += z; n += 1.0; }
    }
    float lejos = n > 0.0 ? ( c.z - suma / n ) * medida.z : 0.0;
    float r = clamp( lejos * 0.0093, texel * 0.75, 0.35 ), s = 0.0;
    for ( int i = 0; i < 12; i ++ ) {
      vec2 o = vogelDiskSample( i, 12, phi ) * r;
      s += texture( mapa, vec3( c.xy + o * porM, c.z + dot( o, g ) - bias ) );
    }
    return s / 12.0;
  }
  float sombraSol() {
    vec3 a = vDirectionalShadowCoord[ 0 ].xyz, b = vDirectionalShadowCoord[ 1 ].xyz;
    vec3 ax = dFdx( a ), ay = dFdy( a ), bx = dFdx( b ), by = dFdy( b );
    float phi = fract( interleavedGradientNoise( gl_FragCoord.xy ) + probesIntensity[ 1 ] ) * PI2, s = 1.0;
    vec2 e = abs( b.xy * 2.0 - 1.0 ); float k = b.z < 1.0 && b.z > 0.0 ? smoothstep( 0.82, 0.97, max( e.x, e.y ) ) : 1.0;
    if ( k > 0.0 && all( lessThan( abs( a - 0.5 ), vec3( 0.5 ) ) ) ) s = sombraCascada( directionalShadowMap[ 0 ], a, ax, ay, probesMin[ 1 ], probesResolution[ 1 ].x, 0, phi );
    if ( k < 1.0 ) s = mix( sombraCascada( directionalShadowMap[ 1 ], b, bx, by, probesMax[ 1 ], probesResolution[ 1 ].y, 1, phi ), s, k );
    return s;
  }
#endif
`;
// El margen por normal va siempre hacia el sol: en piezas de dos caras con la normal del revés empujaba hacia dentro y salía rayado
CH.shadowmap_vertex = CH.shadowmap_vertex.replace('shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias',
  'shadowWorldNormal * ( dot( shadowWorldNormal, vec3( directionalShadowMatrix[ i ][ 0 ].z, directionalShadowMatrix[ i ][ 1 ].z, directionalShadowMatrix[ i ][ 2 ].z ) ) > 0.0 ? - 1.0 : 1.0 ) * directionalLightShadows[ i ].shadowNormalBias');
CH.shadowmap_pars_fragment = GLSL_SONDAS + CH.shadowmap_pars_fragment + GLSL_SOL;
// Con dos mapas, la segunda direccional solo existe para llevar el suyo: ni ilumina ni se suma
{
  const ini = CH.lights_fragment_begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), fin = CH.lights_fragment_begin.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  CH.lights_fragment_begin = CH.lights_fragment_begin.slice(0, ini) + `#if ${DOBLE} && defined( RE_Direct )
    DirectionalLight directionalLight = directionalLights[ 0 ];
    getDirectionalLightInfo( directionalLight, directLight );
    directLight.color *= ( directLight.visible && receiveShadow ) ? sombraSol() : 1.0;
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  #else
  ` + CH.lights_fragment_begin.slice(ini, fin) + '\n#endif\n' + CH.lights_fragment_begin.slice(fin);
  CH.shadowmask_pars_fragment = `#if ${DOBLE}\nfloat getShadowMask() { return receiveShadow ? sombraSol() : 1.0; }\n#else\n${CH.shadowmask_pars_fragment}\n#endif`;
}

// three reparte las rejillas de sondas a todos los materiales con luz: se usa ese canal para llevar datos propios
export class ReceptorDatos extends THREE.Object3D {
  constructor(prioridad) {
    super(); this.isLight = this.isLightProbeGrid = true; this.priority = prioridad;
    this.texture = null; this.boundingBox = new THREE.Box3(); this.resolution = new THREE.Vector3(1, 1, 1); this.intensity = 1;
    this.layers.enable(1);
  }
}

const RADIOS = [140, 190, 270, 480], CERCA = [24, 45, 85, 165];
const LADO_BUSCA = 2048;

export function crearSombras(ctx, grupo, dirSol) {
  const { renderer, camara } = ctx;
  const luz = () => { const l = new THREE.DirectionalLight(0xffffff, 1); l.castShadow = true; l.layers.enable(1); l.shadow.camera.layers.enable(1); l.shadow.radius = 1.6; l.shadow.autoUpdate = false; grupo.add(l, l.target); return l; };
  const sol = luz(), cerca = luz(), datos = new ReceptorDatos(1); cerca.intensity = 0; cerca.visible = false; grupo.add(datos);
  const lx = new THREE.Vector3(), ly = new THREE.Vector3(), eje = new THREE.Vector3(), v = new THREE.Vector3(), foco = new THREE.Vector3(), caja = new THREE.Box3();
  const zona = { x: 0, z: 170, r: 0, sucia: true }, proxima = { x: 0, z: 0, r: 0, sucia: true };
  let busca = null, copias = [];

  // Mapa de profundidad reducido y sin comparación: con él se mide a qué distancia queda lo que tapa
  const copiar = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tProf: { value: null }, uPaso: { value: 2 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'void main(){ gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: /* glsl */`uniform highp sampler2D tProf; uniform int uPaso;
      void main(){ ivec2 p = ivec2( gl_FragCoord.xy ) * uPaso; float z = 1.0;
        for ( int j = 0; j < uPaso; j ++ ) for ( int i = 0; i < uPaso; i ++ ) z = min( z, texelFetch( tProf, p + ivec2( i, j ), 0 ).r );
        gl_FragColor = vec4( z ); }` }));
  function sinComparar(tex, no) {
    const gl = renderer.getContext(), t = renderer.properties.get(tex).__webglTexture; if (!t) return;
    renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, no ? gl.NONE : gl.COMPARE_REF_TO_TEXTURE);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, no ? gl.NEAREST : gl.LINEAR);
  }
  // Los mapas se dibujan aparte, con una cámara que solo ve las luces, para tenerlos listos antes del cuadro
  const camLuces = new THREE.PerspectiveCamera(), nada = new THREE.WebGLRenderTarget(1, 1); camLuces.layers.set(6); sol.layers.enable(6); cerca.layers.enable(6);
  function actualizar() {
    if (!renderer.shadowMap.needsUpdate) return;
    const rt = renderer.getRenderTarget();
    renderer.setRenderTarget(nada); renderer.render(ctx.escena, camLuces);
    for (const l of busca ? copias : []) {
      const tex = l.shadow.map?.depthTexture; if (!tex) continue;
      sinComparar(tex, true);
      copiar.material.uniforms.tProf.value = tex; copiar.material.uniforms.uPaso.value = Math.max(1, Math.round(l.shadow.mapSize.x / LADO_BUSCA));
      renderer.setRenderTarget(busca, l === sol ? 0 : 1); copiar.render(renderer);
      sinComparar(tex, false);
    }
    copias = []; renderer.setRenderTarget(rt);
  }

  // Coloca una luz para cubrir una caja; en pasos de téxel enteros la sombra no tiembla al desplazarse
  function situar(l, x0, x1, y0, y1, z0, z1, medida) {
    const w = (x1 - x0) / 2, h = (y1 - y0) / 2, cam = l.shadow.camera, n = l.shadow.mapSize.x, px = 2 * w / n, py = 2 * h / n;
    const cx = Math.round((x0 + x1) / 2 / px) * px, cy = Math.round((y0 + y1) / 2 / py) * py;
    l.target.position.set(0, 0, 0).addScaledVector(lx, cx).addScaledVector(ly, cy).addScaledVector(eje, z0);
    l.position.copy(l.target.position).addScaledVector(eje, z1 - z0 + 60);
    cam.left = -w; cam.right = w; cam.bottom = -h; cam.top = h; cam.near = 1; cam.far = z1 - z0 + 70; cam.updateProjectionMatrix();
    l.shadow.normalBias = Math.max(px, py) * 1.1; l.shadow.bias = -0.05 / cam.far;
    medida.set(2 * w, 2 * h, cam.far - cam.near);
    l.target.updateMatrixWorld(); l.updateMatrixWorld(); refrescar(l);
  }
  function refrescar(l) {
    if (l === cerca && !cerca.visible) return;
    l.shadow.needsUpdate = true; renderer.shadowMap.needsUpdate = true; if (!copias.includes(l)) copias.push(l);
  }
  const lim = [0, 0, 0, 0, 0, 0];
  function proyectar(caja3) {
    lim[0] = lim[2] = lim[4] = 1e9; lim[1] = lim[3] = lim[5] = -1e9;
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? caja3.max.x : caja3.min.x, i & 2 ? caja3.max.y : caja3.min.y, i & 4 ? caja3.max.z : caja3.min.z);
      [lx, ly, eje].forEach((e, k) => { const a = v.dot(e); lim[k * 2] = Math.min(lim[k * 2], a); lim[k * 2 + 1] = Math.max(lim[k * 2 + 1], a); });
    }
    return lim;
  }
  let enSala = false;
  // Ajusta el mapa a la caja, dejando sitio hacia el sol para lo que la tapa desde más arriba
  function ceñir(l, medida) { const p = proyectar(caja); situar(l, p[0], p[1], p[2], p[3], p[4], p[5] + 45 / Math.max(eje.y, 0.2), medida); }
  function encuadrar() {
    const c = camara.position, o = foco.copy(ctx.objetivo);
    // si el objetivo queda en el aire, manda el punto del suelo al que se mira
    if (o.y > 45 && c.y > o.y) o.lerpVectors(c, ctx.objetivo, (c.y - 8) / (c.y - ctx.objetivo.y));
    const dist = c.distanceTo(o);
    // con teleobjetivo se ve menos de lo que dice la distancia
    const visto = dist * Math.min(1, Math.max(0.45, Math.tan(camara.fov * Math.PI / 360) * Math.max(1, camara.aspect) * 1.5));
    eje.copy(dirSol); lx.set(0, 1, 0).cross(eje).normalize(); ly.crossVectors(eje, lx);

    if (enSala) {                                             // la sala entera, fija: nada se rehace al moverse por dentro
      if (cerca.visible && proxima.sucia) { proxima.sucia = false; caja.min.set(-54, 1.5, -64); caja.max.set(12, 18, 66); ceñir(cerca, datos.boundingBox.max); }
      if (!cerca.visible) { if (zona.sucia) { zona.sucia = false; caja.min.set(-72, 1.5, -72); caja.max.set(12, 18, 76); ceñir(sol, datos.boundingBox.min); } return; }
    }
    const r = RADIOS.find(q => q >= visto) || RADIOS[3];
    // mirando a ras, la zona útil queda entre la cámara y el objetivo
    let cx = o.x, cz = o.z; if (r < 250) { cx += (c.x - o.x) * 0.25; cz += (c.z - o.z) * 0.25; }
    if (r === RADIOS[3]) { cx = 0; cz = 167; }
    if (r !== zona.r || Math.hypot(cx - zona.x, cz - zona.z) >= r * 0.2 || zona.sucia) {
      Object.assign(zona, { x: cx, z: cz, r, sucia: false });
      caja.min.set(Math.max(cx - r, -222), 0, Math.max(cz - r, -238)); caja.max.set(Math.min(cx + r, 222), 38, Math.min(cz + r, 574));
      situar(sol, ...proyectar(caja), datos.boundingBox.min);
      if (!proxima.sucia && proxima.r) return;                 // el ceñido, en el cuadro siguiente: nunca los dos a la vez
    }
    if (!cerca.visible || enSala) return;
    // Mapa ceñido: desde arriba, alrededor de lo mirado; a pie de muelle, por delante de la cámara
    let q = CERCA.find(k => k >= visto * 0.45) || CERCA[3]; if (proxima.r > q && proxima.r * 0.8 < visto * 0.45) q = proxima.r;
    const dx = o.x - c.x, dz = o.z - c.z, l = Math.hypot(dx, dz) || 1, alto = THREE.MathUtils.smoothstep(c.y, 15, 60);
    const t = Math.min(1, THREE.MathUtils.lerp(Math.min(l * 0.6, q * 0.75), l, alto) / l), nx = c.x + dx * t, nz = c.z + dz * t;
    if (q === proxima.r && Math.hypot(nx - proxima.x, nz - proxima.z) < q * 0.14 && !proxima.sucia) return;
    Object.assign(proxima, { x: nx, z: nz, r: q, sucia: false });
    caja.min.set(nx - q, 0, nz - q); caja.max.set(nx + q, 45, nz + q);
    const p = proyectar(caja), z0 = p[4], z1 = p[5] + 45 / Math.max(eje.y, 0.2); v.set(nx, 5, nz); const a = v.dot(lx), b = v.dot(ly);
    situar(cerca, a - q, a + q, b - q, b + q, z0, z1, datos.boundingBox.max);
  }
  // Para calcular el rebote hace falta la sombra de todo el entorno del edificio
  function encuadrarTodo() {
    eje.copy(dirSol); lx.set(0, 1, 0).cross(eje).normalize(); ly.crossVectors(eje, lx); caja.min.set(-222, 0, -238); caja.max.set(222, 38, 190);
    situar(sol, ...proyectar(caja), datos.boundingBox.min); caja.min.set(-135, 0, -120); caja.max.set(65, 38, 140);
    if (cerca.visible) situar(cerca, ...proyectar(caja), datos.boundingBox.max);
  }
  // Con el mapa ceñido proyectan las dos caras: solo con la trasera entra luz al pie de peldaños y muros
  const caras = new Map();
  function dosCaras(si) {
    ctx.escena.traverse(o => { if (o.isMesh && o.castShadow) for (const m of [o.material].flat()) if (m.side === THREE.FrontSide && !caras.has(m)) caras.set(m, m.shadowSide); });
    for (const [m, antes] of caras) m.shadowSide = si ? antes ?? THREE.DoubleSide : antes;
  }
  function nivel({ sombra, cercana }) {
    if (sol.shadow.mapSize.x !== sombra) { sol.shadow.mapSize.set(sombra, sombra); zona.sucia = true; }
    if (cercana && cerca.shadow.mapSize.x !== cercana) cerca.shadow.mapSize.set(cercana, cercana);
    cerca.visible = !!cercana; zona.sucia = proxima.sucia = true;
    if (cercana && !busca) { busca = new THREE.WebGL3DRenderTarget(LADO_BUSCA, LADO_BUSCA, 2, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }); }
    if (!cercana && busca) { busca.dispose(); busca = null; }
    datos.texture = busca?.texture ?? null; datos.resolution.set(sombra, cercana || 1, 0); datos.intensity = 0;
    if (caras.size) dosCaras(!!cercana);
  }
  return {
    sol, cerca, encuadrar, encuadrarTodo, nivel, dosCaras: () => dosCaras(cerca.visible), actualizar,
    sala(si) { if (si !== enSala) { enSala = si; zona.sucia = proxima.sucia = true; } },
    ensuciar() { zona.sucia = proxima.sucia = true; },
    refrescar() { refrescar(sol); refrescar(cerca); },
    // Giro del patrón de muestras: cambia en cada cuadro solo en el modo foto
    fase(f) { datos.intensity = f; },
  };
}
