#!/usr/bin/env node
/**
 * Compilación hermética del CV y lock de frescura por contenido.
 *
 *   node --experimental-strip-types verificacion/cv-pdf.mjs generar [--prefetch]
 *   node --experimental-strip-types verificacion/cv-pdf.mjs lock    [--prefetch]
 *   node --experimental-strip-types verificacion/cv-pdf.mjs verificar
 *
 * `generar` (just cv-pdf) compila ES y EN DOS veces en directorios distintos,
 * exige la misma salida semántica en las dos, y solo promueve a public/cv si el
 * lock resultante verifica. Si la salida semántica no cambió, conserva el PDF
 * anterior y no escribe nada: un commit vacío es ruido, no frescura.
 *
 * `lock` (just cv-lock) hace lo mismo forzando la reescritura: es el verbo para
 * cuando el lock se perdió o hay que rebasar el entorno a propósito.
 *
 * `verificar` (just cv-lock-verificar) no compila: recomputa entradas, mide los
 * PDF servidos y compara con el lock. Necesita el devShell (Tectonic, qpdf,
 * mutool, poppler) porque el bundle y la extracción también son parte de la
 * huella.
 *
 * Nunca se escribe en public/cv salvo la promoción de `generar`/`lock`, y
 * siempre después de que la verificación del candidato pase.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { construirModelo, revisarParidad } from '../app/cv/modelo.ts'
import { revisarEstructura } from '../app/cv/plantilla.ts'
import { generarTeX } from '../app/cv/tex.ts'
import { esProyecto } from '../app/data/contrato-proyecto.ts'
import { cargarCV } from '../app/data/cv-esquema.ts'
import {
  crearLockPDF,
  EPOCH_CV,
  epochDeclarado,
  escribirLockPDF,
  hashesDeEntradas,
  IDIOMAS,
  jsonCanonico,
  LOCK_CV,
  leerLockPDF,
  PDF_PUBLICO,
  problemasDeLockPDF,
  salidaSemantica,
  sha256Archivo,
} from '../modules/cv-lock/frescura.ts'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const CACHE = process.env.XDG_CACHE_HOME ?? join(RAIZ, '.cache')
const SALIDA = join(RAIZ, 'build/cv')

const USO = `uso: cv-pdf.mjs <generar|lock|verificar> [--prefetch]

  generar    compila, verifica y promueve a public/cv solo si algo cambió
  lock       compila, verifica y reescribe el lock SIEMPRE (rebasa el entorno)
  verificar  no compila: comprueba lock contra fuentes, PDF y entorno

  --prefetch  permite salir a la red para llenar la caché del bundle de Tectonic
`

// ── Utilidades ──────────────────────────────────────────────────────────────

function fallar(mensaje) {
  console.error(`cv-pdf: ${mensaje}`)
  process.exit(1)
}

function correr(cmd, args, opciones = {}) {
  try {
    return {
      estado: 0,
      salida: execFileSync(cmd, args, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        maxBuffer: 64 * 1024 * 1024,
        ...opciones,
      }),
    }
  } catch (error) {
    return {
      estado: error.status ?? -1,
      salida: `${error.stdout ?? ''}${error.stderr ?? ''}`,
    }
  }
}

const leerJSON = (ruta) => JSON.parse(readFileSync(join(RAIZ, ruta), 'utf8'))

function versionDe(cmd, args, patron) {
  // spawnSync y no execFileSync: pdfinfo y mutool escriben la versión en stderr,
  // y execFileSync solo devuelve stdout.
  const r = spawnSync(cmd, args, { encoding: 'utf8' })
  const m = patron.exec(`${r.stdout ?? ''}${r.stderr ?? ''}`)
  return m?.[1] ?? null
}

/**
 * El entorno que hace reproducible la compilación.
 *
 * El bundle se identifica por lo que Tectonic guarda en su caché: el nombre
 * codificado de la URL y el digest con el que indexa sus archivos. Sin caché no
 * hay bundle que declarar, y el mensaje dice cómo llenarla en vez de inventar
 * un valor.
 */
