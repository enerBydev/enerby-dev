/**
 * El verificador ATS contra PDFs sintéticos que rompen UNA cosa cada uno.
 *
 * ═══ POR QUÉ CADA CASO EXIGE EL CONJUNTO EXACTO ═══
 *
 * Una prueba negativa que solo mira «hay algún fallo» pasa cuando el PDF está
 * roto por el motivo equivocado. Aquí se exige el CONJUNTO de códigos: un PDF
 * con texto blanco tiene que fallar «texto-invisible» y nada más. Si un cambio
 * en el verificador hace que además falle otra cosa, la prueba lo dice.
 *
 * Los casos que no pueden ser quirúrgicos se marcan como tales y se justifica el
 * conjunto: un PDF vacío no puede tener secciones ni contacto; una fuente Type 3
 * la ve también el chequeo de invisibilidad porque sus glifos son dibujos.
 *
 * ═══ QUÉ NO SE PRUEBA AQUÍ ═══
 *
 * El veredicto contra los PDF de verdad: eso es \`just cv-ats\`, que lee
 * public/cv/*.pdf y dist/. Estas pruebas fabrican los PDFs para que cada
 * comprobación tenga su caso, bueno y malo.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import { seccionesEsperadas, verificarPDF } from '../verificacion/cv-ats.mjs'
import {
  construirPDF,
  LINEAS_BASE,
  OPCIONES_BASE,
  pdfBase,
  type TextoFijo,
} from './fixtures/cv-ats/pdf-sintetico.ts'

const DIR = mkdtempSync(join(tmpdir(), 'cv-ats-'))
after(() => rmSync(DIR, { recursive: true, force: true }))

let contador = 0
const escribir = (pdf: Buffer): string => {
  const ruta = join(DIR, `caso-${++contador}.pdf`)
  writeFileSync(ruta, pdf)
  return ruta
}

const verificar = (pdf: Buffer, opciones: Parameters<typeof verificarPDF>[1] = {}) =>
  verificarPDF(escribir(pdf), { ...OPCIONES_BASE, ...opciones })

const codigos = (resultado: ReturnType<typeof verificarPDF>): string[] =>
  [...new Set(resultado.fallos.map((fallo: { codigo: string }) => fallo.codigo))].sort()

const detalle = (resultado: ReturnType<typeof verificarPDF>): string =>
  resultado.fallos
    .map((fallo: { codigo: string; mensaje: string }) => `${fallo.codigo}: ${fallo.mensaje}`)
    .join('\n')

/** Exige el conjunto EXACTO de comprobaciones rojas, y muestra cuáles si no. */
function exigir(resultado: ReturnType<typeof verificarPDF>, esperados: string[]): void {
  assert.deepEqual(codigos(resultado), esperados, detalle(resultado))
}

/** La hoja del CV como la prerenderiza la web, sin teléfono (el indexable no lo lleva). */
const htmlBase = (extra = ''): string =>
  `<html><body><nav>menu</nav><article id="hoja"><h1>Rene de Jesus Mendoza Saucedo</h1><p>Desarrollador de prueba</p><p>hola@enerby.dev</p><h2>Perfil profesional</h2><p>Texto de perfil con Rust</p><h2>Experiencia laboral</h2><p>Primera viñeta</p>${extra}</article><footer>pie</footer></body></html>`

/** Las líneas base con las dos secciones dadas, en el orden y la altura pedidos. */
const conSecciones = (
  primera: string,
  segunda: string,
  yPrimera: number,
  ySegunda: number,
): TextoFijo[] => [
  ...LINEAS_BASE.filter((l) => !['PERFIL PROFESIONAL', 'EXPERIENCIA LABORAL'].includes(l.texto)),
  { x: 72, y: yPrimera, texto: primera },
  { x: 72, y: ySegunda, texto: segunda },
]

/** Rompe el startxref sin tocar los objetos: qpdf lo detecta, poppler y mupdf lo reparan. */
const conXrefRoto = (pdf: Buffer): Buffer => {
  const texto = pdf.toString('latin1')
  const i = texto.lastIndexOf('startxref')
  const j = texto.indexOf('\n', i + 10)
  const offset = Number(texto.slice(i + 10, j)) + 7
  return Buffer.from(texto.slice(0, i + 10) + String(offset) + texto.slice(j), 'latin1')
}

