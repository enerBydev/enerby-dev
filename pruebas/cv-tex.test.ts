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
import {
  COBERTURA_CV,
  construirModelo,
  ErrorCVTex,
  revisarCobertura,
  revisarParidad,
  UBICACION_CV,
} from '../app/cv/modelo.ts'
import { revisarEstructura } from '../app/cv/plantilla.ts'
import { generarTeX } from '../app/cv/tex.ts'
import { ErrorTeX, LIMITE_DATO, LIMITE_PALABRA, LIMITE_URI, tex } from '../app/cv/tex-escape.ts'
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
const goldenEn = readFileSync(new URL('pruebas/fixtures/cv/en.tex', raiz), 'utf8')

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

  it('el .tex EN generado es EXACTAMENTE pruebas/fixtures/cv/en.tex', () => {
    assert.equal(texDe(cvEn), goldenEn)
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

  it('EN se genera con el mismo CLI y coincide con su golden', () => {
    const resultado = cli('--idioma', 'en', '--salida', 'build/cv-test/en.tex', '--check')
    assert.equal(resultado.estado, 0, resultado.stderr)
    assert.equal(readFileSync(new URL('build/cv-test/en.tex', raiz), 'utf8'), goldenEn)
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
      tex.dato('\\input{/etc/passwd}').texto,
      '\\textbackslash{}input\\textbraceleft{}/etc/passwd\\textbraceright{}',
    )
    for (const caracter of ['\\', '{', '}', '$', '&', '#', '%', '_', '^', '~']) {
      assert.notEqual(tex.dato(caracter).texto, caracter, `«${caracter}» no se escapó`)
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

describe('documento EN (CV-09)', () => {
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
      modelo.secciones.map((s) => tex.dato(s.titulo).texto),
    )
  })

  it('es determinista', () => {
    assert.equal(texDe(cvEn), texDe(cvEn))
  })
})

describe('paridad ES/EN (CV-09)', () => {
  it('los dos documentos pasan la paridad', () => {
    assert.deepEqual(revisarParidad(cvEs, cvEn, proyectos), [])
  })

  it('mutación: quitar un destacado EN la pone roja', () => {
    const mutado = clonar(cvEn)
    mutado.destacados.pop()
    const problemas = revisarParidad(cvEs, mutado, proyectos)
    assert.ok(
      problemas.some((p) => p.aspecto === 'destacados'),
      problemas.map((p) => p.aspecto).join(', '),
    )
  })

  it('mutación: quitar una viñeta EN la pone roja', () => {
    const mutado = clonar(cvEn)
    mutado.destacados[0].lineas.pop()
    const problemas = revisarParidad(cvEs, mutado, proyectos)
    assert.ok(problemas.some((p) => p.aspecto === 'destacados.lineas'))
  })

  it('mutación: poner un rótulo ES en EN la pone roja', () => {
    const mutado = clonar(cvEn)
    mutado.etiquetas.perfil = cvEs.etiquetas.perfil
    const problemas = revisarParidad(cvEs, mutado, proyectos)
    assert.ok(problemas.some((p) => p.aspecto === 'etiquetas.idioma'))
  })

  it('mutación: igualar la prosa EN a la ES la pone roja', () => {
    const mutado = clonar(cvEn)
    mutado.resumen = cvEs.resumen
    const problemas = revisarParidad(cvEs, mutado, proyectos)
    assert.ok(problemas.some((p) => p.aspecto === 'prosa'))
  })

  it('mutación: quitar una línea de habilidades EN la pone roja', () => {
    const mutado = clonar(cvEn)
    mutado.habilidades[0].lineas.pop()
    const problemas = revisarParidad(cvEs, mutado, proyectos)
    assert.ok(problemas.some((p) => p.aspecto === 'habilidades[0].lineas'))
  })

  it('mutación: una etiqueta menos en EN la pone roja', () => {
    const mutado = clonar(cvEn) as unknown as { etiquetas: Record<string, unknown> }
    delete mutado.etiquetas.cursos
    const problemas = revisarParidad(cvEs, mutado as unknown as CV, proyectos)
    assert.ok(problemas.some((p) => p.aspecto === 'etiquetas.claves'))
  })
})

describe('ubicación y periodos (CV-09)', () => {
  it('la cabecera usa la ubicación localizada de contacto, no perfil.ubicacion', () => {
    assert.equal(construirModelo(cvEs, proyectos).contacto.ubicacion, UBICACION_CV.es)
    assert.equal(construirModelo(cvEn, proyectos).contacto.ubicacion, UBICACION_CV.en)
    assert.notEqual(UBICACION_CV.es, UBICACION_CV.en)
    assert.ok(goldenEn.includes('Nuevo Laredo, Tamaulipas, Mexico |'))
    assert.ok(!goldenEn.includes('Nuevo Laredo, Tamaulipas, México |'))
  })

  it('UBICACION_CV no diverge de contactoCV.ubicacion en app/data/cv.ts', () => {
    // cv.ts no se puede importar desde Node (JSON sin atributo de importación),
    // así que se lee el fuente: es la única forma de que la copia no se pudra.
    const fuente = readFileSync(new URL('app/data/cv.ts', raiz), 'utf8')
    const bloque = /ubicacion:\s*\{([\s\S]*?)\}\s*satisfies Record<CodigoIdioma, string>/.exec(
      fuente,
    )?.[1]
    assert.ok(bloque, 'cv.ts no declara la ubicación por idioma')
    for (const [idioma, valor] of Object.entries(UBICACION_CV)) {
      assert.ok(
        bloque.includes(`${idioma}: '${valor}'`),
        `UBICACION_CV.${idioma} («${valor}») no está en cv.ts`,
      )
    }
  })

  it('los periodos son los del idioma: el EN no copia los del ES', () => {
    for (const puesto of cvEn.experiencia) assert.ok(goldenEn.includes(puesto.periodo))
    for (const puesto of cvEs.experiencia) assert.ok(!goldenEn.includes(puesto.periodo))
  })
})

describe('marcado seguro (CV-08)', () => {
  it('la etiqueta tex conserva las partes literales crudas (raw, no cooked)', () => {
    // Si la etiqueta usara el valor cocinado, \n sería un salto y \s no existiría.
    assert.equal(tex`\section{x}`.texto, '\\section{x}')
    assert.equal(tex`\nuevo`.texto, '\\nuevo')
  })

  it('una interpolación de texto se escapa y una ya marcada no se re-escapa', () => {
    const marcado = tex.dato('\\input')
    assert.equal(tex`a${marcado}b`.texto, 'a\\textbackslash{}inputb')
    assert.equal(tex`${'%'}`.texto, '\\char"0025{}')
    assert.equal(tex`${marcado}`.texto, marcado.texto)
  })

  it('no se puede falsificar un MarcadoTeX con un objeto cualquiera', () => {
    const falso = { texto: '\\input{/etc/passwd}' }
    assert.equal(tex.esMarcado(falso), false)
    assert.throws(
      () => tex.unir([falso as unknown as ReturnType<typeof tex.vacio>]),
      (error: unknown) => error instanceof ErrorTeX && error.codigo === 'CV_TEX_VALOR_NO_MARCADO',
    )
  })

  it('normaliza a NFC antes de escapar', () => {
    assert.equal(tex.dato('e\u0301').texto, 'é')
    assert.equal(tex.dato('A\u030a').texto, 'Å')
  })

  it('un salto de línea es un espacio, nunca un párrafo', () => {
    assert.equal(tex.dato('uno\ndos').texto, 'uno dos')
    assert.equal(tex.dato('uno\r\ndos').texto, 'uno dos')
    assert.equal(tex.dato('uno\u2028dos').texto, 'uno dos')
    assert.equal(tex.dato('a\n\nb').texto, 'a  b')
  })

  const rechaza = (valor: string, codigo: string): void => {
    assert.throws(
      () => tex.dato(valor),
      (error: unknown) => error instanceof ErrorTeX && error.codigo === codigo,
      `«${JSON.stringify(valor)}» debería ser ${codigo}`,
    )
  }

  it('rechaza NUL, controles C0/C1 (salvo \\n y \\t), bidi, U+FFFD y subrogados sueltos', () => {
    rechaza('\u0000', 'CV_TEX_CARACTER_NULO')
    for (const control of ['\u0001', '\u0007', '\u000b', '\u000c', '\u007f', '\u0085', '\u009f']) {
      rechaza(control, 'CV_TEX_CONTROL_PROHIBIDO')
    }
    for (const bidi of ['\u200e', '\u200f', '\u202a', '\u202e', '\u2066', '\u2069', '\u061c']) {
      rechaza(bidi, 'CV_TEX_CONTROL_BIDI')
    }
    rechaza('\ufffd', 'CV_TEX_CARACTER_REEMPLAZO')
    rechaza('\ud800', 'CV_TEX_SUBROGADO_SUELTO')
    // \t y \n sí pasan.
    assert.equal(tex.dato('a\tb').texto, 'a\tb')
  })

  it('respeta el límite de longitud', () => {
    // Con espacios: el límite global, no el de palabra.
    assert.equal(tex.dato('a '.repeat(LIMITE_DATO / 2)).texto.length, LIMITE_DATO)
    rechaza('a '.repeat(LIMITE_DATO / 2) + 'a', 'CV_TEX_LONGITUD')
  })

  it('mide la amplificación del escape en el límite de palabra', () => {
    // La entrada se limita, no la salida: cada especial se multiplica.
    assert.equal(tex.dato('\\'.repeat(LIMITE_PALABRA)).texto.length, LIMITE_PALABRA * 16)
    assert.equal(tex.dato('{'.repeat(LIMITE_PALABRA)).texto.length, LIMITE_PALABRA * 16)
    rechaza('\\'.repeat(LIMITE_PALABRA + 1), 'CV_TEX_PALABRA_LARGA')
  })

  it('rechaza una racha sin espacios que XeTeX no sabe partir', () => {
    // Con espacios el texto largo es normal; sin ellos, XeTeX desborda la pila.
    assert.ok(tex.dato('a '.repeat(LIMITE_DATO / 2)).texto.length > LIMITE_PALABRA)
    rechaza('A'.repeat(LIMITE_PALABRA + 1), 'CV_TEX_PALABRA_LARGA')
  })
})

describe('URLs (CV-08)', () => {
  it('acepta http, https y mailto', () => {
    for (const buena of ['https://enerby.dev', 'http://x.dev/a', 'mailto:hola@enerby.dev']) {
      assert.equal(tex.url(buena).texto, `\\url{${buena}}`)
    }
  })

  it('rechaza javascript:, data:, file:, vbscript:, ftp: y las que no tienen esquema', () => {
    for (const mala of [
      'javascript:alert(1)',
      'data:text/html,<script>',
      'file:///etc/passwd',
      'vbscript:msgbox(1)',
      'ftp://x.dev',
      'x.dev/sin-esquema',
    ]) {
      assert.throws(
        () => tex.url(mala),
        (error: unknown) => error instanceof ErrorTeX && error.codigo === 'CV_TEX_URI_ESQUEMA',
        `«${mala}» debería rechazarse`,
      )
    }
  })

  it('rechaza lo que rompería el argumento: saltos, espacios, llaves y barra', () => {
    for (const rota of [
      'https://x.dev/a b',
      'https://x.dev/a\nb',
      'https://x.dev/a{b}',
      'https://x.dev/a\\b',
      'https://x.dev/a\u0001b',
    ]) {
      assert.throws(
        () => tex.url(rota),
        (error: unknown) => error instanceof ErrorTeX && error.codigo === 'CV_TEX_URI_CARACTER',
      )
    }
  })

  it('\\href es más estricto que \\url: sin % ni # en el primer argumento', () => {
    assert.equal(tex.url('https://x.dev/a%20b#f').texto, '\\url{https://x.dev/a%20b#f}')
    for (const rota of ['https://x.dev/a%20b', 'https://x.dev/a#f']) {
      assert.throws(
        () => tex.enlace(rota, 'texto'),
        (error: unknown) => error instanceof ErrorTeX && error.codigo === 'CV_TEX_URI_CARACTER',
      )
    }
  })

  it('el texto del enlace se escapa y la URI se valida', () => {
    assert.equal(
      tex.enlace('https://x.dev', '\\input').texto,
      '\\href{https://x.dev}{\\textbackslash{}input}',
    )
    assert.throws(
      () => tex.enlace('javascript:alert(1)', 'malo'),
      (error: unknown) => error instanceof ErrorTeX && error.codigo === 'CV_TEX_URI_ESQUEMA',
    )
  })

  it('rechaza un subrogado suelto igual que el texto (no hay dos políticas)', () => {
    for (const uri of ['https://x.dev/a\ud800b', 'mailto:a\udc00@b.dev']) {
      assert.throws(
        () => tex.url(uri),
        (error: unknown) => error instanceof ErrorTeX && error.codigo === 'CV_TEX_SUBROGADO_SUELTO',
      )
      assert.throws(
        () => tex.enlace(uri, 'texto'),
        (error: unknown) => error instanceof ErrorTeX && error.codigo === 'CV_TEX_SUBROGADO_SUELTO',
      )
    }
  })

  it('respeta el límite de longitud de la URI', () => {
    const larga = `https://x.dev/${'a'.repeat(LIMITE_URI)}`
    assert.throws(
      () => tex.url(larga),
      (error: unknown) => error instanceof ErrorTeX && error.codigo === 'CV_TEX_URI_LONGITUD',
    )
  })
})

describe('estructural: las fuentes TeX no interpolan crudo (CV-08)', () => {
  const fuente = (ruta: string): string => readFileSync(new URL(ruta, raiz), 'utf8')

  /**
   * Recorre el fuente y devuelve las posiciones de las plantillas que se ABREN
   * (las que no están dentro de otra plantilla), ignorando comentarios y
   * cadenas. Una apertura tiene que ir precedida del identificador `tex`.
   */
  const plantillasAbiertas = (codigo: string): number[] => {
    const aperturas: number[] = []
    let i = 0
    let estado: 'codigo' | 'linea' | 'bloque' | 'simple' | 'doble' | 'plantilla' = 'codigo'
    while (i < codigo.length) {
      const c = codigo[i]
      const d = codigo[i + 1]
      if (estado === 'codigo') {
        if (c === '/' && d === '/') {
          estado = 'linea'
          i += 2
          continue
        }
        if (c === '/' && d === '*') {
          estado = 'bloque'
          i += 2
          continue
        }
        if (c === "'") estado = 'simple'
        else if (c === '"') estado = 'doble'
        else if (c === '`') {
          aperturas.push(i)
          estado = 'plantilla'
        }
        i++
        continue
      }
      if (estado === 'linea') {
        if (c === '\n') estado = 'codigo'
        i++
        continue
      }
      if (estado === 'bloque') {
        if (c === '*' && d === '/') {
          estado = 'codigo'
          i += 2
          continue
        }
        i++
        continue
      }
      if (estado === 'simple' || estado === 'doble') {
        if (c === '\\') {
          i += 2
          continue
        }
        if ((estado === 'simple' && c === "'") || (estado === 'doble' && c === '"'))
          estado = 'codigo'
        i++
        continue
      }
      // plantilla: hasta la comilla invertida de cierre
      if (c === '\\') {
        i += 2
        continue
      }
      if (c === '`') estado = 'codigo'
      i++
    }
    return aperturas
  }

  /** Quita comentarios de línea y de bloque conservando el resto del texto. */
  const sinComentarios = (codigo: string): string => {
    let salida = ''
    let i = 0
    let estado: 'codigo' | 'linea' | 'bloque' | 'simple' | 'doble' | 'plantilla' = 'codigo'
    while (i < codigo.length) {
      const c = codigo[i]
      const d = codigo[i + 1]
      if (estado === 'codigo') {
        if (c === '/' && d === '/') {
          estado = 'linea'
          i += 2
          continue
        }
        if (c === '/' && d === '*') {
          estado = 'bloque'
          i += 2
          continue
        }
        if (c === "'") estado = 'simple'
        else if (c === '"') estado = 'doble'
        else if (c === '`') estado = 'plantilla'
        salida += c
        i++
        continue
      }
      if (estado === 'linea') {
        if (c === '\n') {
          estado = 'codigo'
          salida += c
        }
        i++
        continue
      }
      if (estado === 'bloque') {
        if (c === '*' && d === '/') {
          estado = 'codigo'
          i += 2
          continue
        }
        i++
        continue
      }
      salida += c
      if (c === '\\') {
        salida += codigo[i + 1] ?? ''
        i += 2
        continue
      }
      if (
        (estado === 'simple' && c === "'") ||
        (estado === 'doble' && c === '"') ||
        (estado === 'plantilla' && c === '`')
      ) {
        estado = 'codigo'
      }
      i++
    }
    return salida
  }

  /** Los problemas de una fuente: plantilla sin `tex` y `tex.crudo` no literal. */
  const problemasDeFuente = (codigo: string): string[] => {
    const problemas: string[] = []
    const limpio = sinComentarios(codigo)
    // Las posiciones se miden sobre el texto sin comentarios: el escáner
    // recorre ESA cadena para que los índices coincidan.
    for (const posicion of plantillasAbiertas(limpio)) {
      const antes = limpio.slice(0, posicion)
      if (!/(?:^|[^\w$])tex\s*$/.test(antes)) {
        problemas.push(`plantilla sin la etiqueta tex en la posición ${posicion}`)
      }
    }
    for (const llamada of limpio.matchAll(/tex\.crudo\(/g)) {
      const resto = limpio.slice((llamada.index ?? 0) + llamada[0].length)
      if (!/^\s*'(?:[^'\\]|\\.)*'\s*\)/.test(resto)) {
        problemas.push(
          `tex.crudo() con un argumento que no es un literal en la posición ${llamada.index}`,
        )
      }
    }
    return problemas
  }

  it('tex.ts y plantilla.ts: todas las plantillas van con tex y todo crudo es literal', () => {
    for (const ruta of ['app/cv/tex.ts', 'app/cv/plantilla.ts']) {
      const codigo = fuente(ruta)
      assert.deepEqual(problemasDeFuente(codigo), [], ruta)
      // No vacío: si el escáner dejara de ver plantillas, el verde no significaría nada.
      assert.ok(
        plantillasAbiertas(codigo).length >= 10,
        `${ruta}: el escáner ve muy pocas plantillas`,
      )
    }
  })

  it('el gate del PDF compila con --untrusted (se fija la invocación)', () => {
    // En Tectonic 0.17.0 --untrusted no cambia nada observable sobre estos
    // documentos (no bloquea \input ni \openout; el shell escape ya está
    // desactivado por defecto). Se fija la INVOCACIÓN para que quitarlo rompa
    // esta prueba en vez de pasar desapercibido. Ver CV-08-SEGURIDAD-TEX.md §8.
    // La invocación real, no un comentario que la mencione.
    assert.match(
      fuente('pruebas/cv-tex-pdf.mjs'),
      /correr\(\s*'tectonic',[\s\S]{0,300}?--untrusted/,
    )
  })

  it('mutación: una plantilla sin etiqueta tex se detecta', () => {
    const codigo = fuente('app/cv/tex.ts')
    // biome-ignore lint/suspicious/noTemplateCurlyInString: se compara el fuente como texto
    const original = 'tex`\\section{${texto}}`'
    assert.ok(codigo.includes(original), 'no se encontró la plantilla a mutar')
    // biome-ignore lint/suspicious/noTemplateCurlyInString: se compara el fuente como texto
    const mutado = codigo.replace(original, '`\\section{${texto}}`')
    assert.notEqual(mutado, codigo)
    assert.ok(problemasDeFuente(mutado).some((p) => p.includes('sin la etiqueta tex')))
  })

  it('mutación: tex.crudo() sobre un dato se detecta', () => {
    const codigo = fuente('app/cv/tex.ts')
    // biome-ignore lint/suspicious/noTemplateCurlyInString: se compara el fuente como texto
    const original = 'tituloSeccion(tex`${seccion.titulo}`)'
    assert.ok(codigo.includes(original), 'no se encontró la interpolación a mutar')
    const mutado = codigo.replace(original, 'tituloSeccion(tex.crudo(seccion.titulo))')
    assert.notEqual(mutado, codigo)
    assert.ok(problemasDeFuente(mutado).some((p) => p.includes('no es un literal')))
  })
})

describe('integración: datos adversariales en el documento (CV-08)', () => {
  const MALICIOSOS = [
    '\\input{/etc/passwd}',
    '\\write18{touch /tmp/pwned}',
    '\\directlua{os.execute("touch /tmp/pwned2")}',
    '\\end{document}',
    '% comento la línea siguiente',
    'precio $100 & 50% #1 _x_ ^y^ ~z~',
    '{{{ llaves }}} desbalanceadas',
    'RTL: שלום עולם',
    'emoji: 🚀',
    'comillas “tipográficas” y guion —',
    'e\u0301 combinada',
    'A'.repeat(LIMITE_PALABRA),
    'línea uno\nlínea dos\n\nlínea cuatro',
  ]

  const cvAdversario = (): CV => {
    const mutado = clonar(cvEs)
    mutado.resumen = MALICIOSOS.join(' ')
    mutado.destacados[0].lineas = MALICIOSOS
    mutado.experiencia[0].puntos = MALICIOSOS
    mutado.habilidades[0].lineas = MALICIOSOS
    mutado.blandas = MALICIOSOS
    mutado.formacion[0].nota = MALICIOSOS.join(' ')
    mutado.idiomas = MALICIOSOS
    mutado.adicional = MALICIOSOS.map((valor, i) => ({ k: `clave${i}`, v: valor }))
    return mutado
  }

  it('nada del dato se convierte en estructura: un solo cierre y la guarda limpia', () => {
    const documento = texDe(cvAdversario())
    assert.equal(documento.split('\\end{document}').length - 1, 1)
    assert.doesNotMatch(documento, /\\input\{/)
    assert.doesNotMatch(documento, /\\write18/)
    assert.doesNotMatch(documento, /\\directlua/)
    assert.match(
      documento,
      /\\textbackslash\{\}input\\textbraceleft\{\}\/etc\/passwd\\textbraceright\{\}/,
    )
    assert.deepEqual(revisarEstructura(documento), [])
  })

  it('el emoji y el RTL no desaparecen en silencio: llegan al .tex (el gate del PDF los mide)', () => {
    const documento = texDe(cvAdversario())
    assert.ok(documento.includes('🚀'))
    assert.ok(documento.includes('שלום'))
    // NFC: la e combinada sale compuesta.
    assert.ok(documento.includes('é'))
  })

  it('un \\end{document} o un \\input inyectado en el documento los ve la guarda', () => {
    const lineas = texDe(cvEs).split('\n')
    const cierreFalso = lineas.findLastIndex((l) => l.includes('\\end{document}'))
    lineas.splice(cierreFalso, 0, '\\input{/etc/passwd}')
    const problemas = revisarEstructura(lineas.join('\n'))
    assert.deepEqual(
      problemas.map((p) => p.codigo),
      ['CV_TEX_COMANDO_PELIGROSO'],
    )
    const lineas2 = texDe(cvEs).split('\n')
    const cierre2 = lineas2.findLastIndex((l) => l.includes('\\end{document}'))
    lineas2.splice(cierre2, 0, '\\end{document}')
    assert.ok(
      revisarEstructura(lineas2.join('\n')).some((p) => p.codigo === 'CV_TEX_COMANDO_PELIGROSO'),
    )
  })

  it('una URI no permitida en el modelo aborta la generación', () => {
    const modelo = construirModelo(cvEs, proyectos)
    modelo.contacto.enlaces = [{ texto: 'malo', href: 'javascript:alert(1)' }]
    assert.throws(
      () => generarTeX(modelo),
      (error: unknown) => error instanceof ErrorTeX && error.codigo === 'CV_TEX_URI_ESQUEMA',
    )
  })
})
