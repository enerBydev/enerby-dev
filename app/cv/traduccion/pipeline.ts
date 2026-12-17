/**
 * El pipeline incremental de traducción ES → EN del CV.
 *
 * ═══ LA UNIDAD ES UNA HOJA, Y SU CLAVE NO DEPENDE DE LA POSICIÓN ═══
 *
 * Cada hoja de texto del ES es una unidad, identificada por
 * `ruta lógica + hash del contenido`:
 *
 *     experiencia[].puntos[]::<sha256 de [versión, contexto, texto]>
 *
 * La ruta pierde los índices (`[]`), y el sufijo es el hash de CV-13. Reordenar
 * una viñeta no cambia ni la ruta ni el hash: la unidad sigue siendo la misma y
 * no se retraduce. Cambiar el texto SÍ cambia la clave: es otra unidad.
 *
 * ═══ SOLO SE TRADUCE LO QUE HACE FALTA ═══
 *
 * `planificar` decide por unidad, sin llamar a nadie:
 *
 * - `reutiliza`: hay traducción y sigue vigente (mismo hash EN observado).
 * - `humano`:    el EN lo tocó una persona desde la última corrida; se respeta.
 * - `intacta`:   texto neutro; se copia del ES sin llamar al proveedor.
 * - `pendiente`: campo de persona (`revisar`) sin EN o con el ES cambiado.
 * - `traducir`:  unidad nueva, ES cambiado o configuración invalidada.
 *
 * El presupuesto se comprueba ANTES de la primera llamada: si el plan necesita
 * más de las permitidas, no se traduce NADA y no se escribe NADA.
 *
 * ═══ EMPAREJAR POR HASH, NO POR ÍNDICE ═══
 *
 * ES y EN se recorren por separado. Cada hoja EN se empareja con su unidad
 * primero por el hash EN que guarda el lock y solo después por la ruta con
 * índices. Así reordenar el ES (o el EN) no convierte una traducción vigente en
 * una «corrección humana» falsa. Un texto EN que nadie reclama es un error: o es
 * el EN viejo de una unidad que cambió (su entrada quedó huérfana), o hay que
 * reconciliar los archivos a mano.
 *
 * ═══ EL EN SE MONTA DESDE EL ES, PERO NO SE INVENTA NADA EN LOS CAMPOS DE PERSONA ═══
 *
 * La estructura del documento EN es la del ES (el ES manda), pero el texto de
 * cada hoja es: traducción reutilizada, texto humano vigente, copia del ES
 * (`intacta`) o el ES como marcador de un `pendiente`. Una unidad `revisar`
 * JAMÁS se manda a máquina.
 *
 * ═══ SIN I/O EN ESTE MÓDULO ═══
 *
 * Todo entra y sale como datos. El CLI lee y escribe; aquí solo se decide y se
 * valida, salvo `escribirArchivosAtomicos`, que recibe su propio sistema de
 * archivos y existe para poder probar el fallo a mitad.
 */

import type { CV } from '../../data/cv-esquema.ts'
import { hashUnidad as hashDeValor, validarIdiomaCV } from '../../data/cv-esquema.ts'
import { type Glosario, terminosPerdidos } from './glosario.ts'
import { hashUnidad as hashUnidadTraduccion } from './hash.ts'
import {
  normalizarParaComparar,
  tokensInvariantes,
  validarTraduccion,
} from './openai-compatible.ts'
import { type ClaseHoja, clasificarHoja } from './politica.ts'
import {
  type CodigoErrorTraduccion,
  ErrorTraduccion,
  type Traductor,
  type Unidad,
} from './tipos.ts'

/** Versión del formato del lock del pipeline. Subirla invalida lo guardado. */
export const VERSION_PIPELINE = 1

/**
 * Versión del contrato de traducción del pipeline: el formato con que el
 * glosario llega al modelo y las reglas de validación posteriores. Subirla
 * invalida las entradas de máquina, que se hicieron con otro contrato.
 *
 * El texto del sistema vive en el adaptador (`openai-compatible.ts`); cuando
 * cambie de forma que afecte al resultado, esta versión se sube a mano. Es la
 * misma disciplina que `VERSION_UNIDADES`: explícita, no adivinada.
 */
export const VERSION_PROMPT = 1

/** Llamadas que el pipeline acepta si no se dice otra cosa. */
export const PRESUPUESTO_POR_DEFECTO = 100

/** El idioma destino: el lock es ES → EN. */
export const IDIOMA_DESTINO = 'en' as const

export const ESTADOS_PIPELINE = ['humano', 'maquina', 'revisado', 'pendiente'] as const
export type EstadoPipeline = (typeof ESTADOS_PIPELINE)[number]

/** Una entrada del lock del pipeline, por unidad. */
export interface EntradaPipeline {
  /** Ruta lógica sin índices: `experiencia[].puntos[]`. */
  ruta: string
  hashEs: string
  /** Hash del EN vigente la última vez que se escribió o revisó. */
  hashEn: string
  estado: EstadoPipeline
  proveedor: string | null
  modelo: string | null
  versionPrompt: number
  hashGlosario: string
}

/** La sección propia del lock dentro de `content/cv/traduccion.lock.json`. */
export interface LockPipeline {
  version: number
  unidades: Record<string, EntradaPipeline>
}

/** Una hoja de texto del ES, con su ruta lógica (sin índices) y su ruta con índices. */
export interface HojaEs {
  rutaLogica: string
  rutaIndice: string
  texto: string
}

/** Una hoja de texto del EN, con su ruta con índices. */
export interface HojaEn {
  rutaIndice: string
  texto: string
}

export type AccionUnidad =
  | 'reutiliza'
  | 'humano'
  | 'intacta'
  | 'pendiente'
  | 'traducir'
  | 'estructura'

/** Lo que el plan decidió para una unidad (una por clave única). */
export interface DecisionUnidad {
  clave: string
  ruta: string
  rutaIndice: string
  clase: ClaseHoja
  contexto: string
  hashEs: string
  textoEs: string
  textoEn: string | undefined
  /** Hash del EN observado en su ruta (undefined si no hay EN). */
  hashEnObservado: string | undefined
  accion: AccionUnidad
  estado: EstadoPipeline | null
  motivo: string
  /** El valor que se escribiría. Ausente solo cuando hay que traducir. */
  textoFinal?: string
}

export interface Plan {
  decisiones: DecisionUnidad[]
  /** Unidades únicas que hay que mandar al proveedor. */
  llamadas: number
  /** Claves del lock que ya no existen en el ES: se podan al escribir. */
  huerfanas: string[]
  resumen: Record<AccionUnidad, number>
  /** ¿El EN o el lock cambiarían si se ejecutara? */
  requiereEscritura: boolean
  /** Por qué `--check` fallaría. Vacío = todo vigente y revisado. */
  bloqueos: string[]
}