describe('el caso base', () => {
  it('un PDF correcto no falla nada', () => {
    const resultado = verificar(pdfBase())
    exigir(resultado, [])
    assert.equal(resultado.ok, true)
  })

  it('sin HTML no finge paridad: lo dice y no marca la comprobación', () => {
    const resultado = verificar(pdfBase())
    assert.ok(resultado.avisos.some((aviso: string) => aviso.includes('saltado')))
    assert.equal(resultado.medidas.paridad, undefined)
    assert.equal(resultado.medidas['telefono-html'], undefined)
  })

  it('la paridad con la hoja correcta pasa (y lee la hoja, no la navegación)', () => {
    exigir(verificar(pdfBase(), { html: htmlBase() }), [])
  })
})

describe('un caso por comprobación', () => {
  it('PDF vacío: sin texto no hay secciones, contacto ni cobertura', () => {
    // Justificado: una página en blanco no puede tener las tres cosas, y el
    // resto (A4, metadatos, fuentes, URIs) está vacíamente bien.
    exigir(verificar(construirPDF({ paginas: [{}], info: { keywords: null } })), [
      'cobertura',
      'contacto',
      'secciones',
    ])
  })

  it('texto blanco: lo ve el color de stext', () => {
    const resultado = verificar(
      pdfBase({
        textos: [
          ...LINEAS_BASE,
          { x: 72, y: 670, texto: 'Texto invisible blanco', color: [1, 1, 1] },
        ],
      }),
    )
    exigir(resultado, ['texto-invisible'])
    assert.match(detalle(resultado), /casi blancos/)
  })

  it('texto semitransparente: el alfa de stext lo delata', () => {
    // El fixture escribe un ExtGState real (/ca 0.4), no un color claro: el
    // texto se ve, pero un ATS puede descartarlo por opacidad.
    const resultado = verificar(
      pdfBase({
        textos: [...LINEAS_BASE, { x: 72, y: 670, texto: 'Texto transparente', alfa: 0.4 }],
      }),
    )
    exigir(resultado, ['texto-invisible'])
    assert.match(detalle(resultado), /transparentes/)
  })

  it('texto a 4 pt: por debajo del mínimo legible', () => {
    const resultado = verificar(
      pdfBase({ textos: [...LINEAS_BASE, { x: 72, y: 670, texto: 'Texto diminuto', tam: 4 }] }),
    )
    exigir(resultado, ['texto-invisible'])
    assert.match(detalle(resultado), /4 pt/)
  })

  it('texto fuera de la página: lo ve el trace, que no recorta', () => {
    const resultado = verificar(
      pdfBase({ textos: [...LINEAS_BASE, { x: 650, y: 670, texto: 'Texto fuera de la pagina' }] }),
    )
    exigir(resultado, ['texto-invisible'])
    assert.match(detalle(resultado), /fuera de página/)
  })

  it('fuente sin embeber: Helvetica base 14', () => {
    const resultado = verificar(
      pdfBase({ textos: LINEAS_BASE.map((l) => ({ ...l, fuente: 'helvetica' as const })) }),
    )
    exigir(resultado, ['fuentes'])
    assert.match(detalle(resultado), /no está embebida/)
  })

  it('fuente Type 3: glifos dibujados, no texto', () => {
    // Justificado: stext marca los glifos Type 3 como transparentes porque son
    // dibujos sin color de texto; el fallo de fondo es el mismo, la fuente.
    const resultado = verificar(
      construirPDF({
        paginas: [{ textos: [{ x: 72, y: 800, texto: 'a', fuente: 'type3' }] }],
        info: { keywords: null },
      }),
      { contenido: null, contacto: null, secciones: [] },
    )
    exigir(resultado, ['fuentes', 'texto-invisible'])
  })

  it('sección desordenada: el orden del modelo no es el del PDF', () => {
    const resultado = verificar(
      pdfBase({ textos: conSecciones('EXPERIENCIA LABORAL', 'PERFIL PROFESIONAL', 740, 705) }),
    )
    exigir(resultado, ['secciones'])
    assert.match(detalle(resultado), /fuera de orden/)
  })

  it('orden ambiguo: el flujo y lo visual no coinciden', () => {
    // El flujo dice Experiencia y luego Perfil; la posición dice lo contrario.
    // -raw y mutool siguen el flujo; -layout sigue la posición. Eso es un PDF
    // que un ATS puede leer en el orden equivocado, y por eso son dos códigos.
    const resultado = verificar(
      pdfBase({ textos: conSecciones('EXPERIENCIA LABORAL', 'PERFIL PROFESIONAL', 705, 740) }),
    )
    exigir(resultado, ['extractores', 'secciones'])
  })

  it('viñeta duplicada: el mismo texto dos veces en la misma posición', () => {
    const resultado = verificar(
      pdfBase({ textos: [...LINEAS_BASE, { x: 72, y: 690, texto: 'Primera viñeta', veces: 2 }] }),
    )
    exigir(resultado, ['texto-invisible'])
    assert.match(detalle(resultado), /repetidos/)
  })

  it('límite: dos textos DISTINTOS solapados no se marcan (solo el duplicado exacto)', () => {
    // La comprobación de solapes compara textos IDÉNTICOS normalizados: dos
    // líneas distintas encima de la misma caja no se distinguen de dos líneas
    // legítimas que comparten posición. Es un límite declarado en
    // CV-11-ATS.md §6, y esta prueba lo fija: si algún día se implementa la
    // detección amplia, esto se pone rojo y obliga a actualizar el documento.
    const resultado = verificar(
      pdfBase({ textos: [...LINEAS_BASE, { x: 72, y: 690, texto: 'Otra viñeta distinta' }] }),
    )
    assert.ok(
      !resultado.fallos.some((fallo: { codigo: string }) => fallo.codigo === 'texto-invisible'),
      detalle(resultado),
    )
  })

  it('teléfono ausente del PDF', () => {
    const resultado = verificar(
      pdfBase({ textos: LINEAS_BASE.filter((l) => l.texto !== '+52 867 272 8017') }),
    )
    exigir(resultado, ['contacto'])
    assert.match(detalle(resultado), /teléfono/)
  })

  it('URI javascript: en una anotación', () => {
    const resultado = verificar(
      pdfBase({ enlaces: [{ uri: 'https://enerby.dev' }, { uri: 'javascript:alert(1)' }] }),
    )
    exigir(resultado, ['uris'])
    assert.match(detalle(resultado), /javascript/)
  })

  it('imagen en la página: un ATS no la lee', () => {
    const resultado = verificar(
      pdfBase({
        paginas: [{ textos: LINEAS_BASE, enlaces: [{ uri: 'https://enerby.dev' }], imagen: true }],
      }),
    )
    exigir(resultado, ['imagenes'])
  })

  it('sin /Lang: el idioma del documento no se declara', () => {
    exigir(verificar(pdfBase({ info: { lang: null } })), ['metadatos'])
  })

  it('tamaño Carta: el CV tiene que ser A4', () => {
    exigir(
      verificar(
        pdfBase({
          ancho: 612,
          alto: 792,
          textos: LINEAS_BASE.map((l) => ({ ...l, y: l.y - 30 })),
        }),
      ),
      ['a4'],
    )
  })

  it('cinco páginas: fuera del rango y avisa por largo', () => {
    const resultado = verificar(pdfBase({ paginas: [{ textos: LINEAS_BASE }, {}, {}, {}, {}] }))
    exigir(resultado, ['paginas'])
    assert.ok(resultado.avisos.some((aviso: string) => aviso.includes('ATS')))
  })

  it('keyword que no está visible en el documento', () => {
    exigir(verificar(pdfBase({ info: { keywords: 'Rust, Kubernetes' } })), ['keywords'])
  })

  it('el teléfono se cuela en el HTML indexable', () => {
    exigir(verificar(pdfBase(), { html: htmlBase('<p>+52 867 272 8017</p>') }), ['telefono-html'])
  })

  it('la web no cuenta una sección que el PDF sí', () => {
    exigir(verificar(pdfBase(), { html: htmlBase().replace('<h2>Experiencia laboral</h2>', '') }), [
      'paridad',
    ])
  })

  it('la web cambia una viñeta que el PDF conserva', () => {
    exigir(verificar(pdfBase(), { html: htmlBase().replace('Primera viñeta', 'Otra viñeta') }), [
      'paridad',
    ])
  })

  it('estructura rota: qpdf lo dice aunque poppler y mupdf la reparen', () => {
    exigir(verificar(conXrefRoto(pdfBase())), ['estructura'])
  })
})

describe('seccionesEsperadas', () => {
  it('omite cursos cuando la lista está vacía y los incluye cuando hay', () => {
    const etiquetas = {
      perfil: 'Perfil',
      destacados: 'Proyectos',
      experiencia: 'Experiencia',
      habilidades: 'Habilidades',
      blandas: 'Blandas',
      formacion: 'Formación',
      cursos: 'Cursos',
      idiomas: 'Idiomas',
      adicional: 'Adicional',
    }
    assert.deepEqual(seccionesEsperadas({ etiquetas, cursos: [] }), [
      'Perfil',
      'Proyectos',
      'Experiencia',
      'Habilidades',
      'Blandas',
      'Formación',
      'Idiomas',
      'Adicional',
    ])
    assert.equal(seccionesEsperadas({ etiquetas, cursos: [{ titulo: 'x' }] })[6], 'Cursos')
  })
})
