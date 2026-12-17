#!/usr/bin/env node
/**
 * La matriz de mutaciones del CV (CV-18).
 *
 * ═══ QUÉ HACE ═══
 *
 * Por cada mutación declarada, en una COPIA temporal del repositorio:
 *
 *   1. corre el gate SIN mutar y exige que esté verde (control);
 *   2. aplica la mutación (el texto a cambiar tiene que aparecer UNA sola vez);
 *   3. vuelve a correr el gate y exige que se ponga ROJO, y que el rojo nombre
 *      la prueba concreta que se esperaba.
 *
 * Una mutación que no se puede aplicar, cuyo control no está verde o que no
 * pone rojo el gate se declara NO EJECUTADA o NO DETECTADA y la matriz sale
 * con exit 1. Nunca se cuenta como verde: el veredicto es DETECTADA o nada.
 *
 * El árbol real no se toca: cada mutación vive en su propia copia, que se
 * borra al terminar. Sin `|| true` y sin `continue-on-error`: el único camino
 * al exit 0 es que todas las declaradas se detecten.
 *
 *   node --experimental-strip-types verificacion/cv-mutaciones.mjs
 *   node --experimental-strip-types verificacion/cv-mutaciones.mjs --solo url-javascript
 *   node --experimental-strip-types verificacion/cv-mutaciones.mjs --json build/cv-mutaciones.json
 */
import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * Lo que se copia de la raíz: todo menos lo generado y lo enorme. Las pruebas
 * del CV no necesitan node_modules (excepto cv-lock, que no es gate de esta
 * matriz); las fuentes TTF y los fixtures sí se copian.
 */
const EXCLUIDOS = new Set([
  '.git',
  'node_modules',
  '.cache',
  '.direnv',
  '.nuxt',
  '.output',
  'build',
  'dist',
  'informes',
])

/** El gate de una prueba es el runner de Node sobre ESE archivo. */
const prueba = (archivo) => ['--test', '--experimental-strip-types', archivo]

/**
 * Cada entrada:
 *   id          nombre estable (la matriz obligatoria se exige por id);
 *   descripcion qué defecto se simula;
 *   archivo     ruta relativa que se muta;
 *   buscar      texto EXACTO que debe aparecer una sola vez;
 *   reemplazar  lo que se pone en su lugar;
 *   gate        argumentos de node (prueba o script);
 *   espera      fragmento que el rojo tiene que nombrar (la prueba específica).
 *
 * Las cadenas usan String.raw para que las barras invertidas del archivo se
 * lean igual que se escriben.
 */
