/**
 * El sitemap se GENERA de los mismos datos que la página.
 *
 * Un sitemap.xml estático en public/ es una segunda lista de rutas: el día que se
 * añade un proyecto —o que se enciende el interruptor de recursos— la web lo
 * muestra y el sitemap no, sin que nada avise. Esta ruta lee `navegacion` y
 * `proyectos` y se prerrenderiza en el build, así que se sirve como un archivo
 * estático igual que el otro, pero no puede desincronizarse.
 *
 * `navegacion` ya excluye /recursos cuando el interruptor está apagado, así que
 * aquí no hay ningún condicional que mantener.
 */
import { proyectos } from '../../app/data/proyectos'
import { urlCanonica } from '../../app/data/rutas'
import { navegacion } from '../../app/data/sitio'

export default defineEventHandler((evento) => {
  // El CV no está en `navegacion` —no es una pestaña del menú— pero sí debe
  // indexarse: es una de las páginas que más se busca de una persona.
  const rutas = [
    ...navegacion.map((n) => n.a),
    '/cv',
    '/cv/en',
    ...proyectos.map((p) => `/proyectos/${p.slug}`),
  ]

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
