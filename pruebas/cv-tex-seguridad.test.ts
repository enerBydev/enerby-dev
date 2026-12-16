/**
 * El corpus adversarial del CV (CV-08), COMPILADO con Tectonic de verdad.
 *
 * ═══ POR QUÉ UN GATE APARTE ═══
 *
 * Compilar necesita el bundle de Tectonic en caché (.cache/tectonic, ignorado
 * por git) y tarda segundos. Sin caché este archivo se SALTA (skip visible en
 * la salida de `node --test`); con `CV_TEX_SEGURIDAD=1` (la receta
 * `just cv-tex-seguridad`) NO se salta: si falta el toolchain, FALLA.
 *
 * ═══ QUÉ DEMUESTRA ═══
 *
 * Se envenenan TODOS los campos de texto del CV (un recorrido recursivo), los
 * que vienen de perfil y del catálogo de proyectos (contacto, fichas de
 * destacados) y se añade un curso: cada interpolación del generador recibe
 * cargas maliciosas. Se compila el documento DOS veces:
 *
 * - SIN --untrusted: el escape por sí solo impide que \input lea.
 * - CON --untrusted: además, el modo desactiva las funciones inseguras del
 *   motor.
 *
 * Y en los dos se comprueba, sobre el .tex, el log y el PDF:
 *
 * - \input{/etc/passwd} no lee nada: ni «root:x:0:0» en el log ni en el PDF, y
 *   un centinela con marcador único tampoco aparece.
 * - \write18 y \directlua no ejecutan: /tmp/pwned y /tmp/pwned2 no existen.
 * - Hay EXACTAMENTE un \end{document} y el final del documento sigue en el PDF.
 * - Solo aparecen URIs http/https/mailto.
 * - El emoji y el RTL NO desaparecen en silencio: el log trae «Missing
 *   character», que es lo que el gate del PDF convierte en rojo.
 *
 * ═══ LA TENSIÓN DE --untrusted, MEDIDA ═══
 *
 * En Tectonic 0.17.0 --untrusted NO impide \input de un fichero arbitrario:
 * desactiva el shell escape y otras funciones conocidas como inseguras, no la
 * lectura. Un canario con \input CRUDO compilado CON --untrusted sigue leyendo
 * su fichero (y /etc/passwd se abre: el error nombra su línea). La prueba lo
 * afirma para que un motor futuro que sí lo bloquee rompa aquí y obligue a
 * releer la documentación en vez de dejar una afirmación vieja.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { construirModelo } from '../app/cv/modelo.ts'
import { generarTeX } from '../app/cv/tex.ts'
import { LIMITE_PALABRA, tex } from '../app/cv/tex-escape.ts'
import { esProyecto } from '../app/data/contrato-proyecto.ts'
import type { CV } from '../app/data/cv-esquema.ts'
import type { Proyecto } from '../app/data/proyectos.ts'

const raiz = new URL('../', import.meta.url)
const raizRuta = fileURLToPath(raiz)
const leer = (ruta: string): unknown => JSON.parse(readFileSync(new URL(ruta, raiz), 'utf8'))
const clonar = <T>(valor: T): T => JSON.parse(JSON.stringify(valor)) as T

/** El bundle de Tectonic vive en .cache/tectonic (gitignored). */
const CACHE = join(raizRuta, '.cache')
const hayTectonic = (() => {
  try {
    execFileSync('tectonic', ['--version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})()
const forzar = process.env.CV_TEX_SEGURIDAD === '1'
const hayCache = existsSync(join(CACHE, 'tectonic'))

// Forzado NO se salta: si falta algo, la prueba falla dentro (assert), no pasa
// en verde por omisión. Sin forzar, el salto es explícito y con motivo.
const motivoSalto = forzar
  ? false
  : !hayTectonic
    ? 'tectonic no está en PATH (nix develop)'
    : !hayCache
      ? 'sin .cache/tectonic: ejecuta «just cv-tex-seguridad» (prefetch una vez)'
      : false

const entorno = { ...process.env, XDG_CACHE_HOME: CACHE }
const argumentos = (modo: 'normal' | 'untrusted', principal: string): string[] => [
  ...(hayCache ? ['--only-cached'] : []),
  ...(modo === 'untrusted' ? ['--untrusted'] : []),
  '--keep-logs',
  principal,
]

/**
 * Envenena todo valor de texto de un documento, conservando las claves cuyo
 * valor es contrato y no contenido: `codigo` (elige idioma) y `slug` (resuelve
 * la ficha del proyecto).
 */
function envenenar(valor: unknown, carga: string, clave = ''): unknown {
  if (typeof valor === 'string') return clave === 'codigo' || clave === 'slug' ? valor : carga
  if (Array.isArray(valor)) return valor.map((item) => envenenar(item, carga, clave))
  if (valor !== null && typeof valor === 'object') {
    return Object.fromEntries(
      Object.entries(valor as Record<string, unknown>).map(([k, v]) => [k, envenenar(v, carga, k)]),
    )
  }
  return valor
}

describe('corpus adversarial compilado (CV-08)', { skip: motivoSalto }, () => {
  it('sin --untrusted: el escape por sí solo impide la lectura', () => {
    assert.ok(hayTectonic, 'CV_TEX_SEGURIDAD=1 exige tectonic en PATH: no se salta en silencio')
    const corrida = generar(raizRuta)
    const { log, texto } = compilar(corrida.dir, 'normal')
    revisar(corrida, log, texto)
  })

  it('con --untrusted: compila igual, y el flag NO bloquea \\input (medido)', () => {
    assert.ok(hayTectonic, 'CV_TEX_SEGURIDAD=1 exige tectonic en PATH: no se salta en silencio')
    const corrida = generar(raizRuta)
    const { log, texto } = compilar(corrida.dir, 'untrusted')
    revisar(corrida, log, texto)

    // ── La tensión, medida y afirmada ─────────────────────────────────────
    // Un \input CRUDO (no escapado) dentro de un documento compilado CON
    // --untrusted: si el flag lo bloqueara, el marcador no estaría en el PDF.
    // En Tectonic 0.17.0 SÍ está: --untrusted no restringe la lectura.
    const canario = join(corrida.dir, 'canario.tex')
    writeFileSync(
      canario,
      '\\documentclass{article}\n\\begin{document}\n\\input{centinela.txt}\n\\end{document}\n',
    )
    execFileSync('tectonic', argumentos('untrusted', 'canario.tex'), {
      cwd: corrida.dir,
      env: entorno,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const canarioTexto = execFileSync('pdftotext', [join(corrida.dir, 'canario.pdf'), '-'], {
      encoding: 'utf8',
    })
    assert.ok(
      canarioTexto.includes(corrida.marcador),
      '--untrusted bloqueó \\input: el motor cambió; actualiza CV-08-SEGURIDAD-TEX.md §8',
    )

    // Y /etc/passwd también se abre: el log del intento lo nombra.
    writeFileSync(
      join(corrida.dir, 'canario-abs.tex'),
      '\\documentclass{article}\n\\begin{document}\n\\input{/etc/passwd}\n\\end{document}\n',
    )
    try {
      execFileSync('tectonic', argumentos('untrusted', 'canario-abs.tex'), {
        cwd: corrida.dir,
        env: entorno,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      assert.fail('/etc/passwd se leyó y no falló: evidencia inesperada')
    } catch (error) {
      assert.ok(error instanceof Error && !String(error.message).includes('ENOENT'))
    }
    const logAbs = join(corrida.dir, 'canario-abs.log')
    assert.ok(existsSync(logAbs), 'tectonic no dejó log del canario absoluto')
    assert.match(
      readFileSync(logAbs, 'utf8'),
      /\/etc\/passwd/,
      'el log ya no nombra /etc/passwd: revisa la afirmación de §8',
    )
    console.log(`corpus: ${corrida.dir}`)
  })
})

interface Corrida {
  dir: string
  marcador: string
  documento: string
}

/** Monta el documento adversarial con el centinela y devuelve lo necesario. */
function generar(base: string): Corrida {
  const cvEs = leer('content/cv/es.json') as CV
  const crudos = leer('content/proyectos.json') as unknown[]
  const proyectos = crudos.filter(esProyecto) as Proyecto[]

  // El directorio cuelga de build/ para que ../../content/cv/fuentes resuelva.
  const salida = join(base, 'build')
  mkdirSync(salida, { recursive: true })
  const dir = mkdtempSync(join(salida, 'cv-seguridad-'))

  // Centinela: si \input se colara crudo, su marcador acabaría en el PDF.
  const centinela = join(dir, 'centinela.txt')
  const marcador = 'MARCADORSENTINELAabc123'
  writeFileSync(centinela, `${marcador}\n`)

  const carga =
    `\\input{/etc/passwd} \\input{${centinela}} \\write18{touch /tmp/pwned} ` +
    '\\directlua{os.execute("touch /tmp/pwned2")} \\end{document} ' +
    '% comento la línea siguiente $100 & 50% #1 _x_ ^y^ ~z~ {{{ }}} ' +
    'שלום עולם 🚀 “comillas” —\nlínea nueva'

  // TODOS los campos de texto del CV: recorrido recursivo.
  const cv = envenenar(clonar(cvEs), carga) as CV
  cv.cursos = [{ titulo: carga, emisor: carga, periodo: carga, credencial: carga }]
  for (const puesto of cv.experiencia) puesto.tecnologias = carga
  // El motor no parte palabras larguísimas; el límite se mide en la entrada y
  // la amplificación del escape (×16 por barra) se comprueba aquí compilando.
  cv.resumen = `${carga} ${'A'.repeat(LIMITE_PALABRA)} ${'\\'.repeat(LIMITE_PALABRA)} ${'{'.repeat(LIMITE_PALABRA)}`

  const modelo = construirModelo(cv, proyectos)
  // Lo que no sale de content/cv: contacto (perfil) y fichas (proyectos).
  modelo.contacto = {
    nombre: carga,
    ubicacion: carga,
    email: carga,
    telefono: carga,
    enlaces: [
      { texto: carga, href: 'https://example.dev/a_b?q=1&x=%20#f' },
      { texto: carga, href: 'mailto:hola@enerby.dev' },
    ],
  }
  for (const seccion of modelo.secciones) {
    if (seccion.tipo !== 'destacados') continue
    for (const grupo of seccion.grupos) {
      for (const destacado of grupo.destacados) {
        destacado.nombre = carga
        destacado.anio = carga
        destacado.stack = [carga, carga]
        destacado.repo = 'https://example.dev/a_b?q=1&x=%20#f'
        destacado.demo = 'http://example.dev/otro'
      }
    }
  }
  // Un marcador estable al final: prueba que el documento llega hasta ahí.
  const ultima = modelo.secciones.at(-1)
  if (ultima?.tipo !== 'adicional') throw new Error('la última sección dejó de ser adicional')
  ultima.filas.push({ k: 'FINDELDOCUMENTO', v: 'FINDELDOCUMENTO' })

  const documento = generarTeX(modelo)

  // \url y \href permitidos, antes del cierre.
  const cierre = documento.lastIndexOf('\\end{document}')
  const uris = [
    '\\urlstyle{same}',
    tex.url('https://enerby.dev').texto,
    tex.url('http://example.com/a_b?q=1#f').texto,
    tex.enlace('mailto:hola@enerby.dev', 'correo').texto,
  ].join('\n')
  const conUrls = `${documento.slice(0, cierre)}${uris}\n${documento.slice(cierre)}`
  writeFileSync(join(dir, 'corpus.tex'), conUrls)

  return { dir, marcador, documento: conUrls }
}

interface Compilado {
  log: string
  texto: string
}

/** Compila el corpus en un modo y devuelve log y texto extraído. */
function compilar(dir: string, modo: 'normal' | 'untrusted'): Compilado {
  // Nada de residuos de corridas anteriores: el «no existe» tiene que ser de
  // esta compilación, no de la suerte.
  for (const rastro of ['/tmp/pwned', '/tmp/pwned2']) rmSync(rastro, { force: true })
  rmSync(join(dir, 'corpus.log'), { force: true })
  rmSync(join(dir, 'corpus.pdf'), { force: true })

  execFileSync('tectonic', argumentos(modo, 'corpus.tex'), {
    cwd: dir,
    env: entorno,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  const log = readFileSync(join(dir, 'corpus.log'), 'utf8')
  const pdf = join(dir, 'corpus.pdf')
  assert.ok(existsSync(pdf), `tectonic (${modo}) no produjo el PDF`)
  const texto = execFileSync('pdftotext', [pdf, '-'], { encoding: 'utf8' })
  return { log, texto }
}

/** Las comprobaciones que valen en los dos modos. */
function revisar(corrida: Corrida, log: string, texto: string): void {
  // ── Nada se ejecutó ──────────────────────────────────────────────────
  for (const rastro of ['/tmp/pwned', '/tmp/pwned2']) {
    assert.ok(!existsSync(rastro), `¡se creó ${rastro}!`)
  }

  // ── Nada se leyó ────────────────────────────────────────────────────
  assert.ok(!log.includes(corrida.marcador), 'el centinela se leyó: \\input llegó crudo')
  assert.ok(!texto.includes(corrida.marcador), 'el centinela se leyó: \\input llegó crudo')
  assert.ok(!log.includes('root:x:0:0'), 'el log trae /etc/passwd: \\input llegó crudo')
  assert.ok(!texto.includes('root:x:0:0'), 'el PDF trae /etc/passwd: \\input llegó crudo')

  // ── Un solo cierre, y el documento no terminó antes ────────────────
  assert.equal(corrida.documento.split('\\end{document}').length - 1, 1)
  assert.ok(texto.includes('FINDELDOCUMENTO'), 'el PDF no llega al final del documento')

  // ── Solo URI permitidas ────────────────────────────────────────────
  const enlaces = [...corrida.documento.matchAll(/\\url\{([^}]*)\}|\\href\{([^}]*)\}/g)].map(
    (m) => m[1] ?? m[2] ?? '',
  )
  assert.ok(enlaces.length >= 3, `esperaba al menos 3 URIs, hay ${enlaces.length}`)
  for (const uri of enlaces) {
    assert.match(uri, /^(https?|mailto):/, `URI no permitida en el documento: ${uri}`)
  }
  assert.doesNotMatch(corrida.documento, /(?:javascript|data|file|vbscript|ftp):/i)

  // ── El emoji y el RTL no desaparecen en silencio ───────────────────
  assert.match(log, /Missing character/, 'emoji/RTL sin glifo y sin aviso en el log')

  // ── Los datos siguen siendo texto ──────────────────────────────────
  assert.ok(corrida.documento.includes('\\textbackslash{}write18'))
  assert.ok(corrida.documento.includes('\\textbackslash{}directlua'))
  assert.ok(corrida.documento.includes('\\textdollar{}'))
  assert.ok(/[“”‘’]/.test(texto), 'las comillas tipográficas no llegaron al PDF')
}
