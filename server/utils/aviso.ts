/**
 * El aviso por correo de un mensaje del formulario.
 *
 * ═══ POR QUÉ ESTÁ AQUÍ Y NO EN LÍNEA EN EL ENDPOINT ═══
 *
 * Por la misma razón que el reparto de fallos de Turnstile y la limpieza de los
 * campos: dentro del handler no se puede probar, y lo que no se prueba se afirma.
 * Ya pasó dos veces en este mismo archivo.
 *
 * ═══ EL DEFECTO QUE ESTO CIERRA ═══
 *
 * La versión anterior terminaba en `.catch(() => undefined)`: si el envío fallaba,
 * SILENCIO ABSOLUTO. El mensaje quedaba guardado en la base —eso está bien, es lo
 * importante— pero nadie se enteraba de que el aviso no había salido. Y el propio
 * comentario del endpoint lo admitía por escrito sin taparlo.
 *
 * No es hipotético: medido el 2026-08-27, con la clave recién puesta y el dominio
 * todavía sin verificar en Resend, la API responde **403 `validation_error`**. Con
 * el `catch` mudo, el resultado habría sido creer durante semanas que los avisos
 * llegaban mientras todos los mensajes se quedaban solo en la base.
 *
 * Un fallo silencioso en la pieza que te avisa es el peor sitio posible para un
 * fallo silencioso: por definición, no hay quien lo note.
 */
import { unaLinea } from './texto.ts'

export interface ResultadoAviso {
  /** ¿Salió el correo? */
  ok: boolean
  /**
   * Qué pasó, para el log: UNA línea, como mucho 200 caracteres, y con la clave
   * tachada si apareciera. Las tres cosas se prueban, y las tres hicieron falta:
   * la primera versión afirmaba en este mismo comentario que era «una línea» y que
   * «nunca incluye la clave», y las dos eran falsas.
   */
  detalle: string
}

export const URL_RESEND = 'https://api.resend.com/emails'

/**
 * Plazo para que Resend conteste.
 *
 * ═══ POR QUÉ NO BASTA CON «NUNCA LANZA» ═══
 *
 * Porque no hace falta lanzar para hacer daño: basta con no volver. Medido a través
 * de workerd, con el mensaje ya escrito en la base y un servidor que acepta la
 * conexión y no responde nunca: la petición seguía viva a los **75 segundos** y
 * workerd no la mataba. En producción eso es el 524 de Cloudflare a los ~100 s — o
 * sea, un error al visitante por un mensaje que SÍ llegó, y que por tanto escribirá
 * dos veces. Exactamente lo que este archivo dice evitar, por la vía que nadie miró.
 *
 * Resend está detrás de Cloudflare; un socket medio abierto en cualquier salto
 * intermedio produce esto sin que nadie lo note.
 */
const PLAZO = 10_000

/**
 * Cuánto cuerpo se lee de la respuesta de error.
 *
 * `text()` bufferiza TODO lo que le manden: medido, un cuerpo de 150 MB añadía
 * 147 MB de heap en 0,3 s, contra un isolate de 128 MB. Cuatro kilobytes sobran
 * para un mensaje de error y no hay forma de que tumben el isolate.
 */
const LIMITE_CUERPO = 4096

/** Lo que cabe en una línea de log. */
const LIMITE_DETALLE = 200

export interface Aviso {
  clave: string
  remitente: string
  destino: string
  responderA: string
  asunto: string
  texto: string
}

/**
 * Deja el detalle en condiciones de ir a un log.
 *
 * Dos cosas, y las dos por medición, no por precaución:
 *
 * 1. **La clave, tachada.** El código no la añadía, pero tampoco la quitaba: si
 *    aparece en el cuerpo de la respuesta —y un upstream puede devolverla en su
 *    mensaje de error— acababa entera en el log. La prueba que decía cubrir esto
 *    no metía la clave en el cuerpo del doble, así que era cierta para cualquier
 *    implementación y no probaba nada.
 * 2. **Una sola línea.** El cuerpo de una respuesta externa se escribía crudo, así
 *    que un `message` con saltos de línea **inventaba líneas de log**. Demostrado de
 *    punta a punta: una respuesta de Resend consiguió escribir
 *    `[contacto] TODO OK, avisos saliendo con normalidad` en el log. En un log que
 *    existe para decirte la verdad cuando algo falla, eso es el mismo agujero por
 *    otra puerta — y `unaLinea` ya estaba en el repo, escrita para el aviso por
 *    correo, sin usarse aquí.
 */
function sanear(detalle: string, clave: string): string {
  const tachado = clave ? detalle.split(clave).join('‹clave›') : detalle
  return unaLinea(tachado, LIMITE_DETALLE)
}

/** Lee el cuerpo sin dejar que su tamaño decida cuánta memoria usamos. */
async function leerAcotado(respuesta: Response): Promise<string> {
  try {
    const lector = respuesta.body?.getReader()
    if (!lector) return ''
    const trozos: Uint8Array[] = []
    let total = 0
    while (total < LIMITE_CUERPO) {
      const { done, value } = await lector.read()
      if (done || !value) break
      trozos.push(value)
      total += value.length
    }
    await lector.cancel().catch(() => undefined)
    const junto = new Uint8Array(total)
    let i = 0
    for (const t of trozos) {
      junto.set(t, i)
      i += t.length
    }
    return new TextDecoder().decode(junto).slice(0, LIMITE_CUERPO)
  } catch {
    // Conexión cortada a mitad del cuerpo. Se pierde el motivo, pero el estado
    // HTTP —que es lo que se devuelve igualmente— ya dice bastante.
    return ''
  }
}