export const MUTACIONES = [
  // ── Generación TeX y datos ─────────────────────────────────────────────
  {
    id: 'tex-escape',
    descripcion: 'la llave de un dato deja de escaparse (rompería el documento)',
    archivo: 'app/cv/tex-escape.ts',
    buscar: String.raw`  '{': '\\textbraceleft{}',`,
    reemplazar: String.raw`  '{': '{',`,
    gate: prueba('pruebas/cv-tex.test.ts'),
    espera: 'escapa todos los caracteres TeX peligrosos',
  },
  {
    id: 'url-javascript',
    descripcion: 'javascript: entra en la lista blanca de esquemas de URI',
    archivo: 'app/cv/tex-escape.ts',
    buscar: String.raw`const ESQUEMAS_URI = new Set(['http', 'https', 'mailto'])`,
    reemplazar: String.raw`const ESQUEMAS_URI = new Set(['http', 'https', 'mailto', 'javascript'])`,
    gate: prueba('pruebas/cv-tex.test.ts'),
    espera: 'rechaza javascript:',
  },

  // ── Verificador ATS (PDFs sintéticos: no compila TeX) ──────────────────
  {
    id: 'texto-blanco',
    descripcion: 'el umbral de casi-blanco se desactiva: texto blanco invisible',
    archivo: 'verificacion/cv-ats.mjs',
    buscar: String.raw`export const LUMINANCIA_CASI_BLANCO = 0.9`,
    reemplazar: String.raw`export const LUMINANCIA_CASI_BLANCO = 2`,
    gate: prueba('pruebas/cv-ats.test.ts'),
    espera: 'texto blanco',
  },
  {
    id: 'fuente-sin-embeber',
    descripcion: 'el verificador deja de exigir fuentes embebidas',
    archivo: 'verificacion/cv-ats.mjs',
    buscar: String.raw`      if (f.emb !== 'yes') mal('fuentes',`,
    reemplazar: String.raw`      if (false) mal('fuentes',`,
    gate: prueba('pruebas/cv-ats.test.ts'),
    espera: 'fuente sin embeber',
  },
  {
    id: 'seccion-desordenada',
    descripcion: 'el verificador deja de mirar el orden de las secciones',
    archivo: 'verificacion/cv-ats.mjs',
    buscar: String.raw`    if (fueraDeOrden.length > 0) mal('secciones',`,
    reemplazar: String.raw`    if (false) mal('secciones',`,
    gate: prueba('pruebas/cv-ats.test.ts'),
    espera: 'sección desordenada',
  },
  {
    id: 'telefono-html',
    descripcion: 'el teléfono puede colarse en el HTML indexable sin queja',
    archivo: 'verificacion/cv-ats.mjs',
    buscar: String.raw`      if (patron.test(html) || patron.test(textoHTML) || soloDigitos.includes(digitos.slice(-10))) {`,
    reemplazar: String.raw`      if (false) {`,
    gate: prueba('pruebas/cv-ats.test.ts'),
    espera: 'el teléfono se cuela',
  },
  {
    id: 'telefono-ausente-pdf',
    descripcion: 'el teléfono deja de comprobarse en el PDF',
    archivo: 'verificacion/cv-ats.mjs',
    buscar: String.raw`      teléfono: contacto.telefono,`,
    reemplazar: String.raw`      teléfono: undefined,`,
    gate: prueba('pruebas/cv-ats.test.ts'),
    espera: 'teléfono ausente del PDF',
  },

  // ── Lock ──────────────────────────────────────────────────────────────
  {
    id: 'lock-manipulado',
    descripcion: 'un hash del lock no corresponde con el EN observado',
    archivo: 'content/cv/lock.json',
    buscar: String.raw`"hashEn": "9565d4e750312cee35066312b1303423a563147a0007a3d7b484a6c00d0fb874"`,
    reemplazar: String.raw`"hashEn": "0000d4e750312cee35066312b1303423a563147a0007a3d7b484a6c00d0fb874"`,
    gate: ['--experimental-strip-types', 'verificacion/cv-datos.ts', 'verificar'],
    espera: 'lock obsoleto',
  },

  // ── Traducción ────────────────────────────────────────────────────────
  {
    id: 'traduccion-devuelve-es',
    descripcion: 'se desactiva la comparación que rechaza el ES como traducción',
    archivo: 'app/cv/traduccion/openai-compatible.ts',
    buscar: String.raw`  if (normalizarParaComparar(texto) === normalizarParaComparar(unidad.texto)) {`,
    reemplazar: String.raw`  if (false) {`,
    gate: prueba('pruebas/cv-traduccion-proveedor.test.ts'),
    espera: 'un ES disfrazado',
  },
  {
    id: 'placeholder-perdido',
    descripcion: 'los tokens invariantes (placeholders, cifras, URLs) dejan de compararse',
    archivo: 'app/cv/traduccion/openai-compatible.ts',
    buscar: String.raw`    compararTokens(clase, origen[clase] ?? [], traducido[clase] ?? [], unidad.ruta)`,
    reemplazar: String.raw`    void clase`,
    gate: prueba('pruebas/cv-traduccion-pipeline.test.ts'),
    espera: 'rechaza un placeholder perdido',
  },
  {
    id: 'politica-sin-clasificar',
    descripcion: 'una hoja del CV se queda sin entrada en la política del pipeline',
    archivo: 'app/cv/traduccion/politica.ts',
    buscar: String.raw`export const POLITICA_PIPELINE: readonly EntradaPoliticaPipeline[] = POLITICA_UNIDADES.map(`,
    reemplazar: String.raw`export const POLITICA_PIPELINE: readonly EntradaPoliticaPipeline[] = POLITICA_UNIDADES.filter((entrada) => entrada.patron !== 'experiencia[].puntos[]').map(`,
    gate: prueba('pruebas/cv-traduccion-pipeline.test.ts'),
    espera: 'cubre el 100% de las hojas del ES',
  },

  // ── Workflow ─────────────────────────────────────────────────────────
  {
    id: 'workflow-push-main',
    descripcion: 'el push de la regeneración apunta a main',
    archivo: '.github/workflows/cv.yml',
    buscar: String.raw`git push origin "HEAD:refs/heads/$RAMA"`,
    reemplazar: String.raw`git push origin main`,
    gate: prueba('pruebas/cv-workflow.test.ts'),
    espera: 'no tiene ningún problema de gobierno',
  },
  {
    id: 'workflow-contents-write-pr',
    descripcion: 'un job de PR pide contents: write',
    archivo: '.github/workflows/cv.yml',
    buscar: String.raw`  tex:
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    timeout-minutes: 40
    permissions:
      contents: read`,
    reemplazar: String.raw`  tex:
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    timeout-minutes: 40
    permissions:
      contents: write`,
    gate: prueba('pruebas/cv-workflow.test.ts'),
    espera: 'no tiene ningún problema de gobierno',
  },
  {
    id: 'workflow-path-generado',
    descripcion: 'los paths vigilan una salida propia: el workflow se muerde la cola',
    archivo: '.github/workflows/cv.yml',
    buscar: String.raw`      - content/cv/es.json
`,
    reemplazar: String.raw`      - content/cv/es.json
      - public/cv/**
`,
    gate: prueba('pruebas/cv-workflow.test.ts'),
    espera: 'no tiene ningún problema de gobierno',
  },
  {
    id: 'workflow-gh-pr-edit-main',
    descripcion: 'la PR se abre a develop y después se reapunta a main',
    archivo: '.github/workflows/cv.yml',
    buscar: String.raw`          gh pr create --base develop`,
    reemplazar: String.raw`          gh pr edit 1 --base main
          gh pr create --base develop`,
    gate: prueba('pruebas/cv-workflow.test.ts'),
    espera: 'no tiene ningún problema de gobierno',
  },
  {
    id: 'workflow-reusable',
    descripcion: 'un job delega en un workflow reutilizable (la guarda deja de verlo)',
    archivo: '.github/workflows/cv.yml',
    buscar: String.raw`  paridad:
    if: github.event_name == 'pull_request'`,
    reemplazar: String.raw`  paridad:
    uses: ./.github/workflows/otro.yml
    if: github.event_name == 'pull_request'`,
    gate: prueba('pruebas/cv-workflow.test.ts'),
    espera: 'no tiene ningún problema de gobierno',
  },

  // ── Panel ────────────────────────────────────────────────────────────
  {
    id: 'panel-acepta-en',
    descripcion: 'la pestaña EN de solo lectura vuelve a tener un control de escritura',
    archivo: 'app/pages/panel.vue',
    buscar: String.raw`<!-- panel-en:solo-lectura:inicio -->`,
    reemplazar: String.raw`<!-- panel-en:solo-lectura:inicio -->
            <input v-model="cvEn" />`,
    gate: prueba('pruebas/panel-en.test.ts'),
    espera: 'sin un solo control de escritura',
  },
]

