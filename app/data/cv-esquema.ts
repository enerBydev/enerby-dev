/**
 * El contrato del CV v2: los tipos Y la comprobación en tiempo de ejecución.
 *
 * ═══ POR QUÉ HAY UN VALIDADOR Y NO SOLO TIPOS ═══
 *
 * Un `as` no comprueba nada: le dice al compilador que se calle. El CV se edita
 * desde un panel y llega por JSON, así que el dato puede no cumplir el tipo aunque
 * TypeScript esté contento. Aquí se mira el valor de verdad, y el error lleva
 * NOMBRE y RUTA (`CV_SLUG_DUPLICADO en es.destacados[2].slug`) en vez de un
 * «algo falló» que obliga a buscar a mano.
 *
 * ═══ SIN DEPENDENCIAS, A PROPÓSITO ═══
 *
 * Zod o Valibot habrían sido menos código, pero este módulo lo tienen que poder
 * cargar la app (navegador), el panel y el Worker (sin Node), las pruebas con
 * `node --experimental-strip-types` y los generadores/traductores. Un validador
 * propio de ~300 líneas evita una dependencia en un sitio donde el contrato es
 * pequeño y estable, y evita además que la validación dependa de la versión de
 * una librería que nadie más usa. Si el contrato crece hasta que escribirlo a mano
 * sea un lastre, se cambia en CV-15 con la migración delante.
 *
 * ═══ LO QUE NO HACE ═══
 *
 * No normaliza ni recorta: devuelve el MISMO objeto que recibió. Una clave
 * desconocida no se borra; se conserva y se AVISA. Perder contenido por no
 * entenderlo es peor que enseñarlo roto, y el panel republica lo que carga.
 *
 * La paridad ES/EN (mismas claves, mismos slugs destacados) es una prueba del
 * documento completo, no del idioma suelto: aquí cada archivo se valida contra su
 * propio contrato y contra su `codigo`.
 */
import type { CategoriaProyecto } from './proyectos'

export type CodigoIdioma = 'es' | 'en'

export interface Puesto {
  rol: string
  org: string
  periodo: string
  lugar: string
  puntos: string[]
  /** Línea de tecnologías al pie del puesto. Solo donde aporta. */
  tecnologias?: string
}

export interface Estudio {
  titulo: string
  centro: string
  periodo: string
  nota: string
}

export interface GrupoHabilidad {
  titulo: string
  lineas: string[]
}

/**
 * Un curso o una certificación.
 *
 * `credencial` es opcional a propósito: un curso sin folio verificable sigue
 * valiendo la pena contarlo, y obligar a inventarse uno es peor que no tenerlo.
 */
export interface Curso {
  titulo: string
  emisor: string
  periodo: string
  /** URL o folio de verificación, si lo hay. */
  credencial?: string
}

export interface DestacadoCV {
  /** Slug en proyectos.ts — de ahí salen nombre, repo, año y stack. */
  slug: string
  /** La prosa del CV, más apretada que la de la web. */
  lineas: string[]
}

export interface Etiquetas {
  perfil: string
  destacados: string
  experiencia: string
  habilidades: string
  blandas: string
  formacion: string
  cursos: string
  idiomas: string
  adicional: string
  stack: string
  descargar: string
  /** El texto del botón cuando NO hay historial: llegada directa. */
  volver: string
  /**
   * El verbo, para cuando SÍ hay historial y el texto se compone.
   *
   * Sin esto, el CV en inglés enseñaba «volver al portafolio» a un lector inglés:
   * `volver` estaba traducido pero solo cubría el camino sin historial, que es el
   * menos frecuente. Una traducción a medias es una traducción rota.
   */
  verboVolver: string
  /**
   * Cómo se llama cada mitad del oficio en este idioma.
   *
   * `Record<CategoriaProyecto, …>` y no un objeto escrito a mano: un literal no
   * está atado al tipo, y añadir una categoría dejaría el CV incompleto en
   * silencio mientras el portafolio sí se pone rojo.
   */
  categorias: Record<CategoriaProyecto, string>
  /**
   * Cada destino, con su preposición ya contraída.
   *
   * Las claves `proyecto` y `cv` son las rutas dinámicas; las que empiezan por
   * `/` son rutas literales y ganan sobre el texto del menú, que está en español.
   */
  nombresVolver: Record<string, string>
  otroIdioma: string
  otroIdiomaRuta: string
}