export interface OpcionesPlan {
  es: CV
  en: CV
  lock: LockPipeline | null
  glosario: Glosario
  /** Identidad del proveedor para detectar configuración cambiada. `null`: no se comprueba. */
  identidad?: { proveedor: string; modelo: string } | null
  versionPrompt?: number
}

/** Un cambio REAL de texto, medido hoja a hoja entre el EN de antes y el de después. */
export interface Cambio {
  /** Ruta con índices: `experiencia[0].puntos[1]`. */
  ruta: string
  antes: string | undefined
  despues: string
}

export interface ResultadoEjecucion {
  en: CV
  lock: LockPipeline
  llamadas: number
  cambios: Cambio[]
}

// ── Huellas ──────────────────────────────────────────────────────────────────

/** Hash de un texto EN. La etiqueta «en» separa el dominio del de una unidad ES. */
export async function hashTextoEn(texto: string): Promise<string> {
  return hashDeValor(['en', texto])
}

/** Hash del glosario entero (JSON canónico): entra en cada entrada del lock. */
export async function hashGlosario(glosario: Glosario): Promise<string> {
  return hashDeValor(['glosario', glosario])
}

/** La clave estable de una unidad: ruta lógica + hash del contenido ES. */
export function claveUnidadPipeline(rutaLogica: string, hashEs: string): string {
  return `${rutaLogica}::${hashEs}`
}

// ── Errores y piezas ────────────────────────────────────────────────────────

const error = (codigo: CodigoErrorTraduccion, mensaje: string): ErrorTraduccion =>
  new ErrorTraduccion(codigo, mensaje)

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor)
}

/** El tipo de un valor para los mensajes de error: «ausente», «lista», «texto»… */
function tipoDe(valor: unknown): string {
  if (valor === undefined) return 'ausente'
  if (valor === null) return 'null'
  if (Array.isArray(valor)) return 'lista'
  return typeof valor
}

function unir(ruta: string, clave: string): string {
  return ruta === '' ? clave : `${ruta}.${clave}`
}

function unirIndice(ruta: string, indice: number): string {
  return `${ruta}[${indice}]`
}

// ── Recorridos (ES y EN por separado) ───────────────────────────────────────

/** Las hojas de texto del ES, en orden de documento. */
export function hojasDeEs(es: unknown): HojaEs[] {
  const hojas: HojaEs[] = []
  const recorrer = (valor: unknown, rutaLogica: string, rutaIndice: string): void => {
    if (typeof valor === 'string') {
      hojas.push({ rutaLogica, rutaIndice, texto: valor })
      return
    }
    if (Array.isArray(valor)) {
      for (const [i, item] of valor.entries()) {
        recorrer(item, `${rutaLogica}[]`, unirIndice(rutaIndice, i))
      }
      return
    }
    if (esObjeto(valor)) {
      for (const [clave, hijo] of Object.entries(valor)) {
        recorrer(hijo, unir(rutaLogica, clave), unir(rutaIndice, clave))
      }
    }
  }
  recorrer(es, '', '')
  return hojas
}

/** Las hojas de texto del EN, en orden de documento. */
export function hojasDeEn(en: unknown): HojaEn[] {
  const hojas: HojaEn[] = []
  const recorrer = (valor: unknown, rutaIndice: string): void => {
    if (typeof valor === 'string') {
      hojas.push({ rutaIndice, texto: valor })
      return
    }
    if (Array.isArray(valor)) {
      for (const [i, item] of valor.entries()) recorrer(item, unirIndice(rutaIndice, i))
      return
    }
    if (esObjeto(valor)) {
      for (const [clave, hijo] of Object.entries(valor)) recorrer(hijo, unir(rutaIndice, clave))
    }
  }
  recorrer(en, '')
  return hojas
}

/**
 * La forma canónica de un documento: las listas se ordenan (por su forma
 * canónica serializada) y las claves de objeto también.
 *
 * ═══ POR QUÉ NO BASTA UN MULTICONJUNTO GLOBAL DE TEXTOS ═══
 *
 * Contar textos en todo el documento confunde «reordenar» con «mover»:
 * intercambiar dos periodos entre puestos, o mover una viñeta de un puesto a
 * otro, deja el mismo multiconjunto y sin embargo cambia qué texto pertenece a
 * qué padre. Aquí la comparación es ESTRUCTURAL: en cada nodo lista se compara
 * el multiconjunto de sus subárboles, así que un reorder puro DENTRO de la misma
 * lista es igual, pero un intercambio entre puestos, un movimiento entre listas
 * o un cambio de padre no lo es.
 */
function canonizar(valor: unknown): unknown {
  if (Array.isArray(valor)) {
    const elementos = valor.map(canonizar)
    const claves = elementos.map((elemento) => JSON.stringify(elemento))
    return elementos
      .map((elemento, i) => ({ elemento, clave: claves[i] as string }))
      .sort((a, b) => (a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : 0))
      .map(({ elemento }) => elemento)
  }
  if (esObjeto(valor)) {
    const salida: Record<string, unknown> = {}
    for (const clave of Object.keys(valor).sort()) salida[clave] = canonizar(valor[clave])
    return salida
  }
  return valor
}

/**
 * ¿Los dos documentos tienen el MISMO contenido, salvo reordenar elementos
 * dentro de una misma lista?
 *
 * Es la vara para decidir si un reordenamiento merece reescribir el EN. Lo que
 * NO considera igual: una hoja que cambia de padre o de posición en otra lista,
 * porque el subárbol de cada elemento cambia.
 */
export function mismoContenido(a: unknown, b: unknown): boolean {
  return JSON.stringify(canonizar(a)) === JSON.stringify(canonizar(b))
}

/** Los cambios REALES hoja a hoja entre dos documentos EN. */
export function diferenciasEn(antes: unknown, despues: unknown): Cambio[] {
  const a = new Map(hojasDeEn(antes).map((hoja) => [hoja.rutaIndice, hoja.texto]))
  const b = new Map(hojasDeEn(despues).map((hoja) => [hoja.rutaIndice, hoja.texto]))
  const rutas = [...new Set([...a.keys(), ...b.keys()])].sort()
  const cambios: Cambio[] = []
  for (const ruta of rutas) {
    const previo = a.get(ruta)
    const nuevo = b.get(ruta)
    if (previo === nuevo) continue
    cambios.push({ ruta, antes: previo, despues: nuevo ?? '' })
  }
  return cambios
}

// ── El lock ─────────────────────────────────────────────────────────────────

const HASH = /^[a-f0-9]{64}$/

function exigirHash(valor: unknown, ruta: string): string {
  if (typeof valor !== 'string' || !HASH.test(valor)) {
    throw error('CV_TRAD_LOCK_INVALIDO', `«${ruta}» no es un SHA-256 en minúsculas`)
  }
  return valor
}

