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

import { servicios } from '../../app/data/servicios'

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

/**
 * Los tipos válidos SE DERIVAN del catálogo de servicios, no se escriben aparte.
 *
 * ═══ EL DEFECTO QUE ESTO CIERRA ═══
 *
 * Había dos listas y no coincidían. El `<select>` del formulario se pinta desde
 * `app/data/servicios.ts` —claves `web`, `app`, `api`, `auto`, `perf`, `infra`— y
 * aquí estaba escrita a mano otra distinta: `sitio`, `automatizacion`,
 * `rendimiento`. Tres de las seis opciones no casaban, así que quien elegía «Sitio
 * web a medida», «Automatización de procesos» o «Rendimiento y rescate» acababa
 * guardado como **«otro»**, en la base y en el aviso por correo, sin que nada
 * fallara.
 *
 * Es el peor tipo de fallo: silencioso, en el dato, y con las dos mitades
 * pareciendo correctas por separado. Lo reportó Rene mirando un mensaje real, y se
 * confirmó comparando las dos listas: `tipo: "otro"` con seis opciones disponibles.
 *
 * Derivarlo elimina la clase entera. Si mañana se añade un servicio, el endpoint lo
 * acepta el mismo día — y si alguien cambia una clave, no hay una segunda lista que
 * se quede atrás en silencio.
 */
const TIPOS = [...servicios.map((s) => s.clave), 'otro']
const LARGO_MAX = 4000

/**
 * Un aviso por minuto y por motivo.
 *
 * El endpoint es público y no tiene límite de tasa: con la configuración rota y un
 * bot insistiendo, un `console.error` por petición es amplificación de logs gratis
 * para quien la provoque. Pero «una vez y nunca más» borra justo lo que hace falta
 * para diagnosticar un fallo transitorio, así que la ventana es de un minuto.
 *
 * Vive en `server/utils/aviso.ts` —con su mapa acotado y sus pruebas— desde que se
 * midió que podía crecer sin límite: su clave dejó de ser un código de un conjunto
 * cerrado y pasó a ser el detalle de una respuesta externa.
 */
const avisarUnaVez = crearAvisador()

/**
 * Lo más grande que puede pesar un envío legítimo, con mucho margen.
 *
 * El mayor cuerpo posible con los topes actuales —mensaje 4000, más todos los demás
 * campos al máximo— no llega a 5 KB. Sesenta y cuatro es doce veces eso.
 *
 * Sin este tope, `readBody` bufferizaba y parseaba el cuerpo ENTERO como primera
 * instrucción, antes del honeypot, de la validación y de Turnstile. Medido en
 * producción: un POST de 20 MB se parseó completo y tardó 1,3 s en ser rechazado —
 * por el motivo equivocado, además. Es trabajo regalado a quien lo pida.
 */
const CUERPO_MAX = 64 * 1024