export interface CV {
  codigo: CodigoIdioma
  titular: string
  resumen: string
  destacados: DestacadoCV[]
  experiencia: Puesto[]
  habilidades: GrupoHabilidad[]
  blandas: string[]
  formacion: Estudio[]
  /**
   * OPCIONAL: un CV sin cursos es un estado legítimo. Declararlo requerido
   * obligaría a llevar un `cursos: []` que no significa nada. Con `?` más el
   * `v-if` de la hoja, un CV sin cursos simplemente no enseña la sección.
   */
  cursos?: Curso[]
  idiomas: string[]
  adicional: { k: string; v: string }[]
  etiquetas: Etiquetas
}

// ── Errores nombrados ─────────────────────────────────────────────────────────

export type CodigoErrorCV =
  | 'CV_ES_AUSENTE'
  | 'CV_EN_AUSENTE'
  | 'CV_CLAVE_FALTANTE'
  | 'CV_TIPO_INVALIDO'
  | 'CV_VALOR_VACIO'
  | 'CV_CODIGO_INCOHERENTE'
  | 'CV_SLUG_DUPLICADO'
  | 'CV_LOCK_VERSION'
  | 'CV_LOCK_CLAVE_INCOHERENTE'
  | 'CV_LOCK_HASH'
  | 'CV_LOCK_ESTADO'

export interface ErrorCV {
  codigo: CodigoErrorCV
  /** Ruta legible dentro del documento: `es.destacados[2].slug`. */
  ruta: string
  mensaje: string
}

export interface AvisoCV {
  codigo: 'CV_CLAVE_DESCONOCIDA'
  ruta: string
  mensaje: string
}

export interface ResultadoValidacion {
  errores: ErrorCV[]
  avisos: AvisoCV[]
}

const error = (codigo: CodigoErrorCV, ruta: string, mensaje: string): ErrorCV => ({
  codigo,
  ruta,
  mensaje,
})

// ── Piezas reutilizables ──────────────────────────────────────────────────────

const esObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

function exigirObjeto(
  valor: unknown,
  ruta: string,
  errores: ErrorCV[],
): Record<string, unknown> | null {
  if (valor === undefined) {
    errores.push(error('CV_CLAVE_FALTANTE', ruta, 'falta el objeto'))
    return null
  }
  if (!esObjeto(valor)) {
    errores.push(error('CV_TIPO_INVALIDO', ruta, 'debe ser un objeto'))
    return null
  }
  return valor
}

function exigirTexto(valor: unknown, ruta: string, errores: ErrorCV[]): valor is string {
  if (valor === undefined) {
    errores.push(error('CV_CLAVE_FALTANTE', ruta, 'falta el texto'))
    return false
  }
  if (typeof valor !== 'string') {
    errores.push(error('CV_TIPO_INVALIDO', ruta, 'debe ser texto'))
    return false
  }
  if (!valor.trim()) {
    errores.push(error('CV_VALOR_VACIO', ruta, 'no puede estar vacío'))
    return false
  }
  return true
}

function textoOpcional(valor: unknown, ruta: string, errores: ErrorCV[]): void {
  if (valor !== undefined) exigirTexto(valor, ruta, errores)
}

function exigirLista(valor: unknown, ruta: string, errores: ErrorCV[]): unknown[] | null {
  if (valor === undefined) {
    errores.push(error('CV_CLAVE_FALTANTE', ruta, 'falta la lista'))
    return null
  }
  if (!Array.isArray(valor)) {
    errores.push(error('CV_TIPO_INVALIDO', ruta, 'debe ser una lista'))
    return null
  }
  return valor
}

