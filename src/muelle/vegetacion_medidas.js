// Posiciones medidas en las tres imágenes públicas (aérea, desde el muelle sur y alzado oeste). Solo números.
// Árboles de la cubierta al norte del pabellón: [x, z, alto, semiancho de copa] en metros (error de 1 a 3 m)
export const JARDIN_NORTE = {
  encina: [[1.5, -113.1, 6.8, 4.2], [9.2, -99.5, 4, 2.4], [-14.3, -121.2, 8.4, 4.9], [-21.4, -121.6, 7, 3.5], [-2.6, -100.1, 7.1, 3.5], [-5.6, -96.7, 6.8, 2.8], [-10, -97.5, 7.8, 3], [-14.3, -92.5, 6.8, 3], [-17.1, -89.6, 6.3, 2.6], [30.8, -55.5, 6.7, 3.9], [19, -56.4, 8.2, 4.9], [-1.6, -42, 6.9, 3.6], [-7.6, -38.9, 8.9, 3.1], [-11.9, -34.5, 6.8, 4.1], [-29.8, -75.9, 6.4, 2.8], [3.4, -58.2, 5.7, 4]],
  olivo: [[13.5, -112.7, 6.9, 3.5], [12.9, -105.2, 5.4, 2.8], [14.7, -107.4, 2.5, 1.9], [-13.8, -107.9, 5.7, 3.7], [-20.8, -109.6, 6.1, 3.2], [-25.1, -107, 5.7, 2.9], [-22.4, -98, 4.3, 2.1], [-26.5, -94.3, 4.3, 2.8], [-30, -92.4, 4.3, 2.3], [9.7, -54.7, 6.3, 3], [-1.7, -56.5, 5.2, 3], [-8.9, -64.5, 4.6, 3.9], [-19.7, -83.9, 4.9, 2.8], [-18.7, -75.7, 5.9, 4.3], [-27.5, -82.7, 3.9, 2.3], [28.3, -33.5, 4.1, 2.4], [20.5, -35.8, 4.4, 2.4], [22.3, -28.2, 4.1, 1.9], [9.6, -39.6, 5.4, 2.3], [32.1, -24, 2, 1.6], [40.5, -21.7, 2, 1.4], [14.3, -29.7, 3.5, 1.8], [-23.4, -29.5, 7.1, 5.1]],
  // Arbolitos verdes jóvenes junto a los patios y en el arranque de la rampa
  frutal: [[20.7, -71.3, 5.7, 2], [13.9, -71.7, 6.7, 3], [7.7, -71.5, 5.9, 2.5], [1.8, -121.3, 2.9, 2.7], [-5, -119.9, 3.3, 2.7], [3.2, -116.5, 3.6, 2.3], [-26.3, -53.9, 6.2, 2.7], [-29.3, -48.9, 4.6, 2.2], [-27.5, -40.3, 4.9, 3], [-29.4, -37.8, 4.1, 2.5], [-28.3, -64, 5.7, 2.9], [-11.3, -143, 5.2, 2.2], [-12.5, -137.3, 5, 2], [-15.4, -154, 7.1, 2.5], [-2.4, -144.3, 3.9, 1.8],],
};
// Matas grandes al pie de su muro [especie, x, z, alto] y arbolitos ligeros sobre la rampa, junto a su borde [x, z, alto, semiancho]
export const MATAS_RAMPA = [['retama', -45.6, -124.4, 2.7], ['retama', -45.4, -127.4, 2.3], ['retama', -37.6, -154.6, 2.6], ['retama', -36.4, -158.4, 2.8], ['retama', -40.4, -149, 2.2], ['lentisco', -41.4, -143.6, 2.4], ['adelfa', -42.8, -139, 2.4], ['lentisco', -43.6, -134.2, 2.2], ['romero', -48.6, -103, 2.2], ['romero', -48.8, -97, 2.5], ['lavanda', -48.2, -92.4, 2.1], ['romero', -46.8, -88.6, 2.6], ['santolina', -46.2, -84.4, 2], ['romero', -44.4, -81.2, 2.6], ['adelfa', -42.6, -78.6, 2.9], ['lentisco', -41.2, -76, 2.6], ['romero', -46.6, -100, 2.6], ['adelfa', -46, -94, 2.8], ['romero', -44.6, -87, 2.8], ['lentisco', -42.8, -83.6, 2.6], ['adelfa', -47.2, -106, 2.3], ['lentisco', -46.4, -111, 2], ['graminea', -46.8, -115, 1.7], ['romero', -49.4, -99, 1.9], ['lavanda', -49.6, -95.6, 1.7], ['romero', -49, -91.6, 2], ['santolina', -48.2, -87.4, 1.6], ['lavanda', -46.8, -84, 1.6], ['romero', -45.4, -80.8, 1.9], ['graminea', -44, -77.8, 1.5], ['retama', -44.4, -121.4, 1.9]];
export const RAMPA = [[-32, -133.9, 6.6, 2.1], [-36.7, -132.2, 4.4, 1.8], [-33.4, -128.4, 5, 1.7], [-38.4, -126.6, 7, 1.7], [-39.8, -120.6, 4.4, 1.9]];
// Olivos que en la aérea llegan hasta el canto de la ola, entre la rampa y el primer patio (mismo formato)
export const CANTO_NORTE = [[-17.9, -113.8, 7.8, 4.2], [-22.7, -111, 6.4, 3.1], [-25.1, -107, 5.5, 2.5], [-27.8, -96.2, 5, 2.5], [-29.2, -91.4, 3.6, 2.3], [-14.7, -118.3, 7.6, 4.8], [-31.3, -78.6, 6.2, 2.8], [-14.1, -152.8, 6.6, 2.5], [-2.5, -65.3, 7.6, 3.8], [2.7, -108.1, 4.9, 3]];
// Claros de arena entre los olivos [x, z, radio]
export const CLAROS = [[-2.4, -93.3, 3.4], [-8, -90.5, 3.4], [-14, -86, 4], [-18.5, -83, 3.2]];
// Plaza norte: arbolitos y palmeras sueltas [x, z, alto, semiancho]
export const PLAZA = [[-58.1, -157, 7.2, 3.6], [-69.1, -148.9, 8.6, 4.3], [-78.3, -171.7, 8.2, 4.4], [-83.7, -161.7, 7.6, 3.2], [-51.6, -188.4, 7.4, 3.3], [-52.1, -173.9, 7.8, 3.9], [-67.5, -178.1, 7.3, 4.1], [-52, -162.5, 7.2, 3.5], [-20.8, -204.1, 8.2, 3.7]];
// Dos hileras del paseo este: la de fuera y la del pie del muro, más grande y oscura [x, z, alto, semiancho]
export const PASEO_FUERA = [[10.3, -177.5, 6.6, 2.8], [12.1, -172.2, 6.1, 2.4]];
export const PASEO_DENTRO = [[-1, -188.3, 6, 3.1], [-3.3, -178.4, 6.6, 3.1], [9.3, -171, 7.4, 3.5], [10.6, -163, 6.1, 2.5], [13.6, -152.5, 6.4, 3.5], [16, -143.4, 5.2, 2.7], [18, -136.2, 4.6, 2.2], [20.4, -128, 4.8, 2.6], [22.4, -121, 4.6, 2.4]];
// Esquina noroeste: los pies de palmeras, ficus y jacarandá salen de muelle_zonas.js (ESQUINA); aquí, el arbolado menor que los acompaña [especie, x, z, alto, semiancho]
export const ESQUINA_MENOR = [['encina', -86.6, -138.6, 7, 3.9], ['olivo', -78.6, -137, 5.2, 3], ['encina', -83.6, -130, 6.6, 3.6], ['olivo2', -90.4, -132.4, 6.2, 3.4], ['encina', -83.4, -121.6, 5.4, 3], ['tipuana', -115.6, -92, 5.6, 2.8]];
// Jardines del Acuario y terraza del Maremagnum: [especie, x, z, alto, semiancho]
export const JARDIN_SUR = [['tipuana', 7.3, 154.2, 10.4, 5], ['jacaranda', 10.3, 181.4, 12, 7.6], ['tipuana', 50.1, 200.4, 9.6, 6], ['jacaranda', 74, 190, 7.4, 4.3], ['jacaranda', 56, 214, 7.4, 3.6], ['olivo', 64, 203, 6.4, 4], ['alineacion', 98, 132, 6.4, 3.5], ['encina', 92, 143, 4.4, 3.4],
  ['encina', 1.9, 185.4, 5.6, 3.6], ['encina', -4.4, 167.1, 5, 3.4], ['jacaranda', 24.3, 280.6, 8, 5.6], ['tipuana', 25.5, 241.2, 6.6, 3.6], ['encina', -1.1, 220.8, 6.7, 4.4], ['encina', -7.7, 226, 5.8, 4], ['tipuana', 43.6, 342, 10.2, 5.4], ['tipuana', 36.7, 347.5, 9.8, 5.4],
  ['pino', 17.8, 334.5, 8.8, 6.4], ['pino', -4.2, 320.2, 7.8, 5.6], ['tipuana', -27.4, 298.9, 9.6, 4.6], ['tipuana', -30.9, 301.7, 9.6, 6], ['tipuana', -23.5, 286.3, 8, 4.8], ['tipuana', -6.7, 250, 8, 4.2], ['encina', -15.8, 248.4, 9.4, 4.2]];