/**
 * Valida la sección `pipeline` del lock. Estricta a propósito: una clave
 * desconocida o una entrada incoherente es un error, no un aviso, porque lo que
 * no se valida se cuela.
 */
export function validarLockPipeline(valor: unknown): LockPipeline {
  if (!esObjeto(valor))
    throw error('CV_TRAD_LOCK_INVALIDO', 'el lock del pipeline debe ser un objeto')
  for (const clave of Object.keys(valor)) {
    if (clave !== 'version' && clave !== 'unidades') {
      throw error('CV_TRAD_LOCK_INVALIDO', `clave desconocida en el lock del pipeline: «${clave}»`)
    }
  }
  if (valor.version !== VERSION_PIPELINE) {
    throw error(
      'CV_TRAD_LOCK_INVALIDO',
      `el lock del pipeline es versión ${String(valor.version)}; este código entiende la ${VERSION_PIPELINE}`,
    )
  }
  if (!esObjeto(valor.unidades)) {
    throw error('CV_TRAD_LOCK_INVALIDO', '«unidades» debe ser un objeto de entradas')
  }
  const unidades: Record<string, EntradaPipeline> = {}
  for (const [clave, cruda] of Object.entries(valor.unidades)) {
    const r = `unidades.${clave}`
    if (!esObjeto(cruda)) throw error('CV_TRAD_LOCK_INVALIDO', `«${r}» no es un objeto`)
    const conocidas = [
      'ruta',
      'hashEs',
      'hashEn',
      'estado',
      'proveedor',
      'modelo',
      'versionPrompt',
      'hashGlosario',
    ]
    for (const campo of Object.keys(cruda)) {
      if (!conocidas.includes(campo)) {
        throw error('CV_TRAD_LOCK_INVALIDO', `campo desconocido en «${r}»: «${campo}»`)
      }
    }
    if (typeof cruda.ruta !== 'string' || cruda.ruta === '') {
      throw error('CV_TRAD_LOCK_INVALIDO', `«${r}.ruta» debe ser una ruta lógica`)
    }
    const hashEs = exigirHash(cruda.hashEs, `${r}.hashEs`)
    const hashEn = exigirHash(cruda.hashEn, `${r}.hashEn`)
    if (clave !== claveUnidadPipeline(cruda.ruta, hashEs)) {
      throw error('CV_TRAD_LOCK_INVALIDO', `«${r}»: la clave no es ruta lógica + hash ES`)
    }
    if (!ESTADOS_PIPELINE.includes(cruda.estado as EstadoPipeline)) {
      throw error(
        'CV_TRAD_LOCK_INVALIDO',
        `«${r}.estado» debe ser uno de: ${ESTADOS_PIPELINE.join(', ')}`,
      )
    }
    for (const campo of ['proveedor', 'modelo'] as const) {
      if (cruda[campo] !== null && (typeof cruda[campo] !== 'string' || cruda[campo] === '')) {
        throw error('CV_TRAD_LOCK_INVALIDO', `«${r}.${campo}» debe ser texto no vacío o null`)
      }
    }
    if (typeof cruda.versionPrompt !== 'number' || !Number.isInteger(cruda.versionPrompt)) {
      throw error('CV_TRAD_LOCK_INVALIDO', `«${r}.versionPrompt» debe ser un entero`)
    }
    const hashGlosario = exigirHash(cruda.hashGlosario, `${r}.hashGlosario`)
    unidades[clave] = {
      ruta: cruda.ruta,
      hashEs,
      hashEn,
      estado: cruda.estado as EstadoPipeline,
      proveedor: cruda.proveedor as string | null,
      modelo: cruda.modelo as string | null,
      versionPrompt: cruda.versionPrompt,
      hashGlosario,
    }
  }
  return { version: VERSION_PIPELINE, unidades }
}

/** ¿La entrada se hizo con otra configuración de máquina? */
export function configuracionCambiada(
  entrada: EntradaPipeline,
  identidad: { proveedor: string; modelo: string } | null,
  versionPrompt: number,
  hashDelGlosario: string,
): boolean {
  if (entrada.versionPrompt !== versionPrompt) return true
  if (entrada.hashGlosario !== hashDelGlosario) return true
  if (
    identidad !== null &&
    (entrada.proveedor !== identidad.proveedor || entrada.modelo !== identidad.modelo)
  ) {
    return true
  }
  return false
}

// ── El plan ─────────────────────────────────────────────────────────────────

interface Grupo {
  clave: string
  ruta: string
  clase: ClaseHoja
  contexto: string
  hashEs: string
  textoEs: string
  hojas: HojaEs[]
}

interface OcurrenciaEn {
  rutaIndice: string
  texto: string
  usado: boolean
}

function resumenVacio(): Record<AccionUnidad, number> {
  return { reutiliza: 0, humano: 0, intacta: 0, pendiente: 0, traducir: 0, estructura: 0 }
}

/**
 * Decide, unidad a unidad, qué se reutiliza, qué se traduce y qué espera a una
 * persona. No llama al proveedor ni escribe nada.
 */
