/**
 * Cómo se traduce un fallo de Turnstile a lo que ve una persona.
 *
 * ═══ POR QUÉ ES UNA FUNCIÓN PURA Y NO UN `if` EN EL ENDPOINT ═══
 *
 * Porque esta rama del código NO SE PUEDE EJERCITAR desde fuera. Turnstile rechaza
 * navegadores automatizados a propósito, así que no hay forma de provocar un
 * `invalid-input-secret` real sin romper producción. Una lógica de decisión que
 * nunca se ha ejecutado es una lógica que nadie ha visto funcionar — y la primera
 * versión de este reparto tenía el mapeo mal sin que nada lo delatara.
 *
 * Sacada aquí, se prueba con una tabla de casos y sin navegador. El endpoint queda
 * en una línea.
 *
 * ═══ EL REPARTO, POR CULPABLE ═══
 *
 * La pregunta que decide el mensaje no es «qué código llegó» sino DE QUIÉN ES LA
 * CULPA. Decirle a alguien «no pudimos verificar que no eres un bot» cuando el
 * fallo es nuestro convierte una configuración rota en una acusación, y en un fallo
 * que nadie reporta porque parece culpa suya.
 */

/** Nuestra: el despliegue está mal. Fallan TODOS los envíos hasta que se arregle. */
const CULPA_NUESTRA = ['invalid-input-secret', 'missing-input-secret', 'bad-request']

/**
 * Cuando `siteverify` no contesta.
 *
 * Vive aquí, exportado, porque el endpoint también lo necesita: tenerlo escrito a
 * mano en los dos sitios es un literal mágico duplicado, y renombrarlo en uno
 * dejaría las pruebas verdes mientras producción cae al genérico de «no eres un bot».
 */
export const SIN_RESPUESTA = 'sin-respuesta'

/** De nadie: algo transitorio. Reintentar sirve de verdad. */
const REINTENTABLE = [SIN_RESPUESTA, 'internal-error']

/**
 * No hubo token: el visitante no llegó a completar la verificación.
 *
 * ═══ POR QUÉ NO ES LO MISMO QUE UN TOKEN MUERTO ═══
 *
 * Porque la instrucción que resuelve cada caso es distinta, y darle la del otro no
 * lleva a ninguna parte. En modo *managed* el widget pinta una casilla que HAY QUE
 * MARCAR; quien no la marca y pulsa Enviar no tiene un token caducado, no tiene
 * ninguno. Decirle «caducó o ya se usó, vuelve a enviarlo» le invita a repetir
 * exactamente lo que acaba de fallar, y a repetirlo indefinidamente.
 *
 * Medido en producción el 2026-08-27: rellenar, no marcar la casilla y enviar daba
 * diez segundos de «Enviando…» y después una acusación de bot. Ese es el defecto
 * que este reparto separa.
 */
const SIN_MARCAR = ['missing-input-response']

/**
 * El token no vale: caducado o ya usado.
 *
 * `invalid-input-response` es el código de «inválido O CADUCADO» — no
 * `timeout-or-duplicate`, que es el de reutilización. La primera versión colgó el
 * mensaje de «caducó» del código equivocado, así que el caso más común —dejar el
 * formulario abierto más de cinco minutos— no llegaba a él.
 */
const TOKEN_MUERTO = ['timeout-or-duplicate', 'invalid-input-response']

/**
 * Los códigos de una respuesta de `siteverify`, o el centinela si no hubo respuesta
 * USABLE.
 *
 * ═══ POR QUÉ EL PARÁMETRO ES `unknown` Y NO UN TIPO ═══
 *
 * Porque lo que llega de la red no es de fiar, y declararlo con forma es una mentira
 * que el compilador se cree. La versión anterior lo tipaba
 * `{ 'error-codes'?: string[] } | null` y con eso:
 *
 *   - un cuerpo **HTML** (un 502 del edge de Cloudflare) daba `[]` → el genérico →
 *     «No se pudo verificar que no eres un bot» a TODO el que enviara el formulario
 *     durante un incidente que no tenía nada que ver con él;
 *   - un `error-codes` que fuera cadena en vez de array reventaba con
 *     `codigos.some is not a function` → 500.
 *
 * Con `unknown` hay que comprobar, y comprobar es justo lo que faltaba. Cualquier
 * cosa que no sea un objeto es «no respondió de forma útil», que es un 503
 * transitorio con `Retry-After` — nunca una acusación.
 */
