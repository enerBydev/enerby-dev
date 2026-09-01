/**
 * Las decisiones puras del botón «volver», fuera del composable.
 *
 * ═══ POR QUÉ VIVEN AQUÍ ═══
 *
 * `useVolver` necesita `useRouter`, `ref` y `onMounted`, así que no se puede
 * importar desde una prueba sin levantar Nuxt entero. Y lo que hay que probar no es
 * el ciclo de vida: son dos decisiones de texto y una de destino.
 *
 * La razón concreta de sacarlas: `esLaMisma` es **defensa en profundidad** y el gate
 * del navegador no la distingue. Con el `replace` del conmutador de idioma puesto,
 * el historial ya no guarda la ruta hermana, así que quitar `esLaMisma` deja el
 * recorrido verde. Eso NO significa que sobre —significa que su gate no puede ser
 * el navegador, porque el camino que la necesita es el que el `replace` ya cierra.
 * Sin esto sería código sin nada que lo respalde, que es justo lo que este repo no
 * acepta.
 */

/** Sin query, sin fragmento, sin barras repetidas ni finales. */
export function normalizar(ruta: string): string {
  const sinCola = ruta.split(/[?#]/)[0] ?? ''
  return `/${sinCola.replace(/^\/+|\/+$/g, '')}`
}

/**
 * La ruta a la que volver, o `null` si no hay ninguna que sirva.
 *
 * `null` significa «usa la reserva»: llegada directa desde un buscador, un enlace
 * pegado o una pestaña nueva. Y también el caso que motiva todo esto: que la ruta
 * previa sea **otra cara del mismo documento**, donde volver no lleva a ningún
 * sitio nuevo y el botón acaba haciendo ping-pong.
 */
export function rutaDeVuelta(
  previa: unknown,
  esLaMisma: (ruta: string) => boolean = () => false,
): string | null {
  if (typeof previa !== 'string' || !previa.startsWith('/')) return null
  return esLaMisma(normalizar(previa)) ? null : previa
}

/**
 * Cómo se llama un destino, con su preposición ya contraída, o `null`.
 *
 * Las claves de `nombres` que empiezan por `/` son rutas literales y GANAN sobre el
 * texto del menú, que está en un solo idioma. Sin esa precedencia, el CV en inglés
 * decía «back a Portafolio»: dos de las tres ramas traducidas y la tercera —la única
 * alcanzable desde el CV— en español.
 */
export function nombreDeRuta(
  ruta: string,
  nombres: Record<string, string>,
  enMenu: (ruta: string) => string | undefined,
): string | null {
  const limpia = normalizar(ruta)
  if (nombres[limpia]) return nombres[limpia] as string
  const delMenu = enMenu(limpia)
  if (delMenu) return `a ${delMenu}`
  if (limpia.startsWith('/proyectos/')) return nombres.proyecto ?? null
  if (limpia === '/cv' || limpia.startsWith('/cv/')) return nombres.cv ?? null
  return null
}
