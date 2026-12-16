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

  if (/\bgit\s+push\b/.test(texto)) anotar('escritura', 'cv.yml ejecuta git push')
  if (/\bgit\s+commit\b/.test(texto)) anotar('escritura', 'cv.yml ejecuta git commit')
  if (/\bgit\s+add\b/.test(texto)) anotar('escritura', 'cv.yml ejecuta git add')
  if (/\bgh\s+pr\s+create\b/.test(texto)) anotar('escritura', 'cv.yml abre PRs')
  if (/contents:\s*write/.test(texto)) anotar('permisos', 'cv.yml pide contents: write')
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
      const esSalida =
        /(^|\/)(public\/cv|build\/cv|dist|\.output|node_modules)(\/|$)/.test(ruta) ||
        /content\/cv\/.*lock.*\.json$/.test(ruta)
      if (esSalida || ['*', '**'].includes(ruta)) {
        anotar('bucle', `${disparador} vigila una salida propia: ${ruta}`)
      }
    }
  }

  return problemas
}
