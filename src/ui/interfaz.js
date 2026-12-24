// Interfaz: carga, título, vistas, luz, puntos de información, aviso y control de calidad.
import * as THREE from 'three';
import { PROYECTO } from '../datos/proyecto.js';
import { crearCamara } from '../nucleo/camara.js';

// el('button.clase', {atributos}, hijos…)
function el(def, at = {}, ...hijos) {
  const [t, ...cl] = def.split('.'), n = document.createElement(t);
  if (cl.length) n.className = cl.join(' ');
  for (const [k, v] of Object.entries(at)) if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== null) n.setAttribute(k, v);
  n.append(...hijos.filter(h => h != null)); return n;
}
const trazo = d => { const s = el('span.icono', { 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.1"><path d="${d}"/></svg>`; return s; };
const ICONO = {
  ampliar: 'M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4', reducir: 'M7 3v4H3M17 7h-4V3M13 17v-4h4M3 13h4v4',
  cerrar: 'M4.5 4.5l11 11M15.5 4.5l-11 11',
};
const enlace = ({ texto, url }) => el('a', { href: url, target: '_blank', rel: 'noopener' }, texto);

export async function crear(ctx) {
  const P = PROYECTO, raiz = document.getElementById('ui'), html = document.documentElement, q = new URLSearchParams(location.search);
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  let vista = null, ficha = -1, listo = false, encuadre = null;                 // encuadre: vista o punto al que se fue la cámara; null si el usuario la ha movido
  // En móvil la imagen arranca nítida; vigilar() baja la resolución si el equipo no llega
  if (ctx.calidad.nivel === 'baja') { ctx.calidad.dpr = Math.max(1.5, ctx.calidad.dpr); ctx.medidas(); }
  html.classList.add('cargando');

  // ---- Estructura ----
  const botonesVista = P.vistas.map(v => el('button.opcion', { type: 'button', 'aria-pressed': 'false', 'aria-label': v.nombre, onclick: () => irVista(v.id) },
    el('span.largo', {}, v.nombre), el('span.corto', {}, v.corto)));
  const botonesLuz = P.luces.map(l => el('button.opcion', { type: 'button', 'aria-pressed': 'false', onclick: () => ctx.fijarLuz(l.id) }, l.nombre));
  const botonPantalla = el('button.util', { type: 'button', onclick: alternarPantalla });
  const botonOcultar = el('button.util.texto', { type: 'button', title: 'Tecla H', onclick: () => ocultar() }, 'Ocultar');
  const cabecera = el('header.cabecera', {}, el('h1', {}, P.titulo), el('p', {}, P.lugar));
  const utiles = el('div.utiles', {}, document.fullscreenEnabled ? botonPantalla : null, botonOcultar);
  const barra = el('div.barra', {},
    el('nav.vistas', { 'aria-label': 'Vistas' }, ...botonesVista),
    el('div.luces', { role: 'group', 'aria-label': 'Luz' }, ...botonesLuz));
  const capa = el('div.marcadores', { role: 'group', 'aria-label': 'Puntos de información' });
  const panel = el('section.ficha', { 'aria-label': 'Información del punto', hidden: '' });
  const saltar = el('button.saltar', { type: 'button', onclick: e => { e.stopPropagation(); cortarVuelo(); } }, 'Saltar');
  const pie = el('footer.pie', {}, el('p.aviso', {}, P.aviso), el('p', {}, enlace(P.mapa)), el('p.autor', {}, enlace(P.autor)));
  const linea = el('i'), cifra = el('span.cifra', {}, '0'), fase = el('p.fase', { role: 'status' }, 'Cargando la maqueta');
  const progreso = el('div.progreso', { role: 'progressbar', 'aria-label': 'Cargando la maqueta', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 }, linea);
  const carga = el('div.carga', {}, el('div.carga-texto', {}, el('strong', {}, P.titulo), el('span', {}, P.lugar)), el('div.carga-linea', {}, progreso, cifra), fase);
  raiz.append(el('div.alto'), capa, el('div.velo'), cabecera, utiles, panel, barra, saltar, pie, carga);

  // ---- Cámara ----
  const vertical = () => innerHeight > innerWidth;
  function margenes() {                                                         // hueco libre para la maqueta, en píxeles
    const w = innerWidth, h = innerHeight, abajo = html.classList.contains('oculta') ? pie.offsetHeight : h - (barra.offsetTop || h - 120), aire = Math.min(w, h) * 0.035;
    const m = { arriba: vertical() ? 96 : Math.min(84, h * 0.1), abajo: abajo + aire, izq: Math.max(14, aire), der: Math.max(14, aire) };
    if (ficha >= 0) { if (enHoja()) m.abajo = h - panel.offsetTop + aire; else m.der = w - panel.offsetLeft + aire; }
    return m;
  }
  const enHoja = () => matchMedia('(max-width: 760px)').matches;
  const cam = crearCamara(ctx, P.camara, P.alturas, { margenes, alTocar: () => { encuadre = null; if (vista) { vista = null; pintarVistas(); } } });
  const porId = id => P.vistas.find(v => v.id === id) ?? P.vistas[0];
  function pintarVistas() { botonesVista.forEach((b, i) => b.setAttribute('aria-pressed', String(P.vistas[i].id === vista))); }
  const pista = el('p.pista', { role: 'status' }); raiz.append(pista); let tPista = 0;
  function mirar(v, op) {
    encuadre = v; cam.irA(v, op); clearTimeout(tPista); pista.classList.remove('ver'); html.classList.toggle('dentro', !!v.dentro);
    if (v.dentro) tPista = setTimeout(() => { pista.textContent = matchMedia('(pointer:coarse)').matches ? 'Un dedo para mirar, dos para caminar' : 'Arrastra para mirar. Rueda o flechas para caminar'; pista.classList.add('ver'); tPista = setTimeout(() => pista.classList.remove('ver'), 5200); }, 900);
  }
  function irVista(id, op) { cerrarFicha(false, false); vista = porId(id).id; pintarVistas(); mirar(porId(id), op); }

  // ---- Vuelo inicial ----
  function finVuelo() { html.classList.remove('en-vuelo'); encuadre = porId(P.inicial); vista = encuadre.id; pintarVistas(); }
  function cortarVuelo() { if (!html.classList.contains('en-vuelo')) return; finVuelo(); cam.irA(porId(P.inicial)); if (document.activeElement === saltar) botonesVista[0].focus({ preventScroll: true }); }
  addEventListener('pointerdown', e => {
    if (!html.classList.contains('en-vuelo') || e.target.closest?.('.pie, .saltar')) return;
    e.preventDefault(); cortarVuelo();
  }, true);
  addEventListener('wheel', () => cortarVuelo(), { passive: true, capture: true });

  // ---- Puntos de información ----
  const puntos = P.puntos.map((p, i) => {
    const tallo = el('i.tallo'), n = el('button.marcador', { type: 'button', 'aria-label': `${i + 1}. ${p.titulo}`, 'aria-expanded': 'false', onclick: e => { if (e.detail === 0 || !cam.fueArrastre) abrirFicha(i); } },
      el('span.numero', {}, String(i + 1)), el('span.rotulo', { 'aria-hidden': 'true' }, p.titulo));
    const caja = el('div.punto', {}, tallo, n); capa.append(caja);
    const ancla = cam.ancla(p.ancla); ancla.y += 0.3;
    return { ...p, caja, n, linea: tallo, pos: ancla, largo: p.tallo, meta: p.tallo, tapado: true, fuera: true, x: 0, y: 0, visto: null };
  });
  function abrirFicha(i) {
    if (html.classList.contains('en-vuelo')) return;
    const p = P.puntos[ficha = i], t = P.puntos.length;
    const pasar = (d, txt) => el('button.pasar', { type: 'button', onclick: () => abrirFicha((i + d + t) % t) }, txt);
    const titulo = el('h2', { tabindex: '-1' }, p.titulo);
    panel.replaceChildren(...[
      el('div.ficha-alto', {}, el('span.cuenta', {}, `${i + 1} / ${t}`), el('button.util', { type: 'button', 'aria-label': 'Cerrar la ficha', onclick: () => cerrarFicha() }, trazo(ICONO.cerrar))),
      titulo, el('p.texto', {}, p.texto),
      p.calendario ? el('dl', {}, ...p.calendario.map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b)))) : null,
      el('p.fuente', {}, `Fuente: ${p.fuente}`),
      el('div.ficha-bajo', {}, pasar(-1, 'Anterior'), pasar(1, 'Siguiente')),
    ].filter(Boolean));
    panel.hidden = false; html.classList.add('con-ficha');
    puntos.forEach((m, k) => m.n.setAttribute('aria-expanded', String(k === i)));
    titulo.focus({ preventScroll: true });
    vista = null; pintarVistas(); mirar(p);
  }
  function cerrarFicha(foco = true, centrar = true) {
    if (ficha < 0) return;
    const hoja = enHoja();
    const m = puntos[ficha]; ficha = -1; panel.hidden = true; html.classList.remove('con-ficha'); m.n.setAttribute('aria-expanded', 'false');
    if (foco) (m.visto ? m.n : botonesVista[0]).focus({ preventScroll: true });
    if (centrar && hoja && encuadre) mirar(encuadre);                           // sin la hoja, la maqueta vuelve al centro del hueco libre
  }
  ctx.lienzo.addEventListener('click', () => { if (!cam.fueArrastre) cerrarFicha(false); });

  const v = new THREE.Vector3(); let turno = 0, limites = { arriba: 0, abajo: 0 }, tMed = 0;
  function moverPuntos(dt) {
    const w = innerWidth, h = innerHeight;
    if ((tMed -= dt) <= 0) { tMed = 0.4; limites = { arriba: cabecera.offsetTop + cabecera.offsetHeight + 6, abajo: (ficha >= 0 && enHoja() ? panel.offsetTop : barra.offsetTop) - 8, panel: ficha >= 0 && !enHoja() ? panel.getBoundingClientRect() : null }; }
    const m = puntos[turno = (turno + 1) % puntos.length];                      // una prueba de oclusión por cuadro
    m.tapado = cam.tapado(ctx.camara.position, m.pos);
    for (const p of puntos) {
      v.copy(p.pos).project(ctx.camara);
      p.fuera = v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1;
      p.x = (v.x * 0.5 + 0.5) * w; p.y = (0.5 - v.y * 0.5) * h;
    }
    // Si dos números se pisan, el de detrás alarga su tallo
    const vivos = puntos.filter(p => !p.fuera && !p.tapado).sort((a, b) => b.y - a.y), hechos = [];
    for (const p of vivos) {
      let y = p.y - p.tallo;
      for (let k = 0; k < 6; k++) { const c = hechos.find(o => Math.abs(o.x - p.x) < 44 && Math.abs(o.y - y) < 44); if (!c) break; y = c.y - 45; }
      hechos.push({ x: p.x, y }); p.meta = p.y - y;
    }
    for (const p of puntos) {
      const nuevo = !p.visto; p.largo = nuevo ? p.meta : p.largo + (p.meta - p.largo) * (1 - Math.exp(-dt * 12));
      const y = p.y - p.largo, r = limites.panel;
      const ver = !p.fuera && !p.tapado && p.x > 24 && p.x < w - 24 && y > limites.arriba + 16 && p.y < limites.abajo && !(r && p.x > r.left - 26 && y > r.top - 26 && y < r.bottom + 26) && !(p.x > w - 190 && y < 84);
      if (ver !== p.visto) { p.visto = ver; p.caja.classList.toggle('visto', ver); }
      if (!p.fuera) {
        p.caja.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`;
        p.linea.style.height = `${Math.max(0, p.largo - 13).toFixed(1)}px`; p.n.style.transform = `translate3d(-22px,${(-p.largo - 22).toFixed(1)}px,0)`;
        p.n.classList.toggle('al-reves', p.x > w - 230);
      }
    }
  }

  // ---- Ocultar, pantalla completa, teclado ----
  function ocultar(si = !html.classList.contains('oculta')) {
    html.classList.toggle('oculta', si); if (si) cerrarFicha(false);
    botonOcultar.textContent = si ? 'Mostrar' : 'Ocultar';
    botonOcultar.setAttribute('aria-label', si ? 'Mostrar la interfaz' : 'Ocultar la interfaz');
  }
  function alternarPantalla() { document.fullscreenElement ? document.exitFullscreen() : html.requestFullscreen().catch(() => {}); }
  function pintarPantalla() {
    const si = !!document.fullscreenElement, t = si ? 'Salir de pantalla completa' : 'Pantalla completa';
    botonPantalla.replaceChildren(trazo(si ? ICONO.reducir : ICONO.ampliar)); botonPantalla.setAttribute('aria-label', t); botonPantalla.title = t;
  }
  document.addEventListener('fullscreenchange', pintarPantalla); pintarPantalla(); ocultar(false);
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || !listo) return;
    if (html.classList.contains('en-vuelo')) {
      if (['Tab', 'Shift'].includes(e.key) || e.target.closest?.('a')) return;  // tabular hasta «Saltar» o un enlace no corta
      e.preventDefault(); e.stopImmediatePropagation(); cortarVuelo(); return;
    }
    if (e.key === 'Escape') cerrarFicha();
    else if (e.key.toLowerCase() === 'h') ocultar();
    else if (/^[1-9]$/.test(e.key) && P.vistas[e.key - 1]) irVista(P.vistas[e.key - 1].id);
  }, true);

  // ---- Luz ----
  function pintarLuz(modo) { html.dataset.luz = modo; botonesLuz.forEach((b, i) => b.setAttribute('aria-pressed', String(P.luces[i].id === modo))); }
  addEventListener('maqueta:luz', e => pintarLuz(e.detail)); pintarLuz(q.get('luz') || ctx.luz);

  // ---- Carga ----
  addEventListener('maqueta:progreso', e => {
    avance.meta = Math.max(avance.meta, e.detail); if (e.detail >= 0.75) fase.textContent = 'Preparando la luz';
    prepararCompilado(e.detail);
  });
  // La escena se dibuja en un destino intermedio, y three compila otra variante de cada material según el destino.
  // Se deja uno puesto mientras main.js compila, para que lo compilado sea justo lo que se va a usar.
  let destino = null;
  function prepararCompilado(v) {
    if (v >= 0.75 && v < 0.95 && !destino) { destino = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); ctx.renderer.setRenderTarget(destino); }
    else if (v >= 0.95 && destino) { ctx.renderer.setRenderTarget(null); destino.dispose(); destino = null; }
  }
  // La cifra y la línea avanzan juntas y sin saltos; mientras se preparan los materiales siguen subiendo despacio
  const avance = { v: 0, meta: 0, previo: performance.now() };
  function pintarCarga() {
    if (listo) return;
    const t = performance.now(), dt = Math.min(0.1, (t - avance.previo) / 1000); avance.previo = t;
    if (avance.meta >= 0.75 && avance.meta < 0.95) avance.meta = Math.min(0.94, avance.meta + dt * 0.09);
    avance.v += (avance.meta - avance.v) * (1 - Math.exp(-dt * 9));
    const n = Math.round(avance.v * 100); linea.style.transform = `scaleX(${avance.v.toFixed(4)})`; cifra.textContent = n; progreso.setAttribute('aria-valuenow', n);
    requestAnimationFrame(pintarCarga);
  }
  requestAnimationFrame(pintarCarga);
  addEventListener('maqueta:lista', () => {                                     // se espera a que haya cuadros dibujados: el primero compila materiales
    let n = 0; const espera = () => { avance.meta = Math.min(1, 0.96 + n * 0.02); if (++n < 5) return requestAnimationFrame(espera); abrir(); }; requestAnimationFrame(espera);
  });
  function abrir() {
    listo = true; linea.style.transform = 'none'; cifra.textContent = 100; html.classList.remove('cargando'); carga.addEventListener('transitionend', e => { if (e.target === carga) carga.remove(); }); setTimeout(() => carga.remove(), 2500);
    if (volara) html.classList.add('en-vuelo'); vigia.desde = performance.now() + 2500;
  }

  // ---- Calidad adaptable: baja por pasos si no llega a 40 cuadros y vuelve a subir si le sobra; en ordenador nunca por debajo de un píxel por píxel ----
  const PASOS = { alta: [[1.5, 'alta'], [1.25, 'alta'], [1, 'alta'], [1, 'media'], [1, 'baja']], media: [[1.25, 'media'], [1, 'media'], [1, 'baja']], baja: [[1.5, 'baja'], [1.25, 'baja'], [1, 'baja'], [0.85, 'baja']] }[ctx.calidad.nivel]
    .filter(([d], i, a) => d <= Math.max(1, devicePixelRatio));                 // sin pasos que no cambien nada en esta pantalla
  const vigia = { desde: Infinity, previo: 0, suma: 0, n: 0, escalon: 0, buenas: 0, malas: 0, subidas: 0 };
  function escalon(k) {
    const [d, nivel] = PASOS[vigia.escalon = k];
    if (ctx.calidad.nivel !== nivel) ctx.modulos.luz?.calidad?.(nivel);
    ctx.calidad.dpr = d; ctx.medidas(); vigia.buenas = vigia.malas = 0;
  }
  function vigilar() {
    const t = performance.now(), ms = t - vigia.previo; vigia.previo = t;
    if (document.hidden || !document.hasFocus() || t < vigia.desde || ms > 400) { vigia.suma = vigia.n = 0; return; }   // sin foco, la gráfica puede estar con otro programa
    vigia.suma += ms; vigia.n++;
    if (vigia.suma < 2000) return;
    const fps = 1000 * vigia.n / vigia.suma; vigia.suma = vigia.n = 0;
    vigia.malas = fps < 40 ? vigia.malas + 1 : 0; vigia.buenas = fps > 57 ? vigia.buenas + 1 : 0;
    if (vigia.malas >= 2 && vigia.escalon < PASOS.length - 1) escalon(vigia.escalon + 1);
    else if (vigia.buenas >= 5 && vigia.escalon > 0 && vigia.subidas < 2) { vigia.subidas++; escalon(vigia.escalon - 1); }
    else return;
    vigia.desde = t + 1200;                                                     // deja asentar el cambio antes de volver a medir
  }

  // ---- Arranque ----
  const pedida = P.vistas.find(x => x.id === q.get('vista'));                   // ?vista=agua abre directamente esa vista
  const volara = !quieto.matches && !pedida && q.get('vuelo') !== 'no';
  vista = (pedida ?? porId(P.inicial)).id; pintarVistas();
  if (volara) { cam.volar(P.vuelo, porId(P.inicial), finVuelo); vista = null; pintarVistas(); } else mirar(porId(vista), { inmediato: true });

  return {
    camara: cam, irVista, abrirFicha, cerrarFicha, ocultar, estado: () => ({ vista, ficha, ...cam.estado(), dpr: ctx.calidad.dpr, luzReducida: vigia.escalon }),
    actualizar(dt) {
      cam.actualizar(listo ? dt : 0);                                           // el vuelo no empieza bajo la pantalla de carga
      if (!html.classList.contains('oculta')) moverPuntos(dt);
      vigilar();
    },
    redimensionar() {                                                           // la vista elegida se vuelve a encuadrar; una cámara libre no se toca
      tMed = 0;
      if (cam.volando) return;
      if (encuadre) cam.colocar(encuadre);
    },
  };
}
