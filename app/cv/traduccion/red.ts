/**
 * La red del proveedor de traducción: a qué host se habla y con qué límites.
 *
 * ═══ LA URL ES LA FRONTERA, Y VIENE DEL ENTORNO ═══
 *
 * No hay una lista de hosts en el repositorio: el único host al que se habla es
 * el de `CV_TRADUCCION_BASE_URL`, que vive en el entorno (protegido). Un archivo
 * del repo editable por una PR no puede redirigir el proveedor ni ver la clave.
 * Además, NUNCA se siguen redirecciones: si el host responde 3xx, se falla. Así
 * la petición no puede acabar en un host distinto del configurado.
 *
 * HTTPS es obligatorio salvo `http://localhost` o `http://127.0.0.1` explícitos:
 * esas dos excepciones son para pruebas locales. En producción (NODE_ENV
 * normalizado) se bloquean además localhost y las IP privadas LITERALES. No se
 * resuelve DNS: un nombre público que apunte a una IP privada no se detecta
 * aquí; eso se dice en el documento, no se finge que está cubierto.
 *
 * ═══ LÍMITES, NO CONFIANZA ═══
 *
 * - Timeout por intento con `AbortController`: una petición no se cuelga.
 * - Reintentos SOLO para 429 y 5xx, acotados, con espera exponencial topada.
 * - Tope de bytes de la respuesta, aplicado mientras se lee el stream: no se
 *   espera a tener el cuerpo entero en memoria para rechazarlo.
 * - Content-Type JSON y JSON estricto: el esquema lo valida el adaptador.
 * - Los errores no repiten el cuerpo ni la clave: solo el estado y el código.
 */
import { enProduccion } from './entorno.ts'
import { ErrorTraduccion } from './tipos.ts'

/** Los límites por defecto. Todos se pueden inyectar en las pruebas. */
export const LIMITES_RED = {
  /** Tiempo máximo por INTENTO (no por la llamada completa con reintentos). */
  timeoutMs: 30_000,
  /** Tope de la respuesta entera. Una traducción de una viñeta es diminuta. */
  maxBytes: 64 * 1024,
  /** Reintentos después del primero: 1 + 2 = 3 intentos como máximo. */
  reintentos: 2,
  esperaBaseMs: 250,
  esperaMaxMs: 2_000,
} as const

/** Una petición JSON ya construida: la URL, las cabeceras y el cuerpo. */
export interface PeticionJson {
  url: URL
  cabeceras: Record<string, string>
  cuerpo: unknown
}

/** Lo que se puede inyectar en el transporte (las pruebas lo usan). */
export interface OpcionesRed {
  fetch?: typeof fetch
  timeoutMs?: number
  maxBytes?: number
  reintentos?: number
  esperaBaseMs?: number
  esperaMaxMs?: number
  dormir?: (ms: number) => Promise<void>
}

/** El resultado de un intento: o hay datos, o toca reintentar por estado. */
type Intento = { tipo: 'ok'; datos: unknown } | { tipo: 'reintentar'; estado: number }

/** Saca los corchetes de un host IPv6 (`[::1]` → `::1`). */
function sinCorchetes(host: string): string {
  return host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host
}

/** El host comparable: sin corchetes, en minúsculas y sin el punto final. */
function normalizarHost(host: string): string {
  return sinCorchetes(host).trim().toLowerCase().replace(/\.$/, '')
}

/** IPv4 en cuatro octetos, o null si no es una IPv4 válida. */
function ipv4(host: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (!m) return null
  const partes = m.slice(1).map(Number)
  return partes.every((n) => n <= 255) ? partes : null
}

/** La IPv4 embebida en `::ffff:a.b.c.d` (URL la normaliza a `::ffff:7f00:1`). */
function ipv4Mapeada(host: string): number[] | null {
  const m = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host)
  if (!m) return null
  const alto = Number.parseInt(m[1] as string, 16)
  const bajo = Number.parseInt(m[2] as string, 16)
  return [alto >> 8, alto & 0xff, bajo >> 8, bajo & 0xff]
}