/**
 * TODAS las mutaciones declaradas son obligatorias: si una desaparece de la
 * matriz, la prueba estructural (pruebas/cv-mutaciones.test.ts) se pone roja en
 * vez de dejar la cobertura encogerse en silencio. Se listan por id (y no se
 * deriva de MUTACIONES) justamente para que borrar una entrada obligue a tocar
 * dos sitios y no pase inadvertido.
 */
export const OBLIGATORIAS = [
  'tex-escape',
  'url-javascript',
  'texto-blanco',
  'fuente-sin-embeber',
  'seccion-desordenada',
  'telefono-html',
  'telefono-ausente-pdf',
  'lock-manipulado',
  'traduccion-devuelve-es',
  'placeholder-perdido',
  'politica-sin-clasificar',
  'workflow-push-main',
  'workflow-contents-write-pr',
  'workflow-path-generado',
  'workflow-gh-pr-edit-main',
  'workflow-reusable',
  'panel-acepta-en',
]

function copiarArbol(destino) {
  cpRecursivo(RAIZ, destino)
}

function cpRecursivo(origen, destino) {
  mkdirSync(destino, { recursive: true })
  for (const entrada of readdirSync(origen, { withFileTypes: true })) {
    if (EXCLUIDOS.has(entrada.name)) continue
    const desde = join(origen, entrada.name)
    const hasta = join(destino, entrada.name)
    if (entrada.isDirectory()) cpRecursivo(desde, hasta)
    else if (entrada.isSymbolicLink()) symlinkSync(readlinkSync(desde), hasta)
    else copyFileSync(desde, hasta)
  }
}

function correrGate(directorio, gate, timeout = 180_000) {
  const inicio = process.hrtime.bigint()
  const resultado = spawnSync(process.execPath, gate, {
    cwd: directorio,
    encoding: 'utf8',
    timeout,
  })
  const ms = Number(process.hrtime.bigint() - inicio) / 1e6
  return {
    estado: resultado.status,
    senal: resultado.signal,
    salida: `${resultado.stdout ?? ''}\n${resultado.stderr ?? ''}`,
    ms,
  }
}

const segundos = (ms) => `${(ms / 1000).toFixed(1)}s`
const ancho = (texto, columnas) => texto.padEnd(columnas).slice(0, columnas)