export async function planificar(opciones: OpcionesPlan): Promise<Plan> {
  const { es, en, glosario } = opciones
  const versionPrompt = opciones.versionPrompt ?? VERSION_PROMPT
  const identidad = opciones.identidad ?? null
  const hashDelGlosario = await hashGlosario(glosario)
  const lock = opciones.lock ?? { version: VERSION_PIPELINE, unidades: {} }

  const hojasEs = hojasDeEs(es)
  const hojasEn = hojasDeEn(en)

  // Agrupa por clave: dos hojas con el mismo texto y contexto comparten
  // traducción, y el EN de todas ellas tiene que decir lo mismo.
  const grupos = new Map<string, Grupo>()
  for (const hoja of hojasEs) {
    const politica = clasificarHoja(hoja.rutaLogica)
    const hashEs = await hashUnidadTraduccion({
      ruta: hoja.rutaLogica,
      texto: hoja.texto,
      contexto: politica.contexto,
    })
    const clave = claveUnidadPipeline(hoja.rutaLogica, hashEs)
    const grupo = grupos.get(clave)
    if (grupo) grupo.hojas.push(hoja)
    else {
      grupos.set(clave, {
        clave,
        ruta: hoja.rutaLogica,
        clase: politica.clase,
        contexto: politica.contexto,
        hashEs,
        textoEs: hoja.texto,
        hojas: [hoja],
      })
    }
  }

  // Ocurrencias EN por hash, para emparejar por contenido.
  const ocurrencias = new Map<string, OcurrenciaEn[]>()
  const porRutaIndice = new Map<string, OcurrenciaEn>()
  for (const hoja of hojasEn) {
    const hash = await hashTextoEn(hoja.texto)
    const ocurrencia: OcurrenciaEn = {
      rutaIndice: hoja.rutaIndice,
      texto: hoja.texto,
      usado: false,
    }
    const lista = ocurrencias.get(hash) ?? []
    lista.push(ocurrencia)
    ocurrencias.set(hash, lista)
    porRutaIndice.set(hoja.rutaIndice, ocurrencia)
  }

  const decisiones: DecisionUnidad[] = []
  const resumen = resumenVacio()
  const huerfanas = Object.keys(lock.unidades).filter((clave) => !grupos.has(clave))

  // Primera pasada: cada entrada del lock reclama su texto EN por hash, esté
  // donde esté. Es lo que hace que reordenar no cuente como cambio.
  const reclamado = new Map<string, string>()
  for (const grupo of grupos.values()) {
    const entrada = lock.unidades[grupo.clave]
    if (!entrada) continue
    const libre = ocurrencias.get(entrada.hashEn)?.find((o) => !o.usado)
    if (libre) {
      libre.usado = true
      reclamado.set(grupo.clave, libre.texto)
    }
  }

  // Segunda pasada: las unidades sin reclamar toman el EN de su ruta.
  for (const grupo of grupos.values()) {
    if (reclamado.has(grupo.clave)) continue
    for (const hoja of grupo.hojas) {
      const ocurrencia = porRutaIndice.get(hoja.rutaIndice)
      if (ocurrencia && !ocurrencia.usado) {
        ocurrencia.usado = true
        reclamado.set(grupo.clave, ocurrencia.texto)
        break
      }
    }
  }

  // Un texto que nadie reclamó es contenido que se perdería al reescribir: se
  // tolera solo si es una traducción conocida de la MISMA ruta lógica (el EN
  // viejo de una unidad que cambió, o la copia repetida de un texto que comparte
  // clave). Cualquier otro caso para y pide que una persona lo reconcilie.
  const hashEnPorRuta = new Map<string, Set<string>>()
  for (const entrada of Object.values(lock.unidades)) {
    const hashes = hashEnPorRuta.get(entrada.ruta) ?? new Set<string>()
    hashes.add(entrada.hashEn)
    hashEnPorRuta.set(entrada.ruta, hashes)
  }
  const rutaLogicaDeIndice = new Map(hojasEs.map((hoja) => [hoja.rutaIndice, hoja.rutaLogica]))
  for (const [hash, lista] of ocurrencias) {
    for (const ocurrencia of lista) {
      if (ocurrencia.usado) continue
      const rutaLogica = rutaLogicaDeIndice.get(ocurrencia.rutaIndice)
      if (rutaLogica !== undefined && hashEnPorRuta.get(rutaLogica)?.has(hash)) continue
      throw error(
        'CV_TRAD_CONFLICTO',
        `el EN de «${ocurrencia.rutaIndice}» no corresponde a ninguna unidad: ` +
          '¿se editó por fuera del pipeline? Reconcilia en.json o corre --revisar',
      )
    }
  }

  for (const grupo of grupos.values()) {
    const entrada = lock.unidades[grupo.clave]
    const textoEn = reclamado.get(grupo.clave)
    const hashEnObservado = textoEn === undefined ? undefined : await hashTextoEn(textoEn)
    // ¿El EN de esta ruta es la traducción VIEJA de una unidad que cambió? Se
    // mira solo en las entradas huérfanas: una entrada viva de la misma ruta es
    // otra hoja (un duplicado), no un cambio.
    const huerfanaMismaRuta =
      textoEn !== undefined &&
      huerfanas.some((clave) => {
        const e = lock.unidades[clave]
        return e !== undefined && e.ruta === grupo.ruta && e.hashEn === hashEnObservado
      })

    let accion: AccionUnidad
    let estado: EstadoPipeline | null
    let motivo: string
    let textoFinal: string | undefined

    if (grupo.clase === 'estructura') {
      accion = 'estructura'
      estado = null
      motivo = 'el idioma del documento lo fija el pipeline'
      textoFinal = IDIOMA_DESTINO
    } else if (grupo.clase === 'intacta') {
      accion = 'intacta'
      // Una hoja neutra no se traduce, pero tampoco se olvida: si el lock ya la
      // tenía revisada, se conserva el estado en vez de degradarlo a humano.
      estado =
        entrada && entrada.hashEn === hashEnObservado && entrada.estado === 'revisado'
          ? 'revisado'
          : 'humano'
      motivo = 'texto neutro: se copia del ES sin llamar al proveedor'
      textoFinal = grupo.textoEs
    } else if (grupo.clase === 'revisar') {
      if (textoEn === undefined) {
        accion = 'pendiente'
        estado = 'pendiente'
        motivo = 'sin EN: se siembra el ES y queda pendiente de una persona'
        textoFinal = grupo.textoEs
      } else if (entrada && entrada.hashEn === hashEnObservado) {
        accion = entrada.estado === 'pendiente' ? 'pendiente' : 'reutiliza'
        estado = entrada.estado
        motivo = 'campo de persona con EN vigente: no se manda a máquina'
        textoFinal = textoEn
      } else if (entrada) {
        accion = 'humano'
        estado = 'humano'
        motivo = 'corrección humana del EN'
        textoFinal = textoEn
      } else if (huerfanaMismaRuta) {
        accion = 'pendiente'
        estado = 'pendiente'
        motivo = 'el ES cambió: el EN quedó viejo y lo revisa una persona'
        textoFinal = textoEn
      } else {
        accion = 'humano'
        estado = 'humano'
        motivo = 'unidad nueva con EN ya escrito'
        textoFinal = textoEn
      }
    } else if (entrada && entrada.hashEn === hashEnObservado) {
      if (
        (entrada.estado === 'maquina' || entrada.estado === 'pendiente') &&
        configuracionCambiada(entrada, identidad, versionPrompt, hashDelGlosario)
      ) {
        accion = 'traducir'
        estado = 'maquina'
        motivo = 'la configuración (proveedor/modelo/prompt/glosario) cambió'
      } else {
        accion = 'reutiliza'
        estado = entrada.estado
        motivo = 'traducción vigente'
        textoFinal = textoEn
      }
    } else if (entrada) {
      if (textoEn === undefined) {
        accion = 'traducir'
        estado = 'maquina'
        motivo = 'falta el EN de la unidad'
      } else {
        accion = 'humano'
        estado = 'humano'
        motivo = 'corrección humana del EN'
        textoFinal = textoEn
      }
    } else if (huerfanaMismaRuta) {
      accion = 'traducir'
      estado = 'maquina'
      motivo = 'el ES cambió: se retraduce'
    } else if (textoEn !== undefined) {
      accion = 'humano'
      estado = 'humano'
      motivo = 'unidad nueva con EN ya escrito'
      textoFinal = textoEn
    } else {
      accion = 'traducir'
      estado = 'maquina'
      motivo = 'unidad nueva'
    }

    resumen[accion] += 1
    decisiones.push({
      clave: grupo.clave,
      ruta: grupo.ruta,
      rutaIndice: grupo.hojas[0]?.rutaIndice ?? grupo.ruta,
      clase: grupo.clase,
      contexto: grupo.contexto,
      hashEs: grupo.hashEs,
      textoEs: grupo.textoEs,
      textoEn,
      hashEnObservado,
      accion,
      estado,
      motivo,
      ...(textoFinal === undefined ? {} : { textoFinal }),
    })
  }

  const llamadas = decisiones.filter((d) => d.accion === 'traducir').length
  const requiereEscritura =
    huerfanas.length > 0 ||
    decisiones.some((d) => {
      if (d.accion === 'traducir' || d.accion === 'pendiente' || d.accion === 'humano') return true
      const entrada = lock.unidades[d.clave]
      if (!entrada) return d.accion !== 'estructura'
      return (
        d.textoFinal !== d.textoEn ||
        entrada.estado !== d.estado ||
        entrada.hashEn !== d.hashEnObservado
      )
    })

  const bloqueos: string[] = []
  if (llamadas > 0) bloqueos.push(`${llamadas} unidades necesitan traducción`)
  const pendientes = decisiones.filter((d) => d.estado === 'pendiente').length
  if (pendientes > 0) bloqueos.push(`${pendientes} unidades pendientes de revisión humana`)
  const maquina = decisiones.filter((d) => d.estado === 'maquina').length
  if (maquina > 0) bloqueos.push(`${maquina} traducciones de máquina sin revisar (--revisar)`)
  const humanos = decisiones.filter((d) => d.accion === 'humano').length
  if (humanos > 0) bloqueos.push(`${humanos} correcciones humanas sin registrar en el lock`)
  if (huerfanas.length > 0)
    bloqueos.push(`${huerfanas.length} entradas del lock ya no existen en el ES`)

  // Una hoja neutra que el lock no conoce, que cambió de hash o cuyo EN ya no
  // coincide con el ES es un desfase: --check NO puede decir «vigente» y una
  // corrida normal la reescribiría en silencio.
  const intactasDesfasadas = decisiones.filter((d) => {
    if (d.clase !== 'intacta') return false
    const entrada = lock.unidades[d.clave]
    return (
      d.textoEn === undefined ||
      entrada === undefined ||
      entrada.hashEn !== d.hashEnObservado ||
      d.textoFinal !== d.textoEn
    )
  })
  if (intactasDesfasadas.length > 0) {
    bloqueos.push(
      `${intactasDesfasadas.length} hojas neutras desfasadas (sin entrada, con hash viejo o con el EN distinto del ES): ` +
        intactasDesfasadas.map((d) => d.rutaIndice).join(', '),
    )
  }

  // Red de seguridad: si algo se va a escribir, --check no puede salir verde.
  if (requiereEscritura && bloqueos.length === 0) {
    bloqueos.push('hay cambios en el EN o en el lock sin escribir; corre el pipeline')
  }

  return { decisiones, llamadas, huerfanas, resumen, requiereEscritura, bloqueos }
}

