/**
 * El panel solo existe donde Cloudflare Access está delante.
 *
 * ═══ LA VERSIÓN ANTERIOR ESTABA MAL, Y ROMPÍA EL ACCESO ═══
 *
 * Comprobaba el HOST contra una lista de uno. La intención era buena —que el
 * panel no se sirviera en dominios que Access no cubre— pero la implementación
 * convertía un acierto en un fallo: `www.enerby.dev` y `enerbydev.pages.dev` SÍ
 * están protegidos por Access, y aun así el guardia los devolvía 404. Rene
 * inició sesión, Access le dejó pasar, y el origen le cerró la puerta en la cara.
 *
 * Medido el 2026-08-27 con un token de servicio, que es la única forma de ver qué
 * responde el worker DETRÁS de Access:
 *
 *     enerby.dev/panel         200   ← el único que funcionaba
 *     www.enerby.dev/panel     404   ← el guardia
 *     enerbydev.pages.dev      404   ← el guardia
 *
 * ═══ LA COMPROBACIÓN CORRECTA ═══
 *
 * No es «¿estás en el host que yo esperaba?» sino «¿te ha dejado pasar Access?».
 * Access adjunta un JWT firmado a cada petición que proxya, así que su presencia
 * es la prueba de que hay una puerta delante. Eso:
 *
 *   · deja de depender de una lista de hosts que alguien tiene que mantener,
 *   · funciona en cualquier dominio que se proteja mañana, sin tocar código,
 *   · y sigue devolviendo 404 donde NO hay Access, que era el objetivo.
 *
 * Aquí solo se comprueba la PRESENCIA. La firma la verifica `exigirPanel` en cada
 * ruta de la API, contra las claves del equipo — porque una cabecera presente no
 * es una cabecera válida, y esa distinción es la que impide entrar por la puerta
 * de atrás desde un host sin proteger.
 *
 * 404 y no 403: un 403 confirma que ahí hay algo.
 */
const LOCALES = new Set(['localhost', '127.0.0.1', '[::1]'])

export default defineEventHandler((evento) => {
  const ruta = getRequestURL(evento).pathname
  if (!ruta.startsWith('/panel') && !ruta.startsWith('/api/panel')) return

  // Access deja su rastro en la cabecera y, en una navegación de navegador,
  // también en la cookie. Se miran las dos.
  const traeAccess =
    !!getHeader(evento, 'cf-access-jwt-assertion') || !!getCookie(evento, 'CF_Authorization')
  if (traeAccess) return

  // En desarrollo no hay Access delante. Sin esta salida, el panel sería
  // imposible de trabajar en local.
  const host = getRequestHost(evento).replace(/:\d+$/, '')
  if (LOCALES.has(host)) return

  throw createError({ statusCode: 404, message: 'Página no encontrada' })
})
