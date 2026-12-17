/**
 * Publicar en el repositorio sin pisar lo que otro escribió mientras editabas.
 *
 * ═══ EL DEFECTO QUE CIERRA ═══
 *
 * El panel leía el contenido, lo editabas, y al publicar se hacía un commit con
 * lo que hubiera en memoria. Entre leer y publicar no había ninguna comprobación
 * de que la rama siguiera donde la dejaste: otra publicación (tuya en otra
 * pestaña, o de un workflow) podía haber empujado, y este commit la deshacía en
 * silencio. El PATCH sin force no bastaba: se creaba un commit NUEVO con el
 * árbol viejo encima, que es un fast-forward perfectamente válido y borra lo
 * ajeno sin que GitHub se queje.
 *
 * ═══ QUÉ SE COMPRUEBA, Y EN QUÉ ORDEN ═══
 *
 * 1. La rama sigue en `baseSha`, la punta que el panel cargó.
 * 2. Cada archivo que se va a escribir sigue teniendo la huella canónica que se
 *    leyó. La rama puede no haberse movido y el archivo sí (un push forzado, o
 *    una lectura vieja de la caché del panel).
 * 3. El commit se apoya en `baseSha`, no en lo que la rama diga ahora.
 * 4. Se mueve la rama SIN force. Si aun así perdió la carrera entre el punto 1 y
 *    el 4, GitHub devuelve 422 y aquí se traduce a 409.
 *
 * Cualquier discrepancia es un 409 con un mensaje que dice qué pasó y qué hacer.
 * NUNCA se reintenta ni se fuerza: el trabajo ajeno no se pisa, se recarga.
 *
 * ═══ POR QUÉ ES UN MÓDULO APARTE ═══
 *
 * Porque la carrera de dos publicaciones no se puede provocar a mano contra
 * GitHub, y lo que no se prueba se afirma. Aquí la API entra INYECTADA
 * (`LlamarGitHub`), así que las pruebas montan un GitHub falso en memoria y
 * ejecutan dos publicaciones a la vez sin workerd ni red. `panel.ts` pone el
 * `$fetch` real y traduce esto a errores de h3.
 */

import type { EstadoPipeline, LockPipeline, Plan } from '../../app/cv/traduccion/pipeline.ts'
import { diffUnidad, unidadesRevisables } from '../../app/cv/traduccion/pipeline.ts'
import { hashUnidad, serializarAgregadoCV } from '../../app/data/cv-esquema.ts'

/** Un archivo ya serializado, listo para el árbol de git. */
export interface ArchivoAEscribir {
  /** Ruta desde la raíz del repositorio, p. ej. `content/cv/es.json`. */
  ruta: string
  /** El contenido ya serializado. */
  texto: string
}

/**
 * Lo que el panel leyó al cargar: de dónde partió y cómo estaban los archivos.
 *
 * Las huellas son las del CONTENIDO canonizado (claves ordenadas), no las del
 * texto: un archivo reformateado no es un cambio de contenido, y un objeto
 * reconstruido que pierda una clave sí cambia la huella.
 */
export interface LecturaDelPanel {
  baseSha: string
  huellas: Record<string, string>
}

export interface PeticionGitHub {
  metodo: 'GET' | 'POST' | 'PATCH'
  /** Ruta relativa al repositorio: `/git/ref/heads/develop`. */
  ruta: string
  cuerpo?: unknown
}

/**
 * Lo que devuelve la API. `estado` es el HTTP: 200 para cualquier 2xx (el
 * adaptador de `panel.ts` no distingue 200 de 201, no aporta nada aquí) y el
 * código real para un error.
 */
export interface RespuestaGitHub {
  estado: number
  datos: unknown
}

export type LlamarGitHub = (peticion: PeticionGitHub) => Promise<RespuestaGitHub>

/** Un fallo que el endpoint convierte en su HTTP: 409 si es un choque, 502 si es GitHub. */
export class ErrorDePublicacion extends Error {
  readonly estado: number

  constructor(estado: number, mensaje: string) {
    super(mensaje)
    this.name = 'ErrorDePublicacion'
    this.estado = estado
  }
}

const corto = (sha: string) => (sha ? sha.slice(0, 7) : '(desconocido)')

const objeto = (dato: unknown): Record<string, unknown> =>
  dato && typeof dato === 'object' ? (dato as Record<string, unknown>) : {}

/** La huella de un archivo del repositorio, o un valor que nunca casa con una real. */
async function huellaDeArchivo(texto: string | null): Promise<string> {
  if (texto === null) return 'ausente'
  try {
    return await hashUnidad(JSON.parse(texto))
  } catch {
    return 'ilegible'
  }
}

