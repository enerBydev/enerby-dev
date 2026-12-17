/**
 * Las decisiones de la traducción, separadas de la manipulación del DOM.
 *
 * ═══ LA REGLA QUE GOBIERNA TODO ESTO ═══
 *
 *   Un idioma indexado · dos documentos escritos · N idiomas de cortesía
 *
 * El sitio se escribe UNA vez, en español de México, y es lo único que Google
 * indexa. El CV inglés parte de un texto escrito a mano y se mantiene con
 * borradores de máquina que una persona revisa, porque es el documento que de
 * verdad lee un reclutador de fuera y ahí una traducción sin revisar se nota. Y
 * cualquier otro idioma se ofrece en el navegador de quien visita, sin volver a
 * escribir una línea y sin publicar una URL más.
 *
 * ═══ POR QUÉ NO i18n ═══
 *
 * `@nuxtjs/i18n` cuesta +32,7 KB gzip **con cero cadenas traducidas** —medido— y
 * no resuelve el problema enunciado: sigue habiendo que escribir cada texto en
 * cada idioma. Paga el andamiaje y deja el trabajo. Para dos documentos que ya
 * existen, el andamiaje sobra; para veinte idiomas, no alcanza.
 *
 * ═══ LO QUE ESTO NO ES ═══
 *
 * No es una traducción publicada. No genera URL nuevas, no toca el HTML que se
 * indexa y no aparece en el sitemap. Es una comodidad para quien mira, y se dice
 * con esas palabras en la interfaz: llamarla otra cosa sería vender como propio un
 * texto que no ha escrito ni revisado nadie.
 */

/** Los idiomas que se ofrecen. El primero es el del documento, no se lista. */
export interface Idioma {
  /** BCP-47, el que entiende la API del navegador. */
  codigo: string
  /** Cómo se llama EN SU PROPIO IDIOMA: quien lo busca no lee español. */
  nombre: string
}

/**
 * El idioma en que está escrito el sitio. No es configurable a propósito: si
 * algún día se escribe en otro, este archivo se entera por el compilador.
 */
export const IDIOMA_BASE = 'es'

/**
 * La lista ofrecida, en orden de intención.
 *
 * El inglés primero y por una razón declarada por Rene: es el idioma profesional
 * de facto y el que más probablemente hable quien evalúa el CV. El resto son las
 * lenguas con soporte más asentado en el traductor local de Chrome, ordenadas por
 * cuánta gente podría llegar a este portafolio.
 *
 * Nombradas en su propio idioma —«Deutsch», no «alemán»— porque el menú lo lee
 * alguien que precisamente NO entiende la página.
 */
export const IDIOMAS: Idioma[] = [
  { codigo: 'en', nombre: 'English' },
  { codigo: 'pt', nombre: 'Português' },
  { codigo: 'fr', nombre: 'Français' },
  { codigo: 'de', nombre: 'Deutsch' },
  { codigo: 'it', nombre: 'Italiano' },
  { codigo: 'ja', nombre: '日本語' },
  { codigo: 'zh', nombre: '中文' },
  { codigo: 'ko', nombre: '한국어' },
  { codigo: 'ru', nombre: 'Русский' },
  { codigo: 'ar', nombre: 'العربية' },
  { codigo: 'hi', nombre: 'हिन्दी' },
  { codigo: 'nl', nombre: 'Nederlands' },
  { codigo: 'tr', nombre: 'Türkçe' },
  { codigo: 'pl', nombre: 'Polski' },
  { codigo: 'vi', nombre: 'Tiếng Việt' },
]

/**
 * Las páginas que YA existen en otro idioma (hoy, el CV inglés).
 *
 * ═══ POR QUÉ ESTO EXISTE, Y ES LA PIEZA IMPORTANTE ═══
 *
 * Sin esta tabla, pedir «English» en `/cv/` traduciría a máquina un documento
 * inglés que ya existe, y peor. Sería sustituir trabajo revisado por trabajo
 * automático teniendo el bueno a un enlace.
 *
 * Con ella, la regla queda: **si hay versión escrita, se va a ella; si no, se
 * traduce**. La traducción automática es el suelo, no el techo.
 */
export const ESCRITAS_A_MANO: Record<string, Record<string, string>> = {
  '/cv': { en: '/cv/en' },
  '/cv/en': { es: '/cv' },
}

/** Normaliza una ruta para buscarla en la tabla: sin barra final, sin query. */
export function rutaBase(ruta: string): string {
  const sinQuery = (ruta.split('?')[0] ?? '').split('#')[0] ?? ''
  const sinBarra = sinQuery.replace(/\/+$/, '')
  return sinBarra === '' ? '/' : sinBarra
}

/**
 * Si existe una versión en ese idioma de esta ruta, su URL.
 *
 * Acepta `en-GB`, `en-US` o `en`: la tabla se indexa por la parte primaria, que es
 * lo único que distingue «hay un documento escrito» de «no lo hay».
 */
export function versionEscrita(ruta: string, idioma: string): string | undefined {
  const primaria = (idioma.split('-')[0] ?? '').toLowerCase()
  return ESCRITAS_A_MANO[rutaBase(ruta)]?.[primaria]
}

/**
 * Qué ofrecer para un idioma pedido desde una ruta dada.
 *
 * Devolver una unión y no un booleano es deliberado: quien llama tiene que
 * decidir explícitamente entre navegar y traducir, y un `boolean` invita a
 * olvidarse de una de las dos ramas.
 */
export type Ofrecimiento =
  | { modo: 'ya-esta' }
  | { modo: 'ir'; a: string }
  | { modo: 'traducir'; idioma: string }

export function queOfrecer(ruta: string, idiomaPagina: string, pedido: string): Ofrecimiento {
  const primariaPedida = (pedido.split('-')[0] ?? '').toLowerCase()
  const primariaPagina = (idiomaPagina.split('-')[0] ?? '').toLowerCase()
  if (primariaPedida === primariaPagina) return { modo: 'ya-esta' }
  const escrita = versionEscrita(ruta, pedido)
  if (escrita) return { modo: 'ir', a: escrita }
  return { modo: 'traducir', idioma: primariaPedida }
}

/**
 * Si un trozo de texto merece pasar por el traductor.
 *
 * Un traductor local no es gratis: cada llamada tiene latencia, y mandarle
 * `«·»`, `« »` o `«2026»` gasta el presupuesto en cosas que van a volver
 * idénticas. Se exige al menos una LETRA —`\p{L}`, que incluye el japonés y el
 * árabe, no solo el alfabeto latino— y más de un carácter.
 *
 * Los separadores del kit (`·`, `—`, `/`) caen aquí, que es lo que se quiere: son
 * tipografía, no idioma.
 */
export function vaTraducido(texto: string): boolean {
  const limpio = texto.trim()
  if (limpio.length < 2) return false
  return /\p{L}/u.test(limpio)
}

/**
 * Los selectores cuyo contenido NUNCA se traduce.
 *
 * `script` y `style` son obvios. Los demás no lo son y cada uno se ganó su sitio:
 *
 *   code, pre, kbd, samp   es código; traducirlo lo rompe
 *   [translate="no"]       el atributo estándar, que además respetan Google
 *                          Translate y el traductor de Firefox — así una sola
 *                          marca sirve para los tres
 *
 * Las claves de marca (`identity://enerby`, `proxy/llm`) llevan `translate="no"`
 * en sus componentes: son identificadores, y verlos convertidos en «identidad://»
 * sería exactamente el ridículo que hace desconfiar de una traducción entera.
 */
export const NO_TRADUCIR = 'script, style, code, pre, kbd, samp, [translate="no"]'
