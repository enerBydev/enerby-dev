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
import type { D1Database } from './d1'

/**
 * Los hosts que sirven el despliegue de PRODUCCIÓN.
 *
 * `enerbydev.pages.dev` sin subdominio también lo es: Pages sirve ahí el build de
 * producción. Los previews llevan siempre un prefijo (`<hash>.` o `<rama>.`).
 */
const HOSTS_DE_PRODUCCION = ['enerby.dev', 'www.enerby.dev', 'enerbydev.pages.dev']

export function esHostDeProduccion(host: string | undefined): boolean {
  if (!host) return false
  // `getRequestHost` incluye el puerto, y en desarrollo siempre lo hay.
  return HOSTS_DE_PRODUCCION.includes(host.split(':')[0]!.toLowerCase())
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
export function motivoParaNoEscribir(
  esProduccion: boolean,
  entornoBase: string | null,
): string {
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
