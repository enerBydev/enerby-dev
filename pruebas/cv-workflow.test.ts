/**
 * El workflow del CV (CV-12): verifica en PR, regenera a mano, nunca escribe main.
 *
 * ═══ QUÉ SE VIGILA ═══
 *
 *  · Solo dos disparadores: pull_request (verificación de solo lectura) y
 *    workflow_dispatch (regeneración protegida). Ni push ni pull_request_target.
 *  · Los paths del PR incluyen TODAS las entradas del lock (derivadas de
 *    modules/cv-lock/frescura.ts) y EXCLUYEN las salidas generadas
 *    (content/cv/en.json, content/cv/*lock*.json, public/cv/**): el workflow no
 *    se muerde la cola.
 *  · contents: write existe SOLO en el job de regeneración, que corre por
 *    workflow_dispatch y abre la PR hacia develop. Los jobs de PR son read.
 *  · La clave del traductor solo la ve el job de traducción, en su Environment,
 *    y ese job no compila. La compilación no recibe secretos.
 *  · Ningún git push puede apuntar a main (ni a develop): se empuja una rama.
 *  · Concurrencia por ref y cancel-in-progress: false: una escritura a medias no
 *    se cancela.
 *
 * ═══ POR QUÉ NO HAY GREP ═══
 *
 * El YAML se parsea con un analizador estricto (más abajo): entiende mapas,
 * secuencias, escalares de bloque y de flujo, y LANZA en vez de adivinar cuando
 * no entiende una línea. Un grep sobre el texto se satisface con un comentario
 * y no distingue `paths:` de `paths-ignore:`.
 *
 * ═══ POR QUÉ HAY MUTACIONES EN MEMORIA ═══
 *
 * Una guarda que nunca se ha visto roja no se sabe si vigila algo. Cada caso
 * muta una COPIA del YAML (nunca el archivo real) y exige que la guarda lo
 * detecte. Si mañana alguien "simplifica" la guarda hasta hacerla tautológica,
 * estas pruebas se ponen rojas.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  DIR_FUENTES,
  ENTRADAS_GENERADOR,
  ENTRADAS_JSON,
  ENTRADAS_OPCIONALES,
  LOCK_CV,
  PDF_PUBLICO,
} from '../modules/cv-lock/frescura.ts'

const raiz = new URL('../', import.meta.url)
const leer = (ruta: string) => readFileSync(new URL(ruta, raiz), 'utf8')
const flujo = leer('.github/workflows/cv.yml')

// ── Analizador YAML (subconjunto estricto) ──────────────────────────────────
//
// No es un grep: construye el árbol. Soporta lo que usa un workflow de GitHub:
// mapas y secuencias por sangría, escalares planos, entre comillas y de bloque
// (| y >), y listas de flujo [a, b]. Lo que no entiende LANZA con la línea: un
// parser que adivina convierte una guarda en una tautología.

type Escalar = string | number | boolean | null
type Yaml = Escalar | Yaml[] | { [clave: string]: Yaml }
type Mapa = { [clave: string]: Yaml }

function analizarYaml(fuente: string): Mapa {
  const crudas = fuente.split('\n')
  let i = 0

  const saltarVacias = () => {
    while (i < crudas.length && /^\s*(#.*)?$/.test(crudas[i] ?? '')) i++
  }

  const sangriaDe = (linea: string): number => {
    const espacios = /^ */.exec(linea)?.[0].length ?? 0
    if (linea[espacios] === '\t') throw new Error(`tabulador en la línea ${i + 1}`)
    return espacios
  }

  /** Quita un comentario en línea, respetando comillas. */
  const sinComentario = (texto: string): string => {
    let comillas: string | null = null
    for (let j = 0; j < texto.length; j++) {
      const caracter = texto[j] ?? ''
      if (comillas) {
        if (caracter === comillas && texto[j - 1] !== '\\') comillas = null
        continue
      }
      if (caracter === "'" || caracter === '"') {
        comillas = caracter
        continue
      }
      if (caracter === '#' && (j === 0 || /\s/.test(texto[j - 1] ?? ''))) {
        return texto.slice(0, j)
      }
    }
    return texto
  }

  const partirFlujo = (texto: string): string[] => {
    const items: string[] = []
    let actual = ''
    let comillas: string | null = null
    for (const caracter of texto) {
      if (comillas) {
        actual += caracter
        if (caracter === comillas) comillas = null
        continue
      }
      if (caracter === "'" || caracter === '"') {
        comillas = caracter
        actual += caracter
        continue
      }
      if (caracter === ',') {
        items.push(actual)
        actual = ''
        continue
      }
      actual += caracter
    }
    if (actual.trim() !== '') items.push(actual)
    return items
  }

  const escalar = (bruto: string): Escalar => {
    const texto = sinComentario(bruto).trim()
    if (texto === '') return null
    if (/^'.*'$/.test(texto)) return texto.slice(1, -1).replaceAll("''", "'")
    if (/^".*"$/.test(texto)) return JSON.parse(texto) as string
    if (texto === 'true') return true
    if (texto === 'false') return false
    if (texto === 'null' || texto === '~') return null
    if (/^-?\d+$/.test(texto)) return Number(texto)
    if (texto.startsWith('[') && texto.endsWith(']')) {
      const dentro = texto.slice(1, -1).trim()
      return dentro === '' ? [] : partirFlujo(dentro).map((item) => escalar(item))
    }
    return texto
  }

  const escalarDeBloque = (sangriaPadre: number, indicador: string): string => {
    const recolectadas: string[] = []
    while (i < crudas.length) {
      const linea = crudas[i] ?? ''
      if (/^\s*$/.test(linea)) {
        recolectadas.push('')
        i++
        continue
      }
      if (sangriaDe(linea) <= sangriaPadre) break
      recolectadas.push(linea)
      i++
    }
    while (recolectadas.length > 0 && (recolectadas[recolectadas.length - 1] ?? '').trim() === '') {
      recolectadas.pop()
    }
    const minimo = Math.min(
      ...recolectadas.filter((linea) => linea.trim() !== '').map((linea) => sangriaDe(linea)),
    )
    const lineas = recolectadas.map((linea) => (linea.trim() === '' ? '' : linea.slice(minimo)))
    const plegado = indicador.startsWith('>')
    let contenido = ''
    if (plegado) {
      for (const linea of lineas) {
        if (linea === '') contenido += '\n'
        else contenido += (contenido === '' || contenido.endsWith('\n') ? '' : ' ') + linea
      }
    } else {
      contenido = lineas.join('\n')
    }
    const recortado = indicador.startsWith('|-') || indicador.startsWith('>-')
    return recortado ? contenido : `${contenido}\n`
  }

  const bloque = (sangria: number): Yaml => {
    saltarVacias()
    if (i >= crudas.length) return null
    const primera = crudas[i] ?? ''
    if (sangriaDe(primera) < sangria) return null
    if (/^ *-(?: |$)/.test(primera)) return secuencia(sangriaDe(primera))
    return mapa(sangriaDe(primera))
  }

  const secuencia = (sangria: number): Yaml[] => {
    const salida: Yaml[] = []
    while (true) {
      saltarVacias()
      if (i >= crudas.length) break
      const linea = crudas[i] ?? ''
      const espacios = sangriaDe(linea)
      if (espacios < sangria) break
      if (espacios > sangria) throw new Error(`sangría inesperada en la línea ${i + 1}`)
      const item = /^ *-(?: (.*))?$/.exec(linea)
      if (!item) break
      const resto = (item[1] ?? '').trimEnd()
      if (resto === '') {
        i++
        salida.push(bloque(sangria + 1) ?? null)
        continue
      }
      if (/^[\w.@/-]+:(?:\s|$)/.test(resto)) {
        // El ítem abre un mapa: se reescribe la línea con la sangría de sus claves.
        crudas[i] = ' '.repeat(sangria + 2) + resto
        salida.push(mapa(sangria + 2))
        continue
      }
      salida.push(escalar(resto))
      i++
    }
    return salida
  }

  const mapa = (sangria: number): Mapa => {
    const salida: Mapa = {}
    while (true) {
      saltarVacias()
      if (i >= crudas.length) break
      const linea = crudas[i] ?? ''
      const espacios = sangriaDe(linea)
      if (espacios < sangria) break
      if (espacios > sangria) throw new Error(`sangría inesperada en la línea ${i + 1}`)
      if (/^ *-(?: |$)/.test(linea)) throw new Error(`secuencia sin clave en la línea ${i + 1}`)
      const entrada = /^ *([^:\s][^:]*?):(?:\s+(.*))?$/.exec(linea)
      if (!entrada) throw new Error(`no entiendo la línea ${i + 1}: ${JSON.stringify(linea)}`)
      const clave = entrada[1] ?? ''
      const resto = (entrada[2] ?? '').trimEnd()
      i++
      let valor: Yaml
      if (/^[|>]/.test(resto)) {
        valor = escalarDeBloque(sangria, resto)
      } else if (sinComentario(resto).trim() === '') {
        valor = bloque(sangria + 1)
      } else {
        valor = escalar(resto)
      }
      if (Object.hasOwn(salida, clave)) throw new Error(`clave duplicada «${clave}»`)
      salida[clave] = valor
    }
    return salida
  }

  const documento = bloque(0)
  if (documento === null || typeof documento !== 'object' || Array.isArray(documento)) {
    throw new Error('el documento no es un mapa')
  }
  saltarVacias()
  if (i < crudas.length) throw new Error(`contenido inesperado en la línea ${i + 1}: ${crudas[i]}`)
  return documento
}