/**
 * Envuelve un traductor para que el glosario llegue al modelo como contexto.
 *
 * El adaptador recibe UNA unidad y manda `contexto` en el mensaje de usuario: el
 * glosario viaja ahí, como datos, sin tocar la interfaz de CV-14. El hash de la
 * unidad no cambia porque el lock lo calcula el pipeline con el contexto BASE.
 *
 * No se aplica al mock: su fixture está indexado por el hash del contexto base
 * y añadirle texto cambiaría la clave.
 */
export function conGlosario(traductor: Traductor, glosario: Glosario): Traductor {
  if (glosario.conservar.length === 0) return traductor
  const terminos = glosario.conservar.join(', ')
  return {
    proveedor: traductor.proveedor,
    modelo: traductor.modelo,
    traducir: (unidad) =>
      traductor.traducir({
        ...unidad,
        contexto: `${unidad.contexto} · Glosario (no traducir): ${terminos}`,
      }),
  }
}

// ── Validación de la salida ─────────────────────────────────────────────────

/**
 * ¿Hay caracteres bidi que puedan reordenar lo que se pinta?
 *
 * Se recorre el código en vez de usar una regex con rangos: la regex es
 * correcta, pero un rango de controles esconde la intención. Los bloques son
 * los controles de formato y de aislamiento (U+202A–U+202E, U+2066–U+2069) más
 * las marcas de dirección (U+061C, U+200E, U+200F).
 */
export function tieneBidi(texto: string): boolean {
  for (const caracter of texto) {
    const codigo = caracter.codePointAt(0) ?? 0
    if (codigo === 0x061c || codigo === 0x200e || codigo === 0x200f) return true
    if (codigo >= 0x202a && codigo <= 0x202e) return true
    if (codigo >= 0x2066 && codigo <= 0x2069) return true
  }
  return false
}

/**
 * ¿Hay caracteres invisibles que no son texto del CV?
 *
 * Cubre lo que `tieneControl` de CV-14 no ve: los controles C1
 * (U+0080–U+009F, con NEL U+0085), DEL (U+007F), el espacio de ancho cero
 * (U+200B), el word joiner (U+2060), el guion blando (U+00AD) y el BOM
 * (U+FEFF). Cualquiera de ellos en medio de una frase es una edición
 * invisible: no se ve, no se puede revisar y cambia el texto.
 *
 * No se rechazan ZWNJ/ZWJ (U+200C/U+200D): son ortografía legítima en otros
 * idiomas. Este CV es ES → EN, pero la validación no tiene por qué romper un
 * texto que sí los necesita.
 */
export function tieneInvisibles(texto: string): boolean {
  for (const caracter of texto) {
    const codigo = caracter.codePointAt(0) ?? 0
    if (codigo === 0x7f || codigo === 0xad || codigo === 0xfeff) return true
    if (codigo === 0x200b || codigo === 0x2060) return true
    if (codigo >= 0x80 && codigo <= 0x9f) return true
  }
  return false
}

/** Marcadores del prompt: no son texto del CV. El NUL se comprueba aparte. */
const MARCADORES = /<<<\s*(FIN_)?DATOS/

/** ¿Lleva marcadores del prompt o el separador interno de claves? */
function tieneMarcadores(texto: string): boolean {
  return MARCADORES.test(texto) || texto.includes('\u0000')
}

/** Los límites de longitud: una guarda contra una salida desbocada, no una métrica de calidad. */
export const LIMITES_LONGITUD = { factor: 3, extra: 40, absoluto: 2000 } as const

