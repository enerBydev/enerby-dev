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

export interface ResultadoAviso {
  /** ¿Salió el correo? */
  ok: boolean
  /** Qué pasó, en una línea, para el log. Nunca incluye la clave. */
  detalle: string
}

export const URL_RESEND = 'https://api.resend.com/emails'

export interface Aviso {
  clave: string
  remitente: string
  destino: string
  responderA: string
  asunto: string
  texto: string
}

/**
 * Manda el aviso y DICE qué pasó.
 *
 * Nunca lanza: un fallo aquí no debe tumbar la petición, porque el mensaje ya está
 * guardado y devolver un error después de guardar haría que la persona escribiera
 * dos veces. Pero tampoco se lo traga: devuelve el motivo para que quede en el log.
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
      body: JSON.stringify({
        from: aviso.remitente,
        to: [aviso.destino],
        reply_to: aviso.responderA,
        subject: aviso.asunto,
        text: aviso.texto,
      }),
    })
  } catch (e) {
    return { ok: false, detalle: `no se pudo llegar a la API: ${(e as Error).message}` }
  }

  if (respuesta.ok) return { ok: true, detalle: 'enviado' }

  // El CUERPO importa: `403 validation_error` («el dominio no está verificado») y
  // `401 restricted_api_key` («esta clave solo puede enviar») piden arreglos
  // completamente distintos, y un log que solo diga «403» no distingue cuál.
  const cuerpo = await respuesta.text().catch(() => '')
  let motivo = cuerpo.slice(0, 200)
  try {
    const datos = JSON.parse(cuerpo) as { name?: string; message?: string }
    if (datos.name || datos.message) motivo = `${datos.name ?? '?'}: ${datos.message ?? ''}`.trim()
  } catch {
    // No era JSON. Nos quedamos con el texto recortado, que ya es más que nada.
  }
  return { ok: false, detalle: `HTTP ${respuesta.status} ${motivo}` }
}