/**
 * ¿La IPv4 cae en un rango NO global (privado, local o reservado)?
 *
 * La lista es explícita a propósito: un rango que falte se trata como público,
 * así que no se promete «todos los no globales» en un comentario mientras el
 * código cubre cuatro. Cubre RFC 1918, loopback, link-local, CGNAT, los rangos
 * reservados de documentación/benchmark/protocolo y multicast/reservado.
 */
function ipv4NoGlobal(partes: number[]): boolean {
  const [a, b, c] = partes as [number, number, number, number]
  return (
    a === 0 || // 0.0.0.0/8 «esta red»
    a === 10 || // 10/8 privada
    (a === 100 && b >= 64 && b <= 127) || // 100.64/10 CGNAT
    a === 127 || // 127/8 loopback
    (a === 169 && b === 254) || // 169.254/16 link-local
    (a === 172 && b >= 16 && b <= 31) || // 172.16/12 privada
    (a === 192 && b === 0 && c === 0) || // 192.0.0/24 protocolo IETF
    (a === 192 && b === 0 && c === 2) || // 192.0.2/24 TEST-NET-1
    (a === 192 && b === 168) || // 192.168/16 privada
    (a === 198 && (b === 18 || b === 19)) || // 198.18/15 benchmark
    (a === 198 && b === 51 && c === 100) || // 198.51.100/24 TEST-NET-2
    (a === 203 && b === 0 && c === 113) || // 203.0.113/24 TEST-NET-3
    a >= 224 // multicast (224/4) y reservado (240/4)
  )
}

/**
 * ¿El host es una IP privada, local o reservada LITERAL?
 *
 * Un nombre de dominio que RESUELVA a una privada no se detecta: no se hace DNS
 * aquí. Es una limitación declarada, no un olvido.
 */
export function esIpPrivada(host: string): boolean {
  const h = normalizarHost(host)
  const cuatro = ipv4(h)
  if (cuatro) return ipv4NoGlobal(cuatro)
  const mapeada = ipv4Mapeada(h)
  if (mapeada) return ipv4NoGlobal(mapeada)
  if (h === '::' || h === '::1') return true
  if (/^f[cd][0-9a-f]{0,2}:/.test(h)) return true // fc00::/7 (única local)
  if (/^fe[89ab][0-9a-f]?:/.test(h)) return true // fe80::/10 (enlace local)
  return false
}

/** ¿El host es localhost o una IP de loopback? */
export function esHostLocal(host: string): boolean {
  const h = normalizarHost(host)
  if (h === 'localhost') return true
  const cuatro = ipv4(h)
  if (cuatro) return cuatro[0] === 127
  return h === '::1' || h === '::'
}

/**
 * Valida la URL base y devuelve la que se usará.
 *
 * `entorno` es `NODE_ENV` (normalizado): en producción, localhost y las IP
 * privadas literales se rechazan aunque sean https.
 */
export function validarBaseUrl(valor: string, entorno?: string): URL {
  const limpio = valor.trim()
  let url: URL
  try {
    url = new URL(limpio)
  } catch {
    throw new ErrorTraduccion(
      'CV_TRAD_PROVEEDOR_URL',
      'CV_TRADUCCION_BASE_URL no es una URL válida',
    )
  }
  if (url.username !== '' || url.password !== '') {
    throw new ErrorTraduccion(
      'CV_TRAD_PROVEEDOR_URL',
      'la URL del proveedor no puede llevar credenciales embebidas',
    )
  }
  if (url.search !== '' || url.hash !== '') {
    throw new ErrorTraduccion(
      'CV_TRAD_PROVEEDOR_URL',
      'la URL del proveedor no admite query ni fragmento: es una base',
    )
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new ErrorTraduccion(
      'CV_TRAD_PROVEEDOR_URL',
      `el proveedor exige https (o http en localhost); no «${url.protocol}»`,
    )
  }
  const host = normalizarHost(url.hostname)
  const localExplicito = host === 'localhost' || host === '127.0.0.1'
  if (url.protocol === 'http:' && !localExplicito) {
    throw new ErrorTraduccion(
      'CV_TRAD_PROVEEDOR_URL',
      'http solo se admite para localhost o 127.0.0.1 explícitos; el resto exige https',
    )
  }
  if (enProduccion(entorno) && (esHostLocal(host) || esIpPrivada(host))) {
    throw new ErrorTraduccion(
      'CV_TRAD_PROVEEDOR_URL',
      'en producción el proveedor no puede apuntar a localhost ni a una IP privada',
    )
  }
  return url
}