// ── Guardas sobre el YAML parseado ─────────────────────────────────────────

interface Problema {
  regla: string
  detalle: string
}

const CLAVE_TRADUCTOR = 'CV_TRADUCCION_API_KEY'

/** La expresión de GitHub Actions, armada por partes para que biome no la lea como plantilla. */
const expresionSecreto = ['$', '{{ secrets.', CLAVE_TRADUCTOR, ' }}'].join('')

/** Salidas que el pipeline genera: si los paths las cubren, el workflow se muerde la cola. */
const SALIDAS_GENERADAS = [
  'content/cv/en.json',
  'content/cv/traduccion.lock.json',
  LOCK_CV,
  ...Object.values(PDF_PUBLICO),
  'public/cv/otro.pdf',
]

/**
 * La web que el job de paridad compara contra el PDF. No son entradas del lock,
 * pero si cambian y el workflow no corre, la paridad deja de medirse justo en el
 * PR que la rompe.
 */
const ENTRADAS_WEB = [
  'app/pages/cv/index.vue',
  'app/pages/cv/en.vue',
  'app/components/HojaCV.vue',
  'app/data/cv.ts',
  'app/data/proyectos.ts',
  'app/data/og.ts',
  'app/data/rutas.ts',
]

/** Todo lo que el lock hashea como entrada, derivado de sus fuentes reales. */
const ENTRADAS_LOCK = [
  ...ENTRADAS_JSON,
  ...ENTRADAS_GENERADOR,
  ...ENTRADAS_OPCIONALES,
  // Proyecciones del lock (modules/cv-lock/frescura.ts).
  'content/proyectos.json',
  'app/data/perfil.ts',
  // Fuentes vendorizadas: todas las que hay hoy en el directorio.
  ...readdirSync(new URL(`../${DIR_FUENTES}`, import.meta.url))
    .filter((archivo) => archivo.endsWith('.ttf'))
    .map((archivo) => `${DIR_FUENTES}/${archivo}`),
]

