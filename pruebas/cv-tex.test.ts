/**
 * El generador TeX del CV: determinismo, golden, cobertura, errores nombrados.
 *
 * ═══ POR QUÉ ESTAS PRUEBAS ADEMÁS MUTAN ═══
 *
 * Un golden que siempre coincide no demuestra que el generador mire nada. Aquí
 * se cambia UNA cosa de una copia en memoria (quitar una sección, mover dos
 * destacados, añadir un campo) y se exige que el resultado deje de ser el
 * golden o que la cobertura se ponga roja. La copia se muta, nunca el archivo.
 *
 * ═══ LO QUE NO SE PRUEBA AQUÍ ═══
 *
 * La compilación con Tectonic: necesita caché y fuentes, y es un gate aparte
 * (`just cv-hola` / la receta documentada en CV-06-MODELO-TEX.md). Estas son las
 * pruebas puras y baratas que entran en `just ci`.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { COBERTURA_CV, construirModelo, ErrorCVTex, revisarCobertura } from '../app/cv/modelo.ts'
import { revisarEstructura } from '../app/cv/plantilla.ts'
import { escaparTeX, generarTeX } from '../app/cv/tex.ts'
import type { CV } from '../app/data/cv-esquema.ts'
import type { Proyecto } from '../app/data/proyectos.ts'

const raiz = new URL('../', import.meta.url)
const raizRuta = fileURLToPath(raiz)
const leer = (ruta: string): unknown => JSON.parse(readFileSync(new URL(ruta, raiz), 'utf8'))
const clonar = <T>(valor: T): T => JSON.parse(JSON.stringify(valor)) as T

const cvEs = leer('content/cv/es.json') as CV
const cvEn = leer('content/cv/en.json') as CV
const proyectos = leer('content/proyectos.json') as Proyecto[]
const golden = readFileSync(new URL('pruebas/fixtures/cv/es.tex', raiz), 'utf8')

const texDe = (cv: CV): string => generarTeX(construirModelo(cv, proyectos))

/** Ejecuta el CLI de verdad y devuelve su estado y su stderr. */
function cli(...args: string[]): { estado: number; stderr: string } {
  try {
    execFileSync(
      process.execPath,
      ['--experimental-strip-types', 'verificacion/cv-tex.mjs', ...args],
      { cwd: raizRuta, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    )
    return { estado: 0, stderr: '' }
  } catch (error) {
    const fallo = error as { status?: number; stderr?: string }
    return { estado: fallo.status ?? -1, stderr: fallo.stderr ?? '' }
  }
}

describe('determinismo', () => {
  it('el mismo CV produce el mismo .tex en dos corridas', () => {
    assert.equal(texDe(cvEs), texDe(cvEs))
  })

  it('no depende del orden de claves que no importan (copia con otra identidad)', () => {
    const copia = clonar(cvEs)
    assert.equal(texDe(copia), texDe(cvEs))
  })
})

describe('golden', () => {
  it('el .tex generado es EXACTAMENTE pruebas/fixtures/cv/es.tex', () => {
    assert.equal(texDe(cvEs), golden)
  })

  it('quitar una sección cambia el documento (el golden se pondría rojo)', () => {
    const mutado = clonar(cvEs)
    mutado.habilidades = []
    assert.notEqual(texDe(mutado), golden)
  })

  it('cambiar el orden de los destacados cambia el documento', () => {
    const mutado = clonar(cvEs)
    mutado.destacados = [mutado.destacados[1], mutado.destacados[0], ...mutado.destacados.slice(2)]
    assert.notEqual(texDe(mutado), golden)
  })
})

describe('cobertura del esquema', () => {
  it('cada hoja de ES y EN está clasificada', () => {
    for (const [idioma, cv] of [
      ['es', cvEs],
      ['en', cvEn],
    ] as const) {
      const resultado = revisarCobertura(cv)
      assert.deepEqual(resultado.errores, [], `hojas sin clasificar en ${idioma}`)
      assert.ok(resultado.resumen.visible > 0)
      assert.ok(resultado.resumen.estructura > 0)
      assert.ok(resultado.resumen.i18n > 0)
    }
  })

  it('la tabla no repite patrones y cada clase se justifica', () => {
    const patrones = new Set<string>()
    for (const entrada of COBERTURA_CV) {
      assert.ok(!patrones.has(entrada.patron), `patrón repetido: ${entrada.patron}`)
      patrones.add(entrada.patron)
      assert.ok(entrada.justificacion.trim().length >= 10, `${entrada.patron}: sin justificación`)
      assert.ok(['visible', 'estructura', 'i18n', 'excluida'].includes(entrada.clase))
    }
  })

  it('un campo nuevo de primer nivel rompe la cobertura', () => {
    const mutado = { ...clonar(cvEs), campoNuevo: 'x' }
    const resultado = revisarCobertura(mutado)
    assert.deepEqual(
      resultado.errores.map((e) => [e.codigo, e.ruta]),
      [['CV_TEX_SIN_CLASIFICAR', 'campoNuevo']],
    )
  })

  it('un campo nuevo anidado también rompe la cobertura', () => {
    const mutado = clonar(cvEs) as unknown as { destacados: Record<string, unknown>[] }
    mutado.destacados[0].nuevo = 'x'
    const resultado = revisarCobertura(mutado)
    assert.deepEqual(
      resultado.errores.map((e) => [e.codigo, e.ruta]),
      [['CV_TEX_SIN_CLASIFICAR', 'destacados[].nuevo']],
    )
  })
})

describe('errores nombrados', () => {
  it('un destacado con slug inexistente es un error, no una sección incompleta', () => {
    const mutado = clonar(cvEs)
    mutado.destacados[0].slug = 'no-existe'
    assert.throws(
      () => construirModelo(mutado, proyectos),
      (error: unknown) => {
        assert.ok(error instanceof ErrorCVTex)
        assert.equal(error.codigo, 'CV_TEX_PROYECTO_AUSENTE')
        assert.match(error.message, /no-existe/)
        return true
      },
    )
  })

  it('un idioma inválido sale con error nombrado y sin escribir el .tex', () => {
    const salida = 'build/cv-test/idioma-invalido.tex'
    const resultado = cli('--idioma', 'fr', '--salida', salida)
    assert.notEqual(resultado.estado, 0)
    assert.match(resultado.stderr, /CV_TEX_IDIOMA_INVALIDO/)
    assert.ok(!existsSync(new URL(salida, raiz)), `se escribió ${salida} con un idioma inválido`)
  })

  it('EN todavía no se genera: CV-09', () => {
    const resultado = cli('--idioma', 'en', '--salida', 'build/cv-test/en.tex')
    assert.notEqual(resultado.estado, 0)
    assert.match(resultado.stderr, /CV_TEX_IDIOMA_NO_SOPORTADO/)
  })
})

describe('secciones opcionales', () => {
  it('cursos vacío no pinta la sección; con un curso sí', () => {
    assert.ok(!construirModelo(cvEs, proyectos).secciones.some((s) => s.tipo === 'cursos'))
    const mutado = clonar(cvEs)
    mutado.cursos = [{ titulo: 'Curso', emisor: 'Emisor', periodo: '2026' }]
    assert.ok(construirModelo(mutado, proyectos).secciones.some((s) => s.tipo === 'cursos'))
  })

  it('agrupa por categoría en el orden de etiquetas y sin grupos vacíos', () => {
    const modelo = construirModelo(cvEs, proyectos)
    const seccion = modelo.secciones.find((s) => s.tipo === 'destacados')
    if (seccion?.tipo !== 'destacados') assert.fail('falta la sección de destacados')
    assert.deepEqual(
      seccion.grupos.map((g) => g.categoria),
      ['software', 'web'],
    )
    for (const grupo of seccion.grupos) assert.ok(grupo.destacados.length > 0)
    assert.deepEqual(
      seccion.grupos.flatMap((g) => g.destacados.map((d) => d.slug)).sort(),
      cvEs.destacados.map((d) => d.slug).sort(),
    )
  })
})

describe('escape', () => {
  it('escapa todos los caracteres TeX peligrosos', () => {
    assert.equal(
      escaparTeX('\\input{/etc/passwd}'),
      '\\textbackslash{}input\\textbraceleft{}/etc/passwd\\textbraceright{}',
    )
    for (const caracter of ['\\', '{', '}', '$', '&', '#', '%', '_', '^', '~']) {
      assert.notEqual(escaparTeX(caracter), caracter, `«${caracter}» no se escapó`)
    }
  })

  it('un \\end{document} en los datos no cierra el documento', () => {
    const mutado = clonar(cvEs)
    mutado.resumen = 'antes \\end{document} después'
    const tex = texDe(mutado)
    assert.equal(tex.split('\\end{document}').length - 1, 1)
    assert.match(tex, /\\textbackslash\{\}end\\textbraceleft\{\}document\\textbraceright\{\}/)
  })
})

describe('plantilla visual (CV-07)', () => {
  it('A4, márgenes de 13–14 mm y una sola columna sin tablas ni imágenes en el cuerpo', () => {
    const tex = texDe(cvEs)
    assert.match(tex, /\\documentclass\[10pt,a4paper\]\{article\}/)
    const geometria = /\\usepackage\[([^\]]*)\]\{geometry\}/.exec(tex)?.[1] ?? ''
    for (const margen of ['a4paper', 'top=13mm', 'bottom=13mm', 'left=14mm', 'right=14mm']) {
      assert.ok(geometria.includes(margen), `geometry sin ${margen}: ${geometria}`)
    }
    const cuerpo = tex.slice(tex.indexOf('\\begin{document}'), tex.indexOf('\\end{document}'))
    for (const prohibido of ['\\begin{multicols}', '\\begin{tabular}', '\\includegraphics']) {
      assert.ok(!cuerpo.includes(prohibido), `el cuerpo no puede llevar ${prohibido}`)
    }
  })

  it('usa las cuatro fuentes vendorizadas por fontspec, con ruta relativa', () => {
    const tex = texDe(cvEs)
    for (const fuente of [
      'Jost-300-Light',
      'Jost-400-Book',
      'Jost-500-Medium',
      'JetBrainsMono-Regular',
    ]) {
      assert.ok(tex.includes(fuente), `falta ${fuente}`)
    }
    assert.match(tex, /Path=\.\.\/\.\.\/content\/cv\/fuentes\//)
  })

  it('metadatos del PDF: hidelinks, título, autor, asunto, idioma y palabras clave', () => {
    const tex = texDe(cvEs)
    assert.match(tex, /\\usepackage\[hidelinks,unicode,/)
    assert.match(tex, /pdftitle=\{CV · Rene de Jesus Mendoza Saucedo\}/)
    assert.match(tex, /pdfauthor=\{Rene de Jesus Mendoza Saucedo\}/)
    assert.match(
      tex,
      /pdfsubject=\{Desarrollador de Software Fullstack · especializado en backend con Rust\}/,
    )
    assert.match(tex, /pdflang=\{es-MX\}/)
    assert.match(tex, /pdfkeywords=\{CV, desarrollo de software/)
  })

  it('NO activa \\XeTeXgenerateactualtext: medido, rompe la extracción con Tectonic 0.17.0', () => {
    assert.match(texDe(cvEs), /^\\XeTeXgenerateactualtext=0$/m)
    assert.doesNotMatch(texDe(cvEs), /^\\XeTeXgenerateactualtext=1$/m)
  })

  it('el cuerpo de ES y del fixture EN pasa la guarda estructural', () => {
    assert.deepEqual(revisarEstructura(texDe(cvEs)), [])
    assert.deepEqual(revisarEstructura(texDe(cvEn)), [])
  })

  it('una multicolumna inyectada en una copia se rechaza', () => {
    const lineas = texDe(cvEs).split('\n')
    const i = lineas.lastIndexOf('\\end{document}')
    lineas.splice(i, 0, '\\begin{multicols}{2}', 'texto', '\\end{multicols}')
    const problemas = revisarEstructura(lineas.join('\n'))
    assert.deepEqual(
      problemas.map((p) => p.codigo),
      ['CV_TEX_MULTICOLUMNA'],
    )
  })

  it('texto blanco inyectado en una copia se rechaza', () => {
    const lineas = texDe(cvEs).split('\n')
    const i = lineas.lastIndexOf('\\end{document}')
    lineas.splice(i, 0, '\\textcolor{white}{TEXTO INVISIBLE}')
    const problemas = revisarEstructura(lineas.join('\n'))
    assert.deepEqual(
      problemas.map((p) => p.codigo),
      ['CV_TEX_TEXTO_BLANCO'],
    )
  })
})

describe('fixture EN (la plantilla, no CV-09)', () => {
  it('usa babel english y pdflang en-US', () => {
    const tex = texDe(cvEn)
    assert.match(tex, /\\usepackage\[english\]\{babel\}/)
    assert.match(tex, /pdflang=\{en-US\}/)
    assert.doesNotMatch(tex, /spanish/)
  })

  it('pinta las mismas secciones y en el mismo orden que el modelo EN', () => {
    const modelo = construirModelo(cvEn, proyectos)
    const titulos = [...texDe(cvEn).matchAll(/^\\section\{(.*)\}$/gm)].map((m) => m[1])
    assert.deepEqual(
      titulos,
      modelo.secciones.map((s) => escaparTeX(s.titulo)),
    )
  })

  it('es determinista', () => {
    assert.equal(texDe(cvEn), texDe(cvEn))
  })
})