function entornoReal() {
  const tectonic = versionDe('tectonic', ['--version'], /Tectonic\s+(\S+)/)
  if (!tectonic) fallar("falta 'tectonic' en PATH; entra con 'nix develop' (flake.nix)")

  const hashesDir = join(CACHE, 'tectonic/bundles/hashes')
  const tar = existsSync(hashesDir)
    ? readdirSync(hashesDir).find((nombre) => nombre.endsWith('.tar'))
    : undefined
  if (!tar) {
    fallar(
      `no hay bundle de Tectonic en ${hashesDir}; ejecuta «just cv-hola --prefetch» o «just cv-pdf --prefetch»`,
    )
  }
  const bundle = tar.replaceAll(',58,', ':').replaceAll(',47,', '/')
  const bundleDigest = readFileSync(join(hashesDir, tar), 'utf8').trim()

  const herramientas = {
    qpdf: versionDe('qpdf', ['--version'], /qpdf version\s+(\S+)/),
    mupdf: versionDe('mutool', ['-v'], /mutool version\s+(\S+)/),
    poppler: versionDe('pdfinfo', ['-v'], /pdfinfo version\s+(\S+)/),
  }
  for (const [nombre, version] of Object.entries(herramientas)) {
    if (!version) fallar(`falta «${nombre}» en PATH; entra con 'nix develop' (flake.nix)`)
  }

  return { tectonic, bundle, bundleDigest, herramientas }
}

// ── Generación y compilación ────────────────────────────────────────────────

function generarTex(directorio) {
  const cvEs = leerJSON('content/cv/es.json')
  const cvEn = leerJSON('content/cv/en.json')
  const crudos = leerJSON('content/proyectos.json')
  const proyectos = crudos.filter(esProyecto)
  if (proyectos.length !== crudos.length) {
    fallar('content/proyectos.json tiene fichas que no cumplen el contrato')
  }
  const carga = cargarCV({ es: cvEs, en: cvEn })
  if (!carga.ok) {
    for (const error of carga.errores) {
      console.error(`cv-pdf: ${error.codigo} en ${error.ruta}: ${error.mensaje}`)
    }
    process.exit(1)
  }
  const paridad = revisarParidad(carga.es, carga.en, proyectos)
  if (paridad.length) {
    for (const problema of paridad) {
      console.error(`cv-pdf: ${problema.codigo} · ${problema.aspecto}: ${problema.mensaje}`)
    }
    process.exit(1)
  }

  for (const idioma of IDIOMAS) {
    const modelo = construirModelo(idioma === 'es' ? carga.es : carga.en, proyectos)
    const tex = generarTeX(modelo)
    const problemas = revisarEstructura(tex)
    if (problemas.length) {
      fallar(
        `la guarda estructural rechaza «${idioma}»: ${problemas.map((p) => `${p.codigo} (línea ${p.linea})`).join(', ')}`,
      )
    }
    writeFileSync(join(directorio, `${idioma}.tex`), tex)
  }
}

function compilar(directorio, idioma, prefetch, epoch) {
  const args = [
    ...(prefetch ? [] : ['--only-cached']),
    '--untrusted',
    '--keep-logs',
    `${idioma}.tex`,
  ]
  const r = correr('tectonic', args, {
    cwd: directorio,
    env: {
      ...process.env,
      XDG_CACHE_HOME: CACHE,
      SOURCE_DATE_EPOCH: String(epoch),
      TZ: 'UTC',
    },
  })
  if (r.estado !== 0) {
    fallar(`tectonic falló compilando «${idioma}» (exit ${r.estado}):\n${r.salida.slice(-3000)}`)
  }
}

/** qpdf normaliza el PDF: /ID derivado del contenido, no de la hora ni del azar. */
function normalizar(directorio, idioma) {
  const entrada = join(directorio, `${idioma}.pdf`)
  const salida = join(directorio, `${idioma}.normalizado.pdf`)
  const r = correr('qpdf', ['--deterministic-id', entrada, salida])
  if (r.estado !== 0) fallar(`qpdf falló normalizando «${idioma}»:\n${r.salida.slice(0, 2000)}`)
  return salida
}

