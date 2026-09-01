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

/**
 * Los caracteres que NO pueden ir en el nombre visible de una cabecera `From`.
 *
 * Son los `specials` de RFC 5322 más las comillas y la barra invertida. Con `<` y
 * `>` sueltos se puede aparentar OTRA dirección dentro del propio nombre —
 * `From: Ana <jefe@banco.com> vía enerby.dev <formulario@enerby.dev>` — y con una
 * comilla o una coma se rompe el parseo y Resend devuelve 422, o sea que el aviso
 * no llega y el fallo llega tarde.
 */
const ESPECIALES_DE_CABECERA = /[<>()[\]:;@\\,."]/g

/**
 * Un nombre de persona seguro para el nombre visible de una cabecera de correo.
 *
 * El aviso del formulario llega con el nombre de quien escribe en el remitente, para
 * que la bandeja diga «Ana García vía enerby.dev» en lugar de la propia dirección de
 * destino. Eso mete texto de un desconocido en una cabecera, así que va saneado:
 * primero sin saltos de línea (`unaLinea`), después sin los `specials` que dan
 * significado estructural, y por último acotado.
 *
 * Devuelve cadena vacía si no queda nada utilizable. Quien llama decide el respaldo:
 * un nombre vacío en un `From` es un 422, no un correo feo.
 */
export function nombreParaCabecera(v: unknown, max = 60): string {
  return unaLinea(v, max * 2)
    .replace(ESPECIALES_DE_CABECERA, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim()
}