/** ¿La longitud del EN es razonable para su ES? */
export function longitudAceptable(textoEs: string, textoEn: string): boolean {
  const maximo = Math.min(
    LIMITES_LONGITUD.absoluto,
    textoEs.length * LIMITES_LONGITUD.factor + LIMITES_LONGITUD.extra,
  )
  return textoEn.length <= maximo
}

/**
 * Lo que se comprueba a TODA traducción de máquina antes de escribirla:
 *
 * - la validación de CV-14 (no vacía, no el ES normalizado, sin controles
 *   nuevos, sin saltos nuevos, con números/URLs/correos/marcadores/código e
 *   identificadores intactos);
 * - sin caracteres bidi ni marcadores del prompt;
 * - longitud acotada;
 * - todos los términos del glosario que el ES usa, conservados.
 */
export function validarTraduccionMaquina(unidad: Unidad, texto: string, glosario: Glosario): void {
  // Bidi y marcadores primero: su diagnóstico es más específico que el de un
  // identificador invariante que se pierde (un marcador pegado es identificar
  // «FIN_DATOS» como cambiado).
  if (tieneBidi(texto)) {
    throw error(
      'CV_TRAD_SALIDA_CARACTERES',
      `la traducción de «${unidad.ruta}» lleva caracteres bidi`,
    )
  }
  if (tieneInvisibles(texto)) {
    throw error(
      'CV_TRAD_SALIDA_CARACTERES',
      `la traducción de «${unidad.ruta}» lleva controles C1/DEL, ZWSP o BOM`,
    )
  }
  if (tieneMarcadores(texto)) {
    throw error('CV_TRAD_SALIDA_CARACTERES', `la traducción de «${unidad.ruta}» lleva marcadores`)
  }
  validarTraduccion(unidad, texto)
  if (!longitudAceptable(unidad.texto, texto)) {
    throw error(
      'CV_TRAD_SALIDA_LARGA',
      `la traducción de «${unidad.ruta}» mide ${texto.length} para un ES de ${unidad.texto.length}: ` +
        'se rechaza una salida desbocada',
    )
  }
  const perdidos = terminosPerdidos(unidad.texto, texto, glosario)
  if (perdidos.length > 0) {
    throw error(
      'CV_TRAD_GLOSARIO_PERDIDO',
      `la traducción de «${unidad.ruta}» perdió términos del glosario: ${perdidos.join(', ')}`,
    )
  }
}

/**
 * Avisos (no errores) de un valor que NO es de máquina: el EN humano puede ser
 * más viejo que el ES y tener otra fecha u otro número, pero un control, un
 * bidi o un marcador nunca son legítimos.
 */
export function avisosDeValorHumano(
  ruta: string,
  textoEs: string,
  textoEn: string,
  glosario: Glosario,
): string[] {
  const avisos: string[] = []
  if (textoEn.trim() === '') avisos.push(`${ruta}: el EN está vacío`)
  if (tieneBidi(textoEn)) avisos.push(`${ruta}: el EN lleva caracteres bidi`)
  if (tieneInvisibles(textoEn)) avisos.push(`${ruta}: el EN lleva controles C1/DEL, ZWSP o BOM`)
  if (tieneMarcadores(textoEn)) avisos.push(`${ruta}: el EN lleva marcadores`)
  if (!longitudAceptable(textoEs, textoEn)) {
    avisos.push(`${ruta}: el EN es mucho más largo que el ES`)
  }
  const perdidos = terminosPerdidos(textoEs, textoEn, glosario)
  if (perdidos.length > 0) {
    avisos.push(`${ruta}: el EN no conserva del glosario: ${perdidos.join(', ')}`)
  }
  const origen = tokensInvariantes(textoEs)
  const traducido = tokensInvariantes(textoEn)
  for (const clase of Object.keys(origen)) {
    const a = [...(origen[clase] ?? [])].sort().join('\u0000')
    const b = [...(traducido[clase] ?? [])].sort().join('\u0000')
    if (a !== b) avisos.push(`${ruta}: el EN cambió ${clase} respecto al ES`)
  }
  if (normalizarParaComparar(textoEn) === normalizarParaComparar(textoEs)) {
    avisos.push(`${ruta}: el EN es el ES`)
  }
  return avisos
}

// ── Montaje y ejecución ─────────────────────────────────────────────────────

/** Vuelve a montar el documento EN desde la estructura del ES y los valores decididos. */
export async function reconstruir(es: unknown, valores: Map<string, string>): Promise<CV> {
  const montar = async (valor: unknown, rutaLogica: string): Promise<unknown> => {
    if (typeof valor === 'string') {
      const politica = clasificarHoja(rutaLogica)
      const hashEs = await hashUnidadTraduccion({
        ruta: rutaLogica,
        texto: valor,
        contexto: politica.contexto,
      })
      const texto = valores.get(claveUnidadPipeline(rutaLogica, hashEs))
      if (texto === undefined) {
        throw error(
          'CV_TRAD_UNIDAD_DESCONOCIDA',
          `no hay valor para «${rutaLogica}»; el documento no se monta a medias`,
        )
      }
      return texto
    }
    if (Array.isArray(valor)) {
      const salida: unknown[] = []
      for (const item of valor) salida.push(await montar(item, `${rutaLogica}[]`))
      return salida
    }
    if (esObjeto(valor)) {
      const salida: Record<string, unknown> = {}
      for (const [clave, hijo] of Object.entries(valor)) {
        salida[clave] = await montar(hijo, unir(rutaLogica, clave))
      }
      return salida
    }
    return valor
  }
  return (await montar(es, '')) as CV
}

export interface OpcionesEjecucion {
  plan: Plan
  es: CV
  traductor: Traductor
  presupuesto: number
  glosario: Glosario
  versionPrompt?: number
  /** El lock de entrada, para conservar la procedencia de lo reutilizado. */
  lock: LockPipeline
  /** El EN actual: los cambios se miden contra él, no contra lo que el plan creía. */
  en: CV
}

/**
 * Ejecuta un plan: comprueba el presupuesto, traduce lo que falta, valida cada
 * salida y monta el EN y el lock nuevos. No escribe archivos.
 */
