/**
 * La cerradura del panel.
 *
 * ═══ QUIÉN AUTENTICA, Y POR QUÉ NO HAY CONTRASEÑA QUE RECORDAR ═══
 *
 * Cloudflare Access va DELANTE de /panel, y TODO el panel cuelga de ahí —su API
 * incluida, en /panel/api/*— para que UNA sola aplicación lo cubra. La petición se
 * bloquea en el edge y no llega aquí sin identificar. Cuando pasa, Access le adjunta un
 * JWT firmado en la cabecera `Cf-Access-Jwt-Assertion`, y ESO es lo que se
 * comprueba abajo. Consecuencia práctica: no hay ninguna contraseña que teclear,
 * que guardar ni que rotar. Entras con tu correo y ya estás dentro.
 *
 * ═══ POR QUÉ SE VERIFICA LA FIRMA, SI ACCESS YA BLOQUEÓ ═══
 *
 * Porque confiar en una cabecera es confiar en que nadie puede llegar a esta
 * aplicación por otro camino. El worker también responde en *.pages.dev, donde la
 * política de Access de `enerby.dev/panel` no aplica: sin verificar la firma,
 * cualquiera podría inventarse la cabecera y entrar por la puerta de atrás. La
 * firma se comprueba contra las claves públicas del equipo, y el `aud` contra la
 * aplicación concreta — un JWT válido para OTRA aplicación de Access no sirve aquí.
 *
 * ═══ EL BEARER ═══
 *
 * Queda como vía alternativa y sirve para dos cosas: desarrollo local, donde no
 * hay Access delante, y automatización que prefiera no pasar por un token de
 * servicio. Si `panelToken` está vacío —que es el caso en producción— esa vía
 * simplemente no existe.
 */

import { hashUnidad } from '../../app/data/cv-esquema.ts'
import {
  type ArchivoAEscribir,
  ErrorDePublicacion,
  type LecturaDelPanel,
  type LlamarGitHub,
  publicarEnRama,
} from './publicacion.ts'

/** Claves públicas del equipo, cacheadas: son estables y rotan cada mucho. */
let cacheClaves: { claves: Record<string, CryptoKey>; hasta: number } | null = null

function base64UrlABytes(s: string): Uint8Array {
  const b64 = s
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(s.length / 4) * 4, '=')
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

interface ClavePublica {
  kid: string
  kty: string
  alg: string
  use: string
  n: string
  e: string
}

async function clavesDelEquipo(dominio: string): Promise<Record<string, CryptoKey>> {
  const ahora = Date.now()
  if (cacheClaves && cacheClaves.hasta > ahora) return cacheClaves.claves

  const jwks = await $fetch<{ keys: ClavePublica[] }>(`https://${dominio}/cdn-cgi/access/certs`)
  const claves: Record<string, CryptoKey> = {}
  for (const k of jwks.keys ?? []) {
    claves[k.kid] = await crypto.subtle.importKey(
      'jwk',
      { kty: k.kty, n: k.n, e: k.e, alg: 'RS256', use: 'sig' },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    )
  }
  cacheClaves = { claves, hasta: ahora + 60 * 60 * 1000 }
  return claves
}