function ejecutarMutacion(mutacion, controles) {
  const base = existeTmp() ? join(tmpdir(), 'opencode') : tmpdir()
  mkdirSync(base, { recursive: true })
  const copia = mkdtempSync(join(base, 'cv-mut-'))
  try {
    copiarArbol(copia)

    const claveGate = mutacion.gate.join(' ')
    if (!controles.has(claveGate)) controles.set(claveGate, correrGate(copia, mutacion.gate))
    const control = controles.get(claveGate)
    if (control.estado !== 0) {
      return {
        ...resumen(mutacion),
        veredicto: 'NO EJECUTADA',
        motivo: `el gate no está verde sin mutar (exit ${control.estado}): ${primeraLineaRoja(control.salida)}`,
        controlMs: control.ms,
      }
    }

    const ruta = join(copia, mutacion.archivo)
    const original = readFileSync(ruta, 'utf8')
    const apariciones = original.split(mutacion.buscar).length - 1
    if (apariciones !== 1) {
      return {
        ...resumen(mutacion),
        veredicto: 'NO EJECUTADA',
        motivo: `el texto a mutar aparece ${apariciones} veces (se exige exactamente 1)`,
        controlMs: control.ms,
      }
    }
    writeFileSync(ruta, original.replace(mutacion.buscar, mutacion.reemplazar))

    const mutado = correrGate(copia, mutacion.gate)
    if (mutado.estado === 0) {
      return {
        ...resumen(mutacion),
        veredicto: 'NO DETECTADA',
        motivo: 'el gate siguió verde con la mutación aplicada',
        controlMs: control.ms,
        mutadaMs: mutado.ms,
      }
    }
    if (mutacion.espera && !mutado.salida.includes(mutacion.espera)) {
      return {
        ...resumen(mutacion),
        veredicto: 'NO DETECTADA',
        motivo: `el gate se puso rojo, pero no por «${mutacion.espera}»: ${primeraLineaRoja(mutado.salida)}`,
        controlMs: control.ms,
        mutadaMs: mutado.ms,
      }
    }
    return {
      ...resumen(mutacion),
      veredicto: 'DETECTADA',
      motivo: `rojo por «${mutacion.espera}»`,
      controlMs: control.ms,
      mutadaMs: mutado.ms,
    }
  } finally {
    rmSync(copia, { recursive: true, force: true })
  }
}

function existeTmp() {
  return existsSync('/tmp/opencode')
}

function resumen(mutacion) {
  return { id: mutacion.id, descripcion: mutacion.descripcion, gate: mutacion.gate.join(' ') }
}

/** La primera línea con pinta de fallo, para el motivo (sin volcar la salida entera). */
function primeraLineaRoja(salida) {
  return (
    salida
      .split('\n')
      .find((linea) => /not ok|Error|error:|✗|fall/.test(linea))
      ?.trim()
      .slice(0, 160) ?? '(sin salida)'
  )
}

function main() {
  const argv = process.argv.slice(2)
  let solo = null
  let json = null
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--solo') solo = argv[++i] ?? null
    else if (argv[i] === '--json') json = argv[++i] ?? null
    else {
      console.error(`cv-mutaciones: argumento desconocido «${argv[i]}»`)
      process.exit(2)
    }
  }
  const seleccion = solo ? MUTACIONES.filter((m) => m.id === solo) : MUTACIONES
  if (seleccion.length === 0) {
    console.error(`cv-mutaciones: no hay mutación «${solo}»`)
    process.exit(2)
  }

  console.log(`CV-MUTACIONES · ${seleccion.length} mutaciones · node ${process.version}`)
  console.log(
    `${ancho('mutación', 32)}${ancho('gate', 52)}${ancho('control', 9)}${ancho('mutada', 9)}veredicto`,
  )
  const controles = new Map()
  const resultados = []
  for (const mutacion of seleccion) {
    const resultado = ejecutarMutacion(mutacion, controles)
    resultados.push(resultado)
    console.log(
      ancho(resultado.id, 32) +
        ancho(resultado.gate, 52) +
        ancho(segundos(resultado.controlMs), 9) +
        ancho(resultado.mutadaMs === undefined ? '·' : segundos(resultado.mutadaMs), 9) +
        resultado.veredicto +
        (resultado.veredicto === 'DETECTADA' ? '' : ` · ${resultado.motivo}`),
    )
  }

  const cuenta = (veredicto) => resultados.filter((r) => r.veredicto === veredicto).length
  const detectadas = cuenta('DETECTADA')
  const noEjecutadas = cuenta('NO EJECUTADA')
  const noDetectadas = cuenta('NO DETECTADA')
  console.log('')
  console.log(
    `DETECTADAS ${detectadas}/${resultados.length} · NO EJECUTADAS ${noEjecutadas} · NO DETECTADAS ${noDetectadas}`,
  )
  if (json) {
    mkdirSync(dirname(resolve(json)), { recursive: true })
    writeFileSync(resolve(json), `${JSON.stringify(resultados, null, 2)}\n`)
    console.log(`informe: ${json}`)
  }
  // NO EJECUTADA no es verde: la matriz solo sale 0 si todas se detectaron.
  process.exit(detectadas === resultados.length ? 0 : 1)
}

const esCLI = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (esCLI) main()
