/**
 * El sitemap se GENERA de los mismos datos que la página.
 *
 * Un sitemap.xml estático en public/ es una segunda lista de rutas: el día que se
 * añade un proyecto, la web lo muestra y el sitemap no, sin que nada avise. Esta
 * ruta lee `proyectos` —la única fuente— y se prerrenderiza en el build, así que
 * el resultado que se sirve es un archivo estático igual que el otro, pero no
 * puede desincronizarse.
 */
import { proyectos } from '../../app/data/proyectos'
import { urlCanonica } from '../../app/data/rutas'

export default defineEventHandler((evento) => {
  const rutas = ['/', ...proyectos.map((p) => `/proyectos/${p.slug}`)]

  const urls = rutas
    .map(
      (r) =>
        `  <url><loc>${urlCanonica(r)}</loc><changefreq>monthly</changefreq>` +
        `<priority>${r === '/' ? '1.0' : '0.7'}</priority></url>`,
    )
    .join('\n')

  setHeader(evento, 'content-type', 'application/xml; charset=utf-8')
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`
})
