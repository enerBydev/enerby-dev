#!/usr/bin/env node
/**
 * El DOCX del CV: genera, verifica y fija el lock de public/cv/enerby-cv-{es,en}.docx.
 *
 *   node --experimental-strip-types verificacion/cv-docx.mjs generar [--forzar]
 *   node --experimental-strip-types verificacion/cv-docx.mjs lock
 *   node --experimental-strip-types verificacion/cv-docx.mjs verificar
 *
 * ═══ EL MISMO MODELO, OTRO BACKEND ═══
 *
 * El PDF lo compila Tectonic desde el .tex; el DOCX lo compone pandoc desde un
 * Markdown neutral que sale del MISMO ModeloCV (app/cv/docx.ts). Tectonic no
 * puede escribir OOXML, y el .tex lleva macros propias que pandoc descarta mal.
 *
 * ═══ EL HASH ES EL CONTRATO, NO LOS BYTES ═══
 *
 * Un .docx es un ZIP con las fechas de la corrida dentro: dos compilaciones
 * nunca dan los mismos bytes. Por eso el lock fija dos hashes por idioma:
 *
 *   origen  sha256(markdown + reference.docx + versión de pandoc)
 *           Decide si hay que REGENERAR: si no cambió, no se reescribe nada
 *           aunque una compilación nueva diera otros bytes.
 *   sha256  el del .docx publicado: el contrato de lo que hay en public/cv.
 *
 * ═══ EL GATE MIRA LO QUE UN OJO NO VE EN UN ZIP ═══
 *
 * Se abre word/document.xml y se exige: sin tablas, sin cuadros de texto, sin
 * texto oculto, sin campos, sin imágenes, sin símbolos de fuente; el nombre como
 * Heading 1 y las secciones como Heading 2 en el orden del modelo. Después se
 * extrae el texto con pandoc -t plain y se comprueba que CADA bloque del modelo
 * está en el texto y que cada sección está también en el PDF.
 */
import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { bloquesDOCX, markdownDe } from '../app/cv/docx.ts'
import { construirModelo } from '../app/cv/modelo.ts'
import {
  crearLockDOCX,
  DOCX_PUBLICO,
  escribirLockDOCX,
  IDIOMAS,
  jsonCanonico,
  LOCK_CV,
  leerLockDOCX,
  problemasDeLockDOCX,
  sha256,
  sha256Archivo,
} from '../modules/cv-lock/frescura.ts'
import { cargarDocumentosCV } from './apoyo/cv-cargar.mjs'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SALIDA = join(RAIZ, 'build/cv-docx')
/** Fecha fija del ZIP del reference.docx: solo para que la plantilla sea reproducible. */
const EPOCH_ZIP = 1735689600

const USO = `uso: cv-docx.mjs <generar|lock|verificar>

  generar    compone, verifica y promueve a public/cv solo si el origen cambió
  lock       compone, verifica y reescribe la sección docx del lock SIEMPRE
  verificar  no compone: comprueba el lock contra el modelo, la plantilla y los DOCX
`

function fallar(mensaje) {
  console.error('cv-docx: ' + mensaje)
  process.exit(1)
}

function correr(cmd, args, opciones = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opciones })
  if (r.error) fallar('no se pudo ejecutar «' + cmd + '»: ' + r.error.message)
  if (r.status !== 0) {
    const salida = String(r.stderr || r.stdout || '')
    fallar('«' + cmd + ' ' + args.join(' ') + '» salió ' + r.status + ':\n' + salida.slice(-2000))
  }
  return r.stdout
}

function correrBytes(cmd, args) {
  const r = spawnSync(cmd, args, { maxBuffer: 64 * 1024 * 1024 })
  if (r.error) fallar('no se pudo ejecutar «' + cmd + '»: ' + r.error.message)
  if (r.status !== 0) fallar('«' + cmd + ' ' + args.join(' ') + '» salió ' + r.status)
  return r.stdout
}