function exigirListaTexto(
  valor: unknown,
  ruta: string,
  errores: ErrorCV[],
  { noVacia = true }: { noVacia?: boolean } = {},
): void {
  const lista = exigirLista(valor, ruta, errores)
  if (!lista) return
  if (noVacia && lista.length === 0) {
    errores.push(error('CV_VALOR_VACIO', ruta, 'la lista no puede estar vacía'))
    return
  }
  for (const [i, item] of lista.entries()) exigirTexto(item, `${ruta}[${i}]`, errores)
}

function revisarClaves(
  objeto: Record<string, unknown>,
  conocidas: readonly string[],
  ruta: string,
  avisos: AvisoCV[],
): void {
  for (const clave of Object.keys(objeto)) {
    if (conocidas.includes(clave)) continue
    avisos.push({
      codigo: 'CV_CLAVE_DESCONOCIDA',
      ruta: `${ruta}.${clave}`,
      mensaje: 'se conserva tal cual; añádela al esquema si es permanente',
    })
  }
}

// ── El contrato de un idioma ──────────────────────────────────────────────────

const CLAVES_IDIOMA = [
  'codigo',
  'titular',
  'resumen',
  'destacados',
  'experiencia',
  'habilidades',
  'blandas',
  'formacion',
  'cursos',
  'idiomas',
  'adicional',
  'etiquetas',
] as const

const CLAVES_ETIQUETAS = [
  'perfil',
  'destacados',
  'experiencia',
  'habilidades',
  'blandas',
  'formacion',
  'cursos',
  'idiomas',
  'adicional',
  'stack',
  'descargar',
  'volver',
  'verboVolver',
  'categorias',
  'nombresVolver',
  'otroIdioma',
  'otroIdiomaRuta',
] as const satisfies readonly (keyof Etiquetas)[]

const CLAVES_ETIQUETAS_TEXTO = CLAVES_ETIQUETAS.filter(
  (k) => k !== 'categorias' && k !== 'nombresVolver',
)

/** Las dos mitades del oficio, atadas al tipo sin importar el módulo con JSON. */
const CATEGORIAS = ['software', 'web'] as const satisfies readonly CategoriaProyecto[]

/**
 * Valida UN idioma contra el contrato.
 *
 * `esperado` es el idioma que el archivo dice ser (por su nombre), y `codigo` tiene
 * que coincidir con él: un `en.json` con `codigo: "es"` es un documento que se
 * pinta en un idioma y se rotula en otro.
 */