function medir(idioma, ruta) {
  const info = correr('pdfinfo', ['-isodates', ruta])
  if (info.estado !== 0) fallar(`pdfinfo falló con «${ruta}»`)
  const paginas = Number(/Pages:\s+(\d+)/.exec(info.salida)?.[1])
  if (!Number.isInteger(paginas) || paginas < 1) fallar(`«${ruta}» no declara páginas`)

  // La fecha que Tectonic graba sale de SOURCE_DATE_EPOCH. Compararla con el
  // epoch del lock es lo que detecta un PDF compuesto con otro epoch.
  const fechaTexto = /CreationDate:\s+(.+)/.exec(info.salida)?.[1]?.trim()
  const fecha = fechaTexto ? Math.round(Date.parse(fechaTexto) / 1000) : null
  if (fecha !== null && !Number.isFinite(fecha)) fallar(`«${ruta}»: CreationDate ilegible`)

  const texto = correr('pdftotext', [ruta, '-'])
  if (texto.estado !== 0) fallar(`pdftotext falló con «${ruta}»`)
  const stext = correr('mutool', ['draw', '-F', 'stext', '-o', '-', ruta])
  if (stext.estado !== 0) fallar(`mutool falló con «${ruta}»`)

  const semantic = salidaSemantica(idioma, texto.salida, stext.salida)
  return {
    pdf: sha256Archivo(ruta),
    semantico: semantic.semantico,
    paginas: semantic.paginas,
    fecha,
  }
}

function medirPublico(idioma) {
  const ruta = join(RAIZ, PDF_PUBLICO[idioma])
  return existsSync(ruta) ? medir(idioma, ruta) : null
}

// `nix develop` fija SOURCE_DATE_EPOCH=315532800; no es una decisión sobre este
// documento. `epochDeclarado` lo ignora y solo devuelve un valor de verdad.
const epochDeEntorno = () => epochDeclarado()

// ── Verbos ─────────────────────────────────────────────────────────────────

function verificar() {
  const lock = leerLockPDF(RAIZ)
  if (!lock) fallar(`no hay sección «pdf» en ${LOCK_CV}; ejecuta «just cv-pdf»`)

  const entorno = entornoReal()
  const entradas = hashesDeEntradas({ raiz: RAIZ, entorno })
  const salidas = { es: medirPublico('es'), en: medirPublico('en') }
  const problemas = problemasDeLockPDF(lock, {
    entradas,
    entorno,
    epochEntorno: epochDeEntorno(),
    salidas,
  })
  if (problemas.length) {
    for (const problema of problemas) console.error(`cv-lock-verificar: ${problema}`)
    process.exit(1)
  }

  console.log(
    `cv-lock-verificar: OK · ${Object.keys(entradas).length} entradas · epoch ${lock.epoch} · tectonic ${entorno.tectonic} · bundle ${entorno.bundleDigest.slice(0, 12)}…`,
  )
  for (const idioma of IDIOMAS) {
    const salida = lock.salidas[idioma]
    console.log(
      `  ✓ ${PDF_PUBLICO[idioma]} · ${salida.paginas} páginas · pdf ${salida.pdf.slice(0, 12)}… · semántico ${salida.semantico.slice(0, 12)}…`,
    )
  }
}

