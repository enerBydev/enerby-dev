/**
 * Guardas estaticas del gobierno de ramas y workflows.
 *
 * Viven fuera del archivo de pruebas para poder aplicarlas tambien a una COPIA
 * mutada del workflow sin ejecutar la suite entera. Son funciones puras sobre el
 * texto YAML: no leen el repositorio ni el entorno.
 *
 * No sustituyen a actionlint: actionlint valida la sintaxis y el esquema. Esto
 * vigila las propiedades que actionlint no conoce porque son de ESTE repositorio
 * (que el CV no escriba en main, que no se muerda la cola, que CI cubra las tres
 * ramas de la campana).
 *
 * LIMITACION: es analisis estatico de texto, no un interprete de shell. Detecta
 * `git ... push` en posicion de comando y opciones habituales, pero no ejecuta
 * nada ni resuelve sustituciones, alias o scripts generados en tiempo de run.
 */

export interface Problema {
  regla: string
  detalle: string
}

/** YAML sin comentarios: una linea comentada no debe activar ni silenciar una guarda. */
function lineasUtiles(yaml: string): string[] {
  return yaml.split('\n').filter((linea) => !/^\s*#/.test(linea))
}

function dividirLista(valor: string): string[] {
  return valor
    .split(',')
    .map((item) => item.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean)
}

/** Claves de primer nivel del bloque `on:` (los disparadores). */
export function disparadores(yaml: string): string[] {
  const lineas = lineasUtiles(yaml)
  const indice = lineas.findIndex((linea) => /^on:\s*$/.test(linea))
  if (indice === -1) {
    const enLinea = lineas.find((linea) => /^on:\s*\S/.test(linea))
    if (!enLinea) return []
    const valor = enLinea.replace(/^on:\s*/, '').trim()
    if (valor.startsWith('[')) return dividirLista(valor.replace(/^\[|\]$/g, ''))
    return valor.split(/\s+/)
  }
  const salida: string[] = []
  for (const linea of lineas.slice(indice + 1)) {
    if (/^\S/.test(linea)) break
    const clave = linea.match(/^ {2}([\w-]+):/)
    if (clave?.[1]) salida.push(clave[1])
  }
  return salida
}

/** Lineas del bloque de un disparador, desde `  push:` hasta la siguiente clave de `on:`. */
function bloqueDeDisparador(yaml: string, clave: string): string[] {
  const lineas = lineasUtiles(yaml)
  const inicio = lineas.findIndex((linea) => new RegExp(`^ {2}${clave}:`).test(linea))
  if (inicio === -1) return []
  const primera = (lineas[inicio] ?? '').replace(new RegExp(`^ {2}${clave}:`), '')
  const bloque: string[] = [primera]
  for (const linea of lineas.slice(inicio + 1)) {
    if (/^ {2}[\w-]+:/.test(linea) || /^\S/.test(linea)) break
    bloque.push(linea)
  }
  return bloque
}

/**
 * Lista de `branches:` o `paths:` de un disparador.
 *
 * `null` significa que el filtro NO existe: en `push` eso es peor que una lista
 * incompleta, porque se dispara en todas las ramas. No se confunde con `[]`.
 */
function listaDe(bloque: string[], clave: string): string[] | null {
  const texto = bloque.join('\n')
  const enLinea = texto.match(new RegExp(`${clave}:\\s*\\[([^\\]]*)\\]`))
  if (enLinea) return dividirLista(enLinea[1] ?? '')
  const indice = bloque.findIndex((linea) => new RegExp(`^\\s*${clave}:\\s*$`).test(linea))
  if (indice === -1) return null
  const salida: string[] = []
  for (const linea of bloque.slice(indice + 1)) {
    const item = linea.match(/^\s*-\s*['"]?([^'"#]+?)['"]?\s*(?:#.*)?$/)
    if (!item) break
    salida.push((item[1] ?? '').trim())
  }
  return salida
}

export function ramasDe(yaml: string, disparador: string): string[] | null {
  return listaDe(bloqueDeDisparador(yaml, disparador), 'branches')
}

export function pathsDe(yaml: string, disparador: string): string[] | null {
  return listaDe(bloqueDeDisparador(yaml, disparador), 'paths')
}

// ── Escritura en el repositorio ─────────────────────────────────────────────────

/** Prefijos que pueden preceder a un comando sin dejar de ser la posicion de comando. */
const PREFIJOS_DE_COMANDO = new Set([
  'sudo',
  'env',
  'command',
  'time',
  'nohup',
  'xargs',
  'if',
  'then',
  'else',
  'do',
  '!',
])

/** Opciones de git que consumen el token siguiente como valor. */
const OPCIONES_GIT_CON_VALOR = new Set([
  '-c',
  '-C',
  '--git-dir',
  '--work-tree',
  '--namespace',
  '--exec-path',
  '--config-env',
  '--super-prefix',
  '--attr-source',
])

/** Segmentos de una linea de shell: `;`, `&&`, `||` y `|` separan comandos. */
function segmentosDe(linea: string): string[] {
  return linea.split(/;|&&|\|\||\|/)
}

/**
 * ¿Este segmento ejecuta `git <opciones> <subcomando>`?
 *
 * Se camina la linea en vez de usar `\bgit\s+push\b`: entre `git` y `push` puede
 * haber `-c user.name=x`, `-C ruta`, `--no-pager`... y el regex directo los deja
 * pasar. Tambien se exige posicion de comando, para no marcar un `echo "git push"`.
 */
function esSubcomandoGit(segmento: string, subcomando: string): boolean {
  const tokens = segmento
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => token.replace(/^\(+/, '').replace(/\)+$/, ''))
  let indice = 0
  while (
    indice < tokens.length &&
    (PREFIJOS_DE_COMANDO.has(tokens[indice] ?? '') ||
      // Prefijo de YAML: `- run: git ...` deja los tokens "-" y "run:".
      tokens[indice] === '-' ||
      /^[\w-]+:$/.test(tokens[indice] ?? '') ||
      /^[A-Z_][A-Z0-9_]*=/.test(tokens[indice] ?? ''))
  ) {
    indice++
  }
  if (!/^(?:.*\/)?git$/.test(tokens[indice] ?? '')) return false
  let j = indice + 1
  while (j < tokens.length) {
    const token = tokens[j] ?? ''
    if (token === subcomando) return true
    if (token.startsWith('-')) {
      j += OPCIONES_GIT_CON_VALOR.has(token) ? 2 : 1
      continue
    }
    return false
  }
  return false
}

export function haySubcomandoGit(texto: string, subcomando: string): boolean {
  return texto
    .split('\n')
    .some((linea) => segmentosDe(linea).some((segmento) => esSubcomandoGit(segmento, subcomando)))
}

/** `contents: write` (con comillas YAML), `contents: "write"` o `permissions: write-all`. */
export function pideEscritura(texto: string): boolean {
  return /contents:\s*['"]?write['"]?/.test(texto) || /\bwrite-all\b/.test(texto)
}

// ── Paths que cubren una salida propia ─────────────────────────────────────────

/**
 * Archivos que el pipeline del CV escribe. Si un `paths:` los cubre, el workflow
 * se dispara con su propia salida: el bucle clasico.
 */
const SALIDAS_PROPIAS = [
  'public/cv',
  'public/cv/enerby-cv-es.pdf',
  'public/cv/enerby-cv-en.pdf',
  'build/cv',
  'build/cv/enerby-cv-es.tex',
  'content/cv/lock.json',
  'content/cv/traduccion.lock.json',
  'dist',
  'dist/index.html',
  '.output/server/index.mjs',
  'node_modules/.pnpm/x',
]

/** Glob de GitHub Actions (`*`, `**`, `?`) a expresion regular. */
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

/**
 * ¿El patron puede dispararse por una salida propia?
 *
 * Se compara contra archivos concretos, no contra el texto del patron: asi
 * `public/**` y `public/**\/*.pdf` se detectan aunque no nombren `public/cv`.
 */
export function cubreSalidaPropia(patron: string): boolean {
  const limpio = patron.trim().replace(/^!/, '')
  if (!limpio) return false
  const expresion = globARegExp(limpio)
  return SALIDAS_PROPIAS.some((salida) => expresion.test(salida))
}

// ── Guarda principal ───────────────────────────────────────────────────────────

/**
 * Lo que el workflow del CV no puede hacer durante la campana.
 *
 * Devuelve todos los problemas en vez del primero: un evaluador que arregla una
 * regla y descubre la siguiente en la ronda siguiente pierde una ronda por cada
 * regla. Y una lista vacia es la unica prueba de que no queda ninguna.
 */
export function problemasCvWorkflow(yaml: string): Problema[] {
  const problemas: Problema[] = []
  const anotar = (regla: string, detalle: string) => problemas.push({ regla, detalle })
  const texto = lineasUtiles(yaml).join('\n')

  if (haySubcomandoGit(texto, 'push')) anotar('escritura', 'cv.yml ejecuta git push')
  if (haySubcomandoGit(texto, 'commit')) anotar('escritura', 'cv.yml ejecuta git commit')
  if (haySubcomandoGit(texto, 'add')) anotar('escritura', 'cv.yml ejecuta git add')
  if (/\bgh\s+pr\s+create\b/.test(texto)) anotar('escritura', 'cv.yml abre PRs')
  if (pideEscritura(texto)) anotar('permisos', 'cv.yml pide contents: write')
  if (/pull_request_target/.test(texto)) anotar('seguridad', 'cv.yml usa pull_request_target')

  for (const disparador of ['push', 'pull_request']) {
    if (!disparadores(yaml).includes(disparador)) continue
    const ramas = ramasDe(yaml, disparador)
    if (ramas === null) {
      anotar('disparador', `${disparador} sin filtro de ramas: alcanza main`)
    } else if (ramas.some((rama) => ['main', '*', '**'].includes(rama))) {
      anotar('disparador', `${disparador} alcanza main`)
    }
    for (const ruta of pathsDe(yaml, disparador) ?? []) {
      if (cubreSalidaPropia(ruta) || ['*', '**'].includes(ruta)) {
        anotar('bucle', `${disparador} vigila una salida propia: ${ruta}`)
      }
    }
  }

  return problemas
}