export async function ejecutarPlan(opciones: OpcionesEjecucion): Promise<ResultadoEjecucion> {
  const { plan, traductor, presupuesto, glosario, lock } = opciones
  const versionPrompt = opciones.versionPrompt ?? VERSION_PROMPT
  if (!Number.isInteger(presupuesto) || presupuesto < 0) {
    throw error(
      'CV_TRAD_PRESUPUESTO',
      `el presupuesto debe ser un entero ≥ 0; llegó ${presupuesto}`,
    )
  }
  if (plan.llamadas > presupuesto) {
    throw error(
      'CV_TRAD_PRESUPUESTO',
      `el plan necesita ${plan.llamadas} llamadas y el presupuesto es ${presupuesto}: ` +
        'no se traduce nada ni se escribe nada',
    )
  }

  const hashDelGlosario = await hashGlosario(glosario)
  const valores = new Map<string, string>()
  const entradas: Record<string, EntradaPipeline> = {}
  let llamadas = 0

  for (const decision of plan.decisiones) {
    const anterior = lock.unidades[decision.clave]
    let texto: string
    let estadoFinal: EstadoPipeline | null = decision.estado
    let proveedor = anterior?.proveedor ?? null
    let modelo = anterior?.modelo ?? null

    if (decision.accion === 'traducir') {
      const unidad: Unidad = {
        ruta: decision.ruta,
        texto: decision.textoEs,
        contexto: decision.contexto,
      }
      const resultado = await traductor.traducir(unidad)
      validarTraduccionMaquina(unidad, resultado.texto, glosario)
      texto = resultado.texto
      estadoFinal = 'maquina'
      proveedor = resultado.proveedor
      modelo = resultado.modelo
      llamadas += 1
    } else {
      texto = decision.textoFinal as string
    }

    valores.set(decision.clave, texto)
    if (estadoFinal !== null) {
      // Si el texto final y el estado son los de siempre, la entrada se conserva
      // tal cual: si no cambió nada, el lock no cambia tampoco (y una corrida sin
      // trabajo no escribe archivos).
      entradas[decision.clave] =
        anterior &&
        anterior.hashEn === (await hashTextoEn(texto)) &&
        anterior.estado === estadoFinal
          ? anterior
          : {
              ruta: decision.ruta,
              hashEs: decision.hashEs,
              hashEn: await hashTextoEn(texto),
              estado: estadoFinal,
              proveedor: estadoFinal === 'maquina' || estadoFinal === 'revisado' ? proveedor : null,
              modelo: estadoFinal === 'maquina' || estadoFinal === 'revisado' ? modelo : null,
              versionPrompt,
              hashGlosario: hashDelGlosario,
            }
    }
  }

  // El documento se monta en el orden del ES. Si el CONTENIDO final es el mismo
  // que ya había (solo cambió el orden), se conserva el EN tal cual: reordenar
  // el ES no es motivo para reescribir el EN ni para fingir que no pasó nada.
  const enMontado = await reconstruir(opciones.es, valores)
  const en = mismoContenido(opciones.en, enMontado) ? opciones.en : enMontado
  // Los cambios se miden hoja a hoja contra el EN real: un reordenamiento
  // aparece como lo que es, no como cero cambios.
  const cambios = diferenciasEn(opciones.en, en)
  const validado = validarIdiomaCV(en, 'en', 'en')
  if (validado.errores.length > 0) {
    throw error(
      'CV_TRAD_SALIDA_INVALIDA',
      'el EN montado no cumple el contrato (defecto del pipeline):\n' +
        validado.errores.map((e) => `  ${e.codigo} en ${e.ruta}: ${e.mensaje}`).join('\n'),
    )
  }

  return { en, lock: { version: VERSION_PIPELINE, unidades: entradas }, llamadas, cambios }
}

// ── Siembra ────────────────────────────────────────────────────────────────

/**
 * Exige que ES y EN tengan la misma ESTRUCTURA antes de sembrar.
 *
 * Las listas tienen que tener el mismo número de elementos: sembrar por índice
 * con una lista EN más corta asignaría el EN de una posición al ES de otra y
 * dejaría hojas sin par en silencio. Las claves de objeto que solo están en EN
 * también son un error (el ES manda). Una clave opcional del ES ausente en EN
 * sí se admite: el esquema la declara opcional y no hay nada que emparejar.
 */
export function exigirParidadEstructural(es: unknown, en: unknown): void {
  const recorrer = (valorEs: unknown, valorEn: unknown, ruta: string): void => {
    if (Array.isArray(valorEs)) {
      if (!Array.isArray(valorEn)) {
        throw error('CV_TRAD_ESTRUCTURA', `«${ruta}» es lista en ES y ${tipoDe(valorEn)} en EN`)
      }
      if (valorEs.length !== valorEn.length) {
        throw error(
          'CV_TRAD_ESTRUCTURA',
          `«${ruta}» tiene ${valorEs.length} elementos en ES y ${valorEn.length} en EN: ` +
            'la siembra por índice no puede emparejarlos',
        )
      }
      for (const [i, item] of valorEs.entries()) recorrer(item, valorEn[i], `${ruta}[${i}]`)
      return
    }
    if (esObjeto(valorEs)) {
      if (!esObjeto(valorEn)) {
        throw error('CV_TRAD_ESTRUCTURA', `«${ruta}» es objeto en ES y ${tipoDe(valorEn)} en EN`)
      }
      for (const clave of Object.keys(valorEn)) {
        if (!(clave in valorEs)) {
          throw error(
            'CV_TRAD_ESTRUCTURA',
            `«${unir(ruta, clave)}» existe en EN y no en ES: el ES manda`,
          )
        }
      }
      for (const [clave, hijo] of Object.entries(valorEs)) {
        recorrer(hijo, valorEn[clave], unir(ruta, clave))
      }
      return
    }
    if (valorEn !== undefined && typeof valorEs === 'string' && typeof valorEn !== 'string') {
      throw error('CV_TRAD_ESTRUCTURA', `«${ruta}» es texto en ES y ${tipoDe(valorEn)} en EN`)
    }
  }
  recorrer(es, en, '')
}

/**
 * Siembra el lock desde el EN actual: cada hoja con EN queda como `humano`.
 * Es lo que se hizo con el EN existente, que lo escribió una persona.
 *
 * Empareja por ruta con índices: la siembra es la operación inicial, cuando los
 * dos documentos están alineados. La estructura se exige antes (paridad de
 * listas incluida): una hoja del EN que no corresponda a ninguna ruta del ES es
 * un error, no se descarta en silencio.
 */
