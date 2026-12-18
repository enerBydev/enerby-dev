/**
 * Un PDF sintético mínimo, para las pruebas del verificador ATS.
 *
 * ═══ POR QUÉ UN CONSTRUCTOR Y NO UN PDF DE VERDAD ═══
 *
 * Porque cada prueba tiene que romper UNA cosa: un texto blanco, una fuente sin
 * embeber, una viñeta dibujada dos veces. Mutar el PDF real con qpdf no deja
 * elegir eso, y compilar un LaTeX por caso ataría las pruebas al bundle de
 * Tectonic y a su caché. Aquí se escribe el PDF a mano, con las mismas
 * operaciones que usa el documento real, y cada caso cambia solo lo suyo.
 *
 * ═══ LO QUE PRODUCE ═══
 *
 * Un PDF 1.7 de una o varias páginas A4 (o del tamaño que se pida), con:
 *
 *   · una fuente CID TrueType EMBEBIDA (la Jost del repositorio) con ToUnicode,
 *     que es lo que hace extraíble el texto;
 *   · opcionalmente Helvetica sin embeber (para el caso de fuente ausente) o
 *     una fuente Type 3 (glifos dibujados, sin ToUnicode);
 *   · texto con posición, tamaño, color y repeticiones;
 *   · anotaciones /URI y una imagen XObject, cuando el caso lo pide;
 *   · metadatos Title/Author/Subject/Keywords y /Lang.
 *
 * No pretende ser un generador de PDF: solo ser lo bastante correcto para que
 * pdfinfo, pdftotext, pdffonts, mutool y qpdf lo lean sin quejarse.
 */
import { readFileSync } from 'node:fs'

const TTF = new URL('../../../content/cv/fuentes/Jost-400-Book.ttf', import.meta.url)

export interface TextoFijo {
  x: number
  y: number
  texto: string
  tam?: number
  color?: [number, number, number]
  fuente?: 'embebida' | 'helvetica' | 'type3'
  /** Opacidad del relleno (0–1). < 1 exige un ExtGState, como el documento real. */
  alfa?: number
  /** Cuántas veces se dibuja el MISMO texto en la MISMA posición. */
  veces?: number
}

export interface EnlaceFijo {
  uri: string
  rect?: [number, number, number, number]
}

export interface PaginaFija {
  textos?: TextoFijo[]
  enlaces?: EnlaceFijo[]
  imagen?: boolean
}

export interface OpcionesPDF {
  ancho?: number
  alto?: number
  paginas?: PaginaFija[]
  info?: {
    titulo?: string | null
    autor?: string | null
    asunto?: string | null
    lang?: string | null
    keywords?: string | null
  }
}

/** Acumula los caracteres usados y les asigna un código (GID) estable. */
class Codificador {
  private readonly codigos = new Map<string, number>()

  codigo(caracter: string): number {
    const existente = this.codigos.get(caracter)
    if (existente !== undefined) return existente
    const nuevo = this.codigos.size + 1
    this.codigos.set(caracter, nuevo)
    return nuevo
  }

  /** El CMap ToUnicode: código → carácter, en UTF-16BE. */
  cmap(): string {
    const lineas = [...this.codigos.entries()].map(([caracter, codigo]) => {
      const utf16 = Buffer.from(caracter, 'utf16le').swap16().toString('hex').toUpperCase()
      return `<${codigo.toString(16).padStart(4, '0')}> <${utf16}>`
    })
    return [
      '/CIDInit /ProcSet findresource begin',
      '12 dict begin',
      'begincmap',
      '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
      '/CMapName /Adobe-Identity-UCS def',
      '/CMapType 2 def',
      '1 begincodespacerange',
      '<0000> <FFFF>',
      'endcodespacerange',
      `${lineas.length} beginbfchar`,
      ...lineas,
      'endbfchar',
      'endcmap',
      'CMapName currentdict /CMap defineresource pop',
      'end',
      'end',
    ].join('\n')
  }
}

const cadenaPDF = (texto: string): string => `(${texto.replace(/[\\()]/g, '\\$&')})`

const streamTexto = (texto: string): string =>
  `<< /Length ${Buffer.byteLength(texto, 'latin1')} >>\nstream\n${texto}\nendstream`

