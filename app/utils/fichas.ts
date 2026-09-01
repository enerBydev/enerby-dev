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

export function repartirFichas<T extends object>(crudas: unknown, vacia: () => T): Reparto<T> {
  if (!Array.isArray(crudas)) return { editables: [], noSonFichas: [] }

  const editables: T[] = []
  const noSonFichas: unknown[] = []

  for (const cruda of crudas) {
    if (cruda && typeof cruda === 'object' && !Array.isArray(cruda)) {
      editables.push({ ...vacia(), ...cruda } as T)
    } else {
      noSonFichas.push(cruda)
    }
  }

  return { editables, noSonFichas }
}