/** Lee un archivo del repositorio en un commit. `null` si no existe. */
async function leerArchivo(
  llamar: LlamarGitHub,
  ruta: string,
  ref: string,
): Promise<string | null> {
  const r = await llamar({ metodo: 'GET', ruta: `/contents/${ruta}?ref=${ref}` })
  if (r.estado === 404) return null
  if (r.estado !== 200) {
    throw new ErrorDePublicacion(
      502,
      `GitHub no devolvió ${ruta} (HTTP ${r.estado}). Nada se ha escrito.`,
    )
  }
  const datos = objeto(r.datos)
  if (datos.encoding !== 'base64' || typeof datos.content !== 'string') {
    throw new ErrorDePublicacion(
      502,
      `GitHub devolvió ${ruta} en un formato que no se entiende. Nada se ha escrito.`,
    )
  }
  const binario = atob(datos.content.replace(/\s/g, ''))
  return new TextDecoder().decode(Uint8Array.from(binario, (c) => c.charCodeAt(0)))
}

// ── El CV del panel: qué se publica y qué estado tiene el EN ────────────────

/**
 * ¿El CV inglés del cuerpo es EXACTAMENTE el vigente?
 *
 * Se compara con la huella canónica y no con `JSON.stringify`: las mismas claves
 * en otro orden son el mismo contenido, y rechazarlas sería un 400 por un detalle
 * de serialización. Lo que sí cambia la huella es perder una clave o cambiar un
 * texto, que es justo lo que hay que rechazar.
 */
export async function mismoCV(a: unknown, b: unknown): Promise<boolean> {
  return (await hashUnidad(a)) === (await hashUnidad(b))
}

/**
 * Los DOS archivos del CV que el panel escribe: el ES y su agregado exacto.
 *
 * `en.json` no está aquí y no es un olvido: el inglés lo escribe el pipeline de
 * traducción (`verificacion/cv-traducir.mjs`), con su lock y su revisión. El
 * panel publica lo que edita una persona y regenera el derivado con el EN
 * VIGENTE, para que las tres piezas sigan contando lo mismo en el mismo commit.
 */
export function archivosDelCv(es: unknown, enVigente: unknown): ArchivoAEscribir[] {
  return [
    { ruta: 'content/cv/es.json', texto: `${JSON.stringify(es, null, 2)}\n` },
    { ruta: 'content/cv.json', texto: serializarAgregadoCV(es, enVigente) },
  ]
}

/** El comando que marca como revisado lo pendiente. Es el CLI de CV-15, no otro. */
export const COMANDO_REVISION_CV =
  'node --experimental-strip-types verificacion/cv-traducir.mjs --proveedor <mock|openai-compatible> --revisar'

/** Una unidad del CV inglés tal como la enseña el panel: estado y procedencia. */
export interface UnidadDeTraduccionPanel {
  clave: string
  /** Ruta lógica sin índices: `experiencia[].puntos[]`. */
  ruta: string
  /** Ruta con índices: `experiencia[0].puntos[1]`. */
  rutaIndice: string
  estado: EstadoPipeline | null
  accion: string
  motivo: string
  proveedor: string | null
  modelo: string | null
  /** El lock no guarda fecha: `null` es «no consta», no «no hubo». */
  fecha: string | null
  /** ¿La tiene que mirar una persona antes del release? Lo decide CV-15. */
  revisable: boolean
  /** El diff por unidad que enseña el CLI, tal cual. Vacío si no es revisable. */
  diff: string
  textoEn: string | null
}

export interface ResumenTraduccion {
  humano: number
  maquina: number
  revisado: number
  pendiente: number
}

export interface EstadoTraduccionDelCv {
  ok: true
  unidades: UnidadDeTraduccionPanel[]
  resumen: ResumenTraduccion
  /** Lo que bloquea un release, en palabras del pipeline. */
  bloqueos: string[]
  huerfanas: number
  revisables: number
  comandoRevision: string
}

export interface TraduccionNoLeida {
  ok: false
  error: string
  unidades: []
  resumen: ResumenTraduccion
  bloqueos: string[]
  huerfanas: number
  revisables: number
  comandoRevision: string
}

export type TraduccionDelCv = EstadoTraduccionDelCv | TraduccionNoLeida

const RESUMEN_VACIO = (): ResumenTraduccion => ({
  humano: 0,
  maquina: 0,
  revisado: 0,
  pendiente: 0,
})

