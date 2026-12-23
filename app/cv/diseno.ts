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
 * ═══ PALETA MONOCROMÁTICA ═══
 *
 * Cuatro valores, de más a menos contraste sobre blanco (WCAG 2.x, medido):
 *
 *   acento     #000000  21.00:1  nombre, títulos de sección y de entrada,
 *                                  viñetas, regla de cabecera
 *   cuerpo     #14181A  17.87:1  texto corrido y la línea del rol
 *   secundario #3D4A4D   9.19:1  organización, lugar, periodo, stack,
 *                                  categorías, datos de contacto y metadatos
 *   filete     #8A9497   3.10:1  reglas finas bajo cada título de sección
 *
 * El texto supera AAA (7:1) en los tres niveles; el filete es decoración
 * estructural, no texto. Nadie necesita color para jerarquizar: el peso lo
 * llevan el tamaño, el tracking y el filete.
 *
 * La azul #0F7FB5 del original y el gris #3D4A4D se conservan en el historial
 * (commit 6da408c y CV-23-REDISENO.md): se midieron en el PDF antiguo y se
 * sustituyeron por esta paleta monocromática por petición del autor.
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
    acento: '000000',
    cuerpo: '14181A',
    secundario: '3D4A4D',
    filete: '8A9497',
  },
  tipo: {
    /** El nombre de la cabecera: negro, tracking ligeramente cerrado. */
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
    /** Grosor de la regla fina bajo el título de sección (pt). */
    filete: '0.5pt',
    /** Grosor de la regla bajo la cabecera (pt). */
    reglaCabecera: '0.8pt',
  },
} as const
