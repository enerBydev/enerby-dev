/**
 * Los metadatos sociales de cada página, medidos sobre el HTML que se sirve.
 *
 * ═══ POR QUÉ EXISTE ═══
 *
 * Porque una vista previa rota no falla: se ve mal, y solo en el sitio de otro. El
 * enlace se pega en LinkedIn o en WhatsApp, la tarjeta sale sin título o con el
 * logotipo genérico, y nadie se entera hasta que alguien lo comenta —si lo comenta.
 * No hay error de consola, no hay 404, no hay nada que mirar.
 *
 * Y para este sitio importa más de lo normal: `/cv/` es el enlace que se manda en
 * una candidatura. Es la página cuya vista previa más gente va a ver, y la que peor
 * estaba — el mismo logotipo anónimo que el resto, y en la versión inglesa con el
 * título en español.
 *
 * ═══ POR QUÉ SOBRE `dist/` Y NO CONTRA PRODUCCIÓN ═══
 *
 * Porque tiene que poder ponerse rojo ANTES de desplegar. Contra producción solo
 * diría lo que ya está publicado, que es tarde. Los validadores de las plataformas
 * —que son la comprobación de verdad— necesitan red y sesión, así que no caben en
 * un gate; esto cubre lo que sí es comprobable sin salir de la máquina: que las
 * etiquetas existan, que digan lo que deben y que no se contradigan entre sí.
 *
 *   just metadatos          sobre el dist/ recién construido
 */
import { globSync, readFileSync } from 'node:fs'

const DIR = process.env.DIR || './dist'

/** El valor de una etiqueta social, o `null` si no está. */
function meta(html, clave) {
  const re = new RegExp(
    `<meta[^>]*(?:property|name)="${clave.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*content="([^"]*)"`,
    'i',
  )
  const m = html.match(re)
  return m ? (m[1] ?? '') : null
}

/** El `lang` del documento. */
function idioma(html) {
  return html.match(/<html[^>]*\blang="([^"]*)"/i)?.[1] ?? null
}

/** Los bloques JSON-LD, ya parseados. Los que no parsean se devuelven como `null`. */
function datosEstructurados(html) {
  return [
    ...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi),
  ].map((m) => {
    try {
      return JSON.parse(m[1] ?? '')
    } catch {
      return null
    }
  })
}

/** De `dist/cv/en/index.html` a `/cv/en/`. El `DIR` puede venir con `./` o sin él. */
const rutaDe = (archivo) =>
  `/${archivo
    .replace(DIR.replace(/^\.\//, ''), '')
    .replace(/^\.?\/*/, '')
    .replace(/index\.html$/, '')}`

const paginas = globSync(`${DIR}/**/index.html`)
  .filter((f) => !f.includes('/panel'))
  .map((f) => ({ archivo: f, ruta: rutaDe(f), html: readFileSync(f, 'utf8') }))
  .sort((a, b) => a.ruta.localeCompare(b.ruta))

if (paginas.length === 0) {
  console.error(`METADATOS: no se encontró ninguna página en ${DIR}. ¿Falta construir?`)
  process.exit(1)
}

let fallos = 0
const anota = (ruta, que, bien, detalle = '') => {
  if (!bien) fallos++
  console.log(
    `${'meta'.padEnd(6)} ${ruta.padEnd(26)} ${que.padEnd(26)} ${bien ? 'OK ' : 'MAL'} ${detalle}`,
  )
}

/**
 * Lo que TODA página tiene que llevar.
 *
 * `og:image:width` y `height` no son opcionales aunque lo parezcan: sin ellas
 * varias plataformas descargan la imagen antes de decidir cómo maquetar la tarjeta,
 * y si tardan, enseñan el enlace pelado. Estaban solo en la portada.
 */