/**
 * Si el EN no se pudo leer, se dice y se sigue: el panel tiene que poder editar
 * el ES y los proyectos aunque la traducción esté rota. Un diagnóstico que
 * tumba aquello que diagnostica no sirve.
 */
export function traduccionNoLeida(error: string): TraduccionNoLeida {
  return {
    ok: false,
    error,
    unidades: [],
    resumen: RESUMEN_VACIO(),
    bloqueos: [],
    huerfanas: 0,
    revisables: 0,
    comandoRevision: COMANDO_REVISION_CV,
  }
}

/**
 * El plan de CV-15, convertido en lo que pinta la pestaña EN.
 *
 * No reimplementa nada: el estado, los bloqueos y lo revisable salen de
 * `planificar` / `unidadesRevisables`, las mismas funciones que usa el CLI.
 * Aquí solo se les añade la procedencia del lock y el diff por unidad.
 */
export function proyectarTraduccion(plan: Plan, lock: LockPipeline): EstadoTraduccionDelCv {
  const revisables = new Set(unidadesRevisables(plan).map((d) => d.clave))
  const resumen = RESUMEN_VACIO()
  const unidades = plan.decisiones
    .filter((d) => d.clase !== 'estructura')
    .map((d) => {
      if (d.estado) resumen[d.estado] += 1
      const entrada = lock.unidades[d.clave]
      return {
        clave: d.clave,
        ruta: d.ruta,
        rutaIndice: d.rutaIndice,
        estado: d.estado,
        accion: d.accion,
        motivo: d.motivo,
        proveedor: entrada?.proveedor ?? null,
        modelo: entrada?.modelo ?? null,
        fecha: null,
        revisable: revisables.has(d.clave),
        diff: revisables.has(d.clave) ? diffUnidad(d) : '',
        textoEn: d.textoEn ?? null,
      }
    })
  return {
    ok: true,
    unidades,
    resumen,
    bloqueos: plan.bloqueos,
    huerfanas: plan.huerfanas.length,
    revisables: revisables.size,
    comandoRevision: COMANDO_REVISION_CV,
  }
}

/**
 * Hace el commit y mueve la rama, comprobando antes que nada cambió debajo.
 *
 * Devuelve también las huellas de lo escrito, para que el panel pueda publicar
 * otra vez sin recargar: su `baseSha` pasa a ser el commit nuevo y las huellas
 * las del contenido que acaba de quedar en el repositorio.
 */