export function codigosDeRespuesta(r: unknown): string[] {
  if (r === null || typeof r !== 'object') return [SIN_RESPUESTA]
  const codigos = (r as { 'error-codes'?: unknown })['error-codes']
  return Array.isArray(codigos) ? codigos.filter((c): c is string => typeof c === 'string') : []
}

export const URL_SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export interface VerificacionTurnstile {
  exito: boolean
  codigos: string[]
  /**
   * El host donde se resolvió el reto, según Cloudflare.
   *
   * Se devuelve para poder COMPROBARLO. El widget admite `localhost` y `127.0.0.1`
   * entre sus dominios, así que un token resuelto en una página servida por otro en
   * su propia máquina es, para `success`, indistinguible de uno resuelto aquí.
   * Cloudflare documenta validar `hostname` precisamente por esto.
   */
  hostname?: string
}

/**
 * Pregunta a `siteverify` si el token vale. ESTA función es la costura.
 *
 * ═══ POR QUÉ ESTÁ AQUÍ Y NO EN LÍNEA EN EL ENDPOINT ═══
 *
 * Porque el defecto vivía exactamente aquí y ninguna prueba podía verlo. `siteverify`
 * responde **HTTP 400**, no 200, para los errores de clave secreta —medido contra el
 * servicio real: `invalid-input-secret` y `missing-input-secret` son 400, todo lo
 * demás es 200—. Con el `$fetch` de Nitro eso LANZA, el cuerpo se pierde, y la rama
 * de «esto es culpa mía» quedaba en código muerto: un despliegue mal configurado
 * decía «vuelve en un minuto» para siempre, señalando un corte de red que no existía.
 *
 * Con la función extraída y el parámetro `url`, una prueba levanta un `node:http` que
 * responde 400 con JSON y comprueba que el código llega. Antes había tres pruebas
 * bajo el título «la costura donde vivía el defecto» que en realidad ejercitaban
 * `codigosDeRespuesta`, aguas abajo: quitar el arreglo las dejaba en VERDE. Eso lo
 * midió una revisión adversarial, y tenía razón.
 *
 * ═══ POR QUÉ `fetch` NATIVO Y NO `$fetch` ═══
 *
 * `$fetch` parsea según el `content-type` de la respuesta, así que ante un cuerpo que
 * no sea JSON devuelve una CADENA, y una cadena pasa por cualquier comprobación de
 * «hay respuesta». Con `fetch` el parseo lo hacemos aquí: si el cuerpo no es JSON,
 * `json()` rechaza y eso es un fallo de transporte, que es lo que de verdad es.
 * Además desaparece la necesidad de `ignoreResponseError`, que era una opción fácil
 * de borrar en un refactor sin que nada se pusiera rojo.
 */
export async function verificarToken(
  secreto: string,
  token: string,
  ip: string,
  url: string = URL_SITEVERIFY,
): Promise<VerificacionTurnstile> {
  const respuesta = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret: secreto, response: token, remoteip: ip }),
  }).catch(() => null)

  if (!respuesta) return { exito: false, codigos: [SIN_RESPUESTA] }

  const datos: unknown = await respuesta.json().catch(() => null)
  if (datos === null || typeof datos !== 'object') return { exito: false, codigos: [SIN_RESPUESTA] }
  const host = (datos as { hostname?: unknown }).hostname
  const hostname = typeof host === 'string' ? host : undefined
  if ((datos as { success?: unknown }).success === true) {
    return { exito: true, codigos: [], hostname }
  }
  return { exito: false, codigos: codigosDeRespuesta(datos), hostname }
}

