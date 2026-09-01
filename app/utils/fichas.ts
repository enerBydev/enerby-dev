/**
 * Separar lo que el panel puede editar de lo que ni siquiera es una ficha.
 *
 * ═══ POR QUÉ VIVE AQUÍ Y NO DENTRO DE `panel.vue` ═══
 *
 * Por la misma razón que `texto.ts` y `turnstile.ts`: dentro del componente no se
 * puede probar sin levantar un navegador, y lo que no se prueba se afirma. Esta
 * función existe justamente porque una afirmación anterior era falsa — el endpoint
 * pasó a servir las fichas crudas «para que se vean y se puedan arreglar», y lo que
 * ocurría de verdad era que una entrada `null` tumbaba el panel entero y una ficha
 * sin `aporte` dejaba el botón «+ añadir» muerto.
 *
 * ═══ LAS TRES REGLAS, Y POR QUÉ CADA UNA ═══
 *
 * 1. Lo que es un objeto se COMPLETA, no se sustituye. El spread parte de la ficha
 *    vacía y encima pone lo que venga: así los campos que falten existen —y el
 *    formulario funciona— sin perder ninguna clave, ni siquiera las que este panel
 *    no conozca.
 * 2. Lo que NO es un objeto se aparta, no se tira. Tirarlo sería repetir el defecto
 *    que todo esto viene a cerrar: publicar borraba en silencio lo que no entendía.
 * 3. Un array TAMPOCO es una ficha, aunque `typeof` diga `'object'`. Es el error
 *    clásico de este chequeo y aquí acabaría produciendo una ficha con claves `0`,
 *    `1`, `2`.
 */

/** Lo que el panel muestra: fichas completas, y lo que no ha sabido leer. */
export interface Reparto<T> {
  editables: T[]
  noSonFichas: unknown[]
}

/**
 * ¿Puede el formulario representar esta ficha?
 *
 * Completar lo que FALTA no basta. Un campo de lista que existe pero no es una
 * lista sobrevive al spread, y entonces el formulario se rompe de tres maneras
 * distintas —todas medidas en el navegador:
 *
 *   aporte: 7        «+ añadir» lanza y no hace nada; tampoco quitar ni editar
 *   aporte: {}       igual
 *   aporte: 'texto'  PEOR: una cadena SÍ es iterable, así que un clic la
 *                    despedaza en caracteres sin avisar
 *
 * Y la única acción que quedaba para desatascarse era el «×» de la cabecera, que
 * borra la ficha entera: exactamente la pérdida silenciosa que todo esto viene a
 * cerrar. Así que estas fichas se apartan, igual que un `null`: se conservan, se
 * enseñan, y bloquean la publicación hasta que se arreglen en el archivo.
 */
function esRepresentable(cruda: object, vacia: object): boolean {
  for (const [clave, valorVacio] of Object.entries(vacia)) {
    if (!Array.isArray(valorVacio)) continue
    const valor = (cruda as Record<string, unknown>)[clave]
    if (valor !== undefined && valor !== null && !Array.isArray(valor)) return false
  }
  return true
}

export function repartirFichas<T extends object>(crudas: unknown, vacia: () => T): Reparto<T> {
  // Un archivo que no es una lista no se puede repartir. Devolver dos listas
  // vacías sería DECIR QUE NO HABÍA NADA, que es la mentira más cara aquí: el
  // panel se vería normal y el siguiente «Publicar» escribiría un array vacío
  // encima del archivo. Se aparta entero, para que el aviso salga y la
  // publicación quede bloqueada.
  if (!Array.isArray(crudas)) {
    return { editables: [], noSonFichas: crudas === undefined ? [] : [crudas] }
  }

  const editables: T[] = []
  const noSonFichas: unknown[] = []

  for (const cruda of crudas) {
    const esObjeto = !!cruda && typeof cruda === 'object' && !Array.isArray(cruda)
    if (esObjeto && esRepresentable(cruda, vacia())) {
      // El spread deja pasar un `null` explícito, que no es «falta el dato» para
      // JavaScript pero sí lo es para un formulario: `aporte: null` rompería
      // «+ añadir» igual que `aporte: 7`. Se repone con la lista vacía.
      const base = vacia()
      const ficha = { ...base, ...cruda } as Record<string, unknown>
      for (const [clave, valorVacio] of Object.entries(base)) {
        if (Array.isArray(valorVacio) && ficha[clave] == null) ficha[clave] = valorVacio
      }
      editables.push(ficha as T)
    } else {
      noSonFichas.push(cruda)
    }
  }

  return { editables, noSonFichas }
}
