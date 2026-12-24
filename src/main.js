// Arranque: crea el contexto, carga los módulos y mueve el bucle de dibujo.
import * as THREE from 'three';
import * as forma from './edificio/forma.js';

const q = new URLSearchParams(location.search);
const solo = q.get('solo')?.split(',');
const movil = matchMedia('(pointer:coarse)').matches || innerWidth < 760;
const nivel = q.get('calidad') || (movil ? 'baja' : 'alta');

const lienzo = document.getElementById('lienzo');
const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.AgXToneMapping;
const escena = new THREE.Scene();
const camara = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 1, 9000);
camara.position.set(-329.5, 159, -453.4);

export const ctx = {
  THREE, renderer, escena, camara, lienzo, forma, movil,
  calidad: { nivel, dpr: nivel === 'alta' ? 1.5 : nivel === 'media' ? 1.25 : 1 },   // 'alta' | 'media' | 'baja'
  u: { tiempo: { value: 0 }, noche: { value: 0 }, dentro: { value: 0 }, dirSol: { value: new THREE.Vector3(0.4, 0.6, 0.5).normalize() } },
  luz: 'dia', objetivo: new THREE.Vector3(0, 8, 0), modulos: {}, datos: null,
};

const RUTAS = {
  luz: './luz/estudio.js', agua: './luz/agua.js', muelle: './muelle/muelle.js',
  edificio: './edificio/edificio.js', interior: './edificio/interior.js',
  vecinos: './muelle/vecinos.js', vegetacion: './muelle/vegetacion.js', personas: './muelle/personas.js',
  interfaz: './ui/interfaz.js',
};
const progreso = v => dispatchEvent(new CustomEvent('maqueta:progreso', { detail: v }));

async function cargar() {
  ctx.datos = await (await fetch('datos/muelle.json')).json();
  // La interfaz se crea la primera para poder enseñar la carga
  const orden = ['interfaz', ...Object.keys(RUTAS).filter(k => k !== 'interfaz')].filter(k => !solo || solo.includes(k));
  for (let i = 0; i < orden.length; i++) {
    const k = orden[i];
    try {
      const t0 = performance.now(), m = await (await import(RUTAS[k])).crear(ctx);
      ctx.modulos[k] = m || {};
      if (m?.grupo) { m.grupo.name = k; escena.add(m.grupo); }
      console.info(`[maqueta] ${k}: ${Math.round(performance.now() - t0)} ms`);
    } catch (e) { console.error(`[maqueta] módulo ${k}:`, e); }
    progreso(0.75 * (i + 1) / orden.length);
    await new Promise(r => setTimeout(r));
  }
  if (!ctx.modulos.luz) { escena.background = new THREE.Color(0xbcd0dc); escena.add(new THREE.HemisphereLight(0xffffff, 0x998877, 2)); const s = new THREE.DirectionalLight(0xffffff, 3); s.position.set(200, 300, 250); escena.add(s); }
  const inicial = q.get('luz') || 'dia', modos = ['dia', 'atardecer', 'noche'];
  // Luz rebotada de cada ambiente, con toda la escena puesta; el inicial queda para el final
  // Se compila como si se dibujara en un destino intermedio, que es donde se dibuja siempre: si no, todo se compilaría dos veces
  const destino = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const compilar = async () => {
    try { renderer.setRenderTarget(destino); const p = renderer.compileAsync(escena, camara); renderer.setRenderTarget(null); await p; } catch { renderer.setRenderTarget(null); /* se compilan al dibujar */ }
  };
  if (!solo && ctx.modulos.luz?.hornear) { ctx.modulos.luz.preparar(); await compilar(); progreso(0.85); }
  if (!solo && ctx.modulos.luz?.hornear) for (const modo of ['sala', ...modos.filter(m => m !== inicial), inicial]) {      // sala = de día, desde dentro
    fijarLuz(modo === 'sala' ? 'dia' : modo, true); ctx.modulos.luz.dentro(modo === 'sala', true);
    for (const [k, m] of Object.entries(ctx.modulos)) if (k !== 'interfaz') m.actualizar?.(0, ctx.u.tiempo.value);
    try { ctx.modulos.luz.hornear(); } catch (e) { console.error('[maqueta] luz rebotada:', e); }
    await new Promise(r => setTimeout(r));
  }
  fijarLuz(inicial, true);
  // Compila los materiales antes de abrir, para que el primer cuadro no se quede parado
  await compilar();
  progreso(0.95);
}
export function fijarLuz(modo, inmediato = false) {           // 'dia' | 'atardecer' | 'noche'
  ctx.luz = modo;
  for (const m of Object.values(ctx.modulos)) m.ambiente?.(modo, inmediato);
  dispatchEvent(new CustomEvent('maqueta:luz', { detail: modo }));
}
ctx.fijarLuz = fijarLuz;

function medidas() {
  const w = innerWidth, h = innerHeight;
  camara.aspect = w / h; camara.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio, ctx.calidad.dpr)); renderer.setSize(w, h, false);
  for (const m of Object.values(ctx.modulos)) m.redimensionar?.(w, h);
}
ctx.medidas = medidas;
addEventListener('resize', medidas); medidas();

let previo = performance.now(); const tiempos = [];
let congelada = null;                                         // cámara fija para capturas
function cuadro(t) {
  requestAnimationFrame(cuadro);
  const ms = t - previo, dt = Math.min(0.1, Math.max(0, ms / 1000)); previo = t;
  tiempos.push(ms); if (tiempos.length > 240) tiempos.shift();
  dibujar(dt);
}
function dibujar(dt) {
  ctx.u.tiempo.value += dt;
  for (const [k, m] of Object.entries(ctx.modulos)) if (!(congelada && k === 'interfaz')) m.actualizar?.(dt, ctx.u.tiempo.value);
  if (congelada) { const [x, y, z, a, b, c, f] = congelada; camara.position.set(x, y, z); camara.fov = f || 35; camara.lookAt(a, b, c); camara.updateProjectionMatrix(); ctx.objetivo.set(a, b, c); camara.updateMatrixWorld(); }
  (ctx.modulos.luz?.dibujar || (() => renderer.render(escena, camara)))(dt);
}
window.__maqueta = {
  ctx, fijarLuz, congelar: c => { congelada = c; }, dibujar,
  fps: () => { const s = [...tiempos].sort((a, b) => a - b); return { media: 1000 / (s.reduce((a, b) => a + b, 0) / s.length), p95ms: s[Math.floor(s.length * .95)] }; },
  info: () => ({ llamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles, texturas: renderer.info.memory.textures, geometrias: renderer.info.memory.geometries }),
  lista: cargar().then(() => { window.__lista = true; dispatchEvent(new Event('maqueta:lista')); requestAnimationFrame(cuadro); }),
};
