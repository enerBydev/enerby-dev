/**
 * El corpus adversarial del CV (CV-08), COMPILADO con Tectonic de verdad.
 *
 * ═══ POR QUÉ UN GATE APARTE ═══
 *
 * Compilar necesita el bundle de Tectonic en caché (.cache/tectonic, ignorado
 * por git) y tarda segundos. `just ci` no compila nada (igual que cv-tex-pdf no
 * está en ci): este archivo se SALTA sin caché y se ejecuta con
 *
 *   just cv-tex-seguridad
 *
 * que fuerza la corrida (CV_TEX_SEGURIDAD=1) y falla si falta el toolchain.
 *
 * ═══ QUÉ DEMUESTRA ═══
 *
 * Se inyectan cargas maliciosas en TODOS los campos de texto del CV y se
 * compila el documento en un directorio temporal. Después se comprueba, sobre
 * el .tex, el log y el PDF:
 *
 * - \input{/etc/passwd} no lee nada: ni «root:x:0:0» en el log ni en el PDF, y
 *   un centinela con marcador único tampoco aparece.
 * - \write18 y \directlua no ejecutan: /tmp/pwned y /tmp/pwned2 no existen.
 * - Hay EXACTAMENTE un \end{document} y la última sección sigue en el PDF.
 * - Solo aparecen URIs http/https/mailto.
 * - El emoji y el RTL NO desaparecen en silencio: el log trae «Missing
 *   character», que es lo que el gate del PDF convierte en rojo.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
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
const motivoSalto = !hayTectonic
  ? 'tectonic no está en PATH (entra con nix develop)'
  : !hayCache && !forzar
    ? 'sin .cache/tectonic: ejecuta «just cv-tex-seguridad» (prefetch una vez)'
    : false

describe('corpus adversarial compilado (CV-08)', { skip: motivoSalto }, () => {
  it('compila el CV con cargas maliciosas y no ejecuta ni filtra nada', () => {
    const cvEs = leer('content/cv/es.json') as CV
    const crudos = leer('content/proyectos.json') as unknown[]
    const proyectos = crudos.filter(esProyecto) as Proyecto[]

    // El directorio cuelga de build/ para que ../../content/cv/fuentes resuelva.
    const salida = join(raizRuta, 'build')
    mkdirSync(salida, { recursive: true })
    const dir = mkdtempSync(join(salida, 'cv-seguridad-'))

    // Centinela: si \input se colara crudo, su marcador acabaría en el PDF.
    const centinela = join(dir, 'centinela.txt')
    const marcador = 'MARCADOR_INPUT_LEIDO_7f3a'
    writeFileSync(centinela, `${marcador}\n`)

    const maliciosos = [
      '\\input{/etc/passwd}',
      `\\input{${centinela}}`,
      '\\write18{touch /tmp/pwned}',
      '\\directlua{os.execute("touch /tmp/pwned2")}',
      '\\end{document}',
      '% comento la línea siguiente',
      'precio $100 & 50% #1 _x_ ^y^ ~z~',
      '{{{ llaves }}} desbalanceadas',
      'RTL: שלום עולם',
      'emoji: 🚀',
      'comillas “tipográficas” y guion —',
      'A'.repeat(LIMITE_PALABRA),
      'línea uno\nlínea dos\n\nlínea cuatro',
    ]

    const cv = clonar(cvEs)
    cv.resumen = maliciosos.join(' ')
    cv.destacados[0].lineas = maliciosos
    cv.experiencia[0].puntos = maliciosos
    cv.habilidades[0].lineas = maliciosos
    cv.blandas = maliciosos
    cv.formacion[0].nota = maliciosos.join(' ')
    cv.idiomas = maliciosos
    cv.adicional = maliciosos.map((valor, i) => ({ k: `clave${i}`, v: valor }))

    const modelo = construirModelo(cv, proyectos)
    const documento = generarTeX(modelo)

    // URIs permitidas, \url y \href de verdad, antes del cierre.
    const cierre = documento.lastIndexOf('\\end{document}')
    // \url usa \ttfamily por defecto; el CV no carga una mono de LaTeX (usa
    // JetBrainsMono por fontspec), así que el corpus fija el estilo al actual.
    const uris = [
      '\\urlstyle{same}',
      tex.url('https://enerby.dev').texto,
      tex.url('http://example.com/a_b?q=1#f').texto,
      tex.enlace('mailto:hola@enerby.dev', 'correo').texto,
    ].join('\n')
    const conUrls = `${documento.slice(0, cierre)}${uris}\n${documento.slice(cierre)}`

    const nombre = 'corpus'
    const rutaTex = join(dir, `${nombre}.tex`)
    writeFileSync(rutaTex, conUrls)

    // Nada de residuos de corridas anteriores: el «no existe» tiene que ser de
    // esta compilación, no de la suerte.
    for (const rastro of ['/tmp/pwned', '/tmp/pwned2']) {
      execFileSync('rm', ['-f', rastro])
    }

    const args = [...(hayCache ? ['--only-cached'] : []), '--keep-logs', `${nombre}.tex`]
    execFileSync('tectonic', args, {
      cwd: dir,
      env: { ...process.env, XDG_CACHE_HOME: CACHE },
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    const log = readFileSync(join(dir, `${nombre}.log`), 'utf8')
    const pdf = join(dir, `${nombre}.pdf`)
    assert.ok(existsSync(pdf), 'tectonic no produjo el PDF')
    const texto = execFileSync('pdftotext', [pdf, '-'], { encoding: 'utf8' })

    // ── Nada se ejecutó ──────────────────────────────────────────────────
    for (const rastro of ['/tmp/pwned', '/tmp/pwned2']) {
      assert.ok(!existsSync(rastro), `¡se creó ${rastro}!`)
    }

    // ── Nada se leyó ────────────────────────────────────────────────────
    assert.ok(!log.includes(marcador), 'el centinela se leyó: \\input llegó crudo al documento')
    assert.ok(!texto.includes(marcador), 'el centinela se leyó: \\input llegó crudo al documento')
    assert.ok(!log.includes('root:x:0:0'), 'el log trae /etc/passwd: \\input llegó crudo')
    assert.ok(!texto.includes('root:x:0:0'), 'el PDF trae /etc/passwd: \\input llegó crudo')

    // ── Un solo cierre, y el documento no terminó antes ────────────────
    assert.equal(conUrls.split('\\end{document}').length - 1, 1)
    const ultima = modelo.secciones.at(-1)
    assert.ok(ultima)
    const normalizar = (s: string): string => s.replace(/\s+/g, ' ').trim().toUpperCase()
    assert.ok(
      normalizar(texto).includes(normalizar(ultima.titulo)),
      `el PDF no llega a la última sección «${ultima.titulo}»`,
    )

    // ── Solo URI permitidas ────────────────────────────────────────────
    const enlaces = [...conUrls.matchAll(/\\url\{([^}]*)\}|\\href\{([^}]*)\}/g)].map(
      (m) => m[1] ?? m[2] ?? '',
    )
    assert.ok(enlaces.length >= 3, `esperaba al menos 3 URIs, hay ${enlaces.length}`)
    for (const uri of enlaces) {
      assert.match(uri, /^(https?|mailto):/, `URI no permitida en el documento: ${uri}`)
    }
    assert.doesNotMatch(conUrls, /(?:javascript|data|file|vbscript|ftp):/i)

    // ── El emoji y el RTL no desaparecen en silencio ───────────────────
    // Sin glifo en Jost, el log lo dice: el gate del PDF lo convierte en rojo.
    assert.match(log, /Missing character/, 'emoji/RTL sin glifo y sin aviso en el log')

    // ── Los datos siguen siendo texto ──────────────────────────────────
    assert.ok(conUrls.includes('\\textbackslash{}write18'))
    assert.ok(conUrls.includes('\\textbackslash{}directlua'))
    assert.ok(conUrls.includes('\\textdollar{}'))
    // Las comillas tipográficas se conservan (UTF-8 de entrada a PDF).
    assert.ok(/[“”‘’]/.test(texto), 'las comillas tipográficas no llegaron al PDF')

    console.log(`corpus: ${dir}`)
  })
})
