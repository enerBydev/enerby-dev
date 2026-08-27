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
 * El token no vale: caducado, ya usado, o nunca llegó.
 *
 * `invalid-input-response` es el código de «inválido O CADUCADO» — no
 * `timeout-or-duplicate`, que es el de reutilización. La primera versión colgó el
 * mensaje de «caducó» del código equivocado, así que el caso más común —dejar el
 * formulario abierto más de cinco minutos— no llegaba a él.
 *
 * `missing-input-response` es el token vacío: el widget nunca llegó a pintarse.
 * Es exactamente lo que pasaba cuando a `enerbydev.pages.dev` le faltaba estar en
 * la lista de dominios, y entonces el visitante recibía la acusación de bot.
 */
const TOKEN_MUERTO = ['timeout-or-duplicate', 'invalid-input-response', 'missing-input-response']

/**
 * Los códigos de una respuesta de `siteverify`, o el centinela si no hubo respuesta.
 *
 * ═══ LA COSTURA DONDE VIVÍA EL DEFECTO ═══
 *
 * `siteverify` responde **HTTP 400**, no 200, para los errores de clave secreta. Con
 * un `$fetch` normal eso LANZA, el cuerpo se pierde, y la rama de «culpa nuestra»
 * quedaba en código muerto: el despliegue mal configurado devolvía «vuelve en un
 * minuto» para siempre y el log decía `sin-respuesta`, señalando un corte de red que
 * no había ocurrido. Un fallo que nadie reporta porque parece transitorio.
 *
 * Se arregla con `ignoreResponseError: true` en la llamada —para que un 400 resuelva
 * con su cuerpo— y esta función es la que separa «respondió con errores» de «no
 * respondió». Se prueba: las diez pruebas de la clasificación pasaban en verde sobre
 * un camino que en producción no se recorría nunca.
 */
export function codigosDeRespuesta(r: { 'error-codes'?: string[] } | null): string[] {
  return r ? (r['error-codes'] ?? []) : [SIN_RESPUESTA]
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

  if (hay(TOKEN_MUERTO)) {
    return {
      statusCode: 400,
      // Es cierto que se renueva sola: al fallar, el formulario limpia el token y
      // llama a `turnstile.reset`, que vuelve a disparar el callback.
      message: 'La verificación caducó o ya se usó. Vuelve a enviarlo: se renueva sola.',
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