/** El endpoint real: la base configurada + `/chat/completions`. */
export function urlChatCompletions(base: URL): URL {
  const url = new URL(base.href)
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/chat/completions`
  return url
}

function tiempoAgotado(ms: number): ErrorTraduccion {
  return new ErrorTraduccion(
    'CV_TRAD_PROVEEDOR_TIEMPO_AGOTADO',
    `el proveedor no respondió en ${ms} ms`,
  )
}

function errorRed(error: unknown): ErrorTraduccion {
  // Solo el código (ECONNREFUSED…): el mensaje de fetch puede llevar la URL y
  // no aporta nada que no sepamos ya.
  const codigo =
    error !== null && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code)
      : ''
  const detalle = /^[A-Z_]{3,}$/.test(codigo) ? ` (${codigo})` : ''
  return new ErrorTraduccion('CV_TRAD_PROVEEDOR_RED', `no se pudo contactar el proveedor${detalle}`)
}

/** Cancela el cuerpo que no se va a leer, para no dejar la conexión abierta. */
async function cancelar(respuesta: Response): Promise<void> {
  try {
    await respuesta.body?.cancel()
  } catch {
    // El socket ya puede estar cerrado: no hay nada que hacer con él.
  }
}

/**
 * Lee el cuerpo con tope, en stream.
 *
 * El tope se comprueba en cada trozo: una respuesta enorme se corta al llegar
 * al límite, no después de tenerla entera en memoria. `content-length` se mira
 * antes solo como atajo (puede mentir; el stream manda).
 */
async function leerAcotado(respuesta: Response, maxBytes: number): Promise<string> {
  const tipo = (respuesta.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase()
  if (tipo !== 'application/json' && !tipo?.endsWith('+json')) {
    await cancelar(respuesta)
    throw new ErrorTraduccion(
      'CV_TRAD_PROVEEDOR_RESPUESTA',
      'la respuesta del proveedor no declara JSON',
    )
  }
  const declarado = Number(respuesta.headers.get('content-length'))
  if (Number.isFinite(declarado) && declarado > maxBytes) {
    await cancelar(respuesta)
    throw new ErrorTraduccion(
      'CV_TRAD_PROVEEDOR_RESPUESTA',
      `la respuesta supera el tope de ${maxBytes} bytes`,
    )
  }
  if (respuesta.body === null) return ''

  const lector = respuesta.body.getReader()
  const trozos: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await lector.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) {
        await lector.cancel().catch(() => {})
        throw new ErrorTraduccion(
          'CV_TRAD_PROVEEDOR_RESPUESTA',
          `la respuesta supera el tope de ${maxBytes} bytes`,
        )
      }
      trozos.push(value)
    }
  } finally {
    lector.releaseLock()
  }

  const bytes = new Uint8Array(total)
  let posicion = 0
  for (const trozo of trozos) {
    bytes.set(trozo, posicion)
    posicion += trozo.byteLength
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new ErrorTraduccion('CV_TRAD_PROVEEDOR_RESPUESTA', 'la respuesta no es UTF-8 válido')
  }
}

/** La espera antes del reintento `intento` (0-based): exponencial y topada. */
export function esperaDeReintento(
  intento: number,
  baseMs: number = LIMITES_RED.esperaBaseMs,
  maxMs: number = LIMITES_RED.esperaMaxMs,
): number {
  return Math.min(baseMs * 2 ** intento, maxMs)
}

/**
 * Hace la petición y devuelve el JSON parseado.
 *
 * Reintenta SOLO 429 y 5xx. Un 400, un JSON inválido o un esquema incorrecto no
 * se reintentan: repetir una petición que el proveedor ya rechazó no la arregla.
 */
export async function pedirJson(
  peticion: PeticionJson,
  opciones: OpcionesRed = {},
): Promise<unknown> {
  const timeoutMs = opciones.timeoutMs ?? LIMITES_RED.timeoutMs
  const maxBytes = opciones.maxBytes ?? LIMITES_RED.maxBytes
  const reintentos = opciones.reintentos ?? LIMITES_RED.reintentos
  const esperaBaseMs = opciones.esperaBaseMs ?? LIMITES_RED.esperaBaseMs
  const esperaMaxMs = opciones.esperaMaxMs ?? LIMITES_RED.esperaMaxMs
  const fetchImpl = opciones.fetch ?? fetch
  const dormir =
    opciones.dormir ?? ((ms: number) => new Promise<void>((listo) => setTimeout(listo, ms)))
  const cuerpo = JSON.stringify(peticion.cuerpo)

  const unIntento = async (): Promise<Intento> => {
    const control = new AbortController()
    const temporizador = setTimeout(() => control.abort(), timeoutMs)
    try {
      let respuesta: Response
      try {
        respuesta = await fetchImpl(peticion.url, {
          method: 'POST',
          headers: peticion.cabeceras,
          body: cuerpo,
          redirect: 'manual',
          signal: control.signal,
        })
      } catch (error) {
        if (control.signal.aborted) throw tiempoAgotado(timeoutMs)
        throw errorRed(error)
      }
      if (respuesta.redirected || (respuesta.status >= 300 && respuesta.status < 400)) {
        await cancelar(respuesta)
        throw new ErrorTraduccion(
          'CV_TRAD_PROVEEDOR_REDIRECT',
          'el proveedor respondió con una redirección; no se sigue: la URL configurada es la única',
        )
      }
      if (respuesta.status === 429 || respuesta.status >= 500) {
        await cancelar(respuesta)
        return { tipo: 'reintentar', estado: respuesta.status }
      }
      if (!respuesta.ok) {
        await cancelar(respuesta)
        throw new ErrorTraduccion(
          'CV_TRAD_PROVEEDOR_HTTP',
          `el proveedor respondió ${respuesta.status}`,
        )
      }
      const texto = await leerAcotado(respuesta, maxBytes)
      try {
        return { tipo: 'ok', datos: JSON.parse(texto) }
      } catch {
        throw new ErrorTraduccion(
          'CV_TRAD_PROVEEDOR_RESPUESTA',
          'la respuesta del proveedor no es JSON válido',
        )
      }
    } catch (error) {
      if (error instanceof ErrorTraduccion) throw error
      if (control.signal.aborted) throw tiempoAgotado(timeoutMs)
      throw errorRed(error)
    } finally {
      clearTimeout(temporizador)
    }
  }

  let ultimoEstado = 0
  for (let intento = 0; intento <= reintentos; intento++) {
    const resultado = await unIntento()
    if (resultado.tipo === 'ok') return resultado.datos
    ultimoEstado = resultado.estado
    if (intento < reintentos) {
      await dormir(esperaDeReintento(intento, esperaBaseMs, esperaMaxMs))
    }
  }
  throw new ErrorTraduccion(
    'CV_TRAD_PROVEEDOR_HTTP',
    `el proveedor respondió ${ultimoEstado} tras ${reintentos + 1} intentos`,
  )
}
