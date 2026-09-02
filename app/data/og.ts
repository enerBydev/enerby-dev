/**
 * Los metadatos sociales, en un solo sitio.
 *
 * ═══ POR QUÉ EXISTE ═══
 *
 * Porque estaban repetidos en ocho páginas y ya habían divergido. Medido sobre el
 * `dist/` antes de escribir esto: **68 problemas en 11 páginas**. Las once sin
 * `og:site_name`, sin `og:locale` y sin `og:image:alt`; diez sin las dimensiones de
 * la imagen; `/cv/en/` sirviendo contenido inglés con el título en español; y dos
 * nodos `Person` distintos —con `url` y campos distintos— en dos páginas.
 *
 * Nada de eso falla. Una vista previa rota se ve mal en el sitio de otro, sin error
 * de consola ni 404. El enlace se pega en LinkedIn o en WhatsApp, la tarjeta sale
 * con el logotipo genérico, y nadie se entera.
 *
 * ═══ POR QUÉ NO HAY `twitter:title` NI `twitter:description` NI `twitter:image` ═══
 *
 * Porque X cae a `og:*` cuando faltan. La única etiqueta suya sin equivalente es
 * `twitter:card`. Repetir las otras tres no añade nada y crea dos copias del mismo
 * texto que se desincronizan — y ya lo habían hecho: la portada tenía las tres y el
 * resto de páginas ninguna. La asimetría se arregla quitando etiquetas, no añadiendo.
 */
import { perfil } from './perfil'
import { urlCanonica } from './rutas'

/** El nombre del sitio en las tarjetas. No es el titular: es de quién es la página. */
const SITIO = 'enerby.dev'

/**
 * La imagen por defecto y su descripción.
 *
 * `alt` no es opcional: las plataformas lo leen para el texto alternativo de la
 * tarjeta, y quien navega con lector de pantalla oye eso y nada más.
 */
const IMAGEN_POR_DEFECTO = {
  url: `${perfil.sitio}/og.png`,
  ancho: 1200,
  alto: 630,
  alt: `${perfil.nombreCompleto} — ${perfil.titular}`,
}

export interface EntradaSocial {
  /** El título de la tarjeta. Puede diferir del `<title>` de la pestaña. */
  titulo: string
  descripcion: string
  /** La ruta interna, sin dominio: de aquí sale la canónica y `og:url`. */
  ruta: string
  /** `website` para las páginas, `profile` para el CV y el contacto, `article` para una ficha. */
  tipo?: 'website' | 'profile' | 'article'
  /** Idioma de ESTA página. El CV inglés no puede declararse en español. */
  idioma?: 'es_MX' | 'en_US'
  /** El otro idioma de este mismo documento, si lo hay. */
  idiomaAlterno?: 'es_MX' | 'en_US'
  imagen?: { url: string; ancho: number; alto: number; alt: string }
}

/**
 * Lo que se le pasa a `useSeoMeta`, completo y coherente.
 *
 * Devuelve un objeto plano en vez de llamar a `useSeoMeta` por dentro para que se
 * pueda probar sin montar Nuxt — la misma razón por la que `texto.ts` y `volver.ts`
 * viven fuera de sus componentes.
 */
export function metaSocial(e: EntradaSocial) {
  const img = e.imagen ?? IMAGEN_POR_DEFECTO
  const url = urlCanonica(e.ruta)
  return {
    title: e.titulo,
    description: e.descripcion,
    ogTitle: e.titulo,
    ogDescription: e.descripcion,
    ogType: e.tipo ?? 'website',
    ogUrl: url,
    ogSiteName: SITIO,
    ogLocale: e.idioma ?? 'es_MX',
    ...(e.idiomaAlterno ? { ogLocaleAlternate: e.idiomaAlterno } : {}),
    ogImage: img.url,
    // Números, no texto: `useSeoMeta` los tipa así y los serializa él.
    ogImageWidth: img.ancho,
    ogImageHeight: img.alto,
    ogImageAlt: img.alt,
    // El tipo es una unión cerrada en `useSeoMeta`, así que se declara así y no
    // como `string`: si mañana se sirve una imagen en otro formato, el compilador
    // obliga a añadirlo aquí en vez de dejar pasar un tipo MIME inventado.
    ogImageType: (img.url.endsWith('.png') ? 'image/png' : 'image/jpeg') as
      | 'image/png'
      | 'image/jpeg',
    // La única de X sin equivalente en Open Graph. El resto cae a `og:*`.
    twitterCard: 'summary_large_image' as const,
  }
}

/**
 * La ficha de la persona, en datos estructurados. UNA para todo el sitio.
 *
 * Había dos nodos `Person` distintos en dos páginas, con `url` y campos distintos.
 * Dos descripciones de la misma persona que ya divergieron son peores que una sola:
 * un buscador que las lea no sabe cuál creer, y el `sameAs` —que es lo que de verdad
 * rinde, porque enlaza el nombre con los perfiles— quedaba a medias.
 *
 * Sale de `perfil`, así que no puede desincronizarse de lo que el sitio enseña.
 */
export interface ExtrasPersona {
  /** Qué se busca, si se está buscando. */
  busca?: string
  /** Tecnologías. Salen del stack del sitio, no de una lista aparte. */
  sabeDe?: string[]
  descripcion?: string
}

export function personaJsonLd(extras: ExtrasPersona = {}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: perfil.nombreCompleto,
    alternateName: perfil.alias,
    jobTitle: perfil.titular,
    // La URL de la PERSONA es la raíz del sitio, siempre. Un nodo con
    // `url: /contratame` decía que la persona «vive» en esa página, que no es
    // cierto — y era la mitad de la divergencia entre los dos nodos que había.
    url: perfil.sitio,
    email: `mailto:${perfil.email}`,
    // El teléfono NO va aquí a propósito: ver el comentario de `HojaCV.vue`. Un
    // dato estructurado es más fácil de raspar que el texto de una página.
    sameAs: perfil.enlaces.map((l) => l.href),
    knowsLanguage: ['es-MX', 'en'],
    ...(extras.descripcion ? { description: extras.descripcion } : {}),
    ...(extras.sabeDe?.length ? { knowsAbout: extras.sabeDe } : {}),
    ...(extras.busca ? { seeks: { '@type': 'Demand', name: extras.busca } } : {}),
  }
}