function generar({ forzar, prefetch }) {
  const lock = leerLockPDF(RAIZ)
  const epoch = lock?.epoch ?? EPOCH_CV
  const epochEntorno = epochDeEntorno()
  if (epochEntorno !== null && epochEntorno !== epoch) {
    fallar(
      `SOURCE_DATE_EPOCH=${epochEntorno} no coincide con el epoch del lock (${epoch}); no se compila con otro distinto`,
    )
  }

  const entorno = entornoReal()
  const entradas = hashesDeEntradas({ raiz: RAIZ, entorno })

  // Dos compilaciones en directorios DISTINTOS: la igualdad de bytes solo se
  // afirma si se mide; la salida semántica es obligatoria siempre.
  rmSync(SALIDA, { recursive: true, force: true })
  mkdirSync(SALIDA, { recursive: true })
  const gemelo = mkdtempSync(join(RAIZ, 'build/cv-det-'))
  const medido = {}
  try {
    generarTex(SALIDA)
    generarTex(gemelo)
    const medidoGemelo = {}
    for (const idioma of IDIOMAS) {
      compilar(SALIDA, idioma, prefetch, epoch)
      compilar(gemelo, idioma, prefetch, epoch)
      medido[idioma] = medir(idioma, normalizar(SALIDA, idioma))
      medidoGemelo[idioma] = medir(idioma, normalizar(gemelo, idioma))
    }
    for (const idioma of IDIOMAS) {
      if (medido[idioma].semantico !== medidoGemelo[idioma].semantico) {
        fallar(
          `la compilación de «${idioma}» NO es determinista: dos directorios distintos dan salidas semánticas distintas`,
        )
      }
      const bytes = medido[idioma].pdf === medidoGemelo[idioma].pdf
      console.log(
        `  ${bytes ? '✓' : '·'} ${idioma}: dos compilaciones en directorios distintos → ${bytes ? 'bytes idénticos' : 'bytes distintos, salida semántica idéntica'}`,
      )
    }
  } finally {
    rmSync(gemelo, { recursive: true, force: true })
  }

  const publico = { es: medirPublico('es'), en: medirPublico('en') }
  const conservar = { es: false, en: false }
  const salidas = { es: null, en: null }
  for (const idioma of IDIOMAS) {
    const previo =
      lock?.salidas && typeof lock.salidas[idioma] === 'object' ? lock.salidas[idioma] : null
    const actual = publico[idioma]
    const intacto =
      previo !== null &&
      actual !== null &&
      actual.pdf === previo.pdf &&
      actual.semantico === previo.semantico &&
      actual.paginas === previo.paginas
    conservar[idioma] = !forzar && intacto && previo.semantico === medido[idioma].semantico
    salidas[idioma] = conservar[idioma] ? previo : medido[idioma]
  }

  const candidato = crearLockPDF({ epoch, entorno, entradas, salidas })
  const esperado = {
    entradas,
    entorno,
    epochEntorno,
    salidas: {
      es: conservar.es ? publico.es : medido.es,
      en: conservar.en ? publico.en : medido.en,
    },
  }
  const problemas = problemasDeLockPDF(candidato, esperado)
  if (problemas.length) {
    for (const problema of problemas) console.error(`cv-pdf: ${problema}`)
    fallar('el lock candidato NO verifica; no se promueve nada')
  }

  if (lock && !forzar && jsonCanonico(lock) === jsonCanonico(candidato)) {
    console.log('cv-pdf: sin cambios · no se toca public/cv ni el lock')
    return
  }

  for (const idioma of IDIOMAS) {
    if (!conservar[idioma]) {
      copyFileSync(join(SALIDA, `${idioma}.normalizado.pdf`), join(RAIZ, PDF_PUBLICO[idioma]))
    }
  }
  escribirLockPDF(RAIZ, candidato)

  const final = { es: medirPublico('es'), en: medirPublico('en') }
  for (const idioma of IDIOMAS) {
    if (final[idioma]?.pdf !== candidato.salidas[idioma].pdf) {
      fallar(`la promoción de «${idioma}» no dejó el PDF que el lock declara`)
    }
  }
  console.log(
    `cv-pdf: OK · ${IDIOMAS.map((i) => `${i}: ${conservar[i] ? 'PDF conservado' : 'PDF promovido'}`).join(' · ')}`,
  )
}

// ── Principal ─────────────────────────────────────────────────────────────

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { prefetch: { type: 'boolean', default: false } },
})
const modo = positionals[0] ?? 'verificar'
if (modo === 'verificar') verificar()
else if (modo === 'generar') generar({ forzar: false, prefetch: values.prefetch })
else if (modo === 'lock') generar({ forzar: true, prefetch: values.prefetch })
else {
  console.error(USO)
  process.exit(2)
}
