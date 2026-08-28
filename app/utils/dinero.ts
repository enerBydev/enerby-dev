/**
 * Leer una cantidad como la escribe una persona.
 *
 * ═══ EL FACTOR 100 QUE ESTO EVITA ═══
 *
 * Un cliente mexicano o español teclea «1.234,56». Quitar todo lo que no sea dígito
 * deja 123456, y eso es cien veces el presupuesto real, enviado sin que nada avise.
 *
 * ═══ POR QUÉ LA REGLA ES LA DISTANCIA Y NO EL CARÁCTER ═══
 *
 * Porque el carácter no distingue: «1.234» es mil doscientos treinta y cuatro en
 * España y uno coma dos tres cuatro en Estados Unidos. La distancia sí:
 *
 *   · un separador seguido de TRES dígitos es de millares
 *   · un separador seguido de UNO O DOS dígitos AL FINAL es decimal
 *
 * Esa regla acierta en los dos formatos, que es lo que hace falta en un sitio que
 * lee gente de los dos sitios.
 *
 * ═══ POR QUÉ ES UNA FUNCIÓN PURA SOBRE EL TEXTO COMPLETO ═══
 *
 * Porque la primera versión llevaba un índice mutable —«dónde se tecleó el último
 * separador»— y ese estado se pudría de tres maneras distintas, todas medidas por
 * una revisión adversarial:
 *
 *   · al borrar el separador, el índice se quedaba apuntando: «1.5» → borrar todo →
 *     teclear «250» → salía **2**. Dividir entre 125 es tan malo como multiplicar.
 *   · un `blur` que no truncaba dejaba el índice vivo para la siguiente vez.
 *   · al PEGAR, `e.data` es la cadena entera y nunca el separador suelto, así que la
 *     detección no disparaba y «1.234,56» pegado seguía dando 123.456 — y un
 *     presupuesto se pega desde un correo o una hoja de cálculo constantemente.
 *
 * Sin estado no hay estado rancio. Se aplica sobre el texto entero cada vez.
 */

/** Doce dígitos de tope: por encima de eso no es un presupuesto, es un dedo. */
const MAX_DIGITOS = 12

export function digitosDePresupuesto(texto: string): string {
  if (typeof texto !== 'string') return ''
  // El último separador con uno o dos dígitos detrás, y nada más, son decimales.
  const sinDecimales = texto.replace(/[.,]\d{1,2}$/, '')
  return sinDecimales.replace(/\D/g, '').slice(0, MAX_DIGITOS)
}