export async function sembrarLock(
  es: CV,
  en: CV,
  glosario: Glosario,
  versionPrompt: number = VERSION_PROMPT,
): Promise<LockPipeline> {
  exigirParidadEstructural(es, en)
  const hojasEs = hojasDeEs(es)
  const porRuta = new Map(hojasDeEn(en).map((hoja) => [hoja.rutaIndice, hoja.texto]))
  const hashDelGlosario = await hashGlosario(glosario)
  const unidades: Record<string, EntradaPipeline> = {}
  const textos = new Map<string, string | undefined>()

  for (const hoja of hojasEs) {
    const politica = clasificarHoja(hoja.rutaLogica)
    const textoEn = porRuta.get(hoja.rutaIndice)
    if (politica.clase === 'estructura') continue
    const hashEs = await hashUnidadTraduccion({
      ruta: hoja.rutaLogica,
      texto: hoja.texto,
      contexto: politica.contexto,
    })
    const clave = claveUnidadPipeline(hoja.rutaLogica, hashEs)
    const previo = textos.get(clave)
    if (previo !== undefined && textoEn !== undefined && previo !== textoEn) {
      throw error(
        'CV_TRAD_CONFLICTO',
        `las hojas de «${hoja.rutaLogica}» con el mismo ES tienen EN distinto: ` +
          `[${JSON.stringify(previo)}, ${JSON.stringify(textoEn)}]; ` +
          'el lock no puede guardar dos traducciones para la misma clave',
      )
    }
    if (!textos.has(clave)) textos.set(clave, textoEn)
    if (textoEn === undefined || unidades[clave]) continue
    unidades[clave] = {
      ruta: hoja.rutaLogica,
      hashEs,
      hashEn: await hashTextoEn(textoEn),
      estado: 'humano',
      proveedor: null,
      modelo: null,
      versionPrompt,
      hashGlosario: hashDelGlosario,
    }
  }

  return { version: VERSION_PIPELINE, unidades }
}

// ── Revisión humana ────────────────────────────────────────────────────────

export interface OpcionesRevision {
  plan: Plan
  lock: LockPipeline
  glosario: Glosario
  versionPrompt?: number
  /** Acepta todo sin preguntar (el humano ya lo miró; en pruebas, no hay humano). */
  aceptarTodo: boolean
  /** Cómo se pregunta por unidad. Sin terminal, lo pendiente se rechaza. */
  preguntar?: (decision: DecisionUnidad, diff: string) => Promise<boolean>
}

export interface ResultadoRevision {
  lock: LockPipeline
  revisadas: DecisionUnidad[]
  rechazadas: DecisionUnidad[]
  sinEn: DecisionUnidad[]
}

/** El bloque de diff de una unidad: ES de origen, EN actual y estado. */
export function diffUnidad(decision: DecisionUnidad): string {
  const antes = decision.textoEn === undefined ? '(sin EN)' : decision.textoEn
  return [
    `${decision.rutaIndice} · ${decision.estado ?? decision.accion} · ${decision.motivo}`,
    `  - ES: ${decision.textoEs}`,
    `  + EN: ${antes}`,
  ].join('\n')
}

/**
 * Lo que una persona tiene que mirar: pendientes, traducciones de máquina y EN
 * tocados a mano que el lock todavía no registra.
 */
export function unidadesRevisables(plan: Plan): DecisionUnidad[] {
  return plan.decisiones.filter((decision) => {
    if (decision.accion === 'estructura' || decision.accion === 'intacta') return false
    return (
      decision.estado === 'maquina' ||
      decision.estado === 'pendiente' ||
      decision.accion === 'humano' ||
      (decision.accion === 'traducir' && decision.textoEn !== undefined)
    )
  })
}

/**
 * Marca como `revisado` lo que una persona acepta: no traduce ni toca en.json.
 * Solo se escribe el lock.
 */
export async function revisarPlan(opciones: OpcionesRevision): Promise<ResultadoRevision> {
  const { plan, lock, glosario, aceptarTodo } = opciones
  const versionPrompt = opciones.versionPrompt ?? VERSION_PROMPT
  const hashDelGlosario = await hashGlosario(glosario)
  const unidades: Record<string, EntradaPipeline> = { ...lock.unidades }
  const revisadas: DecisionUnidad[] = []
  const rechazadas: DecisionUnidad[] = []
  const sinEn: DecisionUnidad[] = []

  for (const decision of unidadesRevisables(plan)) {
    const anterior = lock.unidades[decision.clave]
    if (decision.textoEn === undefined) {
      sinEn.push(decision)
      continue
    }
    const diff = diffUnidad(decision)
    const acepta = aceptarTodo
      ? true
      : opciones.preguntar
        ? await opciones.preguntar(decision, diff)
        : false
    if (!acepta) {
      rechazadas.push(decision)
      continue
    }
    unidades[decision.clave] = {
      ruta: decision.ruta,
      hashEs: decision.hashEs,
      hashEn: await hashTextoEn(decision.textoEn),
      estado: 'revisado',
      proveedor: anterior?.proveedor ?? null,
      modelo: anterior?.modelo ?? null,
      versionPrompt,
      hashGlosario: hashDelGlosario,
    }
    revisadas.push(decision)
  }

  // Poda: fuera las entradas que ya no existen en el ES.
  for (const clave of plan.huerfanas) delete unidades[clave]

  return { lock: { version: VERSION_PIPELINE, unidades }, revisadas, rechazadas, sinEn }
}

// ── Escritura atómica ───────────────────────────────────────────────────────

/** Lo mínimo del sistema de archivos que hace falta para escribir un par de archivos. */
export interface FsAtomico {
  writeFileSync(ruta: string, texto: string): void
  renameSync(desde: string, hasta: string): void
  rmSync(ruta: string, opciones?: { force?: boolean }): void
}

export interface ArchivoAEscribir {
  ruta: string
  texto: string
}

/**
 * Escribe varios archivos con la técnica de temporal + rename.
 *
 * Primero se escriben TODOS los temporales (en el mismo directorio que su
 * destino, para que el rename no cruce sistemas de archivos), y solo cuando
 * todos están completos se renombran, EN ORDEN: el lock va el último.
 *
 * ═══ LO QUE ESTO NO ES ═══
 *
 * No es una transacción de dos archivos: POSIX renombra uno cada vez. Un fallo
 * mientras se escriben los temporales deja los destinos intactos y borra los
 * temporales (probado). Un fallo ENTRE los dos renames deja un par
 * inconsistente, y ningún orden lo evita sin un diario o un sistema de archivos
 * transaccional. La mitigación es el orden: con el lock al final, el peor caso
 * es un EN nuevo con un lock viejo, que la siguiente corrida detecta
 * (--check: el EN cambió sin registrar) y se recupera marcando lo que haya como
 * humano/corrigiendo a mano. Nunca queda un archivo a medias: cada rename es
 * atómico.
 */
export function escribirArchivosAtomicos(
  archivos: readonly ArchivoAEscribir[],
  fs: FsAtomico,
): void {
  if (archivos.length === 0) return
  // Sufijo único sin depender de Node: este módulo también se carga en la app.
  const único = () => `${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 10)}`
  const temporales = archivos.map((archivo) => ({
    ...archivo,
    temporal: `${archivo.ruta}.${único()}.tmp`,
  }))
  try {
    for (const archivo of temporales) fs.writeFileSync(archivo.temporal, archivo.texto)
    for (const archivo of temporales) fs.renameSync(archivo.temporal, archivo.ruta)
  } catch (fallo) {
    for (const archivo of temporales) fs.rmSync(archivo.temporal, { force: true })
    throw fallo
  }
}
