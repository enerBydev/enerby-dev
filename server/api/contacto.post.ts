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
 * Un aviso por minuto y por mensaje, no uno por petición.
 *
 * El endpoint es público y no tiene límite de tasa: con la configuración rota y un
 * bot insistiendo, un `console.error` por petición es amplificación de logs gratis
 * para quien la provoque.
 *
 * Pero «una vez y nunca más» borra justo lo que hace falta para diagnosticar un
 * fallo TRANSITORIO: un corte de una hora dejaría una sola línea, sin duración ni
 * frecuencia. Una ventana de un minuto acota el ruido y conserva la forma del
 * problema. (El estado es por isolate, y Cloudflare crea y recicla muchos: esto
 * acota, no garantiza.)
 */
const ultimoAviso = new Map<string, number>()
function avisarUnaVez(mensaje: string) {
  const ahora = Date.now()
  const previo = ultimoAviso.get(mensaje) ?? 0
  if (ahora - previo < 60_000) return
  ultimoAviso.set(mensaje, ahora)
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
  // Se limpian AQUÍ y se usan en los dos sitios —la base y el aviso—: tenerlos
  // limpios en uno y crudos en el otro es como no limpiarlos.
  const empresa = limpiar(cuerpo.empresa, 160)
  const plazo = limpiar(cuerpo.plazo, 80)
  const presupuesto = limpiar(cuerpo.presupuesto, 80)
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
    throw createError({
      statusCode: 400,
      message: 'Cuéntame un poco más: al menos veinte caracteres.',
    })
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
  if (debeCerrarSinSecreto(config.turnstileSecret, import.meta.dev)) {
    avisarUnaVez('[contacto] Sin NUXT_TURNSTILE_SECRET: el formulario se cierra')
    throw createError({
      statusCode: 503,
      message:
        'El formulario está mal configurado por mi parte, no por la tuya. Escríbeme al correo que hay debajo y lo arreglo.',
    })
  }

  if (config.turnstileSecret) {
    const ip = getRequestHeader(evento, 'cf-connecting-ip') ?? ''
    // No se falsifica la forma de la respuesta con un código inventado: un fallo de
    // transporte es `null`, y así el tipo no miente sobre de dónde vino el dato.
    const r = await $fetch<{ success: boolean; 'error-codes'?: string[] }>(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        // `siteverify` responde 400 —no 200— para los errores de clave secreta, y sin
        // esto `$fetch` lanzaría y perdería el cuerpo: la rama de «culpa nuestra»
        // quedaba en código muerto y un despliegue roto decía «vuelve en un minuto»
        // para siempre. Un corte de red de verdad sigue rechazando y dando `null`.
        ignoreResponseError: true,
        body: { secret: config.turnstileSecret, response: cuerpo.turnstile ?? '', remoteip: ip },
      },
    ).catch(() => null)

    if (!r?.success) {
      const codigos = codigosDeRespuesta(r)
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
      empresa || null,
      tipo,
      plazo || null,
      presupuesto || null,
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
        // Los campos YA LIMPIOS, no los crudos: con los crudos se pueden falsificar
        // líneas del aviso metiendo saltos de línea, y un campo enorme puede hacer
        // fallar el envío — cuyo error se traga el `.catch` de abajo, así que el
        // mensaje entraría en la base y nadie se enteraría.
        text: [
          `De: ${nombre} <${correo}>`,
          empresa ? `Empresa: ${empresa}` : null,
          `Tipo: ${tipo}`,
          plazo ? `Plazo: ${plazo}` : null,
          presupuesto ? `Presupuesto: ${presupuesto}` : null,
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
