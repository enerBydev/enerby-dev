/**
 * ¿Están vivas las integraciones de las que depende este sitio?
 *
 * ═══ POR QUÉ EXISTE ═══
 *
 * Porque tras rotar un token la única forma de saber si funcionaba era **usarlo**:
 * publicar desde el panel y ver si salía 403. Eso convierte una comprobación de
 * treinta segundos en «prueba a ver», y deja el estado del sistema dependiendo de
 * que alguien se acuerde de intentarlo.
 *
 * Peor: los dos fallos posibles son SILENCIOSOS por diseño. Un token de GitHub sin
 * permiso de escritura no se nota hasta que intentas publicar; una clave de Resend
 * mal puesta no se nota hasta que echas de menos un correo que nunca llegó. Los dos
 * casos ya han pasado en este proyecto.
 *
 * ═══ POR QUÉ NO ESCRIBE NADA PARA COMPROBARLO ═══
 *
 * Porque una comprobación que modifica el estado no se puede ejecutar cuando
 * quieras. GitHub devuelve `permissions.push` en la respuesta de solo lectura del
 * repositorio, que dice exactamente lo que hace falta saber: si ESTE token podría
 * escribir. Resend expone sus dominios, que basta para distinguir «clave inválida»
 * de «dominio sin verificar» — los dos motivos por los que un aviso no sale.
 */

/** Lo que sabemos de una integración, en una línea legible. */
export interface EstadoIntegracion {
  nombre: string
  ok: boolean
  detalle: string
}

const PLAZO = 8000

/**
 * ¿El token de GitHub puede ESCRIBIR en el repositorio del contenido?
 *
 * Un token de solo lectura es el fallo silencioso más caro aquí: el panel deja
 * editar, deja pulsar publicar, y falla al final con «Resource not accessible by
 * personal access token» después de dos minutos de despliegue. Ya pasó.
 */
export async function saludGithub(token: string, repo: string): Promise<EstadoIntegracion> {
  const nombre = 'GitHub'
  if (!token) return { nombre, ok: false, detalle: 'sin token configurado' }
  if (!repo) return { nombre, ok: false, detalle: 'sin repositorio configurado' }

  let r: Response
  try {
    r = await fetch(`https://api.github.com/repos/${repo}`, {
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.github+json',
        'user-agent': 'enerby.dev-panel',
      },
      signal: AbortSignal.timeout(PLAZO),
    })
  } catch (e) {
    const motivo = e instanceof Error ? `${e.name}: ${e.message}` : String(e)
    return { nombre, ok: false, detalle: `no se pudo llegar a la API: ${motivo}`.slice(0, 160) }
  }

  if (r.status === 401)
    return { nombre, ok: false, detalle: 'el token no vale (401): caducado o revocado' }
  if (r.status === 404) {
    return {
      nombre,
      ok: false,
      detalle: 'el token no ve el repositorio (404): ¿le falta acceso a este repo?',
    }
  }
  if (!r.ok) return { nombre, ok: false, detalle: `HTTP ${r.status}` }

  const datos = (await r.json().catch(() => null)) as { permissions?: { push?: boolean } } | null
  const puedeEscribir = datos?.permissions?.push === true
  return {
    nombre,
    ok: puedeEscribir,
    detalle: puedeEscribir
      ? 'puede publicar'
      : 'SOLO LECTURA: publicar devolverá 403. Al token le falta «Contents: Read and write»',
  }
}

/**
 * ¿La clave de Resend puede enviar, y desde un dominio verificado?
 *
 * Las claves «de solo envío» —que son las correctas para esto— no pueden listar
 * dominios, así que un 401 `restricted_api_key` es BUENA señal: significa que la
 * clave vale y tiene el alcance mínimo. Lo que se distingue aquí es eso de una clave
 * inválida, que es un fallo de verdad.
 */
export async function saludResend(clave: string): Promise<EstadoIntegracion> {
  const nombre = 'Resend'
  if (!clave) {
    return { nombre, ok: false, detalle: 'sin clave: los mensajes se guardan pero no se avisan' }
  }

  let r: Response
  try {
    r = await fetch('https://api.resend.com/domains', {
      headers: { authorization: `Bearer ${clave}` },
      signal: AbortSignal.timeout(PLAZO),
    })
  } catch (e) {
    const motivo = e instanceof Error ? `${e.name}: ${e.message}` : String(e)
    return { nombre, ok: false, detalle: `no se pudo llegar a la API: ${motivo}`.slice(0, 160) }
  }

  const cuerpo = (await r.json().catch(() => null)) as {
    name?: string
    data?: { name?: string; status?: string }[]
  } | null

  if (r.status === 401 && cuerpo?.name === 'restricted_api_key') {
    return { nombre, ok: true, detalle: 'clave de solo envío, que es la correcta' }
  }
  if (r.status === 401) return { nombre, ok: false, detalle: 'la clave no vale (401)' }
  if (!r.ok) return { nombre, ok: false, detalle: `HTTP ${r.status} ${cuerpo?.name ?? ''}`.trim() }

  const dominios = cuerpo?.data ?? []
  const verificado = dominios.find((d) => d.status === 'verified')
  if (verificado) return { nombre, ok: true, detalle: `dominio ${verificado.name} verificado` }
  if (dominios.length === 0) return { nombre, ok: false, detalle: 'sin dominios dados de alta' }
  return {
    nombre,
    ok: false,
    detalle:
      `ningún dominio verificado (${dominios.map((d) => `${d.name}: ${d.status}`).join(', ')})`.slice(
        0,
        160,
      ),
  }
}