export function validarIdiomaCV(
  valor: unknown,
  esperado: CodigoIdioma,
  ruta: string = esperado,
): ResultadoValidacion {
  const errores: ErrorCV[] = []
  const avisos: AvisoCV[] = []
  const cv = exigirObjeto(valor, ruta, errores)
  if (!cv) return { errores, avisos }

  revisarClaves(cv, CLAVES_IDIOMA, ruta, avisos)

  // El código del idioma: obligatorio, del tipo correcto y coherente con el archivo.
  if (cv.codigo === undefined) {
    errores.push(error('CV_CLAVE_FALTANTE', `${ruta}.codigo`, 'falta el código de idioma'))
  } else if (cv.codigo !== 'es' && cv.codigo !== 'en') {
    errores.push(error('CV_TIPO_INVALIDO', `${ruta}.codigo`, 'debe ser «es» o «en»'))
  } else if (cv.codigo !== esperado) {
    errores.push(
      error(
        'CV_CODIGO_INCOHERENTE',
        `${ruta}.codigo`,
        `dice «${cv.codigo}» pero el archivo es del idioma «${esperado}»`,
      ),
    )
  }

  exigirTexto(cv.titular, `${ruta}.titular`, errores)
  exigirTexto(cv.resumen, `${ruta}.resumen`, errores)

  // Destacados: además de la forma, el slug no se repite dentro del idioma.
  const destacados = exigirLista(cv.destacados, `${ruta}.destacados`, errores)
  if (destacados) {
    const vistos = new Map<string, number>()
    for (const [i, item] of destacados.entries()) {
      const r = `${ruta}.destacados[${i}]`
      const d = exigirObjeto(item, r, errores)
      if (!d) continue
      revisarClaves(d, ['slug', 'lineas'], r, avisos)
      if (exigirTexto(d.slug, `${r}.slug`, errores)) {
        const anterior = vistos.get(d.slug)
        if (anterior !== undefined) {
          errores.push(
            error(
              'CV_SLUG_DUPLICADO',
              `${r}.slug`,
              `«${d.slug}» ya aparece en ${ruta}.destacados[${anterior}]`,
            ),
          )
        } else {
          vistos.set(d.slug, i)
        }
      }
      exigirListaTexto(d.lineas, `${r}.lineas`, errores)
    }
  }

  const experiencia = exigirLista(cv.experiencia, `${ruta}.experiencia`, errores)
  if (experiencia) {
    for (const [i, item] of experiencia.entries()) {
      const r = `${ruta}.experiencia[${i}]`
      const p = exigirObjeto(item, r, errores)
      if (!p) continue
      revisarClaves(p, ['rol', 'org', 'periodo', 'lugar', 'puntos', 'tecnologias'], r, avisos)
      for (const clave of ['rol', 'org', 'periodo', 'lugar'] as const) {
        exigirTexto(p[clave], `${r}.${clave}`, errores)
      }
      exigirListaTexto(p.puntos, `${r}.puntos`, errores)
      textoOpcional(p.tecnologias, `${r}.tecnologias`, errores)
    }
  }

  const habilidades = exigirLista(cv.habilidades, `${ruta}.habilidades`, errores)
  if (habilidades) {
    for (const [i, item] of habilidades.entries()) {
      const r = `${ruta}.habilidades[${i}]`
      const g = exigirObjeto(item, r, errores)
      if (!g) continue
      revisarClaves(g, ['titulo', 'lineas'], r, avisos)
      exigirTexto(g.titulo, `${r}.titulo`, errores)
      exigirListaTexto(g.lineas, `${r}.lineas`, errores)
    }
  }

  exigirListaTexto(cv.blandas, `${ruta}.blandas`, errores)

  const formacion = exigirLista(cv.formacion, `${ruta}.formacion`, errores)
  if (formacion) {
    for (const [i, item] of formacion.entries()) {
      const r = `${ruta}.formacion[${i}]`
      const f = exigirObjeto(item, r, errores)
      if (!f) continue
      revisarClaves(f, ['titulo', 'centro', 'periodo', 'nota'], r, avisos)
      for (const clave of ['titulo', 'centro', 'periodo', 'nota'] as const) {
        exigirTexto(f[clave], `${r}.${clave}`, errores)
      }
    }
  }

  // Cursos es opcional, pero si viene tiene que ser utilizable.
  if (cv.cursos !== undefined) {
    const cursos = exigirLista(cv.cursos, `${ruta}.cursos`, errores)
    if (cursos) {
      for (const [i, item] of cursos.entries()) {
        const r = `${ruta}.cursos[${i}]`
        const c = exigirObjeto(item, r, errores)
        if (!c) continue
        revisarClaves(c, ['titulo', 'emisor', 'periodo', 'credencial'], r, avisos)
        for (const clave of ['titulo', 'emisor', 'periodo'] as const) {
          exigirTexto(c[clave], `${r}.${clave}`, errores)
        }
        textoOpcional(c.credencial, `${r}.credencial`, errores)
      }
    }
  }

  exigirListaTexto(cv.idiomas, `${ruta}.idiomas`, errores)

  const adicional = exigirLista(cv.adicional, `${ruta}.adicional`, errores)
  if (adicional) {
    for (const [i, item] of adicional.entries()) {
      const r = `${ruta}.adicional[${i}]`
      const a = exigirObjeto(item, r, errores)
      if (!a) continue
      revisarClaves(a, ['k', 'v'], r, avisos)
      exigirTexto(a.k, `${r}.k`, errores)
      exigirTexto(a.v, `${r}.v`, errores)
    }
  }

  const etiquetas = exigirObjeto(cv.etiquetas, `${ruta}.etiquetas`, errores)
  if (etiquetas) {
    revisarClaves(etiquetas, CLAVES_ETIQUETAS, `${ruta}.etiquetas`, avisos)
    for (const clave of CLAVES_ETIQUETAS_TEXTO) {
      exigirTexto(etiquetas[clave], `${ruta}.etiquetas.${clave}`, errores)
    }
    const categorias = exigirObjeto(etiquetas.categorias, `${ruta}.etiquetas.categorias`, errores)
    if (categorias) {
      for (const clave of CATEGORIAS) {
        exigirTexto(categorias[clave], `${ruta}.etiquetas.categorias.${clave}`, errores)
      }
    }
    const nombres = exigirObjeto(
      etiquetas.nombresVolver,
      `${ruta}.etiquetas.nombresVolver`,
      errores,
    )
    if (nombres) {
      // Las claves son rutas: el conjunto es abierto a propósito, no se avisa.
      for (const [clave, v] of Object.entries(nombres)) {
        exigirTexto(v, `${ruta}.etiquetas.nombresVolver.${clave}`, errores)
      }
    }
    if (typeof etiquetas.otroIdiomaRuta === 'string' && !etiquetas.otroIdiomaRuta.startsWith('/')) {
      errores.push(
        error(
          'CV_TIPO_INVALIDO',
          `${ruta}.etiquetas.otroIdiomaRuta`,
          'debe ser una ruta que empiece por «/»',
        ),
      )
    }
  }

  return { errores, avisos }
}

