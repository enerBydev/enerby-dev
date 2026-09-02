/**
 * Qué tarjetas del portafolio llevan captura.
 *
 * ═══ POR QUÉ HACE FALTA UN ÍNDICE Y NO BASTA CON `demo` ═══
 *
 * Porque tener demo y tener captura NO son lo mismo, y confundirlos deja un hueco
 * visible. Si la tarjeta decidiera por `p.demo`, pediría `/miniaturas/<slug>.webp`
 * para todo proyecto con demo — incluidos aquellos cuyo demo estaba caído el día
 * que corrió el generador, que son exactamente los que no tienen fichero. El
 * resultado sería un 404 y una caja rota en el portafolio.
 *
 * El índice lo escribe `verificacion/miniaturas.mjs` mirando lo que consiguió
 * escribir de verdad, no lo que se propuso capturar. Por eso se versiona junto a
 * las imágenes: son un mismo artefacto en dos ficheros.
 *
 * ═══ LO QUE ESTE ARCHIVO NO PUEDE GARANTIZAR ═══
 *
 * Que el `.webp` exista de verdad. TypeScript ve una lista de cadenas; no ve
 * `public/`. Un índice que nombre un fichero borrado a mano compila igual de bien.
 * Eso lo mide `pruebas/miniaturas.test.ts` contra el sistema de ficheros, y lo
 * vuelve a medir el recorrido contra el sitio ya construido.
 */
import indice from '../../content/miniaturas.json'

const conCaptura = new Set(indice as string[])

export const rutaDeMiniatura = (slug: string): string => `/miniaturas/${slug}.webp`

export const tieneMiniatura = (slug: string): boolean => conCaptura.has(slug)

/** Solo para las pruebas y el gate: la lista tal cual la escribió el generador. */
export const miniaturas: string[] = indice as string[]
