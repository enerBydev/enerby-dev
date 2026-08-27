/**
 * Un sitio, un dominio: `www` redirige al apex, para todo.
 *
 * ═══ POR QUÉ ═══
 *
 * Hasta hoy `enerby.dev` y `www.enerby.dev` servían el sitio ENTERO, los dos con
 * 200. Eso es contenido duplicado —las etiquetas canónicas lo mitigan pero no lo
 * arreglan— y, sobre todo, parte la identidad: una sesión iniciada en `www` no
 * vale en el apex, porque una cookie es de su host y de ningún otro.
 *
 * Ahí estaba el fallo que Rene encontró. Entró por `www`, Cloudflare Access le
 * autenticó para `www`, y al volver el origen le respondía en un host donde el
 * panel no existía. Dos hosts para un sitio es un problema latente que tarde o
 * temprano se cobra algo; se cobró esto.
 *
 * ═══ POR QUÉ ANTES QUE EL GUARDIA DEL PANEL ═══
 *
 * El número del nombre no es decorativo: Nitro ejecuta los middleware en orden
 * alfabético, y esta redirección TIENE que correr antes que `02-panel`. Si
 * corriera después, una petición a `www/panel` moriría en el 404 del guardia sin
 * llegar nunca a redirigirse — que es exactamente el fallo que esto arregla.
 *
 * 301 y no 302: es permanente, y así los buscadores consolidan la señal en el
 * apex en vez de repartirla entre dos hosts.
 */
export default defineEventHandler((evento) => {
  const url = getRequestURL(evento)
  const config = useRuntimeConfig(evento)
  const canonico = new URL(config.public.sitioUrl).host

  // Solo se toca `www.` del propio dominio. Los despliegues de preview en
  // *.pages.dev se dejan en paz: son útiles precisamente por responder en su
  // propio host, y redirigirlos al apex haría imposible revisar una rama.
  if (url.host !== `www.${canonico}`) return

  return sendRedirect(evento, `${config.public.sitioUrl}${url.pathname}${url.search}`, 301)
})