// ── La carga de los dos idiomas ───────────────────────────────────────────────

export interface EntradasCV {
  es?: unknown
  en?: unknown
}

export type ResultadoCargaCV =
  | { ok: true; es: CV; en: CV; avisos: AvisoCV[] }
  | { ok: false; errores: ErrorCV[]; avisos: AvisoCV[] }

/**
 * Carga los dos idiomas ya separados en archivos.
 *
 * Devuelve los MISMOS objetos que recibió, sin reconstruirlos: el panel
 * republica lo que carga y una reconstrucción borraría cualquier clave que el
 * esquema no conozca. Los avisos dicen cuáles son; no se eliminan.
 */
export function cargarCV(entradas: EntradasCV): ResultadoCargaCV {
  const errores: ErrorCV[] = []
  const avisos: AvisoCV[] = []

  if (entradas.es === undefined) {
    errores.push(error('CV_ES_AUSENTE', 'es', 'falta content/cv/es.json'))
  }
  if (entradas.en === undefined) {
    errores.push(error('CV_EN_AUSENTE', 'en', 'falta content/cv/en.json'))
  }

  for (const [codigo, valor] of [
    ['es', entradas.es],
    ['en', entradas.en],
  ] as const) {
    if (valor === undefined) continue
    const resultado = validarIdiomaCV(valor, codigo, codigo)
    errores.push(...resultado.errores)
    avisos.push(...resultado.avisos)
  }

  if (errores.length > 0) return { ok: false, errores, avisos }
  return { ok: true, es: entradas.es as CV, en: entradas.en as CV, avisos }
}

// ── El lock de traducción ─────────────────────────────────────────────────────

export const ESTADOS = ['humano', 'maquina', 'revisado', 'pendiente'] as const
export type EstadoTraduccion = (typeof ESTADOS)[number]

export interface EntradaLock {
  /** Unidad traducible: una sección de primer nivel, `es.titular`. */
  unidad: string
  hashEs: string
  hashEn: string
  estado: EstadoTraduccion
}

export interface LockCV {
  version: 1
  algoritmo: 'sha256'
  idiomaOrigen: 'es'
  entradas: Record<string, EntradaLock>
}

export interface EntradaTraduccion {
  unidad: string
  hashEs: string
  hashEn: string
  /** Nulo cuando la traducción es humana: no hay proveedor que registrar. */
  proveedor: string | null
  modelo: string | null
  prompt: string | null
}

export interface TraduccionLockCV {
  version: 1
  entradas: Record<string, EntradaTraduccion>
}

const HASH = /^[a-f0-9]{64}$/

function validarHash(valor: unknown, ruta: string, errores: ErrorCV[]): valor is string {
  if (typeof valor !== 'string') {
    errores.push(error('CV_TIPO_INVALIDO', ruta, 'el hash debe ser texto'))
    return false
  }
  if (!HASH.test(valor)) {
    errores.push(error('CV_LOCK_HASH', ruta, 'no es un SHA-256 en minúsculas'))
    return false
  }
  return true
}