/** Verifica el JWT de Access. Devuelve el correo, o null si no vale. */
async function correoDeAccess(
  jwt: string,
  dominio: string,
  audiencias: string[],
): Promise<string | null> {
  const partes = jwt.split('.')
  if (partes.length !== 3) return null
  const [cabB64, cargaB64, firmaB64] = partes as [string, string, string]

  let cabecera: { kid?: string; alg?: string }
  let carga: { aud?: string | string[]; email?: string; exp?: number; iss?: string }
  try {
    cabecera = JSON.parse(new TextDecoder().decode(base64UrlABytes(cabB64)))
    carga = JSON.parse(new TextDecoder().decode(base64UrlABytes(cargaB64)))
  } catch {
    return null
  }

  // Solo RS256. Aceptar `alg` del propio token es la vulnerabilidad clásica de JWT:
  // un atacante pone `alg: none` y se salta la firma entera.
  if (cabecera.alg !== 'RS256' || !cabecera.kid) return null

  // El JWKS es una petición a un tercero, y se dispara ANTES de haber verificado
  // nada: `02-panel-tras-access` solo comprueba que la cabecera EXISTA. Sin este
  // catch, cualquiera provocaba una salida al JWKS y un hipo de ese endpoint se
  // convertía en HTTP 500 con traza. Medido con el dominio apuntando a un host
  // inexistente: tres intentos, tres 500 y `DNS lookup failed` en el log.
  //
  // El comentario de abajo dice que un token basura nunca debe costar más que un
  // 401. Hasta ahora no era cierto por esta línea.
  let claves: Record<string, CryptoKey>
  try {
    claves = await clavesDelEquipo(dominio)
  } catch {
    return null
  }
  const clave = claves[cabecera.kid]
  if (!clave) return null

  // El decode de la FIRMA también va en try/catch, y no es simetría decorativa: la
  // cabecera y la carga sí lo tenían, la firma no. Con un `kid` que exista de verdad
  // —el JWKS es PÚBLICO— y una firma con caracteres fuera del alfabeto base64,
  // `atob` lanza y el 401 se convierte en un 500 sin manejar, con traza en el log.
  // Medido sobre workerd: `kid` real + firma «!!!!» daba HTTP 500 e
  // `InvalidCharacterError`, mientras `alg:none` y un `kid` inventado daban 401
  // correctamente. Un token basura nunca debe costar más que un 401.
  let valida: boolean
  try {
    valida = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      clave,
      // `.buffer as ArrayBuffer`: `base64UrlABytes` devuelve
      // `Uint8Array<ArrayBufferLike>` y `verify` pide `BufferSource`. En runtime es
      // lo mismo —medido, la verificación funciona— pero el tipo no encaja, y dejar
      // el error suelto era la excusa para no encender la comprobación.
      base64UrlABytes(firmaB64).buffer as ArrayBuffer,
      new TextEncoder().encode(`${cabB64}.${cargaB64}`),
    )
  } catch {
    return null
  }
  if (!valida) return null

  if (!carga.exp || carga.exp * 1000 < Date.now()) return null
  if (carga.iss !== `https://${dominio}`) return null

  // El `aud` ata el token a UNA aplicación de Access. Sin esta comprobación, un
  // JWT emitido para otra aplicación del mismo equipo abriría también esta.
  const aud = Array.isArray(carga.aud) ? carga.aud : [carga.aud ?? '']
  if (!aud.some((a) => audiencias.includes(a))) return null

  return carga.email ?? 'identidad-sin-correo'
}

/**
 * Comparación en tiempo constante.
 *
 * `a === b` sale antes en cuanto encuentra un byte distinto, y esa diferencia de
 * tiempo es medible desde fuera: permite adivinar el secreto carácter a carácter.
 * Con secretos no se compara con `===`, aunque el ataque sea improbable — el coste
 * de hacerlo bien son seis líneas.
 */
function igualConstante(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let dif = 0
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return dif === 0
}

/**
 * Lanza 401 si la petición no está autenticada. Devuelve quién es, para el
 * mensaje del commit: publicar sin dejar rastro de quién publicó es lo que
 * convierte un historial en un misterio.
 */
export async function exigirPanel(evento: import('h3').H3Event): Promise<string> {
  const config = useRuntimeConfig(evento)

  // ── vía 1: el JWT de Cloudflare Access ──────────────────────────────────────
  const jwt =
    getHeader(evento, 'cf-access-jwt-assertion') ?? getCookie(evento, 'CF_Authorization') ?? ''
  const dominio = config.public.accessDominio
  const audiencias = config.public.accessAud.filter(Boolean)

  if (jwt && dominio && audiencias.length > 0) {
    const correo = await correoDeAccess(jwt, dominio, audiencias)
    if (correo) return correo
    // Un JWT presente pero inválido NO cae al bearer: significa que algo va mal
    // (caducado, de otra aplicación, manipulado) y hay que decirlo.
    throw createError({
      statusCode: 401,
      message: 'La sesión de Access no es válida. Recarga la página.',
    })
  }

  // ── vía 2: el bearer, para desarrollo local y automatización ────────────────
  const esperado = config.panelToken
  if (!esperado) {
    // Fallar CERRADO. Un token vacío no significa «puerta abierta»: significa que
    // el despliegue está mal configurado, y detrás hay escritura en un repositorio.
    throw createError({
      statusCode: 401,
      message: 'No autorizado: falta la sesión de Access.',
    })
  }

  const cabecera = getHeader(evento, 'authorization') ?? ''
  const recibido = cabecera.startsWith('Bearer ') ? cabecera.slice(7) : ''
  if (!recibido || !igualConstante(recibido, esperado)) {
    throw createError({ statusCode: 401, message: 'No autorizado' })
  }
  return 'bearer'
}