function versionDePandoc() {
  const m = /^pandoc\s+(\S+)/m.exec(correr('pandoc', ['--version']))
  if (!m) fallar('no se pudo leer la versión de pandoc')
  return m[1]
}

// ── Los documentos, desde el modelo ───────────────────────────────────────

/**
 * El modelo y sus dos representaciones por idioma: los bloques (para la
 * cobertura del gate) y el Markdown (lo que pandoc compone).
 */
function documentos() {
  const documentos = cargarDocumentosCV(RAIZ)
  if (!documentos.ok) {
    if (documentos.motivo === 'contrato') {
      for (const error of documentos.errores) {
        console.error('cv-docx: ' + error.codigo + ' en ' + error.ruta + ': ' + error.mensaje)
      }
    } else if (documentos.motivo === 'proyectos') {
      console.error('cv-docx: content/proyectos.json tiene fichas que no cumplen el contrato')
    } else {
      for (const problema of documentos.problemas) {
        console.error(
          'cv-docx: ' + problema.codigo + ' · ' + problema.aspecto + ': ' + problema.mensaje,
        )
      }
    }
    process.exit(1)
  }
  const salida = {}
  for (const idioma of IDIOMAS) {
    const modelo = construirModelo(documentos.cv[idioma], documentos.proyectos)
    const bloques = bloquesDOCX(modelo)
    salida[idioma] = { modelo, bloques, markdown: markdownDe(bloques) }
  }
  return salida
}

/** El texto del PDF servido, para la paridad DOCX ↔ PDF. */
function textoDelPDF(idioma) {
  const ruta = join(RAIZ, 'public/cv/enerby-cv-' + idioma + '.pdf')
  if (!existsSync(ruta))
    fallar('falta ' + ruta + '; ejecuta «just cv-pdf» antes que «just cv-docx»')
  return correr('pdftotext', [ruta, '-'])
}

// ── El reference.docx ────────────────────────────────────────────────────

/**
 * El reference.docx del build: el que trae pandoc, con la paleta y la
 * tipografía del CV.
 *
 * No se versiona un binario: se genera desde la plantilla de pandoc y se parchea
 * con lo que el CV necesita:
 *
 *   · docDefaults → Jost 10pt (el 10.2 del PDF no es representable: los DOCX
 *     cuentan medios puntos) y el idioma del documento.
 *   · Heading 1 (nombre) → Jost 20pt negro.
 *   · Heading 2 (sección) → JetBrains Mono 8pt negro, tracking y filete.
 *   · Heading 3/4 (entrada/proyecto) → Jost 10.5pt negro.
 *   · fontTable → Jost sustituye por Calibri y JetBrains Mono por Consolas si
 *     no están instaladas (w:altName). NO se embebe la fuente: no se puede
 *     comprobar que Word respete una fuente embebida sin Word.
 *
 * El ZIP se escribe con fechas fijas y orden de archivos: si no, el hash de la
 * plantilla cambiaría en cada corrida y el DOCX se regeneraría siempre.
 */

