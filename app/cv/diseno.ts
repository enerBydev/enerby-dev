/**
 * El sistema de diseño del CV: la ÚNICA fuente de los valores visuales.
 *
 * ═══ POR QUÉ UN MÓDULO Y NO NÚMEROS SUELTOS ═══
 *
 * Antes los tamaños, colores y espacios vivían repartidos entre
 * `plantilla.ts` y `tex.ts`: cambiar el gris obligaba a tocar el preámbulo,
 * y añadir un rol tipográfico significaba inventar un número nuevo. Aquí
 * cada valor tiene un ROL (nombre, sección, cuerpo, meta…) y los dos módulos
 * lo consumen. El golden del .tex es el que comprueba que el documento cambia
 * con el sistema y no por un literal suelto.
 *
 * ═══ LOS COLORES VIENEN DEL CV ORIGINAL ═══
 *
 * Medidos sobre el PDF que imprimía el sitio con Chromium (operadores rg/RG
 * del content stream) y su CSS (`HojaCV.vue`), no elegidos a ojo:
 *
 *   azul   #0F7FB5  el azul del original: títulos de sección, nombre, entradas
 *   tinta  #0B0E10  titulares y el rol de la cabecera
 *   cuerpo #14181A  el texto corrido
 *   gris   #3D4A4D  etiquetas y datos secundarios
 *   tenue  #5A686B  metadatos de menor peso
 *   filete #96BFDB  rgba(46,127,184,0.5) del original sobre blanco: las reglas
 *
 * El contraste se sube respecto al PDF anterior (`#5A686B` → `#3D4A4D` en lo
 * secundario) porque el autor pidió nitidez y alto contraste.
 *
 * ═══ LAS MEDIDAS TAMBIÉN ═══
 *
 * El original era Jost 10.2pt con `line-height: 1.5` (15.3pt), nombre 20pt,
 * sección mono 8pt con tracking 0.14em y etiquetas mono 7.6pt con 0.12em.
 * Se reproducen aquí; lo que cambia es el motor (LaTeX) y lo que se gana
 * (extracción ATS verificada, metadatos, reproducibilidad).
 */

export const DISENO = {
  color: {
    // Hex SIN «#»: es lo que espera xcolor en {HTML}{...}.
    azul: '0F7FB5',
    tinta: '0B0E10',
    cuerpo: '14181A',
    gris: '3D4A4D',
    filete: '96BFDB',
  },
  tipo: {
    /** El nombre de la cabecera: azul del original, tracking ligeramente cerrado. */
    nombre: { tamano: '20pt', interlineado: '23pt', tracking: -2 },
    /** La línea del rol bajo el nombre. */
    titular: { tamano: '10.5pt', interlineado: '13pt' },
    /** Título de sección: mono versalitas con tracking. */
    seccion: { tamano: '8pt', interlineado: '10pt', tracking: 14 },
    /** Etiqueta de categoría dentro de una sección (DESARROLLO DE SOFTWARE…). */
    categoria: { tamano: '7.6pt', interlineado: '9.6pt', tracking: 12 },
    /** Título de una entrada: proyecto, puesto, estudio. */
    entrada: { tamano: '10.4pt', interlineado: '12.8pt' },
    /** Segunda línea de la entrada: organización, centro, emisor. */
    sub: { tamano: '9.4pt', interlineado: '12.2pt' },
    /** Datos técnicos: stack, periodo, lugar, contacto. */
    meta: { tamano: '7.6pt', interlineado: '9.4pt' },
    /** El cuerpo del documento: el 10.2/15.3 del original. */
    cuerpo: { tamano: '10.2pt', interlineado: '15.3pt' },
  },
  espacio: {
    margenes: { arriba: '13mm', abajo: '13mm', izquierda: '14mm', derecha: '14mm' },
    parrafo: '4pt',
    seccionAntes: '10pt plus 3pt minus 2pt',
    seccionDespues: '4pt',
    listaArriba: '2pt',
    listaEntre: '1pt',
    /** Tras cada entrada de experiencia/proyecto. */
    entrada: '2pt',
  },
} as const