/** Valida el estado vigente por unidad. */
export function validarLockCV(valor: unknown): ResultadoValidacion {
  const errores: ErrorCV[] = []
  const avisos: AvisoCV[] = []
  const lock = exigirObjeto(valor, 'lock', errores)
  if (!lock) return { errores, avisos }

  if (lock.version !== 1) {
    errores.push(error('CV_LOCK_VERSION', 'lock.version', 'debe ser 1'))
  }
  if (lock.algoritmo !== 'sha256') {
    errores.push(error('CV_LOCK_VERSION', 'lock.algoritmo', 'debe ser «sha256»'))
  }
  if (lock.idiomaOrigen !== 'es') {
    errores.push(error('CV_LOCK_VERSION', 'lock.idiomaOrigen', 'debe ser «es»'))
  }

  const entradas = exigirObjeto(lock.entradas, 'lock.entradas', errores)
  if (entradas) {
    for (const [clave, v] of Object.entries(entradas)) {
      const r = `lock.entradas.${clave}`
      if (!HASH.test(clave)) {
        errores.push(error('CV_LOCK_HASH', r, 'la clave no es un SHA-256 en minúsculas'))
      }
      const e = exigirObjeto(v, r, errores)
      if (!e) continue
      revisarClaves(e, ['unidad', 'hashEs', 'hashEn', 'estado'], r, avisos)
      exigirTexto(e.unidad, `${r}.unidad`, errores)
      if (validarHash(e.hashEs, `${r}.hashEs`, errores) && e.hashEs !== clave) {
        errores.push(
          error('CV_LOCK_CLAVE_INCOHERENTE', r, 'la clave debe ser el hashEs de la entrada'),
        )
      }
      validarHash(e.hashEn, `${r}.hashEn`, errores)
      if (!ESTADOS.includes(e.estado as EstadoTraduccion)) {
        errores.push(
          error('CV_LOCK_ESTADO', `${r}.estado`, `debe ser uno de: ${ESTADOS.join(', ')}`),
        )
      }
    }
  }

  return { errores, avisos }
}

/** Valida la procedencia de cada traducción. */
export function validarTraduccionLockCV(valor: unknown): ResultadoValidacion {
  const errores: ErrorCV[] = []
  const avisos: AvisoCV[] = []
  const lock = exigirObjeto(valor, 'traduccion', errores)
  if (!lock) return { errores, avisos }

  if (lock.version !== 1) {
    errores.push(error('CV_LOCK_VERSION', 'traduccion.version', 'debe ser 1'))
  }

  const entradas = exigirObjeto(lock.entradas, 'traduccion.entradas', errores)
  if (entradas) {
    for (const [clave, v] of Object.entries(entradas)) {
      const r = `traduccion.entradas.${clave}`
      if (!HASH.test(clave)) {
        errores.push(error('CV_LOCK_HASH', r, 'la clave no es un SHA-256 en minúsculas'))
      }
      const e = exigirObjeto(v, r, errores)
      if (!e) continue
      revisarClaves(e, ['unidad', 'hashEs', 'hashEn', 'proveedor', 'modelo', 'prompt'], r, avisos)
      exigirTexto(e.unidad, `${r}.unidad`, errores)
      if (validarHash(e.hashEs, `${r}.hashEs`, errores) && e.hashEs !== clave) {
        errores.push(
          error('CV_LOCK_CLAVE_INCOHERENTE', r, 'la clave debe ser el hashEs de la entrada'),
        )
      }
      validarHash(e.hashEn, `${r}.hashEn`, errores)
      for (const campo of ['proveedor', 'modelo', 'prompt'] as const) {
        if (e[campo] !== null) exigirTexto(e[campo], `${r}.${campo}`, errores)
      }
    }
  }

  return { errores, avisos }
}

// ── Huellas ──────────────────────────────────────────────────────────────────

/**
 * JSON canónico: claves ordenadas, sin espacios. El mismo valor da el mismo hash
 * en cualquier máquina, que es todo lo que un lock necesita.
 */