export default defineEventHandler(async (evento) => {
  // ═══ EL TOPE SE APLICA AL FLUJO, NO A LO QUE EL CLIENTE DECLARE ═══
  //
  // La primera versión solo miraba `content-length`. Sin esa cabecera,
  // `Number(undefined ?? 0)` es 0 y el tope no se aplicaba — y **en HTTP/2 y HTTP/3
  // esa cabecera es opcional por especificación**. Medido contra workerd con el
  // mismo cuerpo y dos framings: con `Content-Length`, 413 en 3 ms; con
  // `Transfer-Encoding: chunked`, HTTP 200 y fila escrita en D1, también con 5, 20,
  // 30 y 60 MB. Y contra el sitio vivo, un POST HTTP/2 sin `content-length` llegaba
  // al handler. El tope solo protegía del atacante que se autodelata.
  const declarado = Number(getRequestHeader(evento, 'content-length'))
  if (Number.isFinite(declarado) && declarado > CUERPO_MAX) {
    throw createError({ statusCode: 413, message: 'El mensaje es demasiado grande.' })
  }

  // Y siempre, se cuenta lo que de verdad llega.
  // `getRequestWebStream` es la utilidad de h3 para esto. `evento.web?.request?.body`
  // no existe en este runtime: se probó, y el gate lo cazó devolviendo 200.
  const flujo = getRequestWebStream(evento)
  let crudo: string | null = null
  if (flujo) {
    const lector = flujo.getReader()
    const trozos: Uint8Array[] = []
    let total = 0
    try {
      for (;;) {
        const { done, value } = await lector.read()
        if (done) break
        if (!value) continue
        total += value.byteLength
        if (total > CUERPO_MAX) {
          await lector.cancel().catch(() => undefined)
          throw createError({ statusCode: 413, message: 'El mensaje es demasiado grande.' })
        }
        trozos.push(value)
      }
    } finally {
      await lector.cancel().catch(() => undefined)
    }
    const junto = new Uint8Array(total)
    let i = 0
    for (const t of trozos) {
      junto.set(t, i)
      i += t.length
    }
    crudo = new TextDecoder().decode(junto)
  }

  // ═══ UN CUERPO QUE NO ES UN OBJETO NO PUEDE TUMBAR EL ENDPOINT ═══
  //
  // `readBody` devuelve `undefined` con cuerpo vacío y `null` con el literal `null`.
  // La línea siguiente —el honeypot— desreferenciaba sin comprobar, así que la
  // petición MÁS BARATA QUE EXISTE (cero bytes, sin content-type) producía un
  // TypeError, un 500 sin manejar y una traza completa en el log. Medido en
  // producción el 2026-08-27: `curl -X POST https://enerby.dev/api/contacto` sin
  // cuerpo devolvía HTTP 500.
  //
  // Y lo peor no es el 500: es que esquivaba por completo el `avisarUnaVez` que
  // existe justamente para que este endpoint público no sea amplificación de logs
  // gratis. Una traza por petición, sin ventana ni deduplicación.
  // Se parsea lo ya leído; `readBody` solo entra si no hubo flujo que leer (que en
  // workerd no pasa, pero el tipo lo permite y un `undefined` silencioso aquí sería
  // volver a abrir la puerta).
  const leido =
    crudo !== null
      ? ((() => {
          try {
            return JSON.parse(crudo) as Cuerpo
          } catch {
            return null
          }
        })() as Cuerpo | null)
      : await readBody<Cuerpo>(evento).catch(() => null)
  if (!leido || typeof leido !== 'object' || Array.isArray(leido)) {
    throw createError({ statusCode: 400, message: 'El cuerpo del mensaje no es válido.' })
  }
  const cuerpo = leido

  // El honeypot se comprueba ANTES que nada y responde como si todo hubiera ido
  // bien: decirle a un bot que lo has detectado solo le enseña a evitarlo.
  if (limpiar(cuerpo.sitioWeb, 200)) {
    return { ok: true }
  }

  // De una línea todos los que se pintan como una línea del aviso. `nombre` además
  // va en el ASUNTO, donde un CRLF es un intento de inyección de cabecera.
  const nombre = unaLinea(cuerpo.nombre, 120)
  const correo = unaLinea(cuerpo.correo, 200)
  const mensaje = limpiar(cuerpo.mensaje, LARGO_MAX)
  // Se limpian AQUÍ y se usan en los dos sitios —la base y el aviso—: tenerlos
  // limpios en uno y crudos en el otro es como no limpiarlos.
  const empresa = unaLinea(cuerpo.empresa, 160)
  const plazo = unaLinea(cuerpo.plazo, 80)
  const presupuesto = unaLinea(cuerpo.presupuesto, 80)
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
    // La llamada vive en `server/utils/turnstile.ts` para que se pueda PROBAR: es
    // donde estaba el defecto —`siteverify` responde 400 y el cuerpo se perdía— y
    // aquí, en línea, no había forma de ejercitarla sin romper producción.
    const { exito, codigos, hostname } = await verificarToken(
      config.turnstileSecret,
      cuerpo.turnstile ?? '',
      ip,
    )

    // Un token válido resuelto en OTRO sitio no vale aquí. El widget admite
    // `localhost` para poder desarrollar, así que sin esta comprobación un token
    // conseguido en una página propia del atacante pasaría como si viniera de
    // enerby.dev. Es la comprobación que Cloudflare documenta y que faltaba.
    if (exito && !hostAceptable(hostname, import.meta.dev, config.hostsTurnstile)) {
      avisarUnaVez(
        `[contacto] token de Turnstile resuelto en un host ajeno: ${unaLinea(hostname, 60)}`,
      )
      throw createError({
        statusCode: 400,
        message: 'No se pudo verificar que no eres un bot. Recarga la página e inténtalo otra vez.',
      })
    }

    if (!exito) {
      const fallo = clasificarFalloTurnstile(codigos)

      if (fallo.registrar) {
        // Una vez por isolate: este endpoint es público y sin límite de tasa, así
        // que con la configuración rota y un bot insistiendo serían logs infinitos.
        avisarUnaVez(`[contacto] Turnstile rechazó: ${codigos.join(', ') || '(sin códigos)'}`)
      }
      if (fallo.reintentarEn) {
        // Sin esto, el reintento de un navegador o de un monitor es adivinanza.
        setHeader(evento, 'retry-after', fallo.reintentarEn)
      }
      throw createError({ statusCode: fallo.statusCode, message: fallo.message })
    }
  }

  // ── 2. Guardar ─────────────────────────────────────────────────────────────
  //
  // La base se PIDE, no se coge del entorno: `baseParaEscribir` comprueba que este
  // despliegue puede escribir en ella y lanza el 503 si no. Ver `utils/entorno.ts`.
  const base = await baseParaEscribir(evento, entorno.CONTACTO)

  const creado = new Date().toISOString()
  await base
    .prepare(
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
      // Acotados como todo lo demás. Iban CRUDOS de la cabecera a la base: un
      // `Referer` de 60 KB escribía 60 KB en la columna, y `origen` ni siquiera se
      // lee en el panel — peso muerto elegido por quien envía. Todos los demás
      // campos tenían tope desde el principio; estos dos se habían quedado fuera.
      unaLinea(getRequestHeader(evento, 'referer'), 300) || null,
      unaLinea(getRequestHeader(evento, 'cf-ipcountry'), 2) || null,
    )
    .run()

  // ── 3. Avisar, si se puede ─────────────────────────────────────────────────
  //
  // Un fallo aquí NO tumba la petición: el mensaje ya está guardado y el panel lo
  // enseña. Devolver un error después de guardar haría que la persona escribiera
  // dos veces.
  //
  // Pero SÍ SE DICE. La versión anterior terminaba en `.catch(() => undefined)` y el
  // fallo era invisible: los mensajes se guardaban, el aviso no salía, y nadie se
  // enteraba. Medido el 2026-08-27, con la clave recién puesta y el dominio todavía
  // sin verificar en Resend, la API responde 403 `validation_error` — o sea que el
  // caso no era hipotético, era el estado real del despliegue.
  // `correoRemitente` entra en el guardia: sin él se intentaría el envío igual, con
  // un `from` que dice «<undefined>», y Resend lo rechazaría con un 422 que solo se
  // ve en el log del worker.
  const hayADondeAvisar = Boolean(
    config.resendKey && config.public.correoAviso && config.correoRemitente,
  )
  const tarea = hayADondeAvisar
    ? enviarAviso(
        {
          clave: config.resendKey,
          // La URL sale de la configuración para poder apuntarla a un doble y probar
          // el CABLEADO en workerd, no solo la función suelta.
          // ── DE QUIÉN PARECE VENIR ────────────────────────────────────────
          //
          // Antes el remitente y el destino eran la MISMA dirección, así que el
          // aviso aparecía en la bandeja como un correo enviado por uno mismo: sin
          // remitente reconocible, y sin decir de un vistazo quién escribió.
          //
          // Ahora sale de un buzón distinto y lleva el nombre de quien escribe.
          // Ese nombre viene de un formulario público, o sea de un desconocido, y
          // acaba dentro de una cabecera: va por `nombreParaCabecera`, que es una
          // lista BLANCA —letras, marcas, dígitos y `' - &`; todo lo demás pasa a
          // espacio—. La primera versión era una lista negra de los `specials` de
          // RFC 5322 y la derrotaron trece vectores: el porqué está en
          // `server/utils/texto.ts` y merece leerse antes de «simplificarla».
          //
          // El respaldo no es cosmético: un nombre visible vacío es un 422 de
          // Resend, y un 422 es un aviso que no llega.
          remitente: `${nombreParaCabecera(nombre) || 'Formulario'} vía enerby.dev <${config.correoRemitente}>`,
          destino: config.public.correoAviso,
          responderA: correo,
          asunto: `[enerby.dev] ${tipo} · ${nombre}`,
          // Los campos pasados por `unaLinea`, que SÍ borra los saltos internos: con
          // los crudos se falsifican líneas del aviso, y con `limpiar` a secas
          // también, porque `trim` solo toca los extremos. `mensaje` va al final y sin
          // aplanar, que para eso es el mensaje.
          texto: [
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
        config.resendUrl || undefined,
      )
    : Promise.resolve(null)

  const registrar = tarea.then((resultado) => {
    const linea = mensajeDeFalloDeAviso(resultado)
    if (linea) avisarUnaVez(linea)
  })

  // El visitante no espera al correo. Medido: con `await`, la respuesta tardaba
  // exactamente lo que tardara Resend —9 s de Resend eran 9 s de espera— por un
  // mensaje que ya estaba guardado. `waitUntil` deja la tarea viva tras responder.
  // Si no existiera (desarrollo local, otro runtime), se espera: es preferible una
  // respuesta lenta a perder el aviso.
  const contexto = evento.context.cloudflare?.context
  if (contexto?.waitUntil) contexto.waitUntil(registrar)
  else await registrar

  return { ok: true }
})
