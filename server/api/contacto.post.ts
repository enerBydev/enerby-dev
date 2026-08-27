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
  if (config.turnstileSecret) {
    const ip = getRequestHeader(evento, 'cf-connecting-ip') ?? ''
    const r = await $fetch<{ success: boolean; 'error-codes'?: string[] }>(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        body: { secret: config.turnstileSecret, response: cuerpo.turnstile ?? '', remoteip: ip },
      },
    ).catch(() => ({ success: false, 'error-codes': ['sin-respuesta'] }) as {
      success: boolean
      'error-codes'?: string[]
    })

    if (!r.success) {
      const codigos = r['error-codes'] ?? []

      // ═══ NO CULPAR AL VISITANTE DE UN FALLO NUESTRO ═══
      //
      // `invalid-input-secret` significa que la clave secreta de ESTE despliegue no
      // es la del widget — una rotación a medias, un entorno sin la variable. En ese
      // caso fallan TODOS los envíos, y decirle a cada persona «no pudimos verificar
      // que no eres un bot» convierte una configuración rota en una acusación, y en
      // un fallo que nadie reporta porque parece culpa suya.
      //
      // Se distingue: 503 (esto está roto, no tú) con la salida por correo a mano.
      if (codigos.includes('invalid-input-secret')) {
        console.error('[contacto] La clave secreta de Turnstile no es la del widget')
        throw createError({
          statusCode: 503,
          message:
            'El formulario está mal configurado por mi parte, no por la tuya. Escríbeme al correo que hay debajo y lo arreglo.',
        })
      }

      // `timeout-or-duplicate`: el token caducó (dura cinco minutos) o ya se usó.
      // Reintentar SÍ sirve, y decirlo evita que alguien se rinda al primer intento.
      if (codigos.includes('timeout-or-duplicate')) {
        throw createError({
          statusCode: 400,
          message: 'La verificación caducó. Vuelve a enviarlo: se renueva sola.',
        })
      }

      throw createError({
        statusCode: 400,
        message: 'No se pudo verificar que no eres un bot. Recarga la página e inténtalo otra vez.',
      })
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