function globARegExp(patron: string): RegExp {
  let fuente = ''
  for (let i = 0; i < patron.length; i++) {
    const caracter = patron[i] ?? ''
    if (caracter === '*') {
      if (patron[i + 1] === '*') {
        fuente += '.*'
        i++
      } else {
        fuente += '[^/]*'
      }
    } else if (caracter === '?') {
      fuente += '[^/]'
    } else {
      fuente += caracter.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    }
  }
  return new RegExp(`^${fuente}$`)
}

/** ¿Los paths (con negaciones y orden, como GitHub) cubren este archivo? */
function cubierto(paths: string[], archivo: string): boolean {
  let cubre = false
  for (const patron of paths) {
    const negativo = patron.startsWith('!')
    const limpio = negativo ? patron.slice(1) : patron
    if (globARegExp(limpio).test(archivo)) cubre = !negativo
  }
  return cubre
}

function pideEscritura(permisos: Yaml | undefined): boolean {
  if (permisos === undefined || permisos === null) return false
  const texto = typeof permisos === 'string' ? permisos : JSON.stringify(permisos)
  return (
    /contents["']?\s*:\s*["']?write/.test(texto) ||
    /pull-requests["']?\s*:\s*["']?write/.test(texto) ||
    /\bwrite-all\b/.test(texto)
  )
}

function guionesDelJob(job: Mapa): string[] {
  const salida: string[] = []
  for (const paso of (job.steps ?? []) as Mapa[]) {
    if (typeof paso.run === 'string') salida.push(paso.run)
  }
  return salida
}

const lineasDeGuiones = (job: Mapa): string[] => guionesDelJob(job).join('\n').split('\n')

/**
 * Un timeout ausente es null: un paso sin timeout propio queda acotado por el
 * del job, así que no puede «superarlo». Solo se compara lo declarado.
 */
const minutos = (valor: Yaml | undefined): number | null =>
  typeof valor === 'number' ? valor : null

/**
 * ¿El job invoca el gate del CV que compila con Tectonic?
 *
 * `cv-verificar` y `antes-de-subir` lo llaman por dentro; `cv-pdf` y
 * `cv-tex-pdf` compilan directo. Si llevan `--prefetch` en la MISMA línea, ya
 * preparan la caché y no se exige el paso aparte.
 */
function invocaCompilacionCv(job: Mapa): boolean {
  for (const linea of lineasDeGuiones(job)) {
    if (/just\s+(?:cv-verificar|antes-de-subir)\b/.test(linea)) return true
    const pdf = /just\s+(?:cv-pdf|cv-tex-pdf)\b(.*)$/.exec(linea)
    if (pdf && !/--prefetch/.test(pdf[1] ?? '')) return true
  }
  return false
}

/**
 * Todo job que compile el CV tiene que preparar la caché del bundle de Tectonic:
 * `actions/cache` sobre `.cache/tectonic` y un prefetch CONDICIONAL (solo si la
 * caché no tiene `bundles/hashes`). El prefetch no puede sustituir a la
 * compilación verificada: solo llena la caché.
 *
 * Se aplica al workflow del CV y al job `recorrido` de `ci.yml`, que corre
 * `antes-de-subir`: el PR #80 falló justo ahí porque no había caché.
 */
function problemasDeCache(documento: Mapa): Problema[] {
  const problemas: Problema[] = []
  const anotar = (regla: string, detalle: string) => problemas.push({ regla, detalle })
  const jobs = (documento.jobs ?? {}) as Record<string, Mapa>

  // Sin restore-keys EN LA CACHÉ DE TECTONIC: restaurar una generación vieja es
  // la caché corrupta que luego hay que purgar. Otras cachés (pnpm) no se tocan.
  for (const paso of Object.values(jobs).flatMap((job) => (job.steps ?? []) as Mapa[])) {
    const con = (paso.with ?? {}) as Mapa
    if (String(con.path ?? '').includes('.cache/tectonic') && 'restore-keys' in con) {
      anotar(
        'cache',
        'la caché de Tectonic tiene restore-keys: puede restaurar una generación vieja',
      )
    }
  }

  for (const [nombre, job] of Object.entries(jobs)) {
    if (!invocaCompilacionCv(job)) continue
    const pasos = (job.steps ?? []) as Mapa[]
    const indice = (predicado: (paso: Mapa) => boolean): number => pasos.findIndex(predicado)

    const restore = indice((paso) => String(paso.uses ?? '').startsWith('actions/cache/restore'))
    if (restore < 0) {
      anotar('cache', `«${nombre}» compila el CV sin actions/cache/restore`)
    } else {
      const con = (pasos[restore]?.with ?? {}) as Mapa
      if (!String(con.path ?? '').includes('.cache/tectonic')) {
        anotar('cache', `«${nombre}»: el restore no apunta a .cache/tectonic`)
      }
      if (!String(con.key ?? '').includes('steps.bundle.outputs.digest')) {
        anotar('cache', `«${nombre}»: la clave no lleva el digest del bundle del lock`)
      }
    }

    const reparar = indice((paso) => /just\s+cv-cache-reparar\b/.test(String(paso.run ?? '')))
    if (reparar < 0) {
      anotar('cache', `«${nombre}» compila el CV sin «just cv-cache-reparar»`)
    }

    const guardar = indice((paso) => String(paso.uses ?? '').startsWith('actions/cache/save'))
    if (guardar < 0) {
      anotar('cache', `«${nombre}» no guarda la caché con actions/cache/save`)
    } else {
      const paso = pasos[guardar] ?? {}
      const con = (paso.with ?? {}) as Mapa
      if (!String(con.key ?? '').includes('steps.bundle.outputs.digest')) {
        anotar('cache', `«${nombre}»: el save no usa la misma clave con digest`)
      }
      if (!/cache-hit/.test(String(paso.if ?? ''))) {
        anotar('cache', `«${nombre}» guarda la caché sin condicionarla a cache-hit`)
      }
      if (reparar >= 0 && guardar < reparar) {
        anotar('cache', `«${nombre}» guarda la caché ANTES de repararla`)
      }
    }
  }
  return problemas
}

/**
 * El job `recorrido` de ci.yml no puede volver a depender de Tectonic ni del
 * gate del CV: eso encadenó cuatro incidentes de caché en el PR #80. Levanta
 * navegadores y corre `just recorrido-servido`, nada más.
 */
function problemasDeRecorrido(documento: Mapa): Problema[] {
  const problemas: Problema[] = []
  const anotar = (detalle: string) => problemas.push({ regla: 'recorrido', detalle })
  const job = ((documento.jobs ?? {}) as Record<string, Mapa>).recorrido
  if (!job) return [{ regla: 'recorrido', detalle: 'falta el job recorrido' }]
  const texto = guionesDelJob(job).join('\n')
  if (!/just\s+recorrido-servido\b/.test(texto)) {
    anotar('no ejecuta just recorrido-servido')
  }
  if (/just\s+(?:antes-de-subir|cv-verificar|cv-pdf|cv-prefetch|cv-cache|cv-hola)\b/.test(texto)) {
    anotar('vuelve a invocar el gate del CV (Tectonic)')
  }
  if (
    ((job.steps ?? []) as Mapa[]).some((paso) => JSON.stringify(paso).includes('.cache/tectonic'))
  ) {
    anotar('vuelve a cachear Tectonic')
  }
  return problemas
}

/**
 * Lo que este workflow no puede hacer.
 *
 * Devuelve TODOS los problemas, no el primero: arreglar una regla y descubrir
 * la siguiente en la ronda siguiente cuesta una ronda por regla.
 */
function problemasDeWorkflow(fuente: string): Problema[] {
  const problemas: Problema[] = []
  const anotar = (regla: string, detalle: string) => problemas.push({ regla, detalle })
  let documento: Mapa
  try {
    documento = analizarYaml(fuente)
  } catch (error) {
    return [{ regla: 'yaml', detalle: String(error) }]
  }

  const on = (documento.on ?? {}) as Mapa
  const jobs = (documento.jobs ?? {}) as Record<string, Mapa>

  // 1 · Disparadores
  for (const prohibido of ['push', 'pull_request_target', 'schedule', 'release']) {
    if (prohibido in on) anotar('seguridad', `disparador prohibido: ${prohibido}`)
  }
  if (!('pull_request' in on)) anotar('disparador', 'falta pull_request')
  if (!('workflow_dispatch' in on)) anotar('disparador', 'falta workflow_dispatch')

  const pr = (on.pull_request ?? {}) as Mapa
  const ramas = pr.branches
  if (!Array.isArray(ramas) || ramas.length === 0) {
    anotar('disparador', 'pull_request sin filtro de ramas')
  } else if (ramas.some((rama) => ['main', '*', '**'].includes(String(rama)))) {
    anotar('disparador', 'pull_request alcanza main')
  }
  const paths = Array.isArray(pr.paths) ? pr.paths.map(String) : []
  if (paths.length === 0) anotar('paths-lock', 'pull_request sin paths')

  // 2 · Paths: todas las entradas del lock, ninguna salida generada
  for (const entrada of ENTRADAS_LOCK) {
    if (SALIDAS_GENERADAS.includes(entrada)) continue
    if (!cubierto(paths, entrada)) anotar('paths-lock', `ningún path cubre la entrada ${entrada}`)
  }
  for (const salida of SALIDAS_GENERADAS) {
    if (cubierto(paths, salida)) anotar('bucle', `los paths cubren una salida propia: ${salida}`)
  }
  // La paridad compara la web contra el PDF: sus fuentes también son entradas.
  for (const entrada of ENTRADAS_WEB) {
    if (!cubierto(paths, entrada))
      anotar('paths-web', `ningún path cubre la entrada web ${entrada}`)
  }

  // 3 · Permisos: escribir solo en la regeneración manual que abre la PR
  const permisosGlobal = documento.permissions
  if (pideEscritura(permisosGlobal)) anotar('permisos-pr', 'permissions global pide escritura')
  for (const [nombre, job] of Object.entries(jobs)) {
    if (!pideEscritura(job.permissions) && !pideEscritura(permisosGlobal)) continue
    const soloDispatch = /workflow_dispatch/.test(String(job.if ?? ''))
    const abrePr = guionesDelJob(job).join('\n').includes('gh pr create')
    if (!soloDispatch || !abrePr) {
      anotar('permisos-pr', `el job «${nombre}» pide escritura y no es la regeneración manual`)
    }
  }

  // 4 · Secretos: solo en el job de traducción y solo en su Environment
  const envGlobal = (documento.env ?? {}) as Mapa
  for (const [clave, valor] of Object.entries(envGlobal)) {
    if (clave === CLAVE_TRADUCTOR || String(valor).includes('secrets.')) {
      anotar('secretos', `env global lleva ${clave}: el secreto va por paso y en su Environment`)
    }
  }
  for (const [nombre, job] of Object.entries(jobs)) {
    const texto = JSON.stringify(job)
    if (!texto.includes('secrets.') && !texto.includes(CLAVE_TRADUCTOR)) continue
    if (nombre !== 'traduccion') {
      anotar('secretos', `el job «${nombre}» usa secretos; solo «traduccion» puede`)
    }
    if (job.environment !== 'cv-traduccion') {
      anotar('secretos', `el job «${nombre}» usa secretos fuera del Environment cv-traduccion`)
    }
    if (/just cv-(?:pdf|tex|ats|lock)|cv-pdf\.mjs|cv-tex\.mjs/.test(texto)) {
      anotar('secretos', `el job «${nombre}» traduce y compila en el mismo job`)
    }
  }
  if (jobs.traduccion?.environment !== 'cv-traduccion') {
    anotar('secretos', 'falta el job de traducción en el Environment cv-traduccion')
  }

  // 5 · Escritura: nunca a main ni a develop; la PR siempre a develop
  for (const [nombre, job] of Object.entries(jobs)) {
    for (const linea of lineasDeGuiones(job)) {
      if (/(^|[\s;&|(])git\s+(?:-c\s+\S+\s+)*push\b/.test(linea)) {
        const tokens = linea.trim().split(/\s+/)
        const refspecs = tokens.slice(tokens.indexOf('push') + 2)
        if (refspecs.length === 0)
          anotar('escritura-main', `«${nombre}» empuja sin refspec explícita`)
        for (const refspec of refspecs) {
          if (/(^|[:/])(main|develop)$/.test(refspec.replace(/["']/g, ''))) {
            anotar('escritura-main', `«${nombre}» empuja a ${refspec}`)
          }
        }
      }
      if (/\bgh\s+pr\s+create\b/.test(linea)) {
        if (!/--base\s+develop\b/.test(linea)) {
          anotar('escritura-main', `«${nombre}» abre una PR que no apunta a develop`)
        }
        if (!/workflow_dispatch/.test(String(job.if ?? ''))) {
          anotar('escritura-main', `«${nombre}» abre una PR fuera del dispatch manual`)
        }
      }
      // `gh pr create --base develop` no basta si después se reapunta la PR:
      // `gh pr edit --base main` esquiva la guarda del create.
      const edicion = /\bgh\s+pr\s+edit\b(.*)$/.exec(linea)
      if (edicion) {
        const base = /--base\s+["']?([\w./-]+)/.exec(edicion[1] ?? '')?.[1]
        if (base === 'main') anotar('escritura-main', `«${nombre}» reapunta una PR a main`)
      }
    }
  }
  // RAMA es la variable que nombra la rama destino del push: si vale main (o
  // develop) en cualquier env, el refspec `HEAD:refs/heads/$RAMA` escribe ahí
  // aunque el texto del push no lo diga.
  const recorrer = (valor: Yaml): void => {
    if (Array.isArray(valor)) {
      for (const hijo of valor) recorrer(hijo)
      return
    }
    if (valor === null || typeof valor !== 'object') return
    for (const [clave, hijo] of Object.entries(valor)) {
      if (clave === 'RAMA' && typeof hijo === 'string') {
        const limpia = hijo.trim().replace(/^refs\/heads\//, '')
        if (limpia === 'main' || limpia === 'develop') {
          anotar('escritura-main', `RAMA apunta a ${hijo}`)
        }
      } else {
        recorrer(hijo as Yaml)
      }
    }
  }
  recorrer(documento)

  // 6 · Checkout sin credenciales persistentes y acciones fijadas
  for (const [nombre, job] of Object.entries(jobs)) {
    for (const paso of (job.steps ?? []) as Mapa[]) {
      const uses = typeof paso.uses === 'string' ? paso.uses : null
      if (!uses) continue
      if (!/@[0-9a-f]{40}$/.test(uses))
        anotar('acciones', `«${nombre}»: ${uses} no está fijada por SHA`)
      if (uses.startsWith('actions/checkout')) {
        const con = (paso.with ?? {}) as Mapa
        if (con['persist-credentials'] !== false) {
          anotar('checkout', `«${nombre}»: checkout sin persist-credentials: false`)
        }
      }
    }
  }

  // 6b · Workflows reutilizables: un `uses:` de job delega los pasos en OTRO
  // archivo. Esta guarda es estática sobre este texto: si delega, deja de ver
  // lo que se ejecuta (y un reusable podría hacer push a main sin aparecer aquí).
  for (const [nombre, job] of Object.entries(jobs)) {
    if (typeof job.uses === 'string') {
      anotar('reusable', `«${nombre}» delega en ${job.uses}: la guarda no puede seguir lo que hace`)
    }
  }

  // 7 · Concurrencia: por ref y sin cancelar
  const concurrencia = (documento.concurrency ?? {}) as Mapa
  if (!String(concurrencia.group ?? '').includes('github.ref')) {
    anotar('concurrencia', 'el grupo de concurrencia no es por ref')
  }
  if (concurrencia['cancel-in-progress'] !== false) {
    anotar(
      'concurrencia',
      'cancel-in-progress debe ser false: no se cancela una escritura a medias',
    )
  }

  // 8 · Límites y artefactos de los jobs de PR
  for (const nombre of ['tex', 'verificar', 'paridad']) {
    const job = jobs[nombre]
    if (!job) {
      anotar('artefactos', `falta el job «${nombre}»`)
      continue
    }
    if (!job['timeout-minutes']) anotar('limites', `«${nombre}» sin timeout-minutes`)
    const pasos = (job.steps ?? []) as Mapa[]
    const sube = pasos.find((paso) => String(paso.uses ?? '').startsWith('actions/upload-artifact'))
    if (!sube) anotar('artefactos', `«${nombre}» no sube artefactos`)
  }
  const subidaTex = ((jobs.tex?.steps ?? []) as Mapa[]).find((paso) =>
    String(paso.uses ?? '').startsWith('actions/upload-artifact'),
  )
  const pathTex = String(((subidaTex?.with ?? {}) as Mapa).path ?? '')
  if (!pathTex.includes('.pdf') || !pathTex.includes('.png')) {
    anotar('artefactos', 'la compilación no sube PDF y PNG')
  }

  // 9 · Environments de la regeneración
  if (jobs.traduccion?.environment !== 'cv-traduccion') {
    anotar('environment', 'el job de traducción no está en el Environment cv-traduccion')
  }
  if (jobs.regenerar?.environment !== 'cv-regeneracion') {
    anotar('environment', 'el job de regeneración no está en el Environment cv-regeneracion')
  }

  // 10 · El dispatch abre una PR hacia develop
  const regenerar = guionesDelJob(jobs.regenerar ?? {}).join('\n')
  if (!regenerar.includes('gh pr create')) anotar('dispatch-pr', 'la regeneración no abre PR')
  if (!regenerar.includes('--base develop'))
    anotar('dispatch-pr', 'la PR de regeneración no apunta a develop')

  // 11 · La caché del bundle y la coherencia de los timeouts
  for (const problema of problemasDeCache(documento)) anotar(problema.regla, problema.detalle)
  for (const [nombre, job] of Object.entries(jobs)) {
    const limiteJob = minutos(job['timeout-minutes'])
    if (limiteJob === null) continue
    for (const paso of (job.steps ?? []) as Mapa[]) {
      const limitePaso = minutos(paso['timeout-minutes'])
      if (limitePaso !== null && limitePaso > limiteJob) {
        anotar(
          'limites',
          `«${nombre}»: el paso «${String(paso.name ?? paso.run ?? '?').slice(0, 40)}» declara ${limitePaso} min y el job ${limiteJob}: es inalcanzable`,
        )
      }
    }
  }

  return problemas
}

// ── El archivo real ────────────────────────────────────────────────────────

const documento = analizarYaml(flujo)
const on = (documento.on ?? {}) as Mapa
const jobs = (documento.jobs ?? {}) as Record<string, Mapa>

describe('el workflow del CV verifica en PR y regenera a mano sin escribir main', () => {
  it('no tiene ningún problema de gobierno', () => {
    assert.deepEqual(problemasDeWorkflow(flujo), [])
  })

  it('solo se dispara en pull_request y workflow_dispatch', () => {
    assert.deepEqual(Object.keys(on).sort(), ['pull_request', 'workflow_dispatch'])
  })

  it('la verificación de PR cubre solo las ramas de la campaña, nunca main', () => {
    assert.deepEqual(((on.pull_request ?? {}) as Mapa).branches, ['feature/cv-latex', 'develop'])
  })

  it('los paths cubren el lock y excluyen las salidas generadas', () => {
    const paths = (((on.pull_request ?? {}) as Mapa).paths ?? []).map(String)
    for (const entrada of [
      'content/cv/es.json',
      'content/proyectos.json',
      'app/data/perfil.ts',
      'app/cv/tex.ts',
    ]) {
      assert.ok(
        paths.some((patron: string) => globARegExp(patron).test(entrada)),
        `falta ${entrada}`,
      )
    }
    // La web que la paridad compara contra el PDF también es una entrada.
    for (const entrada of ENTRADAS_WEB) {
      assert.ok(
        paths.some((patron: string) => globARegExp(patron).test(entrada)),
        `falta la entrada web ${entrada}`,
      )
    }
    for (const salida of [
      'content/cv/en.json',
      'content/cv/lock.json',
      'content/cv/traduccion.lock.json',
      'public/cv/enerby-cv-es.pdf',
    ]) {
      assert.ok(
        !paths.some((patron: string) => globARegExp(patron).test(salida)),
        `sobra ${salida}`,
      )
    }
  })

  it('los jobs de PR no reciben secretos ni Environment', () => {
    for (const nombre of ['tex', 'verificar', 'paridad']) {
      const job = jobs[nombre] ?? {}
      assert.equal(job.environment, undefined, `${nombre} no debe tener environment`)
      assert.doesNotMatch(JSON.stringify(job), /secrets\.|CV_TRADUCCION_API_KEY/, nombre)
    }
  })

  it('el env GLOBAL no lleva secretos: van por paso y en su Environment', () => {
    assert.doesNotMatch(JSON.stringify(documento.env ?? {}), /secrets\.|CV_TRADUCCION_API_KEY/)
  })

  it('la variable RAMA no apunta a main ni a develop: el refspec escribe en ella', () => {
    const ramas: string[] = []
    const recorrer = (valor: Yaml): void => {
      if (Array.isArray(valor)) {
        for (const hijo of valor) recorrer(hijo)
        return
      }
      if (valor === null || typeof valor !== 'object') return
      for (const [clave, hijo] of Object.entries(valor)) {
        if (clave === 'RAMA' && typeof hijo === 'string') ramas.push(hijo)
        else recorrer(hijo as Yaml)
      }
    }
    recorrer(documento)
    assert.ok(ramas.length > 0, 'no hay ninguna RAMA declarada: la prueba no vigila nada')
    for (const rama of ramas) {
      assert.doesNotMatch(rama, /^(?:refs\/heads\/)?(?:main|develop)$/, `RAMA=${rama}`)
    }
  })

  it('el job de PR ejecuta el gate completo por la receta, no una lista repetida', () => {
    const guiones = guionesDelJob(jobs.verificar ?? {}).join('\n')
    assert.match(guiones, /just cv-verificar/, 'el PR no corre just cv-verificar')
  })

  it('todo job que compila el CV restaura por clave exacta, repara y guarda condicionado', () => {
    assert.deepEqual(problemasDeCache(documento), [])
  })

  it('el job recorrido de ci.yml no depende de Tectonic ni del gate del CV', () => {
    // El PR #80 encadenó cuatro incidentes de caché por duplicar ahí la
    // compilación LaTeX: el CV ya tiene su workflow (cv.yml).
    assert.deepEqual(problemasDeRecorrido(analizarYaml(leer('.github/workflows/ci.yml'))), [])
  })

  it('el timeout de un paso nunca supera el del job que lo contiene', () => {
    for (const [nombre, job] of Object.entries(jobs)) {
      const limiteJob = minutos(job['timeout-minutes'])
      if (limiteJob === null) continue
      for (const paso of (job.steps ?? []) as Mapa[]) {
        const limitePaso = minutos(paso['timeout-minutes'])
        assert.ok(
          limitePaso === null || limitePaso <= limiteJob,
          `«${nombre}»: paso con más timeout que el job`,
        )
      }
    }
  })

  it('la compilación TeX pasa por el gate que compila con --untrusted', () => {
    const guiones = guionesDelJob(jobs.tex ?? {}).join('\n')
    assert.match(guiones, /just cv-tex-pdf/)
    // El --untrusted no vive en el YAML: vive en el script que el YAML invoca.
    assert.match(leer('pruebas/cv-tex-pdf.mjs'), /'--untrusted'/)
  })

  it('el único job con contents: write es la regeneración manual', () => {
    const conEscritura = Object.entries(jobs)
      .filter(([, job]) => pideEscritura(job.permissions))
      .map(([nombre]) => nombre)
    assert.deepEqual(conEscritura, ['regenerar'])
    const regenerar = jobs.regenerar ?? {}
    assert.match(String(regenerar.if), /workflow_dispatch/)
    assert.match(guionesDelJob(regenerar).join('\n'), /gh pr create --base develop/)
  })

  it('la regeneración empuja una rama y nunca main ni develop', () => {
    const pushes = guionesDelJob(jobs.regenerar ?? {})
      .join('\n')
      .split('\n')
      .filter((linea) => /(^|[\s;&|(])git\s+(?:-c\s+\S+\s+)*push\b/.test(linea))
    assert.ok(pushes.length > 0, 'la regeneración tiene que empujar la rama del PR')
    for (const linea of pushes) assert.doesNotMatch(linea, /(^|[\s:/])main(\s|$)/)
    for (const linea of pushes) assert.doesNotMatch(linea, /(^|[\s:/])develop(\s|$)/)
  })

  it('commit, push y PR solo existen si hubo cambios', () => {
    const pasos = (jobs.regenerar?.steps ?? []) as Mapa[]
    const escrituras = pasos.filter((paso) =>
      /(^|\s)(git add|git push|gh pr create)\b/.test(String(paso.run ?? '')),
    )
    // commit + push + gh pr create: los tres pasos que una segunda ejecución
    // sin cambios NO debe ejecutar.
    assert.equal(
      escrituras.length,
      3,
      `se esperaban 3 pasos de escritura y hay ${escrituras.length}`,
    )
    for (const paso of escrituras) {
      assert.match(String(paso.if), /cambios\.outputs\.hay == 'true'/, String(paso.name))
    }
  })

  it('la clave del traductor solo aparece en el job de traducción', () => {
    const conClave = Object.entries(jobs)
      .filter(([, job]) => JSON.stringify(job).includes(CLAVE_TRADUCTOR))
      .map(([nombre]) => nombre)
    assert.deepEqual(conClave, ['traduccion'])
    assert.equal(jobs.traduccion?.environment, 'cv-traduccion')
    assert.equal(jobs.regenerar?.environment, 'cv-regeneracion')
  })

  it('la concurrencia es por ref y no cancela', () => {
    const concurrencia = (documento.concurrency ?? {}) as Mapa
    assert.match(String(concurrencia.group), /github\.ref/)
    assert.equal(concurrencia['cancel-in-progress'], false)
  })

  it('todas las acciones están fijadas por SHA', () => {
    for (const job of Object.values(jobs)) {
      for (const paso of (job.steps ?? []) as Mapa[]) {
        if (typeof paso.uses === 'string') assert.match(paso.uses, /@[0-9a-f]{40}$/)
      }
    }
  })

  it('termina en salto de línea', () => {
    assert.ok(flujo.endsWith('\n'), 'cv.yml debe terminar con un salto de línea')
  })
})

// ── El parser no es un grep ────────────────────────────────────────────────

describe('el analizador YAML entiende de verdad (las guardas no son un grep)', () => {
  it('parsea mapas, secuencias, escalares de bloque y listas de flujo', () => {
    const doc = analizarYaml(
      [
        '# comentario fuera',
        'on:',
        '  pull_request:',
        "    branches: [a, 'b']",
        '    paths:',
        '      - uno/**',
        '      - dos',
        'jobs:',
        '  x:',
        '    steps:',
        '      - name: hola',
        '        run: |',
        '          echo hola',
        '          # esto es contenido, no comentario',
        '        if: true',
        '',
      ].join('\n'),
    )
    assert.deepEqual(doc, {
      on: { pull_request: { branches: ['a', 'b'], paths: ['uno/**', 'dos'] } },
      jobs: {
        x: {
          steps: [
            { name: 'hola', run: 'echo hola\n# esto es contenido, no comentario\n', if: true },
          ],
        },
      },
    })
  })

  it('rechaza un tabulador en vez de adivinar', () => {
    assert.throws(() => analizarYaml('a:\n\tb: 1\n'))
  })

  it('rechaza una clave duplicada en vez de quedarse con la última', () => {
    assert.throws(() => analizarYaml('a: 1\na: 2\n'))
  })
})

// ── Las guardas se ponen rojas ─────────────────────────────────────────────

describe('las guardas se ponen rojas con las mutaciones que vigilan', () => {
  const mutar = (cambio: (texto: string) => string, regla: string) => {
    const mutado = cambio(flujo)
    assert.notEqual(mutado, flujo, 'la mutación no cambió nada: esta prueba no vigila lo que dice')
    const problemas = problemasDeWorkflow(mutado)
    assert.ok(
      problemas.some((problema) => problema.regla === regla),
      `se esperaba la regla «${regla}» y salió: ${JSON.stringify(problemas)}`,
    )
  }

  it('detecta un git push a main', () => {
    mutar(
      (texto) => texto.replace('git push origin "HEAD:refs/heads/$RAMA"', 'git push origin main'),
      'escritura-main',
    )
  })

  it('detecta contents: write en un job de PR', () => {
    mutar(
      (texto) =>
        texto.replace(/( {2}tex:\n[\s\S]*? {4}permissions:\n {6}contents: )read/, '$1write'),
      'permisos-pr',
    )
  })

  it('detecta meter public/cv en los paths', () => {
    mutar(
      (texto) =>
        texto.replace(
          '      - content/cv/es.json\n',
          '      - content/cv/es.json\n      - public/cv/**\n',
        ),
      'bucle',
    )
  })

  it('detecta pull_request_target con secretos', () => {
    mutar(
      (texto) =>
        texto
          .replace('  pull_request:\n', '  pull_request_target:\n')
          .replace(
            '  tex:\n',
            () => `  tex:\n    env:\n      ${CLAVE_TRADUCTOR}: ${expresionSecreto}\n`,
          ),
      'seguridad',
    )
  })

  it('detecta unir la traducción y la compilación en un job', () => {
    mutar(
      (texto) =>
        texto.replace(
          '  tex:\n',
          () => `  tex:\n    env:\n      ${CLAVE_TRADUCTOR}: ${expresionSecreto}\n`,
        ),
      'secretos',
    )
  })

  it('detecta quitar una entrada del lock de los paths', () => {
    mutar((texto) => texto.replace('      - content/proyectos.json\n', ''), 'paths-lock')
  })

  it('detecta quitar una entrada web de los paths', () => {
    mutar((texto) => texto.replace('      - app/pages/cv/**\n', ''), 'paths-web')
  })

  it('detecta un gh pr edit --base main', () => {
    mutar(
      (texto) =>
        texto.replace(
          '          gh pr create --base develop',
          '          gh pr edit 1 --base main\n          gh pr create --base develop',
        ),
      'escritura-main',
    )
  })

  it('detecta RAMA: main', () => {
    mutar(
      (texto) => texto.replace('RAMA: cv/regeneracion-', 'RAMA: main # cv/regeneracion-'),
      'escritura-main',
    )
  })

  it('detecta un secreto en el env global', () => {
    mutar(
      (texto) =>
        texto.replace(
          'env:\n  # El lock hashea',
          `env:\n  ${CLAVE_TRADUCTOR}: ${expresionSecreto}\n  # El lock hashea`,
        ),
      'secretos',
    )
  })

  it('detecta quitar la caché de Tectonic', () => {
    mutar((texto) => texto.replaceAll('          path: .cache/tectonic\n', ''), 'cache')
  })

  it('detecta quitar la reparación de la caché', () => {
    mutar(
      (texto) => texto.replaceAll('nix develop -c just cv-cache-reparar', 'echo sin-reparar'),
      'cache',
    )
  })

  it('detecta volver al prefetch mínimo de cv-hola', () => {
    mutar((texto) => texto.replaceAll('just cv-cache-reparar', 'just cv-hola --prefetch'), 'cache')
  })

  it('detecta reintroducir restore-keys', () => {
    mutar(
      (texto) =>
        texto.replace(
          '          key: tectonic-',
          '          restore-keys: tectonic-\n          key: tectonic-',
        ),
      'cache',
    )
  })

  it('detecta una clave sin el digest del bundle', () => {
    mutar((texto) => texto.replaceAll('${{ steps.bundle.outputs.digest }}', 'b2'), 'cache')
  })

  it('detecta guardar la caché sin condicionarla a cache-hit', () => {
    mutar(
      (texto) =>
        texto.replaceAll("        if: steps.cache-tectonic.outputs.cache-hit != 'true'\n", ''),
      'cache',
    )
  })

  it('detecta compilar el CV en un job sin caché', () => {
    mutar(
      (texto) =>
        texto.replace(
          '      - name: Paridad web/PDF',
          '      - run: nix develop -c just cv-pdf\n      - name: Paridad web/PDF',
        ),
      'cache',
    )
  })

  it('detecta volver a meter el gate del CV en el job recorrido', () => {
    const ci = leer('.github/workflows/ci.yml')
    const mutado = ci.replace(
      'nix develop -c just recorrido-servido',
      'nix develop -c just antes-de-subir',
    )
    assert.notEqual(mutado, ci, 'la mutación no cambió nada')
    assert.ok(problemasDeRecorrido(analizarYaml(mutado)).length > 0, 'la guarda no lo detectó')
  })

  it('detecta volver a cachear Tectonic en el job recorrido', () => {
    const ci = leer('.github/workflows/ci.yml')
    const mutado = ci.replace(
      '      - run: nix develop -c just recorrido-servido',
      '      - uses: actions/cache@0057852bfaa89a56745cba8c7296529d2fc39830 # v4\n        with:\n          path: .cache/tectonic\n          key: x\n      - run: nix develop -c just recorrido-servido',
    )
    assert.notEqual(mutado, ci, 'la mutación no cambió nada')
    assert.ok(problemasDeRecorrido(analizarYaml(mutado)).length > 0, 'la guarda no lo detectó')
  })

  it('detecta un timeout de paso inalcanzable por el del job', () => {
    mutar((texto) => texto.replace('    timeout-minutes: 45', '    timeout-minutes: 20'), 'limites')
  })

  it('detecta un job que delega en un workflow reutilizable', () => {
    mutar(
      (texto) =>
        texto.replace(
          '  paridad:\n    if: github.event_name',
          '  paridad:\n    uses: ./.github/workflows/otro.yml\n    if: github.event_name',
        ),
      'reusable',
    )
  })

  it('NO marca un cambio que no toca ninguna regla (control del falso positivo)', () => {
    const mutado = flujo.replace('retention-days: 14', 'retention-days: 7')
    assert.notEqual(mutado, flujo)
    assert.deepEqual(problemasDeWorkflow(mutado), [])
  })
})