export const PALMERAS_MAREMAGNUM = [[-65.3, 339.6, 11.4, 3.5], [-71.8, 350.5, 10.6, 3.5], [-75.6, 356.9, 10.1, 3.5], [-96.9, 392.4, 14.2, 4.3], [-105.5, 406.8, 13.8, 4.3]];
export const PALMERAS = [[-65.6, -163.2, 17.4], [-64.8, -154.6, 11.3], [-37.6, -180.8, 15.8], [-38.3, -165.1, 10], [-51.2, -181.1, 12.2],];
// Grupo de árboles sobre la punta norte de la ola (izquierda del alzado sur) y masa tras la esquina este del pabellón: [especie, x, z, alto, semiancho]
export const PUNTA = [['encina', -41.4, -39.5, 10.8], ['encina', -38.4, -44.6, 11], ['tipuana', -36.4, -37.6, 9.8], ['jacaranda', -33, -40.6, 9.6], ['encina', -32.4, -47, 8.2], ['olivo2', -28.6, -43.6, 7], ['madrono', -28.6, -37.4, 5]];
export const ESTE_PABELLON = [['encina', 21, 25, 8.6, 4.4], ['encina', 24.6, 22.6, 6.6, 3.2], ['albizia', 31.6, 15, 9.4, 4], ['plaza', 36.3, 10, 14.2, 4.4], ['olivo', 40.6, 13, 8.6], ['encina', 45, 16, 8.2], ['olivo2', 50, 12, 8], ['madrono', 44, 21, 5]];
// Los dos árboles que tapan el final de la ola en el alzado sur
export const FINAL_OLA = [['laurel', 4.8, 109, 5.7], ['laurel', 4.9, 112.8, 5.1]];

