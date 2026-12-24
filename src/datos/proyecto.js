// TODO lo específico del proyecto vive aquí: textos, fuentes, vistas y puntos.
// Para reutilizar la maqueta con otro estudio basta con cambiar este archivo (y la geometría).
// Metros: x = este, z = sur, y = arriba. Donde pone y = null se usa la altura de la cubierta en ese punto; con 'techo', la del volumen superior.

import { ESQUINA } from '../muelle/muelle_zonas.js';

// Extremos del edificio: sirven para encuadrarlo en cualquier formato de pantalla
const EDIFICIO = [[4, 2, -176], [-24, 2, -172], [-49, 18, -15], [20, 2, 134], [94, 2, 134], [58, 11, 0], [-38, 15.6, 30], [-9.6, 9, 80], [21, 'techo', -49], [33, 'techo', -3], [-14, 'techo', -30]];
// Lo que rodea al edificio en la imagen aérea: esquina del pabellón gris y plataformas flotantes
const ALREDEDOR = [[-88, 6, -109], [-100, 6, -137], [-115, 6, -125], [-117, 2, -138], [-70, 0.6, -9]];

export const PROYECTO = {
  titulo: 'Ona de Llum',
  lugar: 'Liceu Mar, Port Vell, Barcelona',
  aviso: 'Maqueta conceptual no oficial, hecha a partir de imágenes públicas. Proyecto: Snøhetta y Batlleiroig',
  mapa: { texto: 'Mapa © colaboradores de OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' },
  autor: { texto: 'Uniom Labs · uniomlabs.com', url: 'https://uniomlabs.com' },

  // Límites de la cámara
  camara: { distMin: 10, distMax: 1300, centro: [0, 150], radio: 330, yObjetivo: [0, 32] },
  // Alturas de los volúmenes vecinos (nombre de la huella en datos/muelle.json) para no atravesarlos
  alturas: { acuario: 23, acuario_porche: 16.5, maremagnum: 32, club_nautico: 17.5, restaurante: 12, otros: [[ESQUINA.pabellon, 8], [ESQUINA.arcos, 8]] },

  luces: [
    { id: 'dia', nombre: 'Día' },
    { id: 'atardecer', nombre: 'Atardecer' },
    { id: 'noche', nombre: 'Noche' },
  ],

  // Tres maneras de definir una vista:
  //  · dir + encuadre: dirección fija; la cámara se aleja lo justo para que quepan los puntos
  //    (`holgura` > 1 deja más aire alrededor)
  //  · pos + encuadre: cámara fija; se ajustan el giro y el campo de visión (con límites en `campo`)
  //  · pos + hacia + ancho: cámara fija que mira a un punto y abarca `ancho` grados en horizontal;
  //    `apoyo` es el punto que debe quedar justo encima de la barra inferior
  // `vertical` sustituye valores cuando la pantalla es más alta que ancha.
  inicial: 'aerea',
  vistas: [
    { id: 'aerea', nombre: 'Aérea', corto: 'Aérea', pos: [-329.5, 159.1, -453.4], campo: [8, 37], encuadre: [...EDIFICIO, ...ALREDEDOR],   // misma cámara que la imagen aérea
      vertical: { campo: [8, 40] } },
    { id: 'completa', nombre: 'Maqueta completa', corto: 'Maqueta', dir: [-0.8, 0.62, -0.24], fov: 27, encuadre: 'placa',
      vertical: { dir: [-0.1, 0.85, -0.62], fov: 46 } },
    { id: 'agua', nombre: 'Desde el agua', corto: 'Agua', pos: [-257.16, 4.29, 198.83], hacia: [-25, 12, -9], ancho: 25, campo: [10, 44], apoyo: [-95, -1.4, 71],   // cámara del alzado oeste
      vertical: { pos: [-90, 3.6, 70], hacia: [-21, 19, -6], ancho: 40, campo: [30, 60], apoyo: null } },
    { id: 'cubierta', nombre: 'Sobre la cubierta', corto: 'Cubierta', pos: [-40, 46, -104], campo: [24, 60], encuadre: [[24, 'techo', -49], [33, 'techo', -3], [-14, 'techo', -30], [18, null, -84], [-30, null, -66]],   // sobre el paseo del borde: patios, jardín y pabellón
      vertical: { pos: [-52, 37, -98], hacia: [-1, 15, -44], ancho: 40, campo: [40, 66] } },
    { id: 'entrada', nombre: 'Entrada', corto: 'Entrada', pos: [-11.77, 3.92, 163.85], hacia: [-14, 8, 60], ancho: 50, campo: [24, 56],   // cámara de la imagen desde el muelle sur
      vertical: { ancho: 30 } },
    { id: 'interior', nombre: 'Interior', corto: 'Interior', dentro: true, pos: [-26.6, 3.6, -45.6], hacia: [-26.8, 8, -10], ancho: 86, campo: [50, 74],   // encuadre parecido al de la imagen interior
      vertical: { ancho: 46 } },
  ],

  // Vuelo inicial: [segundo, posición, objetivo, campo]. El último tramo termina en la vista inicial.
  vuelo: {
    duracion: 9.2,
    claves: [
      [0.0, [-59, 1.5, 47], [-37, 7.5, -8], 46],
      [2.6, [-63, 2.4, 14], [-35, 8.5, -26], 45],
      [5.0, [-88, 14, -48], [-22, 9, -34], 42],
      [7.0, [-165, 62, -165], [-6, 8, -30], 35],
    ],
  },

  // Puntos de información. `radio`: metros alrededor del punto que deben verse al acercarse.
  puntos: [
    { id: 'cubierta', ancla: [18, null, -62], tallo: 30, dir: [-0.62, 0.5, -0.6], radio: 52, titulo: 'La cubierta-parque',
      texto: 'La cubierta es un jardín que se recorre a pie y sube desde la plaza. El jurado, presidido por Martha Thorne, valora «convertir un edificio en un paisaje que genera espacio público».',
      fuente: 'EFE. Recorrido: lectura de las imágenes públicas' },
    { id: 'ola', ancla: [-48.6, null, -16], tallo: 24, dir: [-0.93, 0.13, 0.3], radio: 40, vertical: { radio: 24 }, titulo: 'La ola y el vestíbulo',
      texto: 'El borde oeste se levanta como una ola frente al agua. Debajo queda el vestíbulo acristalado, abierto al paseo del muelle.',
      fuente: 'Lectura de las imágenes públicas del proyecto' },
    { id: 'volumen', ancla: [9, 'techo', -18], tallo: 26, dir: [-0.72, 0.34, 0.52], radio: 38, titulo: 'El volumen superior',
      texto: 'Un cuerpo facetado, de líneas horizontales, asoma entre los árboles de la cubierta. Las fuentes consultadas no indican su uso.',
      fuente: 'Lectura de las imágenes públicas del proyecto' },
    { id: 'sala', ancla: [38, null, 52], tallo: 34, dir: [-0.6, 0.62, 0.42], radio: 62, titulo: 'La sala',
      texto: 'La sala principal tendrá 900 plazas. No se ve desde fuera; su posición aquí es orientativa.',
      fuente: 'elEconomista, Ajuntament de Barcelona' },
    { id: 'moll', ancla: [12, 2, 214], tallo: 34, dir: [-0.62, 0.62, -0.5], radio: 120, titulo: 'El Moll d’Espanya',
      texto: 'El nuevo edificio, en el lugar del antiguo cine Imax, tendrá unos 9.000 m² en un ámbito de unos 46.500 m². Según designboom, ocupará entre el 10 y el 15 % del suelo; el resto será espacio público.',
      fuente: 'EFE, designboom, Ajuntament de Barcelona' },
    { id: 'concurso', ancla: [-52, 2, -142], tallo: 30, dir: [-0.5, 0.5, -0.7], radio: 74, titulo: 'El concurso',
      texto: 'Snøhetta y Batlleiroig ganan el concurso internacional, con 55 candidaturas y 5 finalistas.',
      calendario: [['22 dic 2026', 'Fallo del jurado'], ['Febrero 2027', 'Firma prevista del contrato'], ['Marzo 2027', 'Inicio previsto del anteproyecto'], ['2032', 'Apertura prevista']],
      fuente: 'EFE, Infobae, Arquitectura Viva' },
  ],
};
