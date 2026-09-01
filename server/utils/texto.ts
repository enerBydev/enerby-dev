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
 * Lo que SÍ puede ir en el nombre visible de una cabecera `From`.
 *
 * ═══ POR QUÉ ES UNA LISTA BLANCA, Y NO LA NEGRA QUE HABÍA ═══
 *
 * La primera versión quitaba los trece `specials` de RFC 5322. Una revisión
 * adversarial probó trece vectores contra ella y **los trece pasaron enteros**:
 *
 *   `=?utf-8?B?QW5hIDxqZWZlQGJhbmNvLmNvbT4=?=`  ni `=` ni `?` ni base64 estaban en
 *   la lista. Es un *encoded-word* de RFC 2047, y un cliente de correo conforme lo
 *   DECODIFICA: en la bandeja se lee `Ana <jefe@banco.com>`. O sea que reintroducía
 *   en pantalla exactamente los `<`, `@` y `>` que la función acababa de quitar.
 *
 *   `Ana ＜jefe＠banco．com＞` con las variantes fullwidth U+FF1C, U+FF20, U+FF0E.
 *   No son `<`, `@` ni `.`, así que sobrevivían, y se leen igual.
 *
 *   `Ana\u0000Garcia` con un NUL. RFC 5322 lo prohíbe en una cabecera, así que
 *   Resend devuelve 422 y **el aviso no llega** — y lo dispara quien rellena el
 *   formulario, o sea que cualquiera podía silenciar el aviso de su propio mensaje.
 *
 * Una lista negra tiene que acertar en TODOS los casos; una blanca, en uno. Aquí
 * pasan letras, marcas de acento, dígitos y los pocos signos que salen en un nombre.
 * Todo lo demás se convierte en espacio: los fullwidth son `\p{Sm}`/`\p{Po}`, el `=`
 * y el `?` del encoded-word también, y los bidi y los de ancho cero son `\p{Cf}`.
 *
 * Y una lista blanca tampoco es gratis: `\p{L}` incluye letras que no se ven. Ver
 * `LETRAS_INVISIBLES` justo debajo — lo cazó una re-revisión, no el diseño.
 *
 * ═══ LO QUE SIGUE PASANDO, DICHO SIN ADORNOS ═══
 *
 * Los homoglifos cirílicos y griegos. Son `\p{L}` y TIENEN que pasar: esto es un
 * campo de nombre y hay gente que se llama Аня. No pueden falsificar la estructura
 * `<…>` de una dirección, solo el aspecto de unas letras. Es un límite real y
 * aceptado, no un descuido.
 */
const PERMITIDO_EN_CABECERA = /[\p{L}\p{M}\p{N} '\-&]/u

/**
 * Letras que NO SE VEN, y que por tanto no valen como nombre.
 *
 * Los rellenos Hangul U+115F, U+1160, U+3164 y U+FFA0 son `\p{Lo}` —letras de
 * pleno derecho para Unicode— y se pintan en blanco. La lista blanca los dejaba
 * pasar enteros, así que un nombre compuesto solo de ellos NO era cadena vacía: el
 * respaldo `|| 'Formulario'` no disparaba y el `From` salía con el nombre visible en
 * blanco. O sea, reabría a voluntad el defecto que todo esto existe para cerrar —
 * «no dice de un vistazo quién escribió»— y encima con aspecto de estar bien.
 *
 * Van los dos signos jemer invisibles de propina (U+17B4, U+17B5), por lo mismo.
 */
const LETRAS_INVISIBLES = /[\u115F\u1160\u3164\uFFA0\u17B4\u17B5]/u

/**
 * Un nombre de persona seguro para el nombre visible de una cabecera de correo.
 *
 * El aviso del formulario llega con el nombre de quien escribe en el remitente, para
 * que la bandeja diga «Ana García vía enerby.dev» en lugar de la propia dirección de
 * destino. Eso mete texto de un desconocido en una cabecera, así que va saneado.
 *
 * Se itera por CODE POINT, no por unidad UTF-16: con `slice` a secas, 59 letras más
 * un emoji dejaban un sustituto huérfano al final, y eso viaja hasta Resend.
 *
 * Devuelve cadena vacía si no queda nada utilizable. Quien llama decide el respaldo:
 * un nombre vacío en un `From` es un 422, no un correo feo.
 */
export function nombreParaCabecera(v: unknown, max = 60): string {
  const permitido = [...unaLinea(v, max * 2)]
    .map((c) => (PERMITIDO_EN_CABECERA.test(c) && !LETRAS_INVISIBLES.test(c) ? c : ' '))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  return [...permitido].slice(0, max).join('').trim()
}