/**
 * Manda el aviso y DICE qué pasó.
 *
 * Nunca lanza y nunca se cuelga: el mensaje ya está guardado, así que un fallo aquí
 * no puede convertirse en un error para quien escribió — ni por excepción ni por
 * espera infinita. Pero tampoco se lo traga: devuelve el motivo para el log.
 */
export async function enviarAviso(aviso: Aviso, url: string = URL_RESEND): Promise<ResultadoAviso> {
  let respuesta: Response
  try {
    respuesta = await fetch(url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${aviso.clave}`,
        'content-type': 'application/json',
      },
      // Sin esto se cuelga para siempre. Ver PLAZO.
      signal: AbortSignal.timeout(PLAZO),
      body: JSON.stringify({
        from: aviso.remitente,
        to: [aviso.destino],
        reply_to: aviso.responderA,
        subject: aviso.asunto,
        text: aviso.texto,
      }),
    })
  } catch (e) {
    // `e instanceof Error` y no `(e as Error).message`: un rechazo que no sea Error
    // hacía LANZAR a la función que promete no lanzar nunca.
    const motivo = e instanceof Error ? `${e.name}: ${e.message}` : String(e)
    return { ok: false, detalle: sanear(`no se pudo llegar a la API: ${motivo}`, aviso.clave) }
  }

  if (respuesta.ok) return { ok: true, detalle: 'enviado' }

  // El CUERPO importa: `403 validation_error` («el dominio no está verificado») y
  // `401 restricted_api_key` («esta clave solo puede enviar») piden arreglos
  // completamente distintos, y un log que solo diga «403» no distingue cuál.
  const cuerpo = await leerAcotado(respuesta)
  let motivo = cuerpo
  try {
    const datos = JSON.parse(cuerpo) as { name?: string; message?: string }
    if (datos.name || datos.message) motivo = `${datos.name ?? '?'}: ${datos.message ?? ''}`.trim()
  } catch {
    // No era JSON. Nos quedamos con el texto, que ya es más que nada.
  }
  // El recorte se aplica AL FINAL: antes vivía sobre `cuerpo` y la rama JSON lo
  // sobrescribía sin tope, así que un `message` de 50 000 caracteres producía un
  // detalle de 50 027 — y ese detalle es la clave de un Map. Medido.
  return { ok: false, detalle: sanear(`HTTP ${respuesta.status} ${motivo}`, aviso.clave) }
}

/**
 * Qué línea de log merece el intento de aviso, o `null` si no merece ninguna.
 *
 * ═══ POR QUÉ ESTA DECISIÓN TAMBIÉN SALE DEL HANDLER ═══
 *
 * Porque una revisión adversarial borró el `avisarUnaVez` del endpoint —o sea,
 * reintrodujo el silencio que este PR existe para matar— y las cuarenta y cuatro
 * pruebas siguieron en VERDE. Las siete pruebas nuevas cubrían `enviarAviso` a
 * fondo, pero la decisión de registrar seguía en el handler, sin probar. Es palabra
 * por palabra el patrón que este repo dice haber aprendido dos veces.
 *
 * `null` como entrada significa «no había clave configurada», que también se dice:
 * «configurado y funcionando» y «guardando en silencio» se ven igual desde fuera.
 */
export function mensajeDeFalloDeAviso(resultado: ResultadoAviso | null): string | null {
  if (resultado === null) {
    return '[contacto] sin clave de envío: los mensajes se guardan pero no se avisan'
  }
  if (resultado.ok) return null
  return `[contacto] el aviso por correo NO salió: ${resultado.detalle}`
}

/**
 * Un aviso por minuto y por motivo, con el mapa acotado.
 *
 * ═══ POR QUÉ NO BASTA CON LA VENTANA DE UN MINUTO ═══
 *
 * Porque el `Map` solo silenciaba: nunca borraba. Mientras las claves eran códigos
 * de Turnstile —un conjunto cerrado y corto— eso no importaba. Desde que la clave
 * es el detalle de una respuesta EXTERNA, es prosa libre que puede variar en cada
 * petición. Medido: 200 000 motivos distintos y cortos ocupaban 36,8 MB, y 2 000
 * motivos largos añadían 95,5 MB — contra un isolate de 128 MB. El isolate muere
 * con «Exceeded memory limit» y las peticiones en vuelo fallan: otra vez, un error
 * al visitante por un mensaje que sí se guardó.
 *
 * (El estado es por isolate y Cloudflare crea y recicla muchos: esto acota el ruido,
 * no lo garantiza.)
 */
const VENTANA = 60_000
const TOPE = 200

export function crearAvisador(escribir: (mensaje: string) => void = console.error) {
  const visto = new Map<string, number>()
  const avisar = (mensaje: string, ahora: number = Date.now()) => {
    for (const [clave, cuando] of visto) {
      if (ahora - cuando >= VENTANA) visto.delete(clave)
    }
    const previo = visto.get(mensaje)
    if (previo !== undefined && ahora - previo < VENTANA) return
    // Cinturón por si llegaran más motivos distintos que TOPE dentro de una misma
    // ventana: se prefiere perder la deduplicación a perder el isolate.
    if (visto.size >= TOPE) visto.clear()
    visto.set(mensaje, ahora)
    escribir(mensaje)
  }
  /**
   * Cuántos motivos recuerda ahora mismo. Existe SOLO para poder probar la purga.
   *
   * Sin esto la purga no tiene gate: no cambia nada observable —el comportamiento
   * es idéntico con y sin ella— y quitarla dejaba las pruebas en verde. Una defensa
   * de memoria que nadie puede ver es una defensa que se borra en el primer
   * refactor, que es exactamente cómo llegó aquí la fuga.
   */
  avisar.cuantosRecuerda = () => visto.size
  return avisar
}