/**
 * ¿Hay que cerrar el formulario por no tener clave secreta?
 *
 * Sacado aquí para poder probarlo: es la decisión más peligrosa del endpoint —sin
 * ella el formulario acepta cualquier cosa y escribe en la base de producción— y
 * estaba en línea, sin más guardián que acordarse de construir y hacer un curl.
 */
export function debeCerrarSinSecreto(secreto: string, esDesarrollo: boolean): boolean {
  return !secreto && !esDesarrollo
}

/**
 * ¿El reto se resolvió en un sitio que sea NUESTRO?
 *
 * ═══ POR QUÉ NO BASTA CON `success` ═══
 *
 * Porque el widget acepta `localhost` y `127.0.0.1` entre sus dominios —hacen falta
 * para desarrollar— y `success` no distingue dónde se resolvió el reto. Alguien que
 * sirva una página en su propia máquina con la sitekey pública (que es pública por
 * definición: va en el HTML) obtiene tokens válidos que este endpoint aceptaría.
 * Cloudflare documenta comprobar `hostname` exactamente por esto.
 *
 * La comprobación es permisiva a propósito con lo que falta: si `siteverify` no
 * devolviera `hostname`, se acepta. Un cambio de la API de un tercero no puede
 * convertirse en un formulario que rechaza a todo el mundo.
 */
/**
 * Los hosts que sirven el despliegue de producción.
 *
 * Se EXPORTA porque `entorno.ts` necesita la misma lista para decidir si un
 * despliegue es producción. Eran dos copias literales, y añadir un dominio a Pages
 * actualizando solo una de las dos deja el dominio nuevo sin reconocer como
 * producción: el centinela de escritura lo trataría como preview y devolvería un
 * 503 a todo visitante real. Una lista, un sitio.
 */
export const HOSTS_PROPIOS = ['enerby.dev', 'www.enerby.dev', 'enerbydev.pages.dev']

/**
 * Un nombre de host comparable: sin puerto, sin punto final, en minúsculas.
 *
 * Los tres casos son reales y los tres llegan de sitios distintos:
 *
 *   · el PUERTO lo trae `getRequestHost` siempre que lo haya, y en desarrollo lo hay;
 *   · las MAYÚSCULAS son legales en un nombre de host y las manda quien quiera;
 *   · el PUNTO FINAL —`enerby.dev.`— es la forma absoluta del DNS, la escribe algún
 *     cliente, y producción la sirve con 200. Rechazarla era rechazar tráfico
 *     legítimo del propio dominio.
 *
 * Vive aquí y lo usan las TRES funciones que comparan hosts, porque normalizar de
 * tres maneras distintas es tener tres definiciones de «el mismo sitio». Antes eran
 * tres de verdad: `hostAceptable` no quitaba el punto final, `esHostDeProduccion` sí
 * pero de otra forma, y el guardia del panel solo quitaba el puerto — así que
 * `Host: localhost.` daba 404 en `/panel` mientras el formulario lo aceptaba.
 */
export function normalizarHost(host: string | undefined): string {
  if (!host) return ''
  // IPv6 va entre corchetes y lleva dos puntos DENTRO: `[::1]:8788`. Con un
  // `split(':')` a secas eso se convierte en `"["`, y el guardia del panel depende
  // de reconocer `[::1]` en desarrollo. Hoy ninguna lista lo acepta, así que no
  // rompía nada — pero este docstring invita a reutilizar la función, y la próxima
  // vez sí rompería.
  const sinPuerto = host.startsWith('[')
    ? (host.match(/^\[[^\]]*\]/)?.[0] ?? host)
    : (host.split(':')[0] ?? '')
  return sinPuerto.replace(/\.$/, '').toLowerCase()
}

/**
 * @param extra hosts adicionales aceptados, separados por comas. Existe porque el
 *   secreto de PRUEBA de Turnstile devuelve `hostname: "example.com"`, y sin esto
 *   la verificación de cableado —que arranca workerd de verdad con ese secreto— no
 *   podría ejercitar el camino feliz. Lo descubrió el propio gate poniéndose rojo
 *   en cuanto se añadió la comprobación, que es exactamente para lo que está.
 */