// Visuales: cámara [x, y, z], eje [x, z] y silueta de lo plantado, [desvío horizontal, tangente de la altura].
// Nada de la cubierta puede asomar por encima, así el pabellón se ve entero como en las imágenes.
const px = (cx, cy, f, ps) => ps.map(([u, v]) => [(u - cx) / f, (cy - v) / f]);
const VISUALES = [
  { c: [-11.77, 3.92, 163.85], eje: [-0.179, -0.98385], s: px(987.3, 1872.3, 2933.3, [[960, 1530], [1010, 1518], [1240, 1518], [1275, 1552], [1420, 1574], [1640, 1590], [1760, 1580], [2130, 1572], [2190, 1500], [2350, 1488], [2385, 1478], [2610, 1478], [2760, 1490], [2950, 1470], [3300, 1300]]),
    masa: px(987.3, 1872.3, 2933.3, [[960, 1560], [1010, 1566], [1240, 1568], [1275, 1572], [1420, 1576], [1640, 1590], [1760, 1580], [2130, 1572], [2190, 1566], [2385, 1568], [2610, 1570], [2760, 1572], [2950, 1562], [3300, 1400]]) },
  { c: [-257.16, 4.29, 198.83], eje: [0.78773, -0.61602], s: px(1629.1, 800.3, 2010.6, [[1000, 690], [1100, 672], [1200, 652], [1392, 656], [1405, 697], [1742, 697], [1756, 690], [1815, 688], [1835, 670], [1960, 676], [2060, 690], [2300, 702], [2700, 720]]) },
];
// Cota máxima visible en (x, z); infinita fuera de los encuadres. `primerTermino`: tangente máxima a menos de 145 m
// `medido`: usa la silueta de los árboles sueltos; si no, la de la masa de matas, más baja
export function cotaVisual(x, z, primerTermino = 1e9, medido = false) {
  let m = 1e9;
  for (const { c, eje: [ex, ez], s: arboles, masa } of VISUALES) {
    const s = (!medido && masa) || arboles;
    const dx = x - c[0], dz = z - c[2], hondo = dx * ex + dz * ez, u = (-dx * ez + dz * ex) / hondo;
    if (hondo < 5 || u < s[0][0] || u > s[s.length - 1][0]) continue;
    let i = 0; while (u > s[i + 1][0]) i++;
    const t = (u - s[i][0]) / (s[i + 1][0] - s[i][0]);
    m = Math.min(m, c[1] + hondo * Math.min(s[i][1] + (s[i + 1][1] - s[i][1]) * t, hondo < 145 ? primerTermino : 1e9));
  }
  return m;
}