/** Parchea word/styles.xml. Exportada para la prueba pura. */
export function parchearEstilos(xml, idioma) {
  let s = xml
  // docDefaults: fuentes explícitas (no las del tema), 10pt y el idioma.
  s = s.replace(
    /(<w:rPrDefault>\s*<w:rPr>\s*)<w:rFonts[^>]*\/>/,
    '$1<w:rFonts w:ascii="Jost" w:eastAsia="Jost" w:hAnsi="Jost" w:cs="Jost" />',
  )
  s = s.replace(/(<w:rPrDefault>[\s\S]*?<w:sz w:val=")\d+(")/, '$120$2')
  s = s.replace(/(<w:rPrDefault>[\s\S]*?<w:szCs w:val=")\d+(")/, '$120$2')
  // Párrafo: 4pt después (80 twips), como el parskip del PDF, no los 10pt de prosa.
  s = s.replace(/(<w:pPrDefault>[\s\S]*?<w:spacing w:after=")\d+(")/, '$180$2')
  s = s.replace(
    /(<w:rPrDefault>[\s\S]*?<w:lang w:val=")[^"]+(" w:eastAsia=")[^"]+(")/,
    '$1' + idioma + '$2' + idioma + '$3',
  )

  // Los estilos que el CV usa: fuente, color negro, tamaño y, donde toca,
  // tracking y filete. Los tamaños van en medios puntos.
  // El espaciado también se aprieta: el de pandoc (10pt tras cada párrafo,
  // 24pt antes del título) está pensado para prosa, no para un CV de dos caras.
  // Se busca el aire del PDF, cuya página es la referencia.
  const ESTILOS = {
    Heading1: { fuente: 'Jost', tamano: 40, tracking: null, filete: null, antes: 0, despues: 120 },
    Heading2: {
      fuente: 'JetBrains Mono',
      tamano: 16,
      tracking: 22,
      filete: '8A9497',
      antes: 200,
      despues: 40,
    },
    Heading3: { fuente: 'Jost', tamano: 21, tracking: null, filete: null, antes: 100, despues: 0 },
    Heading4: { fuente: 'Jost', tamano: 21, tracking: null, filete: null, antes: 60, despues: 0 },
  }
  for (const [id, cfg] of Object.entries(ESTILOS)) {
    const patron = new RegExp('<w:style [^>]*w:styleId="' + id + '">[\\s\\S]*?</w:style>')
    s = s.replace(patron, (bloque) => {
      let b = bloque
      b = b.replace(
        /<w:rFonts[^>]*\/>/,
        '<w:rFonts w:ascii="' +
          cfg.fuente +
          '" w:eastAsia="' +
          cfg.fuente +
          '" w:hAnsi="' +
          cfg.fuente +
          '" w:cs="' +
          cfg.fuente +
          '" />',
      )
      b = b.replace(/<w:color[^>]*\/>/, '<w:color w:val="000000" />')
      // Sin cursiva y en negrita: la plantilla de pandoc deja Heading4 en itálica,
      // y el nombre de un proyecto en cursiva no es una jerarquía, es un accidente.
      b = b.replace(/<w:i \/>|<w:iCs \/>/g, '')
      // Tras el rFonts, que es autocerrado: buscar '</w:rFonts>' no encontraría nada.
      if (!b.includes('<w:b />')) b = b.replace(/(<w:rFonts[^>]*\/>)/, '$1<w:b />')
      b = b.replace(/<w:sz w:val="\d+" \/>/, '<w:sz w:val="' + cfg.tamano + '" />')
      b = b.replace(/<w:szCs w:val="\d+" \/>/, '<w:szCs w:val="' + cfg.tamano + '" />')
      // El tracking es un atributo de rPr y va ENTRE color y sz (orden del esquema).
      if (cfg.tracking !== null) {
        b = b.replace('<w:sz ', '<w:spacing w:val="' + cfg.tracking + '" /><w:sz ')
      }
      b = b.replace(
        /<w:spacing w:before="\d+" w:after="\d+" \/>/,
        '<w:spacing w:before="' + cfg.antes + '" w:after="' + cfg.despues + '" />',
      )
      // El filete de sección va en pPr ANTES de spacing (orden del esquema).
      if (cfg.filete !== null && !b.includes('<w:pBdr>')) {
        b = b.replace(
          '<w:spacing',
          '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="' +
            cfg.filete +
            '" /></w:pBdr><w:spacing',
        )
      }
      return b
    })
  }
  return s
}

/**
 * La página del DOCX: A4 con los márgenes del PDF (13/14 mm).
 *
 * pandoc escribe SU propio sectPr (con footnotePr) y NO copia el del
 * reference.docx: sin esto el DOCX sale en Carta (medido: 612 × 792 pt). Los
 * valores van en twips (1/1440 de pulgada): A4 = 11906 × 16838; 13 mm = 737;
 * 14 mm = 794. Se inserta al final del sectPr porque pgSz/pgMar van después de
 * footnotePr en el esquema, y es el único contenido que pandoc deja ahí.
 */