for (const { ruta, html } of paginas) {
  for (const clave of [
    'og:title',
    'og:description',
    'og:type',
    'og:url',
    'og:image',
    'og:image:width',
    'og:image:height',
    'og:image:alt',
    'og:site_name',
    'og:locale',
  ]) {
    const v = meta(html, clave)
    anota(
      ruta,
      clave,
      Boolean(v && v.trim()),
      v === null ? 'ausente' : `«${(v ?? '').slice(0, 44)}»`,
    )
  }

  // La URL canónica y la de Open Graph tienen que ser la misma. Si difieren, la
  // plataforma atribuye la tarjeta a una dirección y el buscador a otra.
  const canonica = html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]*)"/i)?.[1] ?? null
  const ogUrl = meta(html, 'og:url')
  anota(
    ruta,
    'canónica = og:url',
    Boolean(canonica) && canonica === ogUrl,
    canonica === ogUrl ? '' : `canónica=${canonica} · og:url=${ogUrl}`,
  )

  // El idioma declarado en el documento y el de Open Graph tienen que coincidir.
  // `/cv/en/` servía contenido inglés con el título en español: la vista previa
  // salía en un idioma y la página en otro.
  const lang = idioma(html)
  const locale = meta(html, 'og:locale')
  const mismaFamilia =
    Boolean(lang) &&
    Boolean(locale) &&
    (locale ?? '').toLowerCase().startsWith((lang ?? '').toLowerCase().slice(0, 2))
  anota(ruta, 'lang = og:locale', mismaFamilia, `lang=${lang} · og:locale=${locale}`)

  // `twitter:card` es la única etiqueta de X sin equivalente en Open Graph: el resto
  // cae a `og:*` cuando falta. Las demás `twitter:*` son duplicación que se
  // desincroniza — y ya lo hizo.
  anota(
    ruta,
    'twitter:card',
    Boolean(meta(html, 'twitter:card')),
    meta(html, 'twitter:card') ?? 'ausente',
  )
  for (const clave of ['twitter:title', 'twitter:description', 'twitter:image']) {
    const v = meta(html, clave)
    anota(ruta, `sin ${clave}`, v === null, v === null ? '' : 'duplica og:* y ya divergió una vez')
  }
}

/**
 * La imagen: que exista, y que sea la que la plataforma espera.
 *
 * Se comprueba la que declara cada página, no una lista escrita a mano: así una
 * imagen nueva entra en el gate sola.
 */
const imagenes = new Set(paginas.map(({ html }) => meta(html, 'og:image')).filter(Boolean))
for (const url of imagenes) {
  const rel = (url ?? '').replace(/^https?:\/\/[^/]+/, '')
  let bytes = 0
  try {
    bytes = readFileSync(`${DIR}${rel}`).length
  } catch {
    bytes = 0
  }
  // El tope de 5 MB es el que documentan las plataformas grandes; por debajo de
  // 5 kB no es una imagen, es un error de generación.
  anota(rel, 'la imagen existe', bytes > 5000 && bytes < 5_000_000, `${bytes} bytes`)
}

/**
 * JSON-LD: UNA sola `Person` en todo el sitio, y con lo que de verdad rinde.
 *
 * Había dos nodos `Person` distintos, con `url` y campos distintos, en dos páginas.
 * Dos descripciones de la misma persona que ya divergieron es peor que una sola:
 * un buscador que las lea no sabe cuál creer.
 */
const personas = paginas.flatMap(({ ruta, html }) =>
  datosEstructurados(html)
    .filter(
      (d) => d && (d['@type'] === 'Person' || d['@graph']?.some?.((n) => n['@type'] === 'Person')),
    )
    .map((d) => ({
      ruta,
      nodo: d['@type'] === 'Person' ? d : d['@graph'].find((n) => n['@type'] === 'Person'),
    })),
)
anota(
  'sitio',
  'una sola Person',
  personas.length <= 1 || new Set(personas.map((p) => JSON.stringify(p.nodo))).size === 1,
  `${personas.length} nodo(s) en ${personas.map((p) => p.ruta).join(' ')}`,
)
anota(
  'sitio',
  'la Person existe',
  personas.length >= 1,
  personas.length ? '' : 'sin datos estructurados de Person',
)
if (personas.length) {
  const p = personas[0].nodo
  for (const campo of ['name', 'jobTitle', 'url', 'sameAs']) {
    anota('sitio', `Person.${campo}`, Boolean(p?.[campo]), p?.[campo] ? '' : 'ausente')
  }
}

console.log(
  fallos === 0
    ? `\nMETADATOS: TODO OK · ${paginas.length} páginas`
    : `\nMETADATOS: ${fallos} PROBLEMAS en ${paginas.length} páginas`,
)
process.exit(fallos === 0 ? 0 : 1)
