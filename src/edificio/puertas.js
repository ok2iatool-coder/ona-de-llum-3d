// Entradas acristaladas: portal claro y profundo, hojas con bastidor de bronce, tiradores, herrajes, felpudo y luz en el techo.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { reflejable, sombra } from '../nucleo/util.js';

const FONDO = 1.05, ALTO = 3, CANTO = 0.09;

// portales: [{ a: [x, z], b: [x, z], fuera: [nx, nz] }] sobre la línea del vidrio; suelo = cota del pavimento
export function crearPuertas(ctx, portales, suelo) {
  const g = new THREE.Group(), lotes = { marco: [], bronce: [], acero: [], goma: [], luz: [], vidrio: [] };
  for (const { a, b, fuera } of portales) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ex = (b[0] - a[0]) / L, ez = (b[1] - a[1]) / L;
    // s a lo largo del portal, t altura, d hacia fuera del vidrio
    const base = new THREE.Matrix4().makeBasis(new THREE.Vector3(ex, 0, ez), new THREE.Vector3(0, 1, 0), new THREE.Vector3(...[-ez, 0, ex])), signo = Math.sign(-ez * fuera[0] + ex * fuera[1]) || 1;
    base.setPosition(a[0], suelo, a[1]);
    const pon = (lote, geo, s, t, d) => { geo.translate(s, t, d * signo); lotes[lote].push(geo.applyMatrix4(base)); };
    const caja = (lote, s0, s1, t0, t1, d0, d1) => pon(lote, new THREE.BoxGeometry(s1 - s0, t1 - t0, Math.abs(d1 - d0)), (s0 + s1) / 2, (t0 + t1) / 2, (d0 + d1) / 2);
    const tubo = (lote, r, h, s, t, d, eje) => { const c = new THREE.CylinderGeometry(r, r, h, 12); if (eje === 'd') c.rotateX(Math.PI / 2); if (eje === 's') c.rotateZ(Math.PI / 2); pon(lote, c, s, t, d); };

    // Portal: jambas y dintel finos, con una sombra corrida entre el marco y las hojas
    caja('marco', 0, CANTO, -0.05, ALTO, 0, FONDO); caja('marco', L - CANTO, L, -0.05, ALTO, 0, FONDO); caja('marco', 0, L, ALTO, ALTO + 0.12, -0.02, FONDO + 0.02);
    const s0 = CANTO + 0.02, s1 = L - CANTO - 0.02, D = FONDO - 0.24, H = 2.5;
    caja('goma', CANTO, s0, 0, ALTO, D - 0.04, D + 0.04); caja('goma', s1, L - CANTO, 0, ALTO, D - 0.04, D + 0.04);
    // Montante superior con paño fijo y viga que aloja el automatismo
    caja('bronce', s0, s1, H, H + 0.14, D - 0.07, D + 0.07); caja('bronce', s0, s1, ALTO - 0.05, ALTO, D - 0.03, D + 0.03); caja('vidrio', s0, s1, H + 0.14, ALTO - 0.05, D - 0.006, D + 0.006);
    caja('acero', s0, s1, 0.004, 0.018, D - 0.07, D + 0.07);
    // Reparto: fijo, puerta doble, fijo central, puerta doble, fijo
    const n = L > 5 ? 2 : 1, hoja = Math.min(1.05, (s1 - s0) / (n * 2 + 0.9)), resto = (s1 - s0 - hoja * 2 * n) / (n + 1), montante = s => caja('bronce', s - 0.03, s + 0.03, 0, H, D - 0.05, D + 0.05);
    let s = s0; montante(s0 + 0.03);
    const pano = (p, q, puerta) => {
      const e = puerta ? 0.055 : 0.03, z = puerta ? 0.022 : 0.016;
      caja('bronce', p, p + e, 0.02, H, D - z, D + z); caja('bronce', q - e, q, 0.02, H, D - z, D + z); caja('bronce', p + e, q - e, H - e, H, D - z, D + z); caja('bronce', p + e, q - e, 0.02, puerta ? 0.2 : 0.09, D - z, D + z);
      caja('vidrio', p + e, q - e, puerta ? 0.2 : 0.09, H - e, D - 0.006, D + 0.006);
    };
    for (let k = 0; k < n; k++) {
      pano(s + 0.06, s + resto - 0.03, false); s += resto; montante(s);
      const m = s + hoja;
      pano(s + 0.036, m - 0.004, true); pano(m + 0.004, m + hoja - 0.036, true);
      for (const l of [-1, 1]) {
        const h = m + l * 0.11;
        for (const c of [-1, 1]) { tubo('acero', 0.017, 1.3, h, 1.18, D + c * 0.085); for (const t of [0.66, 1.7]) tubo('acero', 0.01, 0.07, h, t, D + c * 0.05, 'd'); }
        for (const t of [0.12, H - 0.16]) tubo('acero', 0.022, 0.1, m + l * (hoja - 0.045), t, D + 0.03);   // pernios
        caja('acero', m + l * 0.03 - 0.014, m + l * 0.03 + 0.014, 0.98, 1.12, D + 0.02, D + 0.03);          // cerradura
      }
      caja('goma', m - 0.16, m + 0.16, H + 0.03, H + 0.1, D + 0.07, D + 0.11);                              // detector
      s += hoja * 2; montante(s);
    }
    pano(s + 0.03, s1 - 0.06, false); montante(s1 - 0.03);
    // Franja de aviso a la altura de los ojos, felpudo empotrado y luces en el techo del portal
    caja('goma', s0 + 0.1, s1 - 0.1, 0.004, 0.014, 0.1, D - 0.12); for (let q = 0.16; q < D - 0.16; q += 0.09) caja('acero', s0 + 0.12, s1 - 0.12, 0.012, 0.018, q, q + 0.012);
    for (let q = 0.5; q < L - 0.3; q += (L - 1) / 4) for (const d of [D * 0.5, D + 0.18]) { const c = new THREE.CylinderGeometry(0.045, 0.045, 0.012, 14); pon('luz', c, q, ALTO - 0.004, d); }
  }
  const M = {
    marco: new THREE.MeshStandardMaterial({ color: 0xcfc6b8, roughness: 0.6, metalness: 0.05 }),
    bronce: new THREE.MeshStandardMaterial({ color: 0x5a4a3b, roughness: 0.36, metalness: 0.75 }),
    acero: new THREE.MeshStandardMaterial({ color: 0xc9c6bf, roughness: 0.24, metalness: 0.95 }),
    goma: new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.9 }),
    luz: new THREE.MeshStandardMaterial({ color: 0xfff1da, emissive: 0xffdcae, emissiveIntensity: 1 }),
    vidrio: new THREE.MeshStandardMaterial({ color: 0x9fb4b0, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.16, envMapIntensity: 1.6, depthWrite: false }),
  };
  // Al caer la tarde las luces del portal bañan jambas y techo
  const bano = m => { m.onBeforeCompile = s => { s.uniforms.uNoche = ctx.u.noche; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uNoche;\nvoid main() {').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .72, .42) * (.03 + .3 * smoothstep(.1, .7, uNoche));'); }; };
  bano(M.marco); bano(M.bronce);
  for (const [k, l] of Object.entries(lotes)) { const o = new THREE.Mesh(mergeGeometries(l), M[k]); o.name = 'puertas-' + k; if (k === 'vidrio') o.renderOrder = 6; else sombra(o, k === 'marco' || k === 'bronce', true); if (k === 'marco' || k === 'bronce') reflejable(o); g.add(o); }
  return { grupo: g, actualizar() { M.luz.emissiveIntensity = 0.8 + 3.2 * ctx.u.noche.value; } };
}