export function parchearPagina(xml) {
  return xml.replace(/<w:sectPr([^>]*)>([\s\S]*?)<\/w:sectPr>/, (todo, attrs, dentro) => {
    if (dentro.includes('<w:pgSz')) return todo
    return (
      '<w:sectPr' +
      attrs +
      '>' +
      dentro +
      '<w:pgSz w:w="11906" w:h="16838" />' +
      '<w:pgMar w:top="737" w:right="794" w:bottom="737" w:left="794" ' +
      'w:header="0" w:footer="0" w:gutter="0" /></w:sectPr>'
    )
  })
}

/** Añade la sustitución declarada de las fuentes del CV. Exportada para la prueba. */
export function parchearFontTable(xml) {
  const entradas = [
    '<w:font w:name="Jost"><w:altName w:val="Calibri" /><w:family w:val="swiss" /><w:pitch w:val="variable" /></w:font>',
    '<w:font w:name="JetBrains Mono"><w:altName w:val="Consolas" /><w:family w:val="modern" /><w:pitch w:val="fixed" /></w:font>',
  ].join('\n')
  return xml.replace('</w:fonts>', entradas + '\n</w:fonts>')
}

/** Comprime un directorio en un ZIP reproducible: orden fijo, fechas fijas y -X. */
function comprimir(dir, destino) {
  const archivos = []
  const recorrer = (d, rel) => {
    for (const entrada of readdirSync(d, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      const ruta = join(d, entrada.name)
      const nombre = rel ? rel + '/' + entrada.name : entrada.name
      if (entrada.isDirectory()) recorrer(ruta, nombre)
      else archivos.push(nombre)
    }
  }
  recorrer(dir, '')
  for (const archivo of archivos) {
    chmodSync(join(dir, archivo), 0o644)
    utimesSync(join(dir, archivo), EPOCH_ZIP, EPOCH_ZIP)
  }
  rmSync(destino, { force: true })
  correr('zip', ['-X', '-q', destino, ...archivos], { cwd: dir })
}

function construirReferencia(idioma) {
  const dir = join(SALIDA, 'referencia-' + idioma)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const base = join(dir, 'base.docx')
  writeFileSync(base, correrBytes('pandoc', ['--print-default-data-file', 'reference.docx']))
  const extraido = join(dir, 'extraido')
  correr('unzip', ['-o', '-q', base, '-d', extraido])
  const estilos = join(extraido, 'word/styles.xml')
  writeFileSync(estilos, parchearEstilos(readFileSync(estilos, 'utf8'), idioma))
  const fuentes = join(extraido, 'word/fontTable.xml')
  writeFileSync(fuentes, parchearFontTable(readFileSync(fuentes, 'utf8')))
  const destino = join(dir, 'referencia.docx')
  comprimir(extraido, destino)
  return destino
}

/** El hash que decide si hay que regenerar: modelo + plantilla + pandoc. */
function origenDe(markdown, referencia, pandoc) {
  return sha256(jsonCanonico({ markdown, referencia: sha256Archivo(referencia), pandoc }))
}

// ── Componer y verificar ──────────────────────────────────────────────────

/**
 * Los metadatos que pandoc recibe por la línea de órdenes.
 *
 * SOLO el idioma. `title`/`author` hacen que pandoc pinte un bloque de título
 * ANTES del cuerpo (estilo Title): el nombre del CV quedaría duplicado y el
 * primer párrafo con estilo ya no sería el Heading 1. El título, el autor y el
 * asunto se escriben en docProps/core.xml al normalizar el paquete.
 */
function metadatos(modelo) {
  return ['--metadata=lang=' + (modelo.idioma === 'es' ? 'es-MX' : 'en-US')]
}

/** Compone el .docx crudo con pandoc: Markdown + reference.docx + idioma. */
function componer(idioma, doc, referencia) {
  mkdirSync(SALIDA, { recursive: true })
  const md = join(SALIDA, idioma + '.md')
  writeFileSync(md, doc.markdown)
  const salida = join(SALIDA, idioma + '.docx')
  rmSync(salida, { force: true })
  // markdown-smart: SIN tipografía «inteligente». Con smart (el defecto),
  // pandoc convierte ' en ’ y -- en –, y el texto del DOCX deja de coincidir
  // con el JSON (medido: el resumen EN no se encontraba). Es el mismo defecto
  // que las ligaduras de TeX en el PDF.
  correr('pandoc', [
    md,
    '--from=markdown-smart',
    '--to=docx',
    '--output=' + salida,
    '--reference-doc=' + referencia,
    ...metadatos(doc.modelo),
  ])
  return salida
}

/**
 * El paquete final: pandoc compone, y aquí se fijan las propiedades del
 * documento y se vuelve a comprimir de forma reproducible.
 *
 * ═══ POR QUÉ SE REHACE EL ZIP ═══
 *
 * pandoc graba en docProps/core.xml la hora de la corrida (created/modified), así
 * que dos compilaciones nunca dan los mismos bytes. Con fechas fijas (el epoch
 * del lock), orden de archivos y `zip -X`, el .docx sale igual en cada corrida
 * con el mismo origen: el hash del lock deja de cambiar por el reloj. Aun así la
 * frescura se decide por el hash del ORIGEN (ver origenDe), no por los bytes.
 *
 * Los metadatos se escriben aquí y no con --metadata: pandoc los usaría además
 * para pintar un bloque de título visible (estilo Title).
 */
function normalizarPaquete(idioma, ruta, modelo) {
  const dir = join(SALIDA, 'normalizado-' + idioma)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  correr('unzip', ['-o', '-q', ruta, '-d', dir])

  const core = join(dir, 'docProps/core.xml')
  let xml = readFileSync(core, 'utf8')
  const fecha = new Date(EPOCH_ZIP * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z')
  const campo = (etiqueta, valor) =>
    new RegExp('<' + etiqueta + '>[\\s\\S]*?</' + etiqueta + '>').test(xml)
      ? xml.replace(
          new RegExp('<' + etiqueta + '>[\\s\\S]*?</' + etiqueta + '>'),
          '<' + etiqueta + '>' + valor + '</' + etiqueta + '>',
        )
      : xml.replace(
          /<\/cp:coreProperties>/,
          '<' + etiqueta + '>' + valor + '</' + etiqueta + '></cp:coreProperties>',
        )
  xml = campo('dc:title', 'CV · ' + modelo.contacto.nombre)
  xml = campo('dc:subject', modelo.titular)
  xml = campo('dc:creator', modelo.contacto.nombre)
  for (const etiqueta of ['dcterms:created', 'dcterms:modified']) {
    xml = xml.replace(
      new RegExp('<' + etiqueta + '([^>]*)>[\\s\\S]*?</' + etiqueta + '>'),
      '<' + etiqueta + '$1>' + fecha + '</' + etiqueta + '>',
    )
  }
  writeFileSync(core, xml)

  // La página: A4 y los márgenes del PDF (pandoc no copia el sectPr del reference).
  const cuerpo = join(dir, 'word/document.xml')
  writeFileSync(cuerpo, parchearPagina(readFileSync(cuerpo, 'utf8')))

  const destino = join(SALIDA, idioma + '-normalizado.docx')
  comprimir(dir, destino)
  return destino
}

/** El texto del DOCX con el extractor que el requisito fija: pandoc -t plain. */
function extraerTexto(ruta) {
  return correr('pandoc', [ruta, '--to=plain', '--wrap=none'])
}

/** Minúsculas, sin esquema de URL y con espacios colapsados: comparable. */
export function normalizarTexto(texto) {
  return String(texto)
    .toLowerCase()
    .replace(/https?:\/\//g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Las estructuras que un ATS no debe encontrar. Exportada para la prueba pura. */
export function problemasDeEstructura(xml) {
  const problemas = []
  const prohibidos = [
    ['<w:tbl>', 'tabla'],
    ['<w:tbl ', 'tabla'],
    ['<w:txbxContent', 'cuadro de texto'],
    ['<w:vanish', 'texto oculto'],
    ['<w:instrText', 'campo'],
    ['<w:drawing', 'imagen o dibujo'],
    ['<w:pict', 'imagen o dibujo'],
    ['<w:sym ', 'símbolo de fuente'],
    ['<w:altChunk', 'contenido incrustado'],
  ]
  for (const [aguja, que] of prohibidos) {
    if (xml.includes(aguja)) problemas.push('estructura prohibida: ' + que + ' (' + aguja + ')')
  }
  return problemas
}

/** Los bloques del modelo que NO están en el texto extraído. Exportada para la prueba. */
export function faltantesDeTexto(texto, bloques) {
  const normalizado = normalizarTexto(texto)
  return bloques
    .filter((bloque) => !normalizado.includes(normalizarTexto(bloque.texto)))
    .map((bloque) => bloque.texto)
}

/**
 * Todo lo que un DOCX no puede ser: estructura prohibida, texto perdido,
 * secciones ausentes (también del PDF), estilos de encabezado, metadatos e idioma.
 */
export function problemasDeDOCX(ruta, opciones) {
  const problemas = []
  const xml = correr('unzip', ['-p', ruta, 'word/document.xml'])
  problemas.push(...problemasDeEstructura(xml))

  const texto = extraerTexto(ruta)
  for (const faltante of faltantesDeTexto(texto, opciones.bloques)) {
    problemas.push('el DOCX no contiene: «' + faltante.slice(0, 80) + '»')
  }

  const normalizado = normalizarTexto(texto)
  const normalizadoPDF = opciones.textoPDF === undefined ? null : normalizarTexto(opciones.textoPDF)
  for (const titulo of opciones.titulos) {
    if (!normalizado.includes(normalizarTexto(titulo))) {
      problemas.push('falta la sección «' + titulo + '» en el DOCX')
    }
    if (normalizadoPDF !== null && !normalizadoPDF.includes(normalizarTexto(titulo))) {
      problemas.push('la sección «' + titulo + '» no está en el PDF')
    }
  }

  const estilos = [...xml.matchAll(/<w:pStyle w:val="([^"]+)"/g)].map((m) => m[1])
  if (estilos[0] !== 'Heading1') {
    problemas.push('el primer párrafo con estilo no es Heading1 (el nombre): ' + String(estilos[0]))
  }
  for (const nivel of ['Heading1', 'Heading2', 'Heading3', 'Heading4']) {
    if (!estilos.includes(nivel)) problemas.push('no se usa el estilo ' + nivel)
  }

  const core = correr('unzip', ['-p', ruta, 'docProps/core.xml'])
  if (!/<dc:title>[^<]+<\/dc:title>/.test(core)) problemas.push('docProps/core.xml sin título')
  if (!/<dc:creator>[^<]+<\/dc:creator>/.test(core)) problemas.push('docProps/core.xml sin autor')

  const estilosXml = correr('unzip', ['-p', ruta, 'word/styles.xml'])
  const idiomaEsperado = opciones.idioma === 'es' ? 'es-MX' : 'en-US'
  if (!estilosXml.includes('w:val="' + idiomaEsperado + '"')) {
    problemas.push('el DOCX no declara el idioma ' + idiomaEsperado)
  }
  return problemas
}

/** Lo que se mide del .docx publicado: su hash y sus palabras. */
function medirPublico(idioma) {
  const ruta = join(RAIZ, DOCX_PUBLICO[idioma])
  if (!existsSync(ruta)) return null
  const palabras = extraerTexto(ruta).split(/\s+/).filter(Boolean).length
  return { sha256: sha256Archivo(ruta), palabras }
}

// ── Los verbos ───────────────────────────────────────────────────────────

function generar({ forzar }) {
  const pandoc = versionDePandoc()
  const docs = documentos()
  const lock = leerLockDOCX(RAIZ)
  const salidas = {}
  let cambios = 0

  for (const idioma of IDIOMAS) {
    const doc = docs[idioma]
    const referencia = construirReferencia(idioma)
    const origen = origenDe(doc.markdown, referencia, pandoc)
    const publico = join(RAIZ, DOCX_PUBLICO[idioma])
    const previo = lock?.salidas?.[idioma]

    if (
      !forzar &&
      previo &&
      previo.origen === origen &&
      existsSync(publico) &&
      sha256Archivo(publico) === previo.sha256
    ) {
      salidas[idioma] = previo
      console.log('  · ' + idioma + ': sin cambios · ' + DOCX_PUBLICO[idioma])
      continue
    }

    const compuesto = normalizarPaquete(idioma, componer(idioma, doc, referencia), doc.modelo)
    const problemas = problemasDeDOCX(compuesto, {
      idioma,
      bloques: doc.bloques,
      titulos: doc.modelo.secciones.map((s) => s.titulo),
      textoPDF: textoDelPDF(idioma),
    })
    if (problemas.length > 0) {
      for (const problema of problemas) console.error('  ✗ ' + idioma + ': ' + problema)
      fallar('el DOCX de «' + idioma + '» no pasa el gate; no se promueve')
    }

    mkdirSync(dirname(publico), { recursive: true })
    const temporal = publico + '.tmp'
    copyFileSync(compuesto, temporal)
    renameSync(temporal, publico)
    const medida = medirPublico(idioma)
    salidas[idioma] = { sha256: medida.sha256, origen, palabras: medida.palabras }
    cambios++
    console.log(
      '  ✓ ' +
        idioma +
        ': DOCX promovido · ' +
        medida.palabras +
        ' palabras · ' +
        medida.sha256.slice(0, 12) +
        '…',
    )
  }

  if (cambios > 0 || forzar) {
    escribirLockDOCX(RAIZ, crearLockDOCX({ pandoc, salidas }))
    console.log('cv-docx: lock actualizado · ' + LOCK_CV)
  } else {
    console.log('cv-docx: sin cambios · no se toca public/cv ni el lock')
  }
}

function verificar() {
  const lock = leerLockDOCX(RAIZ)
  if (!lock) fallar('no hay sección «docx» en ' + LOCK_CV + '; ejecuta «just cv-docx»')

  const pandoc = versionDePandoc()
  const docs = documentos()
  const origenes = {}
  const salidas = {}
  for (const idioma of IDIOMAS) {
    const referencia = construirReferencia(idioma)
    origenes[idioma] = origenDe(docs[idioma].markdown, referencia, pandoc)
    salidas[idioma] = medirPublico(idioma)
  }

  const problemas = problemasDeLockDOCX(lock, { pandoc, origenes, salidas })
  for (const idioma of IDIOMAS) {
    const ruta = join(RAIZ, DOCX_PUBLICO[idioma])
    if (!existsSync(ruta)) continue
    const delGate = problemasDeDOCX(ruta, {
      idioma,
      bloques: docs[idioma].bloques,
      titulos: docs[idioma].modelo.secciones.map((s) => s.titulo),
      textoPDF: textoDelPDF(idioma),
    })
    for (const problema of delGate) problemas.push(idioma + ': ' + problema)
  }
  if (problemas.length > 0) {
    for (const problema of problemas) console.error('cv-docx-verificar: ' + problema)
    process.exit(1)
  }

  console.log('cv-docx-verificar: OK · pandoc ' + pandoc)
  for (const idioma of IDIOMAS) {
    const salida = salidas[idioma]
    console.log(
      '  ✓ ' +
        DOCX_PUBLICO[idioma] +
        ' · ' +
        salida.palabras +
        ' palabras · sha256 ' +
        salida.sha256.slice(0, 12) +
        '…',
    )
  }
}

function main() {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    options: { forzar: { type: 'boolean', default: false } },
    allowPositionals: true,
  })
  const verbo = positionals[0]
  if (verbo === 'generar') return generar({ forzar: values.forzar })
  if (verbo === 'lock') return generar({ forzar: true })
  if (verbo === 'verificar') {
    if (values.forzar) {
      console.error('cv-docx: --forzar no aplica a verificar\n\n' + USO)
      process.exit(2)
    }
    return verificar()
  }
  console.error(USO)
  process.exit(2)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
