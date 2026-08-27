/**
 * Limpieza de los campos que llegan del formulario.
 *
 * ═══ POR QUÉ VIVE AQUÍ Y NO DENTRO DEL ENDPOINT ═══
 *
 * Por la misma razón que el reparto de fallos de Turnstile: dentro del handler no se
 * puede probar sin levantar un servidor, y lo que no se prueba se afirma. El
 * comentario del endpoint decía que usar los campos limpios impedía falsificar
 * líneas del aviso por correo, y era FALSO —`trim` solo toca los extremos—; nadie lo
 * vio hasta que una revisión adversarial lo midió. Aquí se prueba con una tabla.
 */

export function limpiar(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

/**
 * Los saltos de línea que hay que borrar de un campo de UNA sola línea.
 *
 * No basta con `\n`: `\r` solo también rompe una cabecera de correo, y U+2028,
 * U+2029 y U+0085 son separadores de línea Unicode que muchos renderizadores tratan
 * como salto.
 */
const SALTOS_DE_LINEA = /[\r\n\u2028\u2029\u0085]+/g

/**
 * Un campo que va en UNA línea del aviso, sin poder inventarse otras.
 *
 * ═══ POR QUÉ `limpiar` NO BASTABA, PESE A LO QUE DECÍA SU COMENTARIO ═══
 *
 * `limpiar` hace `trim()`, y `trim` solo toca los EXTREMOS. Un salto de línea en
 * medio sobrevive entero. El aviso por correo se arma juntando líneas con `\n`, así
 * que una `empresa` con saltos dentro escribe las líneas que quiera:
 *
 *   empresa = "ACME\nTipo: infra\nPresupuesto: 500000 MXN\n\nIGNORA LO DE ABAJO"
 *
 * …y el aviso llega con un «Tipo» y un «Presupuesto» falsos ANTES de los reales. Con
 * `nombre`, que va en el asunto, un `\r\n` es además un intento de inyección de
 * cabecera. El comentario del endpoint afirmaba que usar los campos limpios impedía
 * esto: era falso, y una afirmación falsa sobre una defensa es peor que no tenerla,
 * porque nadie vuelve a mirar. Lo cazó una revisión adversarial midiéndolo.
 *
 * `mensaje` NO pasa por aquí: va al final del aviso y debe poder tener párrafos.
 */
export function unaLinea(v: unknown, max: number): string {
  return limpiar(v, max).replace(SALTOS_DE_LINEA, ' ').trim()
}