export function hostAceptable(
  hostname: string | undefined,
  esDesarrollo: boolean,
  extra = '',
): boolean {
  if (!hostname) return true
  const host = normalizarHost(hostname)
  if (esDesarrollo && (host === 'localhost' || host === '127.0.0.1')) return true
  if (HOSTS_PROPIOS.includes(host)) return true
  // Los previews de Pages son `<hash>.enerbydev.pages.dev`, y sirven el mismo sitio.
  if (host.endsWith('.enerbydev.pages.dev')) return true
  // `extra` viene de una variable de entorno, y Nitro las pasa por `destr`: con
  // `NUXT_HOSTS_TURNSTILE=1` llega un NÚMERO y `.split` lanza. Medido: cada envío
  // legítimo devolvía HTTP 500. Una variable mal puesta no puede tumbar el
  // formulario — es la misma clase de fallo que este archivo existe para matar.
  return String(extra ?? '')
    .split(',')
    .map((h) => normalizarHost(h.trim()))
    .filter(Boolean)
    .includes(host)
}

export interface FalloTurnstile {
  statusCode: number
  message: string
  /** Segundos que tiene sentido esperar. Se manda como cabecera `Retry-After`. */
  reintentarEn?: number
  /** Si conviene dejar rastro en el log del worker. */
  registrar: boolean
}

/**
 * Clasifica los códigos que devuelve `siteverify`.
 *
 * `error-codes` es un ARRAY y puede traer varios a la vez. La prioridad es
 * deliberada: primero lo que es culpa nuestra —porque si el despliegue está roto,
 * eso es lo que hay que arreglar y lo demás es ruido—, después lo transitorio, y
 * al final lo del token.
 */
export function clasificarFalloTurnstile(codigos: string[]): FalloTurnstile {
  const hay = (lista: string[]) => codigos.some((c) => lista.includes(c))

  if (hay(CULPA_NUESTRA)) {
    return {
      statusCode: 503,
      message:
        'El formulario está mal configurado por mi parte, no por la tuya. Escríbeme al correo que hay debajo y lo arreglo.',
      registrar: true,
    }
  }

  if (hay(REINTENTABLE)) {
    return {
      statusCode: 503,
      message:
        'La verificación no responde ahora mismo. Vuelve a intentarlo en un minuto, o escríbeme al correo que hay debajo.',
      reintentarEn: 60,
      registrar: true,
    }
  }

  // Antes que TOKEN_MUERTO: «no hay token» es más específico que «el token no
  // vale», y si por lo que sea llegaran los dos códigos, la instrucción útil es la
  // de marcar la casilla.
  if (hay(SIN_MARCAR)) {
    return {
      statusCode: 400,
      message:
        'Te falta marcar la casilla «Verifique que es un ser humano», justo encima del botón. Márcala y vuelve a enviar.',
      registrar: false,
    }
  }

  if (hay(TOKEN_MUERTO)) {
    return {
      statusCode: 400,
      // «Se renueva sola» era FALSO en modo *managed*, que es el que usa este sitio:
      // `turnstile.reset` repinta la casilla SIN MARCAR, no entrega un token nuevo.
      // Quien leía «vuelve a enviarlo» pulsaba Enviar y recibía «te falta marcar la
      // casilla» — dos mensajes seguidos que se contradicen. El comentario afirmaba
      // que era cierto, que es la peor clase de error: nadie vuelve a mirarlo.
      message: 'La verificación caducó. Vuelve a marcar la casilla y envía otra vez.',
      registrar: false,
    }
  }

  // Un código que no conocemos SÍ se registra: es la única forma de enterarse de
  // que Cloudflare añadió uno nuevo, en vez de que se pierda en el genérico.
  return {
    statusCode: 400,
    message: 'No se pudo verificar que no eres un bot. Recarga la página e inténtalo otra vez.',
    registrar: true,
  }
}
