/**
 * ¿Está este despliegue escribiendo en la base que le toca?
 *
 * ═══ POR QUÉ EXISTE, Y POR QUÉ NO BASTABA LA CONFIGURACIÓN ═══
 *
 * El entorno `preview` de Pages compartía el `database_id` con producción, así que
 * cualquier rama publicada —y se publican TODAS— escribía en el registro real de
 * mensajes de clientes. Se arregló creando una base aparte y declarándola en
 * `wrangler.toml`.
 *
 * Y se deshizo solo dieciséis minutos después.
 *
 * La causa es cómo funciona Pages: con un fichero de configuración presente, la
 * configuración del proyecto se deriva del `wrangler.toml` **de la rama que se
 * construye**, en cada build. Una rama que no lleve `[env.preview]` cae al bloque
 * de nivel superior —que es producción— y de paso sobrescribe la del proyecto. O
 * sea que el arreglo solo protege a la rama que lo lleva encima, y basta con
 * empujar cualquiera de las otras para revertirlo. Medido: un push a la rama del
 * menú móvil dejó preview apuntando otra vez a `da82be93`.
 *
 * De ahí este archivo. La única defensa que ningún push puede deshacer es que la
 * BASE diga quién es y el código lo compruebe. Cada base lleva una fila
 * `meta(entorno)`, y aquí se comprueba que cuadre con el host que atiende.
 *
 * ═══ EL REPARTO DE RIESGO NO ES SIMÉTRICO, A PROPÓSITO ═══
 *
 * Fuera de producción se falla CERRADO: si la base no se declara `preview`, no se
 * escribe. Incluye el caso de que la tabla no exista, que es justo lo que pasa
 * cuando alguien apunta a una base recién creada sin marcarla.
 *
 * En producción NO se falla cerrado por una tabla ausente: tumbar el formulario
 * real por un centinela sería peor que el problema que evita. Solo se rechaza el
 * caso inequívoco —la base dice ser de `preview`—, porque ahí los mensajes de
 * clientes estarían cayendo en una base de usar y tirar.
 */

import { crearAvisador } from './aviso.ts'
import type { D1Database } from './d1.ts'
import { HOSTS_PROPIOS, normalizarHost } from './turnstile.ts'

/**
 * Los hosts que sirven el despliegue de PRODUCCIÓN.
 *
 * `enerbydev.pages.dev` sin subdominio también lo es: Pages sirve ahí el build de
 * producción. Los previews llevan siempre un prefijo (`<hash>.` o `<rama>.`).
 *
 * SALE DE `turnstile.ts` A PROPÓSITO, en vez de repetirse aquí. Eran dos copias
 * literales de la misma lista, y añadir un dominio a Pages actualizando solo una
 * de las dos da exactamente el fallo que este archivo existe para evitar: el
 * dominio nuevo no se reconoce como producción, `motivoParaNoEscribir` devuelve
 * motivo, y TODO visitante real recibe un 503.
 */
export function esHostDeProduccion(host: string | undefined): boolean {
  if (!host) return false
  // `getRequestHost` incluye el puerto, y en desarrollo siempre lo hay.
  // La MISMA normalización que `hostAceptable`, y por eso sale de un sitio: dos
  // funciones que comparan hosts normalizando distinto son dos definiciones de «el
  // mismo sitio». Medido antes de unificar: ésta aceptaba `enerby.dev.` con punto
  // final y la otra lo rechazaba, sobre el mismo tráfico.
  return HOSTS_PROPIOS.includes(normalizarHost(host))
}

/** Lo que la propia base dice ser, o `null` si no lo dice. */
export async function entornoDeLaBase(bd: D1Database): Promise<string | null> {
  try {
    const fila = await bd.prepare("SELECT valor FROM meta WHERE clave = 'entorno'").first()
    const v = (fila as { valor?: unknown } | null)?.valor
    return typeof v === 'string' && v ? v : null
  } catch {
    // La tabla puede no existir: es un dato que falta, no un error que propagar.
    return null
  }
}

/**
 * El motivo por el que NO se debe escribir, o cadena vacía si se puede.
 *
 * Devuelve texto y no un booleano porque el motivo va al log, y un centinela que
 * solo dice «no» obliga a adivinar cuál de los dos casos es.
 */
export function motivoParaNoEscribir(esProduccion: boolean, entornoBase: string | null): string {
  if (esProduccion) {
    return entornoBase === 'preview'
      ? 'el despliegue de producción está apuntado a la base de PREVIEW'
      : ''
  }
  if (entornoBase === 'preview') return ''
  return entornoBase
    ? `un despliegue de preview está apuntado a la base «${entornoBase}»`
    : 'un despliegue de preview está apuntado a una base que no se declara de preview'
}

/**
 * La base a la que ESTE despliegue puede escribir, o un 503.
 *
 * ═══ POR QUÉ ES UNA PUERTA Y NO DOS LÍNEAS COPIADAS ═══
 *
 * Porque ya se olvidó una vez. La primera versión del centinela comprobaba el
 * entorno dentro de `contacto.post.ts`, y `panel/api/leido.post.ts` —el otro
 * escritor a D1 del proyecto— seguía haciendo su `UPDATE` sin pasar por él.
 * Medido en la misma corrida: `/api/contacto` daba 503 y `/panel/api/leido`
 * devolvía 200 marcando como leída una fila de un cliente real.
 *
 * Con una puerta que DEVUELVE el binding, una escritura nueva no puede olvidarse
 * del centinela: para escribir hay que pedirle la base a esto.
 */
// Propio, no el del endpoint de contacto: este mensaje es de otra clase y no debe
// consumir la ventana del otro. Un endpoint público sin límite de tasa no puede ser
// amplificación de logs gratis, y esto se dispara en cada intento de escritura.
const avisarUnaVez = crearAvisador()

export async function baseParaEscribir(
  evento: Parameters<typeof getRequestHost>[0],
  bd: D1Database | undefined,
): Promise<D1Database> {
  if (!bd) {
    throw createError({
      statusCode: 503,
      message: 'El formulario no está disponible ahora mismo. Escríbeme por correo.',
    })
  }
  const motivo = motivoParaNoEscribir(
    esHostDeProduccion(getRequestHost(evento)),
    await entornoDeLaBase(bd),
  )
  if (motivo) {
    avisarUnaVez(`[base] NO se escribió: ${motivo}`)
    throw createError({
      statusCode: 503,
      message: 'El formulario no está disponible ahora mismo. Escríbeme por correo.',
    })
  }
  return bd
}
