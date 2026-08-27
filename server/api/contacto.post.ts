/**
 * El formulario de Servicios.
 *
 * ═══ POR QUÉ EXISTE, SI YA HAY UN CORREO ═══
 *
 * Porque no son la misma persona. A un reclutador el correo le sobra: escribe
 * desde su buzón a propósito, porque necesita el hilo para reenviarlo al equipo.
 * A un cliente con un proyecto en la cabeza, un correo en blanco le intimida —no
 * sabe qué contar ni en qué orden— y estos campos son el guion que le falta. Por
 * eso el formulario está en Servicios y NO en Contrátame.
 *
 * ═══ QUÉ PASA CON UN MENSAJE ═══
 *
 * 1. Turnstile lo valida contra el bot (sin puzles y sin cookie de seguimiento).
 * 2. Se guarda en D1, que es el registro: aunque el aviso falle, el mensaje NO se
 *    pierde y el panel lo enseña.
 * 3. Si hay clave de envío configurada, se avisa por correo.
 *
 * Ese orden importa. Al revés —avisar y luego guardar— un fallo al guardar
 * dejaría un aviso sin mensaje detrás. Guardar primero hace que el peor caso sea
 * «te enteras tarde», no «se perdió».
 */

interface Cuerpo {
  nombre?: string
  correo?: string
  empresa?: string
  tipo?: string
  plazo?: string
  presupuesto?: string
  mensaje?: string
  turnstile?: string
  /** Campo trampa: invisible para una persona, irresistible para un bot simple. */
  sitioWeb?: string
}

const TIPOS = ['sitio', 'app', 'api', 'automatizacion', 'rendimiento', 'infra', 'otro']
const LARGO_MAX = 4000

/**
 * Un aviso por isolate, no uno por petición.
 *
 * El endpoint es público y no tiene límite de tasa: con la configuración rota y un
 * bot insistiendo, un `console.error` por petición es amplificación de logs gratis
 * para quien la provoque. Lo que importa es enterarse, no contar cuántas veces.
 */
let yaAvisado = ''
function avisarUnaVez(mensaje: string) {
  if (yaAvisado === mensaje) return
  yaAvisado = mensaje
  console.error(mensaje)
}