const streamBinario = (diccionario: string, bytes: Buffer): Buffer =>
  Buffer.concat([
    Buffer.from(`${diccionario}\nstream\n`, 'latin1'),
    bytes,
    Buffer.from('\nendstream', 'latin1'),
  ])

function bloqueTexto(t: TextoFijo, cod: Codificador, gs?: string): string {
  const fuente = t.fuente ?? 'embebida'
  const nombre = fuente === 'embebida' ? '/F1' : fuente === 'helvetica' ? '/F2' : '/F3'
  const tam = t.tam ?? 10
  const color = (t.color ?? [0, 0, 0]).join(' ')
  const opacidad = gs ? `/${gs} gs\n` : ''
  const codificado =
    fuente === 'embebida'
      ? `<${[...t.texto].map((c) => cod.codigo(c).toString(16).padStart(4, '0')).join('')}>`
      : cadenaPDF(t.texto)
  const bloque = `q\n${opacidad}${color} rg\nBT\n${nombre} ${tam} Tf\n1 0 0 1 ${t.x} ${t.y} Tm\n${codificado} Tj\nET\nQ`
  return Array.from({ length: t.veces ?? 1 }, () => bloque).join('\n')
}

/**
 * Escribe un PDF con los objetos dados. Calcula la tabla xref con los offsets
 * reales: un xref mal puesto hace que qpdf lo llame «damaged» y todas las
 * herramientas tengan que repararlo, que es justo lo que una prueba no quiere
 * medir sin decirlo.
 */
