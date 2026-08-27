/**
 * La URL canónica de una ruta, en un solo sitio.
 *
 * Cloudflare Pages sirve `/proyectos/x/index.html` y responde **308** a
 * `/proyectos/x` sin barra. Escribir el canonical sin barra —como estaba— produce
 * una incoherencia fea: el sitemap anuncia una URL que redirige, y la página a la
 * que llega el rastreador declara como canónica justamente la que acaba de
 * redirigirle. Medido en producción el 2026-08-27.
 *
 * Aquí se decide una vez y lo usan la portada, la ficha y el sitemap. Si mañana
 * cambia la política de barra final, cambia en un sitio.
 */
import { perfil } from './perfil'

export function urlCanonica(ruta: string): string {
  const limpia = `/${ruta.replace(/^\/+|\/+$/g, '')}`
  return limpia === '/' ? `${perfil.sitio}/` : `${perfil.sitio}${limpia}/`
}