function limpiar(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

export default defineEventHandler(async (evento) => {
  const cuerpo = await readBody<Cuerpo>(evento)

  // El honeypot se comprueba ANTES que nada y responde como si todo hubiera ido
  // bien: decirle a un bot que lo has detectado solo le enseña a evitarlo.
  if (limpiar(cuerpo.sitioWeb, 200)) {
    return { ok: true }
  }

  const nombre = limpiar(cuerpo.nombre, 120)
  const correo = limpiar(cuerpo.correo, 200)
  const mensaje = limpiar(cuerpo.mensaje, LARGO_MAX)
  const tipo = TIPOS.includes(limpiar(cuerpo.tipo, 40)) ? limpiar(cuerpo.tipo, 40) : 'otro'

  if (!nombre || !correo || !mensaje) {
    throw createError({ statusCode: 400, message: 'Faltan el nombre, el correo o el mensaje.' })
  }
  // Validación deliberadamente laxa: la única forma de saber que un correo existe
  // es escribirle. Una expresión estricta rechaza direcciones válidas y raras, y
  // eso es peor que aceptar una inválida.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) {
    throw createError({ statusCode: 400, message: 'Ese correo no parece válido.' })
  }
  if (mensaje.length < 20) {
    throw createError({ statusCode: 400, message: 'Cuéntame un poco más: al menos veinte caracteres.' })
  }

  const config = useRuntimeConfig(evento)
  const entorno = (evento.context.cloudflare?.env ?? {}) as {
    CONTACTO?: D1Database
  }

  // ── 1. Turnstile ───────────────────────────────────────────────────────────
  //
  // SIN SECRETO SE CIERRA, no se pasa de largo. La versión anterior envolvía todo
  // esto en `if (config.turnstileSecret)`, así que un despliegue al que le faltara
  // la variable —un preview, una configuración a medias— aceptaba cualquier envío
  // sin antibot y lo escribía en la MISMA base de producción, porque el binding de
  // D1 no está separado por entorno. No daba error, ni log, ni 503: salía 200.
  //
  // Y el comentario de esa versión decía cubrir «un entorno sin la variable», que
  // era justo el caso que dejaba abierto. Un comentario que da falsa confianza
  // sobre una rama que no existe es peor que no tener comentario.
  //
  // En desarrollo local sí se salta: ahí no hay secreto y exigirlo haría imposible
  // trabajar el formulario.
  if (!config.turnstileSecret) {
    if (!import.meta.dev) {
      avisarUnaVez('[contacto] Sin NUXT_TURNSTILE_SECRET: el formulario se cierra')
      throw createError({
        statusCode: 503,
        message:
          'El formulario está mal configurado por mi parte, no por la tuya. Escríbeme al correo que hay debajo y lo arreglo.',
      })
    }
  } else {
    const ip = getRequestHeader(evento, 'cf-connecting-ip') ?? ''
    // No se falsifica la forma de la respuesta con un código inventado: un fallo de
    // transporte es `null`, y así el tipo no miente sobre de dónde vino el dato.
    const r = await $fetch<{ success: boolean; 'error-codes'?: string[] }>(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        body: { secret: config.turnstileSecret, response: cuerpo.turnstile ?? '', remoteip: ip },
      },
    ).catch(() => null)

    if (!r?.success) {
      const codigos = r ? (r['error-codes'] ?? []) : ['sin-respuesta']
      const fallo = clasificarFalloTurnstile(codigos)

      if (fallo.registrar) {
        // Una vez por isolate: este endpoint es público y sin límite de tasa, así
        // que con la configuración rota y un bot insistiendo serían logs infinitos.
        avisarUnaVez(`[contacto] Turnstile rechazó: ${codigos.join(', ') || '(sin códigos)'}`)
      }
      if (fallo.reintentarEn) {
        // Sin esto, el reintento de un navegador o de un monitor es adivinanza.
        setHeader(evento, 'retry-after', String(fallo.reintentarEn))
      }
      throw createError({ statusCode: fallo.statusCode, message: fallo.message })
    }
  }

  // ── 2. Guardar ─────────────────────────────────────────────────────────────
  if (!entorno.CONTACTO) {
    throw createError({
      statusCode: 503,
      message: 'El formulario no está disponible ahora mismo. Escríbeme por correo.',
    })
  }

  const creado = new Date().toISOString()
  await entorno.CONTACTO.prepare(
    `INSERT INTO mensajes (creado, nombre, correo, empresa, tipo, plazo, presupuesto, mensaje, origen, ip_pais)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      creado,
      nombre,
      correo,
      limpiar(cuerpo.empresa, 160) || null,
      tipo,
      limpiar(cuerpo.plazo, 80) || null,
      limpiar(cuerpo.presupuesto, 80) || null,
      mensaje,
      getRequestHeader(evento, 'referer') ?? null,
      getRequestHeader(evento, 'cf-ipcountry') ?? null,
    )
    .run()

  // ── 3. Avisar, si se puede ─────────────────────────────────────────────────
  // Un fallo aquí NO tumba la petición: el mensaje ya está guardado y el panel lo
  // enseña. Devolver un error después de guardar haría que la persona escribiera
  // dos veces.
  if (config.resendKey && config.public.correoAviso) {
    await $fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${config.resendKey}` },
      body: {
        from: `enerby.dev <${config.public.correoAviso}>`,
        to: [config.public.correoAviso],
        reply_to: correo,
        subject: `[enerby.dev] ${tipo} · ${nombre}`,
        text: [
          `De: ${nombre} <${correo}>`,
          cuerpo.empresa ? `Empresa: ${cuerpo.empresa}` : null,
          `Tipo: ${tipo}`,
          cuerpo.plazo ? `Plazo: ${cuerpo.plazo}` : null,
          cuerpo.presupuesto ? `Presupuesto: ${cuerpo.presupuesto}` : null,
          '',
          mensaje,
        ]
          .filter(Boolean)
          .join('\n'),
      },
    }).catch(() => undefined)
  }

  return { ok: true }
})
