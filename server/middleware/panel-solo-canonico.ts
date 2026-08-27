/**
 * El panel solo existe en el dominio propio. En cualquier otro host, no existe.
 *
 * ═══ EL HUECO QUE CIERRA ═══
 *
 * Cloudflare Access protege `enerby.dev/panel`, y esa política se aplica a ESE
 * host y a ninguno más. Pero el mismo worker responde también en
 * `www.enerby.dev` y en `enerbydev.pages.dev` —y en cada URL de preview—, así que
 * en esos dominios la pantalla de acceso del panel se servía a cualquiera.
 *
 * Medido el 2026-08-27 antes de arreglarlo, y conviene ser exacto sobre la
 * gravedad: NO se filtraba nada. La API devolvía 401 en esos hosts, porque
 * `exigirPanel` falla cerrado cuando no hay ni JWT ni bearer, y en producción no
 * hay bearer a propósito. Lo que se veía era la puerta, no lo de dentro.
 *
 * Aun así se cierra, por dos razones: una puerta visible invita a empujarla, y
 * anunciar que existe un panel es información que no hace falta dar.
 *
 * ═══ POR QUÉ AQUÍ Y NO SOLO EN ACCESS ═══
 *
 * Se hacen las dos cosas. Access también cubre ahora los otros hosts, pero eso es
 * una lista que hay que mantener: el día que se añada un dominio o cambie la URL
 * de preview, alguien tiene que acordarse. Esta comprobación no depende de que
 * nadie se acuerde — cualquier host que no sea el canónico deja de tener panel,
 * incluidos los que no existen todavía.
 *
 * Devuelve 404 y no 403: un 403 confirma que ahí hay algo. Un 404 no dice nada.
 */
const LOCALES = new Set(['localhost', '127.0.0.1', '[::1]'])

export default defineEventHandler((evento) => {
  const ruta = getRequestURL(evento).pathname
  if (!ruta.startsWith('/panel') && !ruta.startsWith('/api/panel')) return

  const config = useRuntimeConfig(evento)
  const canonico = new URL(config.public.sitioUrl).host

  // `getRequestHost` respeta el `Host` de la petición; en Cloudflare llega el real.
  const host = getRequestHost(evento)
  const sinPuerto = host.replace(/:\d+$/, '')

  // En desarrollo no hay Access delante y el host es localhost: si esto cortara
  // ahí, el panel sería imposible de trabajar en local.
  if (sinPuerto === canonico || LOCALES.has(sinPuerto)) return

  throw createError({ statusCode: 404, message: 'Página no encontrada' })
})