export async function publicarEnRama(
  llamar: LlamarGitHub,
  solicitud: {
    rama: string
    lectura: LecturaDelPanel
    archivos: ArchivoAEscribir[]
    mensaje: string
    autor: string
  },
): Promise<{ sha: string; url: string; huellas: Record<string, string> }> {
  const { rama, lectura, archivos, mensaje, autor } = solicitud

  // ── 1 · la rama sigue donde el panel la dejó ───────────────────────────────
  const ref = await llamar({ metodo: 'GET', ruta: `/git/ref/heads/${rama}` })
  if (ref.estado !== 200) {
    throw new ErrorDePublicacion(
      502,
      `No se pudo leer la rama «${rama}» (HTTP ${ref.estado}). Nada se ha escrito.`,
    )
  }
  const punta = String(objeto(objeto(ref.datos).object).sha ?? '')
  if (!punta) {
    throw new ErrorDePublicacion(
      502,
      `GitHub devolvió la rama «${rama}» sin SHA. Nada se ha escrito.`,
    )
  }
  if (punta !== lectura.baseSha) {
    throw new ErrorDePublicacion(
      409,
      `La rama «${rama}» se movió desde que cargaste el panel: partiste de ${corto(lectura.baseSha)} y ahora está en ${corto(punta)}. ` +
        'Nada se ha escrito, así que no se pisa nada: recarga el panel y vuelve a aplicar tus cambios sobre lo que hay.',
    )
  }

  // ── 2 · y cada archivo que se va a pisar sigue siendo el que se leyó ───────
  //
  // Al publicar el ES también se escribe el agregado `content/cv.json`, que se
  // genera con el EN VIGENTE. Por eso el EN es una DEPENDENCIA aunque no se
  // escriba: si cambió en la rama, el agregado que se generaría ya no sería el
  // exacto y el commit pisaría el agregado bueno con uno viejo. Se comprueba con
  // la misma huella que los archivos escritos.
  // El endpoint exige la huella del EN antes de llegar aquí; si un llamador no
  // la manda, se omite como la del agregado, que también es derivada.
  const dependencias = archivos.some((a) => a.ruta === 'content/cv/es.json')
    ? ['content/cv/en.json']
    : []
  for (const ruta of [...archivos.map((a) => a.ruta), ...dependencias]) {
    const esperada = lectura.huellas[ruta]
    // El agregado `content/cv.json` es derivado y se regenera de los dos
    // idiomas, que sí llevan huella. El endpoint exige huella para las fuentes.
    if (!esperada) continue
    const suya = await huellaDeArchivo(await leerArchivo(llamar, ruta, punta))
    if (suya !== esperada) {
      throw new ErrorDePublicacion(
        409,
        `El archivo ${ruta} cambió en el repositorio desde que lo cargaste. ` +
          'Nada se ha escrito: recarga el panel y vuelve a aplicar tus cambios.',
      )
    }
  }

  // ── 3 · árbol nuevo sobre el árbol de la punta VERIFICADA ──────────────────
  const base = await llamar({ metodo: 'GET', ruta: `/git/commits/${punta}` })
  if (base.estado !== 200) {
    throw new ErrorDePublicacion(
      502,
      `No se pudo leer el commit ${corto(punta)} (HTTP ${base.estado}). Nada se ha escrito.`,
    )
  }
  const arbolBase = String(objeto(objeto(base.datos).tree).sha ?? '')
  if (!arbolBase) {
    throw new ErrorDePublicacion(
      502,
      `El commit ${corto(punta)} no trae árbol. Nada se ha escrito.`,
    )
  }

  // `base_tree` conserva todo lo demás: sin él, el commit borraría el resto
  // del repositorio. Es la razón por la que publicar un idioma no puede llevarse
  // por delante el otro ni ninguna otra página.
  const arbol = await llamar({
    metodo: 'POST',
    ruta: '/git/trees',
    cuerpo: {
      base_tree: arbolBase,
      tree: archivos.map((a) => ({
        path: a.ruta,
        mode: '100644',
        type: 'blob',
        content: a.texto,
      })),
    },
  })
  const arbolSha = String(objeto(arbol.datos).sha ?? '')
  if (arbol.estado !== 200 || !arbolSha) {
    throw new ErrorDePublicacion(
      502,
      `GitHub no creó el árbol (HTTP ${arbol.estado}). Nada se ha escrito.`,
    )
  }

  // ── 4 · el commit, con la punta verificada como ÚNICO padre ────────────────
  const commit = await llamar({
    metodo: 'POST',
    ruta: '/git/commits',
    cuerpo: {
      message: `${mensaje}\n\nPublicado desde el panel por ${autor}.`,
      tree: arbolSha,
      parents: [punta],
    },
  })
  const datosCommit = objeto(commit.datos)
  const sha = String(datosCommit.sha ?? '')
  if (commit.estado !== 200 || !sha) {
    throw new ErrorDePublicacion(
      502,
      `GitHub no creó el commit (HTTP ${commit.estado}). Nada se ha escrito.`,
    )
  }

  // ── 5 · mover la rama, sin force ───────────────────────────────────────────
  //
  // El 422 de GitHub aquí significa que la rama avanzó entre el punto 1 y este
  // PATCH: la comprobación no es atómica, y esta es la red que cierra esa
  // ventana. Se traduce a 409, no a «reintenta con force».
  const mover = await llamar({
    metodo: 'PATCH',
    ruta: `/git/refs/heads/${rama}`,
    cuerpo: { sha, force: false },
  })
  if (mover.estado === 409 || mover.estado === 422) {
    throw new ErrorDePublicacion(
      409,
      `La rama «${rama}» se movió justo mientras se publicaba y GitHub rechazó el empujón sin force. ` +
        `El commit ${corto(sha)} existe suelto, pero la rama NO se ha pisado: recarga el panel y vuelve a publicar.`,
    )
  }
  if (mover.estado !== 200) {
    throw new ErrorDePublicacion(
      502,
      `GitHub no movió la rama «${rama}» (HTTP ${mover.estado}). Nada se ha publicado.`,
    )
  }

  // Solo se devuelve la huella de lo que el panel ya tenía: el agregado es
  // derivado y no se sirve, así que no entra en su mapa. Si entrara, la próxima
  // publicación lo compararía contra el repositorio y un `cv-datos agregar`
  // ajeno daría un 409 que no es un conflicto real.
  const huellas: Record<string, string> = {}
  for (const archivo of archivos) {
    if (!lectura.huellas[archivo.ruta]) continue
    huellas[archivo.ruta] = await hashUnidad(JSON.parse(archivo.texto))
  }
  return { sha, url: String(datosCommit.html_url ?? ''), huellas }
}