function serializar(objetos: (string | Buffer | null)[], infoRef: number): Buffer {
  const partes: Buffer[] = [Buffer.from('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n', 'latin1')]
  let offset = partes[0].length
  const offsets: number[] = []
  objetos.forEach((cuerpo, i) => {
    offsets[i] = offset
    const cabecera = Buffer.from(`${i + 1} 0 obj\n`, 'latin1')
    const contenido = Buffer.isBuffer(cuerpo) ? cuerpo : Buffer.from(cuerpo ?? '', 'latin1')
    const pie = Buffer.from('\nendobj\n', 'latin1')
    partes.push(cabecera, contenido, pie)
    offset += cabecera.length + contenido.length + pie.length
  })
  const inicioXref = offset
  const xref = [
    `xref\n0 ${objetos.length + 1}\n`,
    '0000000000 65535 f \n',
    ...offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`),
  ]
  partes.push(
    Buffer.from(xref.join(''), 'latin1'),
    Buffer.from(
      `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R /Info ${infoRef} 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`,
      'latin1',
    ),
  )
  return Buffer.concat(partes)
}

export function construirPDF(opciones: OpcionesPDF = {}): Buffer {
  const ancho = opciones.ancho ?? 595.28
  const alto = opciones.alto ?? 841.89
  const paginas = opciones.paginas ?? [{}]
  const info = {
    titulo: 'CV de prueba',
    autor: 'Rene de Jesus Mendoza Saucedo',
    asunto: 'Verificador ATS',
    lang: 'es-MX',
    keywords: 'Rust',
    ...opciones.info,
  }

  // Opacidades usadas: un ExtGState por valor, con nombre estable (GS1, GS2…).
  const alfas = new Map<number, string>()
  for (const pagina of paginas) {
    for (const t of pagina.textos ?? []) {
      if (t.alfa !== undefined && t.alfa < 1 && !alfas.has(t.alfa)) {
        alfas.set(t.alfa, `GS${alfas.size + 1}`)
      }
    }
  }

  // El contenido primero: llena el codificador y decide qué fuentes se usan.
  const cod = new Codificador()
  const contenidos = paginas.map((p) =>
    (p.textos ?? [])
      .map((t) =>
        bloqueTexto(t, cod, t.alfa !== undefined && t.alfa < 1 ? alfas.get(t.alfa) : undefined),
      )
      .join('\n'),
  )
  const usadas = new Set(
    paginas.flatMap((p) => (p.textos ?? []).map((t) => t.fuente ?? 'embebida')),
  )

  const objetos: (string | Buffer | null)[] = []
  const reservar = (): number => {
    objetos.push(null)
    return objetos.length
  }
  const poner = (numero: number, cuerpo: string | Buffer): void => {
    objetos[numero - 1] = cuerpo
  }

  const catalog = reservar()
  const pages = reservar()
  const paginasRefs = paginas.map(() => reservar())
  const contenidosRefs = contenidos.map(() => reservar())
  const infoRef = reservar()

  const fuentes: Record<string, number> = {}
  if (usadas.has('embebida')) fuentes.F1 = reservar()
  if (usadas.has('helvetica')) fuentes.F2 = reservar()
  if (usadas.has('type3')) fuentes.F3 = reservar()

  const imagenesRefs = paginas.map((p) => (p.imagen ? reservar() : null))
  const enlacesRefs = paginas.map((p) => (p.enlaces ?? []).map(() => reservar()))
  const extGStates = new Map<string, number>()
  for (const nombre of alfas.values()) extGStates.set(nombre, reservar())
  for (const [alfa, nombre] of alfas) {
    poner(extGStates.get(nombre)!, `<< /Type /ExtGState /ca ${alfa} /CA ${alfa} >>`)
  }

  // ── Fuentes ──
  if (fuentes.F1) {
    const descendiente = reservar()
    const descriptor = reservar()
    const archivo = reservar()
    const toUnicode = reservar()
    poner(
      fuentes.F1,
      `<< /Type /Font /Subtype /Type0 /BaseFont /Jost-Book /Encoding /Identity-H /DescendantFonts [${descendiente} 0 R] /ToUnicode ${toUnicode} 0 R >>`,
    )
    poner(
      descendiente,
      `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Jost-Book /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${descriptor} 0 R /DW 500 /CIDToGIDMap /Identity >>`,
    )
    poner(
      descriptor,
      `<< /Type /FontDescriptor /FontName /Jost-Book /Flags 4 /FontBBox [0 -200 1000 800] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 /FontFile2 ${archivo} 0 R >>`,
    )
    const ttf = readFileSync(TTF)
    poner(archivo, streamBinario(`<< /Length ${ttf.length} /Length1 ${ttf.length} >>`, ttf))
    poner(toUnicode, streamTexto(cod.cmap()))
  }
  if (fuentes.F2) {
    poner(
      fuentes.F2,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    )
  }
  if (fuentes.F3) {
    const glifo = reservar()
    poner(
      fuentes.F3,
      `<< /Type /Font /Subtype /Type3 /FontBBox [0 0 500 700] /FontMatrix [0.001 0 0 0.001 0 0] /CharProcs << /glifo ${glifo} 0 R >> /Encoding << /Type /Encoding /Differences [97 /glifo] >> /FirstChar 97 /LastChar 97 /Widths [500] /Resources << >> >>`,
    )
    poner(glifo, streamTexto('500 0 d0 0 0 500 700 re f'))
  }

  // ── Páginas ──
  poner(
    pages,
    `<< /Type /Pages /Kids [${paginasRefs.map((r) => `${r} 0 R`).join(' ')}] /Count ${paginas.length} >>`,
  )
  paginas.forEach((p, i) => {
    const recursosFuente = Object.entries(fuentes)
      .map(([nombre, ref]) => `/${nombre} ${ref} 0 R`)
      .join(' ')
    const xobject = imagenesRefs[i] ? `/XObject << /Im1 ${imagenesRefs[i]} 0 R >>` : ''
    const recursosGS =
      extGStates.size > 0
        ? `/ExtGState << ${[...extGStates].map(([nombre, ref]) => `/${nombre} ${ref} 0 R`).join(' ')} >>`
        : ''
    const annots =
      enlacesRefs[i].length > 0
        ? `/Annots [${enlacesRefs[i].map((r) => `${r} 0 R`).join(' ')}]`
        : ''
    poner(
      paginasRefs[i],
      `<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${ancho} ${alto}] /Resources << /Font << ${recursosFuente} >> ${recursosGS} ${xobject} >> /Contents ${contenidosRefs[i]} 0 R ${annots} >>`,
    )
    let contenido = contenidos[i]
    if (imagenesRefs[i]) contenido += '\nq 50 0 0 50 300 400 cm /Im1 Do Q'
    poner(contenidosRefs[i], streamTexto(contenido))
    if (imagenesRefs[i]) {
      poner(
        imagenesRefs[i],
        `<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 1 >>\nstream\n\x00\nendstream`,
      )
    }
    ;(p.enlaces ?? []).forEach((enlace, j) => {
      const [x0, y0, x1, y1] = enlace.rect ?? [72, 700, 220, 720]
      poner(
        enlacesRefs[i][j],
        `<< /Type /Annot /Subtype /Link /Rect [${x0} ${y0} ${x1} ${y1}] /Border [0 0 0] /A << /S /URI /URI ${cadenaPDF(enlace.uri)} >> >>`,
      )
    })
  })

  // ── Catálogo e información ──
  poner(
    catalog,
    `<< /Type /Catalog /Pages ${pages} 0 R${info.lang ? ` /Lang ${cadenaPDF(info.lang)}` : ''} >>`,
  )
  const camposInfo = [
    info.titulo != null ? `/Title ${cadenaPDF(info.titulo)}` : '',
    info.autor != null ? `/Author ${cadenaPDF(info.autor)}` : '',
    info.asunto != null ? `/Subject ${cadenaPDF(info.asunto)}` : '',
    info.keywords != null ? `/Keywords ${cadenaPDF(info.keywords)}` : '',
  ].filter(Boolean)
  poner(infoRef, `<< ${camposInfo.join(' ')} >>`)

  return serializar(objetos, infoRef)
}
// ── El caso base ─────────────────────────────────────────────────────────

/**
 * Las líneas del documento mínimo «correcto»: el nombre, el titular, el
 * contacto CON teléfono, dos secciones en orden y una viñeta. Todo lo que las
 * pruebas negativas rompen sale de aquí, para que cada caso cambie UNA cosa.
 */
export const LINEAS_BASE: TextoFijo[] = [
  { x: 72, y: 800, texto: 'Rene de Jesus Mendoza Saucedo' },
  { x: 72, y: 786, texto: 'Desarrollador de prueba' },
  { x: 72, y: 772, texto: 'hola@enerby.dev' },
  { x: 72, y: 758, texto: '+52 867 272 8017' },
  { x: 72, y: 740, texto: 'PERFIL PROFESIONAL' },
  { x: 72, y: 725, texto: 'Texto de perfil con Rust' },
  { x: 72, y: 705, texto: 'EXPERIENCIA LABORAL' },
  { x: 72, y: 690, texto: 'Primera viñeta' },
]

/**
 * Un CV mínimo con la forma del contrato real: una hoja visible de cada tipo
 * (titular, resumen, rótulos), una de estructura (\`codigo\`) y una de interfaz
 * (\`descargar\`, \`nombresVolver\`), para ejercitar las tres clases de cobertura.
 */
export const CONTENIDO_BASE = {
  codigo: 'es',
  titular: 'Desarrollador de prueba',
  resumen: 'Texto de perfil con Rust',
  etiquetas: {
    perfil: 'Perfil profesional',
    experiencia: 'Experiencia laboral',
    descargar: 'Descargar PDF',
    nombresVolver: { cv: 'al CV' },
  },
}

/** Las opciones del verificador que hacen del caso base un documento completo. */
export const OPCIONES_BASE = {
  idioma: 'es',
  contenido: CONTENIDO_BASE,
  contacto: {
    nombre: 'Rene de Jesus Mendoza Saucedo',
    correo: 'hola@enerby.dev',
    telefono: '+52 867 272 8017',
  },
  secciones: ['Perfil profesional', 'Experiencia laboral'],
  html: null,
}

export interface CambioPDF {
  textos?: TextoFijo[]
  enlaces?: EnlaceFijo[]
  info?: OpcionesPDF['info']
  ancho?: number
  alto?: number
  paginas?: PaginaFija[]
}

/**
 * El PDF base con un cambio: es la misma página A4, la fuente embebida y los
 * metadatos correctos salvo lo que el caso pida romper.
 */
export function pdfBase(cambio: CambioPDF = {}): Buffer {
  return construirPDF({
    ancho: cambio.ancho,
    alto: cambio.alto,
    paginas: cambio.paginas ?? [
      {
        textos: cambio.textos ?? LINEAS_BASE,
        enlaces: cambio.enlaces ?? [{ uri: 'https://enerby.dev' }],
      },
    ],
    info: {
      titulo: 'CV de prueba',
      autor: 'Rene de Jesus Mendoza Saucedo',
      asunto: 'Verificador ATS',
      lang: 'es-MX',
      keywords: 'Rust',
      ...cambio.info,
    },
  })
}