export function jsonCanonico(valor: unknown): string {
  if (valor === null || typeof valor !== 'object') return JSON.stringify(valor) ?? 'null'
  if (Array.isArray(valor)) return `[${valor.map(jsonCanonico).join(',')}]`
  const objeto = valor as Record<string, unknown>
  const claves = Object.keys(objeto).sort()
  return `{${claves.map((k) => `${JSON.stringify(k)}:${jsonCanonico(objeto[k])}`).join(',')}}`
}

/**
 * SHA-256 en hexadecimal, con la Web Crypto que ya existe en navegador, Node y
 * Workers. Sin `node:crypto`: este módulo también corre en el navegador.
 */
export async function hashUnidad(valor: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(jsonCanonico(valor))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Las unidades traducibles de un idioma: sus secciones de primer nivel. */
export function unidadesDeIdioma(cv: CV, codigo: CodigoIdioma): { ruta: string; valor: unknown }[] {
  return Object.entries(cv)
    .filter(([clave]) => clave !== 'codigo')
    .map(([clave, valor]) => ({ ruta: `${codigo}.${clave}`, valor }))
}

/**
 * El par `{ es, en }` del cuerpo que manda el panel, o el motivo del rechazo.
 *
 * La regla no es formalismo: publicar escribe los dos archivos y regenera el
 * agregado. Un cuerpo con SOLO `es` se interpretaría como «`en` ya no existe» y
 * lo borraría del repositorio; una clave de primer nivel que no sea un idioma se
 * perdería al regenerar el agregado exacto. Se rechaza antes de escribir nada.
 *
 * Vive aquí, y no en el endpoint, para poder probarla sin levantar el worker.
 */
export function leerParDeIdiomasCV(
  cv: unknown,
): { ok: true; es: unknown; en: unknown } | { ok: false; mensaje: string } {
  if (!cv || typeof cv !== 'object' || Array.isArray(cv)) {
    return { ok: false, mensaje: 'cv: debe ser un objeto { es, en }' }
  }
  const claves = Object.keys(cv)
  if (claves.length !== 2 || !claves.includes('es') || !claves.includes('en')) {
    return {
      ok: false,
      mensaje:
        `cv: debe ser exactamente { es, en }; llegó [${claves.join(', ')}]. ` +
        'Publicar un solo idioma borraría el otro.',
    }
  }
  const { es, en } = cv as { es: unknown; en: unknown }
  return { ok: true, es, en }
}

/**
 * Lo que un idioma no puede ver por sí solo: que ES y EN cuenten LO MISMO.
 *
 * El editor del panel cuelga de `cv[idioma]`, así que añadir un destacado en la
 * pestaña ES no lo añade en EN. El esquema valida cada documento por separado y
 * los dos pueden ser perfectos y contar historias distintas: un CV español con
 * un proyecto y uno inglés sin él. Solo la ESTRUCTURA se compara; la prosa es
 * por idioma y debe diferir.
 *
 * Devuelve los problemas; vacío significa emparejados.
 */
export function problemasDeParejaCV(cv: { es: CV; en: CV }): string[] {
  const problemas: string[] = []
  const slugsEs = cv.es.destacados.map((d) => d.slug)
  const slugsEn = cv.en.destacados.map((d) => d.slug)
  if (slugsEs.length !== slugsEn.length || slugsEs.some((s, i) => s !== slugsEn[i])) {
    problemas.push(
      `Los dos idiomas destacan proyectos distintos: ES [${slugsEs.join(', ')}] · ` +
        `EN [${slugsEn.join(', ')}]. Son el mismo CV traducido, no dos CV.`,
    )
  }
  if ((cv.es.cursos ?? []).length !== (cv.en.cursos ?? []).length) {
    problemas.push(
      `Los dos idiomas tienen distinto número de cursos: ES ${(cv.es.cursos ?? []).length} · ` +
        `EN ${(cv.en.cursos ?? []).length}.`,
    )
  }
  return problemas
}

/**
 * El texto EXACTO del agregado de compatibilidad `{ es, en }`.
 *
 * Una sola definición para quien lo escribe (el script de mantenimiento y el
 * panel al publicar) y para quien lo compara (la prueba de contrato): si cada uno
 * serializara a su manera, una diferencia de espacios se leería como contenido
 * distinto.
 */
export function serializarAgregadoCV(es: unknown, en: unknown): string {
  return `${JSON.stringify({ es, en }, null, 2)}\n`
}

/**
 * Compara los locks con los hashes OBSERVADOS en los dos idiomas.
 *
 * No es el pipeline incremental de CV-15: solo detecta que el lock quedó
 * desfasado respecto a los archivos. Un lock estructuralmente válido pero viejo
 * es peor que ninguno, porque declara traducciones que ya no cubren el texto
 * actual. Devuelve la lista de problemas; vacía significa vigente.
 */
export async function problemasDeLocksCV(
  es: CV,
  en: CV,
  lock: unknown,
  traduccion: unknown,
): Promise<string[]> {
  const problemas: string[] = []
  const observado = new Map<string, { hashEs: string; hashEn: string }>()
  const unidadesEn = new Map(
    unidadesDeIdioma(en, 'en').map((u) => [u.ruta.slice('en.'.length), u.valor]),
  )
  for (const unidad of unidadesDeIdioma(es, 'es')) {
    const clave = unidad.ruta.slice('es.'.length)
    observado.set(unidad.ruta, {
      hashEs: await hashUnidad(unidad.valor),
      hashEn: await hashUnidad(unidadesEn.has(clave) ? unidadesEn.get(clave) : null),
    })
  }

  const entradasDe = (valor: unknown): Record<string, unknown> => {
    if (!valor || typeof valor !== 'object') return {}
    const entradas = (valor as { entradas?: unknown }).entradas
    if (!entradas || typeof entradas !== 'object' || Array.isArray(entradas)) return {}
    return entradas as Record<string, unknown>
  }

  const revisar = (
    nombre: string,
    valor: unknown,
  ): Map<string, { hashEs: unknown; hashEn: unknown }> => {
    const porUnidad = new Map<string, { hashEs: unknown; hashEn: unknown }>()
    for (const [clave, cruda] of Object.entries(entradasDe(valor))) {
      if (!cruda || typeof cruda !== 'object') {
        problemas.push(`${nombre}: la entrada ${clave.slice(0, 8)}… no es un objeto`)
        continue
      }
      const entrada = cruda as { unidad?: unknown; hashEs?: unknown; hashEn?: unknown }
      const unidad = entrada.unidad
      if (typeof unidad !== 'string') {
        problemas.push(`${nombre}: la entrada ${clave.slice(0, 8)}… no declara unidad`)
        continue
      }
      if (porUnidad.has(unidad)) {
        problemas.push(`${nombre}: la unidad «${unidad}» está repetida`)
      }
      porUnidad.set(unidad, { hashEs: entrada.hashEs, hashEn: entrada.hashEn })
      const actual = observado.get(unidad)
      if (!actual) {
        problemas.push(`${nombre}: sobra «${unidad}», que ya no existe en el CV`)
        continue
      }
      if (entrada.hashEs !== actual.hashEs) {
        problemas.push(`${nombre}: «${unidad}» cambió en ES; el lock guarda otro hash`)
      }
      if (entrada.hashEn !== actual.hashEn) {
        problemas.push(`${nombre}: «${unidad}» cambió en EN; el lock guarda otro hash`)
      }
    }
    for (const unidad of observado.keys()) {
      if (!porUnidad.has(unidad)) problemas.push(`${nombre}: falta «${unidad}»`)
    }
    return porUnidad
  }

  const enLock = revisar('lock.json', lock)
  const enTraduccion = revisar('traduccion.lock.json', traduccion)

  // Los dos archivos reparten responsabilidades, pero cubren las MISMAS entradas
  // con los mismos hashes: si divergen, uno de los dos miente.
  for (const [unidad, a] of enLock) {
    const b = enTraduccion.get(unidad)
    if (b && (a.hashEs !== b.hashEs || a.hashEn !== b.hashEn)) {
      problemas.push(`los dos locks no coinciden en «${unidad}»`)
    }
  }

  return problemas
}