/**
 * La API de GitHub del panel, en un solo sitio.
 *
 * El `$fetch` real vive aquí, pegado al runtime, y la lógica de publicación
 * (comprobar la rama, el commit, el movimiento sin force) vive en
 * `publicacion.ts`, que se prueba con un GitHub falso. La frontera es esa: lo
 * que necesita Nitro no se puede probar sin workerd; lo que decide, sí.
 */
function cabecerasGitHub(token: string) {
  return {
    authorization: `Bearer ${token}`,
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
    // GitHub rechaza peticiones sin User-Agent. Es el fallo más tonto posible.
    'user-agent': 'enerby-panel',
  }
}

/**
 * Las huellas de lo que `/panel/api/contenido` sirve.
 *
 * Van con el contenido para que el panel las devuelva al publicar: si el archivo
 * del repositorio ya no es el que se leyó, se rechaza en vez de pisarlo. La
 * huella es la canónica del contrato (claves ordenadas), la misma de los locks.
 */
export async function huellasDelContenido(
  proyectos: unknown[],
  cv: { es: unknown; en: unknown },
): Promise<Record<string, string>> {
  return {
    'content/proyectos.json': await hashUnidad(proyectos),
    'content/cv/es.json': await hashUnidad(cv.es),
    'content/cv/en.json': await hashUnidad(cv.en),
  }
}

/** La punta actual de la rama. Es lo que el panel guarda como `baseSha`. */
export async function puntaDeRama(token: string, repo: string, rama: string): Promise<string> {
  const ref = await $fetch<{ object: { sha: string } }>(
    `https://api.github.com/repos/${repo}/git/ref/heads/${rama}`,
    { headers: cabecerasGitHub(token) },
  )
  if (!ref?.object?.sha) throw new Error(`GitHub no devolvió la punta de «${rama}»`)
  return ref.object.sha
}

/**
 * Escribe archivos en el repositorio con la API de GitHub.
 *
 * Un commit por publicación, con TODOS los archivos que cambiaron, usando la API
 * de árboles en vez de `contents` archivo a archivo: con `contents` cada archivo
 * es un commit distinto, el historial se llena de ruido y —peor— un fallo a mitad
 * deja el repositorio en un estado que nadie pidió.
 *
 * `lectura` es lo que el panel cargó: la punta de rama y las huellas de los
 * archivos. Sin eso no se publica, porque no habría forma de saber si la rama se
 * movió mientras editabas. La comprobación y el commit están en
 * `publicarEnRama`; aquí solo se pone el HTTP real y se traduce el fallo.
 *
 * Devuelve la URL del commit para que el panel pueda enseñarla: publicar sin poder
 * mirar qué se publicó es pedir un acto de fe.
 */
export async function commitear(
  evento: import('h3').H3Event,
  archivos: ArchivoAEscribir[],
  mensaje: string,
  lectura: LecturaDelPanel,
  quien = 'panel',
): Promise<{ sha: string; url: string; huellas: Record<string, string> }> {
  const config = useRuntimeConfig(evento)
  const token = config.githubToken
  const repo = config.public.githubRepo
  const rama = config.public.githubRama

  if (!token) {
    throw createError({ statusCode: 503, message: 'Falta el token de GitHub en este despliegue' })
  }

  const api = `https://api.github.com/repos/${repo}`
  const cabeceras = cabecerasGitHub(token)

  // El adaptador normaliza: cualquier 2xx es `estado: 200` (a la lógica no le
  // aporta distinguir 200 de 201) y un error conserva su HTTP real, que es lo
  // que decide entre 409 y 502.
  const llamar: LlamarGitHub = async ({ metodo, ruta, cuerpo }) => {
    try {
      const datos = await $fetch(api + ruta, {
        method: metodo,
        headers: cabeceras,
        body: cuerpo as Record<string, unknown> | undefined,
      })
      return { estado: 200, datos }
    } catch (e) {
      const err = e as {
        statusCode?: number
        status?: number
        response?: { status?: number }
        data?: unknown
      }
      return {
        estado: err.response?.status ?? err.statusCode ?? err.status ?? 0,
        datos: err.data ?? null,
      }
    }
  }

  try {
    return await publicarEnRama(llamar, { rama, lectura, archivos, mensaje, autor: quien })
  } catch (e) {
    if (e instanceof ErrorDePublicacion) {
      throw createError({ statusCode: e.estado, message: e.message })
    }
    throw e
  }
}
