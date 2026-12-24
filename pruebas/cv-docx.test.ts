/**
 * El generador del DOCX y el gate que lo vigila.
 *
 * ═══ POR QUÉ ESTA PRUEBA EXISTE ═══
 *
 * El DOCX es un segundo artefacto del mismo ModeloCV, y su riesgo no es que
 * falle: es que se pudra en silencio, como pasó con la vista web (CV-24): el
 * contenido cambia por un lado y el artefacto se queda con lo viejo. Aquí se
 * fija lo que puede detectarse sin compilar: los bloques que salen del modelo,
 * el escapado de Markdown, la estructura prohibida y el contrato del lock.
 *
 * ═══ QUÉ NO SE PRUEBA AQUÍ ═══
 *
 * El .docx de verdad: eso es «just cv-docx», que compone con pandoc y verifica
 * el paquete servido.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { bloquesDOCX, escaparMarkdown, markdownDe } from '../app/cv/docx.ts'
import { construirModelo } from '../app/cv/modelo.ts'
import type { CV } from '../app/data/cv-esquema.ts'
import type { Proyecto } from '../app/data/proyectos.ts'
import { crearLockDOCX, problemasDeLockDOCX } from '../modules/cv-lock/frescura.ts'
import {
  faltantesDeTexto,
  parchearEstilos,
  parchearFontTable,
  parchearPagina,
  problemasDeEstructura,
} from '../verificacion/cv-docx.mjs'

const raiz = new URL('../', import.meta.url)
const leer = (ruta: string): unknown => JSON.parse(readFileSync(new URL(ruta, raiz), 'utf8'))
const cvEs = leer('content/cv/es.json') as CV
const cvEn = leer('content/cv/en.json') as CV
const proyectos = leer('content/proyectos.json') as Proyecto[]
const modeloEs = construirModelo(cvEs, proyectos)
const modeloEn = construirModelo(cvEn, proyectos)
const bloquesEs = bloquesDOCX(modeloEs)

describe('bloquesDOCX', () => {
  it('empieza por el nombre como h1', () => {
    assert.equal(bloquesEs[0].tipo, 'h1')
    assert.equal(bloquesEs[0].texto, modeloEs.contacto.nombre)
  })

  it('una h2 por sección, en el orden del modelo', () => {
    const h2 = bloquesEs.filter((b) => b.tipo === 'h2').map((b) => b.texto)
    assert.deepEqual(
      h2,
      modeloEs.secciones.map((s) => s.titulo),
    )
  })

  it('los dos idiomas tienen las mismas secciones', () => {
    const tipos = (m: typeof modeloEs) =>
      bloquesDOCX(m)
        .filter((b) => b.tipo === 'h2')
        .map((b) => b.texto)
    assert.equal(tipos(modeloEs).length, tipos(modeloEn).length)
  })

  it('el contenido del modelo sale entero: resumen y cada viñeta de cada destacado', () => {
    const textos = bloquesEs.map((b) => b.texto)
    assert.ok(
      textos.includes(
        modeloEs.secciones[0].titulo === ''
          ? ''
          : modeloEs.secciones[0].tipo === 'perfil'
            ? modeloEs.secciones[0].resumen
            : '',
      ),
    )
    const destacados = modeloEs.secciones.find((s) => s.tipo === 'destacados')
    assert.ok(destacados && destacados.tipo === 'destacados')
    for (const grupo of destacados.grupos) {
      for (const d of grupo.destacados) {
        for (const linea of d.lineas) assert.ok(textos.includes(linea), 'falta: ' + linea)
      }
    }
  })

  it('no hay LaTeX en el Markdown: los datos salen como texto', () => {
    const md = markdownDe(bloquesEs)
    assert.ok(!md.includes('\\\\fontsize'), 'se coló LaTeX')
    assert.ok(md.startsWith('# '))
  })
})

describe('escaparMarkdown', () => {
  it('escapa los caracteres que Markdown interpretaría', () => {
    assert.equal(escaparMarkdown('C# y Pop!_OS'), 'C\\# y Pop!\\_OS')
    assert.equal(escaparMarkdown('coste $0 y 5*2'), 'coste \\$0 y 5\\*2')
  })

  it('colapsa saltos de línea y espacios', () => {
    assert.equal(escaparMarkdown('a\nb   c'), 'a b c')
  })

  it('una lista al inicio no se convierte en lista', () => {
    assert.equal(escaparMarkdown('- no es lista'), '\\- no es lista')
    assert.equal(escaparMarkdown('1. no es lista'), '1\\. no es lista')
  })
})

describe('markdownDe', () => {
  it('agrupa los li en una lista y separa los bloques', () => {
    const md = markdownDe([
      { tipo: 'h2', texto: 'S' },
      { tipo: 'li', texto: 'a' },
      { tipo: 'li', texto: 'b' },
      { tipo: 'p', texto: 'c' },
    ])
    assert.equal(md, '## S\n\n- a\n- b\n\nc\n')
  })
})

describe('el gate del DOCX', () => {
  it('una estructura limpia no da problemas', () => {
    assert.deepEqual(problemasDeEstructura('<w:document><w:p>ok</w:p></w:document>'), [])
  })

  it('detecta tabla, cuadro de texto, texto oculto, campo, imagen y símbolo', () => {
    const xml = '<w:tbl><w:txbxContent><w:vanish><w:instrText><w:drawing><w:sym '
    assert.equal(problemasDeEstructura(xml).length, 6)
  })

  it('un bloque que no está en el texto se detecta', () => {
    const bloques = [{ tipo: 'p' as const, texto: 'hola mundo' }]
    assert.deepEqual(faltantesDeTexto('decía hola mundo y más', bloques), [])
    assert.deepEqual(faltantesDeTexto('otra cosa', bloques), ['hola mundo'])
  })

  it('normaliza el esquema de la URL y los espacios', () => {
    const bloques = [{ tipo: 'p' as const, texto: 'https://github.com/enerBydev' }]
    assert.deepEqual(faltantesDeTexto('github.com/enerBydev\\nnada', bloques), [])
  })
})

describe('la plantilla del DOCX', () => {
  const estilosBase = `<w:styles><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi" /><w:sz w:val="24" /><w:szCs w:val="24" /><w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="ar-SA" /></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="200" /></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:styleId="Heading1"><w:rPr><w:rFonts w:asciiTheme="majorHAnsi" /><w:color w:val="4F81BD" w:themeColor="accent1" /><w:sz w:val="32" /><w:szCs w:val="32" /></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:pPr><w:spacing w:before="200" w:after="0" /></w:pPr><w:rPr><w:rFonts w:asciiTheme="majorHAnsi" /><w:color w:val="4F81BD" /><w:sz w:val="28" /><w:szCs w:val="28" /></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading3"><w:rPr><w:rFonts w:asciiTheme="majorHAnsi" /><w:color w:val="4F81BD" /><w:sz w:val="24" /><w:szCs w:val="24" /></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading4"><w:rPr><w:rFonts w:asciiTheme="majorHAnsi" /><w:i /><w:color w:val="4F81BD" /><w:sz w:val="24" /><w:szCs w:val="24" /></w:rPr></w:style></w:styles>`

  it('pinta las fuentes del CV, ningún azul y ninguna cursiva', () => {
    const salida = parchearEstilos(estilosBase, 'es-MX')
    assert.match(salida, /w:ascii="Jost"/)
    assert.match(salida, /w:ascii="JetBrains Mono"/)
    assert.ok(!salida.includes('4F81BD'))
    assert.ok(!salida.includes('<w:i />'))
    assert.match(salida, /w:val="es-MX"/)
  })

  it('declara la sustitución de las fuentes', () => {
    const salida = parchearFontTable('<w:fonts></w:fonts>')
    assert.match(salida, /w:name="Jost"><w:altName w:val="Calibri"/)
    assert.match(salida, /w:name="JetBrains Mono"><w:altName w:val="Consolas"/)
  })

  it('la página es A4 y no se duplica', () => {
    const salida = parchearPagina('<w:sectPr><w:footnotePr></w:footnotePr></w:sectPr>')
    assert.match(salida, /w:pgSz w:w="11906" w:h="16838"/)
    assert.equal(parchearPagina(salida).match(/w:pgSz/g)?.length, 1)
  })
})

describe('la sección docx del lock', () => {
  const salida = { sha256: 'a'.repeat(64), origen: 'b'.repeat(64), palabras: 100 }
  const lock = crearLockDOCX({ pandoc: '3.7.0.2', salidas: { es: salida, en: salida } })
  const esperado = {
    pandoc: '3.7.0.2',
    origenes: { es: 'b'.repeat(64), en: 'b'.repeat(64) },
    salidas: {
      es: { sha256: 'a'.repeat(64), palabras: 100 },
      en: { sha256: 'a'.repeat(64), palabras: 100 },
    },
  }

  it('un lock al día no da problemas', () => {
    assert.deepEqual(problemasDeLockDOCX(lock, esperado), [])
  })

  it('un modelo cambiado se detecta como desfasado', () => {
    const problemas = problemasDeLockDOCX(lock, {
      ...esperado,
      origenes: { es: 'c'.repeat(64), en: esperado.origenes.en },
    })
    assert.ok(problemas.some((p) => p.includes('desfasado')))
  })

  it('un DOCX cambiado, unas palabras distintas o un pandoc distinto se detectan', () => {
    assert.ok(
      problemasDeLockDOCX(lock, {
        ...esperado,
        salidas: { es: { sha256: 'd'.repeat(64), palabras: 100 }, en: esperado.salidas.en },
      }).some((p) => p.includes('no coincide')),
    )
    assert.ok(
      problemasDeLockDOCX(lock, {
        ...esperado,
        salidas: { es: { sha256: 'a'.repeat(64), palabras: 99 }, en: esperado.salidas.en },
      }).some((p) => p.includes('palabras')),
    )
    assert.ok(
      problemasDeLockDOCX(lock, { ...esperado, pandoc: '3.1.3' }).some((p) => p.includes('pandoc')),
    )
  })

  it('sin sección es un problema, no un verde', () => {
    assert.deepEqual(problemasDeLockDOCX(undefined, esperado), [
      'docx: la sección «docx» del lock no es un objeto',
    ])
  })
})
