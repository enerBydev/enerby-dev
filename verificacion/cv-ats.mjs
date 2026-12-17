/**
 * El verificador ATS del CV (CV-11): ¿el PDF que descarga un reclutador se puede
 * leer de verdad, y dice lo mismo que la web?
 *
 * ═══ QUÉ SE MIDE, Y CON QUÉ ═══
 *
 * No se mide «que el PDF se vea bien»: eso ya lo hace el gate del PDF compilado
 * (pruebas/cv-tex-pdf.mjs). Aquí se mide lo que un ATS (y un humano leyendo sin
 * el diseño) sufre cuando el documento miente:
 *
 *   · geometría   pdftotext -bbox y mutool stext: A4, páginas en rango, nada
 *                 fuera de la página, nada a 4 pt, nada blanco, nada solapado.
 *   · texto       pdftotext -raw y -layout + mutool draw -F txt: los TRES tienen
 *                 que leer lo mismo. Un solo extractor es un solo punto ciego.
 *   · fuentes     pdffonts: todas embebidas, ninguna Type 3, todas con Unicode.
 *   · metadatos   pdfinfo y qpdf --json: Title/Author/Subject y /Lang.
 *   · estructura  qpdf --check y qpdf --json: anotaciones /URI e imágenes.
 *   · contenido   content/cv/<idioma>.json campo a campo contra el texto, las
 *                 secciones en orden y el contacto completo.
 *   · paridad     el HTML prerenderizado de /cv y el PDF tienen que contar lo
 *                 mismo; las diferencias permitidas se listan, no se suponen.
 *
 * ═══ LO QUE ESTO NO PROMETE ═══
 *
 * No prueba cómo parsea cada ATS comercial: no hay uno aquí, y fingir su
 * comportamiento con un simulacro sería probar el simulacro. Mide las
 * propiedades que esos parsers necesitan (texto extraíble, orden, fuentes
 * estándar, sin capas raras) y las mide con dos motores independientes.
 *
 * El PDF es un artefacto compilado: si el contenido cambia y el PDF no se
 * regenera, la cobertura campo a campo lo delata (una hoja del JSON que no está
 * en el texto). Eso es el defecto que CV-10 cerró por hash y que aquí se vuelve
 * a medir por contenido.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { COBERTURA_CV, contactoDesdePerfil, hojasDeCV } from '../app/cv/modelo.ts'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** Rango de páginas que este verificador considera un CV. */
export const PAGINAS = { minimo: 1, maximo: 4, aviso: 3 }

/** A4 en puntos PostScript, con la tolerancia de redondeo de los motores. */
export const A4 = { ancho: 595.28, alto: 841.89, tolerancia: 1 }

/** Por debajo de esto un ATS (y un ojo) ya no lee: es texto decorativo. */
export const TAMANO_MINIMO = 6

/** Luminancia a partir de la cual el texto es «casi blanco» sobre papel blanco. */
export const LUMINANCIA_CASI_BLANCO = 0.9

/** Códigos estables: cada uno es una comprobación que una prueba puede exigir. */
export const CODIGOS = [
  'paginas',
  'a4',
  'estructura',
  'fuentes',
  'metadatos',
  'secciones',
  'extractores',
  'contacto',
  'cobertura',
  'texto-invisible',
  'imagenes',
  'uris',
  'keywords',
  'telefono-html',
  'paridad',
]

const ETIQUETAS = {
  paginas: 'páginas',
  a4: 'A4',
  estructura: 'estructura qpdf',
  fuentes: 'fuentes',
  metadatos: 'metadatos',
  secciones: 'secciones y orden',
  extractores: 'extractores de acuerdo',
  contacto: 'contacto y teléfono',
  cobertura: 'cobertura del JSON',
  'texto-invisible': 'texto visible',
  imagenes: 'sin imágenes',
  uris: 'URIs',
  keywords: 'keywords',
  'telefono-html': 'teléfono fuera del HTML',
  paridad: 'paridad web/PDF',
}

const HERRAMIENTAS = ['pdfinfo', 'pdftotext', 'pdffonts', 'mutool', 'qpdf']

// ── Procesos ───────────────────────────────────────────────────────────────

function correr(cmd, args, opciones = {}) {
  try {
    return {
      estado: 0,
      salida: execFileSync(cmd, args, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        // mutool stext de tres páginas pasa de 1 MB: el default corta el proceso.
        maxBuffer: 64 * 1024 * 1024,
        ...opciones,
      }),
    }
  } catch (error) {
    return { estado: error.status ?? -1, salida: `${error.stdout ?? ''}${error.stderr ?? ''}` }
  }
}

const enPath = (cmd) =>
  (process.env.PATH ?? '').split(':').some((dir) => existsSync(join(dir, cmd)))

function exigirHerramientas() {
  const faltan = HERRAMIENTAS.filter((cmd) => !enPath(cmd))
  if (faltan.length > 0) {
    throw new Error(
      `cv-ats: faltan ${faltan.map((c) => `'${c}'`).join(', ')} en PATH; entra con 'nix develop' (flake.nix)`,
    )
  }
}

// ── Texto ──────────────────────────────────────────────────────────────────

/**
 * La forma canónica para comparar: NFC, sin guiones blandos, espacios duros
 * convertidos en normales y toda racha de espacio colapsada. Los saltos de
 * línea del PDF no son información: el mismo dato envuelto en dos líneas tiene
 * que casar con el del JSON, que está en una.
 */
export function normalizarTexto(texto) {
  return String(texto)
    .normalize('NFC')
    .replace(/\u00ad/g, '')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Normaliza y baja a minúsculas para comparar sin depender de mayúsculas. */
export function plegar(texto) {
  return normalizarTexto(texto).toLocaleLowerCase('es')
}

const escaparRegex = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * ¿Está `aguja` en `texto`? Una sola palabra exige límites de palabra («CV» no
 * puede casar dentro de «CCTV»); una frase se busca como subcadena porque el PDF
 * puede partirla en líneas y la normalización ya las juntó.
 */
export function buscar(texto, aguja) {
  const t = plegar(texto)
  const a = plegar(aguja)
  if (!a) return true
  if (/^[\p{L}\p{N}]+$/u.test(a)) {
    return new RegExp(`(^|[^\\p{L}\\p{N}])${escaparRegex(a)}($|[^\\p{L}\\p{N}])`, 'u').test(t)
  }
  return t.includes(a)
}

const recorte = (texto, maximo = 48) => {
  const limpio = normalizarTexto(texto)
  return limpio.length > maximo ? `${limpio.slice(0, maximo - 1)}…` : limpio
}

const ENTIDADES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  middot: '·',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  laquo: '«',
  raquo: '»',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  ntilde: 'ñ',
  Ntilde: 'Ñ',
  uuml: 'ü',
  Uuml: 'Ü',
  iquest: '¿',
  iexcl: '¡',
  deg: '°',
  copy: '©',
  reg: '®',
  euro: '€',
}

function decodificarEntidades(texto) {
  return texto.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z][a-zA-Z0-9]*);/g, (todo, cuerpo) => {
    if (cuerpo.startsWith('#x')) return String.fromCodePoint(Number.parseInt(cuerpo.slice(2), 16))
    if (cuerpo.startsWith('#')) return String.fromCodePoint(Number.parseInt(cuerpo.slice(1), 10))
    return ENTIDADES[cuerpo] ?? todo
  })
}

function desescaparXml(texto) {
  return texto
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, nombre) => ENTIDADES[nombre])
}

/**
 * El texto legible de un HTML prerenderizado.
 *
 * Si hay `<article id="hoja">` se queda SOLO con él: es la hoja del CV, y fuera
 * están la navegación, el botón de descarga y el cambio de idioma, que son
 * diferencias permitidas (la web tiene interfaz, el papel no). Si no hay hoja,
 * cae a `<main>` y, en último caso, al documento entero sin nav/header/footer.
 */
export function textoDeHTML(html) {
  let t = String(html).replace(/<!--[\s\S]*?-->/g, ' ')
  t = t.replace(/<(script|style|svg|template)\b[\s\S]*?<\/\1\s*>/gi, ' ')
  const hoja = t.match(/<article\b[^>]*id=["']hoja["'][^>]*>([\s\S]*?)<\/article>/i)
  const main = t.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)
  if (hoja) t = hoja[1]
  else if (main) t = main[1]
  else t = t.replace(/<(nav|header|footer)\b[\s\S]*?<\/\1\s*>/gi, ' ')
  t = t
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|section|article|tr|ul|ol|dl|dt|dd|blockquote|pre)\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
  return normalizarTexto(decodificarEntidades(t))
}

// ── Lectores de PDF ────────────────────────────────────────────────────────

function leerPdfinfo(ruta) {
  const { estado, salida } = correr('pdfinfo', [ruta])
  const campos = {}
  for (const linea of salida.split('\n')) {
    const m = linea.match(/^([^:]+):\s*(.*)$/)
    if (m) campos[m[1].trim()] = m[2].trim()
  }
  return { estado, campos }
}

/**
 * qpdf --json en su formato v2: los objetos viven en `qpdf[]` con claves
 * `obj:N 0 R`. Los valores son nombres ("/Type"), cadenas ("u:es-MX"),
 * referencias ("12 0 R"), listas o diccionarios.
 */
function leerQpdf(ruta) {
  const { estado, salida } = correr('qpdf', ['--json', ruta])
  if (estado !== 0) return { estado, objetos: new Map(), paginas: [], error: salida }
  const json = JSON.parse(salida)
  const objetos = new Map()
  for (const entrada of json.qpdf ?? []) {
    for (const [clave, valor] of Object.entries(entrada)) {
      if (clave.startsWith('obj:')) objetos.set(clave.slice(4), valor)
    }
  }
  return { estado, objetos, paginas: json.pages ?? [] }
}

const diccionarioDe = (entrada) =>
  entrada?.value ??
  entrada?.stream?.dict ??
  (entrada && typeof entrada === 'object' && !Array.isArray(entrada) ? entrada : null)

/** Resuelve una referencia «N 0 R» a su diccionario, con tope de saltos. */
function resolver(objetos, valor, saltos = 8) {
  let actual = valor
  for (let i = 0; i < saltos && typeof actual === 'string'; i++) {
    if (!/^\d+ \d+ R$/.test(actual)) return actual
    const entrada = objetos.get(actual)
    if (!entrada) return actual
    actual = diccionarioDe(entrada) ?? entrada
  }
  return actual
}

const comoCadena = (valor) => (typeof valor === 'string' ? valor.replace(/^u:/, '') : null)

function catalogoDe(objetos) {
  for (const entrada of objetos.values()) {
    const dict = diccionarioDe(entrada)
    if (dict?.['/Type'] === '/Catalog') return dict
  }
  return null
}

function leerPdffonts(ruta) {
  const { estado, salida } = correr('pdffonts', [ruta])
  const fuentes = []
  for (const linea of salida.split('\n')) {
    if (!linea.trim() || /^-+/.test(linea) || /^name\s/.test(linea)) continue
    const partes = linea.trim().split(/\s+/)
    if (partes.length < 7) continue
    const [nombre] = partes
    fuentes.push({
      nombre,
      tipo: partes.slice(1, -6).join(' '),
      codificacion: partes.at(-6),
      emb: partes.at(-5),
      sub: partes.at(-4),
      uni: partes.at(-3),
    })
  }
  return { estado, fuentes }
}

function extraerTexto(ruta, modo) {
  const esMutool = modo === 'mutool'
  const { estado, salida } = correr(
    esMutool ? 'mutool' : 'pdftotext',
    esMutool ? ['draw', '-F', 'txt', '-o', '-', ruta] : [modo, ruta, '-'],
  )
  return { estado, texto: salida }
}

/**
 * Las cajas de `mutool draw -F stext`: líneas con bbox y tamaño de fuente, y
 * caracteres con color y alfa. `y` crece hacia ABAJO y la página mide lo que
 * declara `<page width height>`.
 */
function leerStext(ruta) {
  const { estado, salida } = correr('mutool', ['draw', '-F', 'stext', '-o', '-', ruta])
  const paginas = []
  if (estado !== 0) return { estado, paginas }
  for (const m of salida.matchAll(/<page\b([^>]*)>([\s\S]*?)<\/page>/g)) {
    const ancho = Number(m[1].match(/width="([0-9.]+)"/)?.[1] ?? 0)
    const alto = Number(m[1].match(/height="([0-9.]+)"/)?.[1] ?? 0)
    const lineas = []
    const chars = []
    for (const l of m[2].matchAll(/<line\b([^>]*)>([\s\S]*?)<\/line>/g)) {
      const bbox = l[1].match(/bbox="([0-9.-]+) ([0-9.-]+) ([0-9.-]+) ([0-9.-]+)"/)
      if (!bbox) continue
      lineas.push({
        texto: desescaparXml(l[1].match(/text="([^"]*)"/)?.[1] ?? ''),
        x0: Number(bbox[1]),
        y0: Number(bbox[2]),
        x1: Number(bbox[3]),
        y1: Number(bbox[4]),
        tamano: Number(l[2].match(/<font\b[^>]*size="([0-9.]+)"/)?.[1] ?? 0),
      })
      for (const c of l[2].matchAll(/<char\b([^>]*)\/>/g)) {
        chars.push({
          color: c[1].match(/color="(#[0-9a-fA-F]{6})"/)?.[1] ?? null,
          alpha: c[1].match(/alpha="(#[0-9a-fA-F]{2})"/)?.[1] ?? null,
        })
      }
    }
    paginas.push({ ancho, alto, lineas, chars })
  }
  return { estado, paginas }
}

/** Las palabras con caja de `pdftotext -bbox`, para medir con un segundo motor. */
function leerBbox(ruta) {
  const { estado, salida } = correr('pdftotext', ['-bbox', ruta, '-'])
  const paginas = []
  if (estado !== 0) return { estado, paginas }
  for (const m of salida.matchAll(
    /<page width="([0-9.]+)" height="([0-9.]+)">([\s\S]*?)<\/page>/g,
  )) {
    const palabras = []
    for (const w of m[3].matchAll(
      /<word xMin="([0-9.-]+)" yMin="([0-9.-]+)" xMax="([0-9.-]+)" yMax="([0-9.-]+)">([\s\S]*?)<\/word>/g,
    )) {
      palabras.push({
        x0: Number(w[1]),
        y0: Number(w[2]),
        x1: Number(w[3]),
        y1: Number(w[4]),
        texto: desescaparXml(w[5]),
      })
    }
    paginas.push({ ancho: Number(m[1]), alto: Number(m[2]), palabras })
  }
  return { estado, paginas }
}

/**
 * Los glifos que mutool DIBUJA, con posición, tamaño y color, vía
 * `mutool draw -F trace`.
 *
 * Existe porque los extractores de TEXTO tiran lo que no cabe en la página y
 * funden lo que se dibuja dos veces en la misma posición: medido con un PDF
 * sintético, ni `pdftotext -bbox` ni `mutool stext` ven el texto en x=650 ni la
 * viñeta duplicada. Un verificador que solo mira lo extraído no puede ver eso, y
 * es exactamente lo que un ATS sufre: el papel parece bien y el texto no está.
 */
function leerTrace(ruta) {
  const { estado, salida } = correr('mutool', ['draw', '-F', 'trace', '-o', '-', ruta])
  const paginas = []
  if (estado !== 0) return { estado, paginas }
  let pagina = null
  let color = null
  let tamano = 0
  // La matriz de texto → dispositivo del `fill_text` actual: los `<g>` vienen en
  // espacio de texto y sin aplicarla se leen posiciones que no son las del papel
  // (medido: el nombre real salía en y=-5 y x=-32).
  let matriz = [1, 0, 0, 1, 0, 0]
  for (const m of salida.matchAll(
    /<page\b([^>]*)>|<fill_text\b([^>]*)>|<span\b([^>]*)>|<g\b([^>]*)\/>/g,
  )) {
    if (m[1] !== undefined) {
      const caja = m[1].match(/mediabox="([0-9.-]+) ([0-9.-]+) ([0-9.-]+) ([0-9.-]+)"/)
      pagina = {
        x0: Number(caja?.[1] ?? 0),
        y0: Number(caja?.[2] ?? 0),
        x1: Number(caja?.[3] ?? 0),
        y1: Number(caja?.[4] ?? 0),
        glifos: [],
      }
      paginas.push(pagina)
    } else if (m[2] !== undefined) {
      color = m[2].match(/color="([^"]*)"/)?.[1] ?? null
      const nums = m[2]
        .match(/transform="([^"]*)"/)?.[1]
        ?.trim()
        .split(/\s+/)
        .map(Number)
      if (nums?.length === 6 && nums.every((n) => Number.isFinite(n))) matriz = nums
    } else if (m[3] !== undefined) {
      tamano = Number(m[3].match(/trm="([0-9.-]+)/)?.[1] ?? 0)
    } else if (m[4] !== undefined && pagina) {
      const x = m[4].match(/\sx="([0-9.-]+)"/)?.[1]
      const y = m[4].match(/\sy="([0-9.-]+)"/)?.[1]
      if (x !== undefined && y !== undefined) {
        const [a, b, c, d, e, f] = matriz
        const xDispositivo = a * Number(x) + c * Number(y) + e
        const yArriba = b * Number(x) + d * Number(y) + f
        pagina.glifos.push({
          unicode: desescaparXml(m[4].match(/unicode="([^"]*)"/)?.[1] ?? ''),
          x: xDispositivo,
          y: pagina.y1 - yArriba,
          tamano,
          color,
        })
      }
    }
  }
  return { estado, paginas }
}

// ── Contenido del CV ──────────────────────────────────────────────────────

/**
 * Los rótulos de sección en el orden del documento impreso, tal y como los
 * ordena el modelo: perfil, destacados, experiencia, habilidades, blandas,
 * formación, cursos (si hay), idiomas y adicional.
 */
export function seccionesEsperadas(cv) {
  const e = cv?.etiquetas ?? {}
  const lista = [e.perfil, e.destacados, e.experiencia, e.habilidades, e.blandas, e.formacion]
  if (Array.isArray(cv?.cursos) && cv.cursos.length > 0) lista.push(e.cursos)
  lista.push(e.idiomas, e.adicional)
  return lista.filter((s) => typeof s === 'string' && s.trim())
}

/**
 * ¿Es un rótulo de una sección que el documento omite por estar vacía?
 *
 * `etiquetas.cursos` solo se pinta si hay cursos: el modelo omite la sección
 * entera cuando la lista está vacía (app/cv/modelo.ts). Sin esto, la cobertura
 * exigiría un rótulo que el documento no debe tener, y la paridad lo exigiría
 * en los dos documentos a la vez.
 */
function rotuloDeSeccionVacia(ruta, cv) {
  return ruta === 'etiquetas.cursos' && !(Array.isArray(cv?.cursos) && cv.cursos.length > 0)
}

function coincidePatron(patron, ruta) {
  const p = patron.split('.')
  const r = ruta.split('.')
  return p.length === r.length && p.every((segmento, i) => segmento === '*' || segmento === r[i])
}

/** La clase de cobertura de una hoja del JSON, con su justificación. */
export function clasificarHoja(ruta) {
  const encontradas = COBERTURA_CV.filter((e) => coincidePatron(e.patron, ruta))
  if (encontradas.length === 0) return { clase: 'sin-clasificar', justificacion: '' }
  if (encontradas.length > 1) {
    return { clase: 'ambigua', justificacion: encontradas.map((e) => e.patron).join(', ') }
  }
  return encontradas[0]
}

// ── Utilidades de medición ────────────────────────────────────────────────

const luminancia = (hex) => {
  const n = Number.parseInt(hex.slice(1), 16)
  const r = (n >> 16) & 0xff
  const g = (n >> 8) & 0xff
  const b = n & 0xff
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

const area = (c) => Math.max(0, c.x1 - c.x0) * Math.max(0, c.y1 - c.y0)
const areaInterseccion = (a, b) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) *
  Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0))
const fueraDe = (c, ancho, alto, tolerancia = A4.tolerancia) =>
  c.x0 < -tolerancia || c.y0 < -tolerancia || c.x1 > ancho + tolerancia || c.y1 > alto + tolerancia

// ── El verificador ────────────────────────────────────────────────────────

/**
 * Verifica un PDF y devuelve el resultado. No lanza por un defecto del PDF: los
 * defectos se acumulan en `fallos` para que una prueba pueda exigir el conjunto
 * exacto. Solo lanza si falta una herramienta del toolchain.
 *
 * @param {string} rutaPDF
 * @param {{
 *   idioma?: 'es'|'en',
 *   etiqueta?: string,
 *   contenido?: object|null,
 *   contacto?: {nombre?: string, correo?: string, telefono?: string, ubicacion?: string, enlaces?: string[]}|null,
 *   secciones?: string[]|null,
 *   html?: string|null,
 *   paginas?: {minimo?: number, maximo?: number, aviso?: number, declaradas?: number|null},
 * }} opciones
 */
export function verificarPDF(rutaPDF, opciones = {}) {
  exigirHerramientas()
  const idioma = opciones.idioma ?? 'es'
  const fallos = []
  const avisos = []
  const buenos = {}
  const mal = (codigo, mensaje) => fallos.push({ codigo, mensaje })
  const avisar = (mensaje) => avisos.push(mensaje)
  const ruta = resolve(rutaPDF)

  const info = leerPdfinfo(ruta)
  const qpdf = leerQpdf(ruta)
  const fuentes = leerPdffonts(ruta)
  const raw = extraerTexto(ruta, '-raw')
  const layout = extraerTexto(ruta, '-layout')
  const mutool = extraerTexto(ruta, 'mutool')
  const stext = leerStext(ruta)
  const bbox = leerBbox(ruta)
  const trace = leerTrace(ruta)

  const textoRaw = raw.texto
  const textos = { '-raw': raw.texto, '-layout': layout.texto, mutool: mutool.texto }

  // ── Estructura qpdf ─────────────────────────────────────────────────────
  const check = correr('qpdf', ['--check', ruta])
  if (check.estado !== 0) {
    mal('estructura', `qpdf --check sale ${check.estado}: ${recorte(check.salida, 140)}`)
  }
  if (qpdf.estado !== 0) {
    mal('estructura', `qpdf --json no pudo leer el PDF: ${recorte(qpdf.error ?? '', 140)}`)
  }
  if (!fallos.some((f) => f.codigo === 'estructura')) {
    buenos.estructura = 'qpdf --check sin errores'
  }

  // ── Páginas ────────────────────────────────────────────────────────────
  const rango = { ...PAGINAS, ...(opciones.paginas ?? {}) }
  const paginas = Number.parseInt(info.campos.Pages ?? '', 10)
  if (!Number.isInteger(paginas)) {
    mal('paginas', 'pdfinfo no declara un número de páginas')
  } else {
    if (paginas < rango.minimo || paginas > rango.maximo) {
      mal('paginas', `${paginas} páginas fuera del rango ${rango.minimo}..${rango.maximo}`)
    }
    if (paginas > rango.aviso) {
      avisar(
        `${paginas} páginas (> ${rango.aviso}): un ATS lo parte y un reclutador no lo lee entero`,
      )
    }
    if (rango.declaradas != null && paginas !== rango.declaradas) {
      mal('paginas', `${paginas} páginas, pero el lock declara ${rango.declaradas}`)
    }
    if (stext.paginas.length > 0 && stext.paginas.length !== paginas) {
      mal('paginas', `pdfinfo cuenta ${paginas} y mutool ve ${stext.paginas.length}`)
    }
    buenos.paginas = `${paginas} páginas (rango ${rango.minimo}..${rango.maximo})`
  }

  // ── A4 ────────────────────────────────────────────────────────────────
  const tamanos = stext.paginas.length > 0 ? stext.paginas : bbox.paginas
  if (tamanos.length === 0) {
    mal('a4', 'ningún extractor devolvió geometría de página')
  } else {
    const malas = tamanos
      .map((p, i) => ({ i: i + 1, ancho: p.ancho, alto: p.alto }))
      .filter(
        (p) =>
          Math.abs(p.ancho - A4.ancho) > A4.tolerancia ||
          Math.abs(p.alto - A4.alto) > A4.tolerancia,
      )
    if (malas.length > 0) {
      mal('a4', malas.map((p) => `página ${p.i}: ${p.ancho} x ${p.alto}`).join('; '))
    } else {
      buenos.a4 = `${A4.ancho} x ${A4.alto} en ${tamanos.length} páginas`
    }
  }

  // ── Fuentes ───────────────────────────────────────────────────────────
  if (fuentes.estado !== 0) {
    mal('fuentes', 'pdffonts no pudo leer el PDF')
  } else {
    for (const f of fuentes.fuentes) {
      if (f.emb !== 'yes') mal('fuentes', `«${f.nombre}» (${f.tipo}) no está embebida`)
      if (/type\s*3/i.test(f.tipo)) {
        mal('fuentes', `«${f.nombre}» es Type 3: glifos dibujados, no texto fiable`)
      }
      if (f.uni !== 'yes') mal('fuentes', `«${f.nombre}» no declara mapa Unicode (ToUnicode)`)
    }
    if (!fallos.some((f) => f.codigo === 'fuentes')) {
      buenos.fuentes = `${fuentes.fuentes.length} fuentes, todas embebidas, sin Type 3 y con Unicode`
    }
  }

  // ── Metadatos ─────────────────────────────────────────────────────────
  const catalogo = qpdf.estado === 0 ? catalogoDe(qpdf.objetos) : null
  const lang = comoCadena(catalogo?.['/Lang'])
  for (const campo of ['Title', 'Author', 'Subject']) {
    if (!info.campos[campo]) mal('metadatos', `falta /${campo} en el diccionario de información`)
  }
  if (qpdf.estado === 0) {
    if (!lang) mal('metadatos', 'el catálogo no declara /Lang')
    else if (!/^[a-z]{2}(-[A-Z]{2})?$/.test(lang)) {
      mal('metadatos', `/Lang «${lang}» no es un código BCP 47 de dos niveles`)
    } else if (!lang.toLowerCase().startsWith(idioma)) {
      mal('metadatos', `/Lang «${lang}» no corresponde al idioma «${idioma}»`)
    }
  }
  if (!fallos.some((f) => f.codigo === 'metadatos')) {
    buenos.metadatos = `Title/Author/Subject${lang ? ` · /Lang ${lang}` : ''}`
  }

  // ── Secciones y extractores ───────────────────────────────────────────
  const secciones = opciones.secciones ?? []
  /**
   * Primera aparición de cada sección. La primera y no la última: un rótulo
   * repetido (una cabecera corriente, un índice) no debe mover el ancla.
   */
  const posiciones = (texto) => {
    const t = plegar(texto)
    return secciones.map((s) => t.indexOf(plegar(s)))
  }
  const ordenDe = (pos) =>
    secciones
      .map((s, i) => ({ s, i: pos[i] }))
      .filter((x) => x.i >= 0)
      .sort((a, b) => a.i - b.i)
      .map((x) => x.s)
      .join(' > ')
  if (secciones.length > 0) {
    const enRaw = posiciones(textoRaw)
    const faltan = secciones.filter((_, i) => enRaw[i] < 0)
    const fueraDeOrden = []
    let anterior = -1
    secciones.forEach((s, i) => {
      if (enRaw[i] < 0) return
      if (enRaw[i] < anterior) fueraDeOrden.push(s)
      anterior = enRaw[i]
    })
    if (faltan.length > 0) mal('secciones', `no aparecen en el PDF: ${faltan.join(', ')}`)
    if (fueraDeOrden.length > 0) mal('secciones', `fuera de orden: ${fueraDeOrden.join(', ')}`)
    if (faltan.length === 0 && fueraDeOrden.length === 0) {
      buenos.secciones = `${secciones.length} secciones en orden`
    }
    // Los otros extractores no juzgan si el orden es el BUENO (eso es
    // «secciones»): juzgan que no DISCREPEN del primero. Si los tres ven lo
    // mismo mal ordenado, el fallo es de contenido; si no coinciden entre sí, el
    // orden de lectura es ambiguo y eso es un fallo propio.
    const firmaRaw = enRaw.map((i) => (i < 0 ? 'falta' : 'visto'))
    const ordenRaw = ordenDe(enRaw)
    for (const [nombre, texto] of Object.entries({
      '-layout': layout.texto,
      mutool: mutool.texto,
    })) {
      const pos = posiciones(texto)
      const firma = pos.map((i) => (i < 0 ? 'falta' : 'visto'))
      const orden = ordenDe(pos)
      if (firma.join() !== firmaRaw.join() || orden !== ordenRaw) {
        mal('extractores', `${nombre} lee «${orden}»; -raw lee «${ordenRaw}»`)
      }
    }
    if (!fallos.some((f) => f.codigo === 'extractores')) {
      buenos.extractores = '-raw, -layout y mutool coinciden'
    }
  } else {
    avisar('secciones: saltado (no se pasó la lista esperada)')
  }

  // ── Contacto ─────────────────────────────────────────────────────────
  const contacto = opciones.contacto ?? null
  if (!contacto) {
    avisar('contacto: saltado (no se pasó)')
  } else {
    const campos = {
      nombre: contacto.nombre,
      correo: contacto.correo,
      teléfono: contacto.telefono,
      ubicación: contacto.ubicacion,
      ...Object.fromEntries((contacto.enlaces ?? []).map((e, i) => [`enlace[${i}]`, e])),
    }
    for (const [campo, valor] of Object.entries(campos)) {
      if (!valor) continue
      for (const [nombre, texto] of Object.entries(textos)) {
        if (!buscar(texto, valor)) {
          mal('contacto', `${campo} «${recorte(valor)}» no aparece en la extracción ${nombre}`)
        }
      }
    }
    if (!fallos.some((f) => f.codigo === 'contacto')) {
      buenos.contacto = `${Object.values(campos).filter(Boolean).length} datos en los 3 extractores`
    }
  }

  // ── Cobertura campo a campo ────────────────────────────────────────────
  const contenido = opciones.contenido ?? null
  if (!contenido) {
    avisar('cobertura: saltado (no se pasó el JSON del CV)')
  } else {
    const resumen = { visible: 0, estructura: 0, i18n: 0, omitida: 0 }
    for (const hoja of hojasDeCV(contenido)) {
      const clase = clasificarHoja(hoja.ruta)
      if (clase.clase === 'sin-clasificar' || clase.clase === 'ambigua') {
        mal(
          'cobertura',
          `«${hoja.ruta}» ${
            clase.clase === 'ambigua'
              ? `casa con varios patrones: ${clase.justificacion}`
              : 'sin clasificar en COBERTURA_CV'
          }`,
        )
        continue
      }
      if (clase.clase === 'visible') {
        if (rotuloDeSeccionVacia(hoja.ruta, contenido)) {
          resumen.omitida++
          continue
        }
        const valor = hoja.valor
        const texto =
          typeof valor === 'string' ? valor : typeof valor === 'number' ? String(valor) : null
        if (texto === null || !texto.trim()) {
          resumen.omitida++
          continue
        }
        if (!buscar(textoRaw, texto)) {
          mal('cobertura', `«${hoja.ruta}» = «${recorte(texto)}» está en el JSON y no en el PDF`)
        } else resumen.visible++
      } else {
        resumen[clase.clase]++
      }
    }
    buenos.cobertura = `${resumen.visible} visibles · ${resumen.estructura} estructura · ${resumen.i18n} i18n · ${resumen.omitida} omitidas`
  }

  // ── Texto visible: tamaño, color, caja y solapes ──────────────────────
  if (stext.estado !== 0 || bbox.estado !== 0 || trace.estado !== 0) {
    const cual = [
      stext.estado !== 0 ? 'mutool stext' : '',
      bbox.estado !== 0 ? 'pdftotext -bbox' : '',
      trace.estado !== 0 ? 'mutool trace' : '',
    ].filter(Boolean)
    mal(
      'texto-invisible',
      `${cual.join(', ')} no pudo leer el PDF: no se puede afirmar nada del texto`,
    )
  } else {
    const pequenos = []
    const cajas = []
    const blancos = []
    const transparentes = []
    for (const [i, p] of stext.paginas.entries()) {
      for (const l of p.lineas) {
        if (l.tamano < TAMANO_MINIMO) {
          pequenos.push(`p${i + 1} «${recorte(l.texto)}» a ${l.tamano} pt`)
        }
        if (fueraDe(l, p.ancho, p.alto)) cajas.push(`p${i + 1} «${recorte(l.texto)}»`)
      }
      for (const c of p.chars) {
        if (c.color && luminancia(c.color) >= LUMINANCIA_CASI_BLANCO) blancos.push(c.color)
        if (c.alpha && Number.parseInt(c.alpha.slice(1), 16) < 0x80) transparentes.push(c.alpha)
      }
      for (let a = 0; a < p.lineas.length; a++) {
        for (let b = a + 1; b < p.lineas.length; b++) {
          const A = p.lineas[a]
          const B = p.lineas[b]
          const textoA = normalizarTexto(A.texto)
          if (!textoA || textoA !== normalizarTexto(B.texto)) continue
          const menor = Math.min(area(A), area(B))
          if (menor > 0 && areaInterseccion(A, B) > 0.3 * menor) {
            cajas.push(`p${i + 1} «${recorte(A.texto)}» DUPLICADO`)
          }
        }
      }
    }
    for (const w of bbox.paginas.flatMap((p, i) =>
      p.palabras.map((v) => ({ ...v, i: i + 1, ancho: p.ancho, alto: p.alto })),
    )) {
      if (fueraDe(w, w.ancho, w.alto)) cajas.push(`p${w.i} bbox «${recorte(w.texto)}»`)
    }
    // Lo que los extractores tiran: glifos fuera de la caja de la página y
    // glifos dibujados dos veces en la misma posición. stext y -bbox no lo ven
    // porque su trabajo es devolver texto legible, no todo lo dibujado.
    for (const [i, p] of trace.paginas.entries()) {
      const fueraDeCaja = p.glifos.filter(
        (g) =>
          g.x < p.x0 - A4.tolerancia ||
          g.x > p.x1 + A4.tolerancia ||
          g.y < p.y0 - A4.tolerancia ||
          g.y > p.y1 + A4.tolerancia,
      )
      if (fueraDeCaja.length > 0) {
        const g = fueraDeCaja[0]
        cajas.push(
          `p${i + 1} trace «${recorte(fueraDeCaja.map((v) => v.unicode).join(''))}» en (${g.x}, ${g.y})`,
        )
      }
      const vistos = new Map()
      for (const g of p.glifos) {
        const clave = `${g.unicode}|${g.x.toFixed(1)}|${g.y.toFixed(1)}|${g.tamano}`
        vistos.set(clave, (vistos.get(clave) ?? 0) + 1)
      }
      const repetidos = [...vistos.entries()].filter(([, n]) => n > 1)
      if (repetidos.length > 0) {
        const [clave, n] = repetidos[0]
        cajas.push(
          `p${i + 1} trace ${repetidos.length} glifos repetidos en la misma posición (p. ej. «${clave.split('|')[0]}» x${n})`,
        )
      }
    }
    if (pequenos.length > 0) {
      mal(
        'texto-invisible',
        `${pequenos.length} líneas por debajo de ${TAMANO_MINIMO} pt: ${pequenos.slice(0, 4).join('; ')}`,
      )
    }
    if (cajas.length > 0) {
      mal(
        'texto-invisible',
        `${cajas.length} fuera de página o solapadas: ${cajas.slice(0, 4).join('; ')}`,
      )
    }
    if (blancos.length > 0) {
      mal('texto-invisible', `${blancos.length} caracteres casi blancos (p. ej. ${blancos[0]})`)
    }
    if (transparentes.length > 0) {
      mal(
        'texto-invisible',
        `${transparentes.length} caracteres transparentes (alfa ${transparentes[0]})`,
      )
    }
    if (!fallos.some((f) => f.codigo === 'texto-invisible')) {
      buenos['texto-invisible'] = 'sin texto blanco, diminuto, fuera de página ni duplicado'
    }
  }

  // ── Imágenes, URIs y acciones ─────────────────────────────────────────
  if (qpdf.estado === 0) {
    const referenciadas = new Set()
    for (const p of qpdf.paginas) for (const ref of p.images ?? []) referenciadas.add(ref)
    let objetosImagen = 0
    for (const entrada of qpdf.objetos.values()) {
      if (diccionarioDe(entrada)?.['/Subtype'] === '/Image') objetosImagen++
    }
    const imagenes = Math.max(referenciadas.size, objetosImagen)
    if (imagenes > 0) {
      mal(
        'imagenes',
        `${imagenes} imagen(es) en el PDF: un ATS no las lee y el texto que sustituyan se pierde`,
      )
    } else {
      buenos.imagenes = 'ninguna imagen'
    }

    const uris = new Set()
    let accionesJS = 0
    for (const entrada of qpdf.objetos.values()) {
      const dict = diccionarioDe(entrada)
      if (!dict) continue
      const directa = comoCadena(dict['/URI'])
      if (directa) uris.add(directa)
      const accion = diccionarioDe(resolver(qpdf.objetos, dict['/A']))
      const enAccion = comoCadena(accion?.['/URI'])
      if (enAccion) uris.add(enAccion)
      if (dict['/S'] === '/JavaScript' || accion?.['/S'] === '/JavaScript') accionesJS++
    }
    for (const uri of uris) {
      let protocolo = null
      try {
        protocolo = new URL(uri).protocol
      } catch {
        protocolo = null
      }
      if (!protocolo) mal('uris', `«${recorte(uri)}» no es una URI absoluta`)
      else if (!['http:', 'https:', 'mailto:'].includes(protocolo)) {
        mal('uris', `«${recorte(uri)}» usa ${protocolo}: solo se admiten http, https o mailto`)
      }
    }
    if (accionesJS > 0) mal('uris', `${accionesJS} acción(es) JavaScript en el PDF`)
    if (!fallos.some((f) => f.codigo === 'uris')) {
      buenos.uris = `${uris.size} URIs, todas http/https/mailto y sin JavaScript`
    }
  }

  // ── Keywords: las que no se ven, fuera ───────────────────────────────
  // Unas pocas palabras describen QUÉ ES el documento, no qué contiene: «CV» no
  // tiene por qué salir impreso. Se eximen por nombre y se dice; cualquier otra
  // («Kubernetes», «liderazgo») tiene que estar visible.
  const EXENTAS = new Set(['cv', 'resume', 'curriculum', 'curriculum vitae'])
  const keywords = (info.campos.Keywords ?? '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean)
  if (keywords.length === 0) {
    buenos.keywords = 'sin keywords en metadatos'
  } else {
    for (const k of keywords) {
      if (EXENTAS.has(plegar(k))) {
        avisar(`keyword «${k}»: describe el tipo de documento, exenta de visibilidad`)
      } else if (!buscar(textoRaw, k)) {
        mal('keywords', `«${k}» está en los metadatos y no aparece en el texto visible`)
      }
    }
    if (!fallos.some((f) => f.codigo === 'keywords')) {
      buenos.keywords = `${keywords.length} keywords, todas visibles o exentas`
    }
  }

  // ── HTML indexable y paridad ─────────────────────────────────────────
  const html = opciones.html ?? null
  if (html === null) {
    avisar('HTML y paridad: saltado (no hay dist/; ejecuta `just build`)')
  } else {
    const textoHTML = textoDeHTML(html)
    if (contacto?.telefono) {
      const digitos = contacto.telefono.replace(/\D/g, '')
      const grupos = [
        digitos.slice(0, 2),
        digitos.slice(2, 5),
        digitos.slice(5, 8),
        digitos.slice(8),
      ]
      const sep = '[\\s.\\-‑–—]*'
      const conPais = `\\+?${grupos[0]}${sep}${grupos[1]}${sep}${grupos[2]}${sep}${grupos[3]}`
      const sinPais = grupos.slice(1).join(sep)
      const patron = new RegExp(`(?:${conPais}|${sinPais})`)
      const soloDigitos = html.replace(/\D/g, '')
      if (patron.test(html) || patron.test(textoHTML) || soloDigitos.includes(digitos.slice(-10))) {
        mal(
          'telefono-html',
          'el teléfono aparece en el HTML indexable; solo se pinta con ?imprimir=1',
        )
      } else {
        buenos['telefono-html'] = 'el teléfono no está en el HTML indexable'
      }
    } else {
      avisar('teléfono fuera del HTML: saltado (no se pasó el teléfono)')
    }
    const paridad = revisarParidad({
      textoPDF: textoRaw,
      textoHTML,
      secciones,
      contenido,
      telefono: contacto?.telefono ?? null,
    })
    for (const problema of paridad.fallos) mal('paridad', problema)
    for (const nota of paridad.avisos) avisar(`paridad: ${nota}`)
    if (!fallos.some((f) => f.codigo === 'paridad')) {
      buenos.paridad = 'mismas secciones, mismas hojas visibles y ningún token exclusivo del PDF'
    }
  }

  return {
    ok: fallos.length === 0,
    archivo: opciones.etiqueta ?? rutaPDF,
    idioma,
    fallos,
    avisos,
    medidas: buenos,
  }
}

// ── Paridad web/PDF ───────────────────────────────────────────────────────

const PALABRAS_VACIAS = new Set([
  'para',
  'como',
  'este',
  'esta',
  'esto',
  'con',
  'por',
  'del',
  'las',
  'los',
  'una',
  'uno',
  'que',
  'sus',
  'mas',
  'más',
  'the',
  'and',
  'for',
  'with',
  'from',
  'this',
  'that',
  'are',
  'was',
  'were',
  'will',
  'not',
  'you',
  'your',
  'all',
  'can',
  'has',
  'have',
  'been',
  'they',
  'their',
  'when',
  'what',
  'which',
  'who',
  'how',
  'its',
  'our',
  'out',
  'one',
  'two',
  'also',
  'into',
  'than',
  'then',
  'them',
  'these',
  'those',
  'over',
  'such',
  'only',
  'own',
  'same',
  'some',
  'very',
  'just',
  'but',
  'his',
  'her',
  'she',
  'him',
  'via',
  'per',
  'entre',
  'sobre',
  'desde',
  'hasta',
  'donde',
  'cuando',
  'mismo',
  'misma',
  'toda',
  'todo',
  'todos',
  'todas',
])

function tokens(texto) {
  const set = new Set()
  for (const t of plegar(texto).match(/[\p{L}][\p{L}\p{N}+#._/-]*/gu) ?? []) {
    const limpio = t.replace(/[._/-]+$/, '')
    if (limpio.length >= 4 && !PALABRAS_VACIAS.has(limpio) && !/^\d+$/.test(limpio)) set.add(limpio)
  }
  return set
}

/**
 * Compara el PDF con el HTML prerenderizado de /cv.
 *
 * Se juzga la dirección que hace daño: algo que el PDF afirma y la web no
 * tiene es un PDF viejo o una web rota. Al revés (texto solo en la web) se
 * informa como aviso, porque la web tiene interfaz que el papel no: navegación,
 * botón de descarga y cambio de idioma. El teléfono es la diferencia permitida
 * al contrario: vive en el PDF y no en la página indexable, a propósito.
 */
export function revisarParidad({
  textoPDF,
  textoHTML,
  secciones = [],
  contenido = null,
  telefono = null,
}) {
  const fallos = []
  const avisos = []
  const pdf = plegar(textoPDF)
  const web = plegar(textoHTML)

  // 1 · Las secciones que el PDF trae tienen que estar en la web, en el mismo orden.
  const enPDF = secciones.map((s) => ({ s, i: pdf.indexOf(plegar(s)) })).filter((x) => x.i >= 0)
  const enWeb = enPDF.map((x) => ({ s: x.s, i: web.indexOf(plegar(x.s)) }))
  for (const x of enWeb) {
    if (x.i < 0) fallos.push(`la sección «${x.s}» está en el PDF y no en la web`)
  }
  const ordenadas = enWeb.filter((x) => x.i >= 0)
  for (let i = 1; i < ordenadas.length; i++) {
    if (ordenadas[i].i < ordenadas[i - 1].i) {
      fallos.push(
        `en la web «${ordenadas[i].s}» va antes que «${ordenadas[i - 1].s}»; el PDF las ordena al revés`,
      )
      break
    }
  }

  // 2 · Cada hoja visible del JSON tiene que salir también en la web: es la
  //     misma afirmación que la cobertura, contra el otro documento.
  if (contenido) {
    for (const hoja of hojasDeCV(contenido)) {
      if (clasificarHoja(hoja.ruta).clase !== 'visible') continue
      if (rotuloDeSeccionVacia(hoja.ruta, contenido)) continue
      const valor = hoja.valor
      const texto =
        typeof valor === 'string' ? valor : typeof valor === 'number' ? String(valor) : null
      if (texto === null || !texto.trim()) continue
      if (!buscar(textoHTML, texto)) {
        fallos.push(`«${hoja.ruta}» sale en el PDF y no en la web: «${recorte(texto)}»`)
      }
    }
  }

  // 3 · Tokens: el PDF no puede decir nada que la web no diga.
  const digitosTelefono = telefono ? telefono.replace(/\D/g, '') : ''
  const tokensPDF = tokens(textoPDF)
  const tokensWeb = tokens(textoHTML)
  const soloPDF = [...tokensPDF].filter(
    (t) =>
      !tokensWeb.has(t) && !(digitosTelefono && /^\d+$/.test(t) && digitosTelefono.includes(t)),
  )
  if (soloPDF.length > 0) {
    fallos.push(
      `tokens en el PDF que no están en la web: ${soloPDF.slice(0, 12).join(', ')}${
        soloPDF.length > 12 ? ` (+${soloPDF.length - 12})` : ''
      }`,
    )
  }
  const soloWeb = [...tokensWeb].filter((t) => !tokensPDF.has(t))
  if (soloWeb.length > 0) {
    avisos.push(
      `${soloWeb.length} tokens solo en la web (interfaz o variantes): ${soloWeb.slice(0, 10).join(', ')}`,
    )
  }
  return { fallos, avisos }
}

// ── CLI ──────────────────────────────────────────────────────────────────

function leerJson(ruta) {
  return JSON.parse(readFileSync(resolve(RAIZ, ruta), 'utf8'))
}

function existe(ruta) {
  return existsSync(resolve(RAIZ, ruta))
}

function htmlDe(idioma, ruta) {
  if (ruta) return readFileSync(resolve(ruta), 'utf8')
  const candidato = idioma === 'es' ? 'dist/cv/index.html' : 'dist/cv/en/index.html'
  return existe(candidato) ? readFileSync(resolve(RAIZ, candidato), 'utf8') : null
}

function imprimir(resultado) {
  console.log(`\n${resultado.archivo}  (${resultado.idioma})`)
  for (const codigo of CODIGOS) {
    const propios = resultado.fallos.filter((f) => f.codigo === codigo)
    const bueno = resultado.medidas[codigo]
    const marca = propios.length > 0 ? 'MAL' : bueno ? 'OK ' : '-- '
    const detalle = propios.length > 0 ? propios.map((f) => f.mensaje).join('; ') : (bueno ?? '')
    console.log(`  ${ETIQUETAS[codigo].padEnd(24)} ${marca} ${detalle}`)
  }
  for (const aviso of resultado.avisos) console.log(`  · ${aviso}`)
}

function main() {
  const { values } = parseArgs({
    options: {
      pdf: { type: 'string' },
      idioma: { type: 'string' },
      html: { type: 'string' },
      'sin-html': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  })
  const casos = values.pdf
    ? [{ pdf: values.pdf, idioma: values.idioma ?? 'es' }]
    : [
        { pdf: 'public/cv/enerby-cv-es.pdf', idioma: 'es' },
        { pdf: 'public/cv/enerby-cv-en.pdf', idioma: 'en' },
      ]
  const lock = existe('content/cv/lock.json') ? leerJson('content/cv/lock.json') : null
  const resultados = casos.map((caso) => {
    const cv = leerJson(`content/cv/${caso.idioma}.json`)
    const contacto = contactoDesdePerfil(caso.idioma)
    return verificarPDF(resolve(RAIZ, caso.pdf), {
      idioma: caso.idioma,
      etiqueta: caso.pdf,
      contenido: cv,
      contacto: {
        nombre: contacto.nombre,
        correo: contacto.email,
        telefono: contacto.telefono,
        ubicacion: contacto.ubicacion,
        enlaces: contacto.enlaces.map((e) => e.texto),
      },
      secciones: seccionesEsperadas(cv),
      html: values['sin-html'] ? null : htmlDe(caso.idioma, values.html),
      paginas: { declaradas: lock?.pdf?.salidas?.[caso.idioma]?.paginas ?? null },
    })
  })
  if (values.json) console.log(JSON.stringify(resultados, null, 2))
  else resultados.forEach(imprimir)
  const fallos = resultados.reduce((n, r) => n + r.fallos.length, 0)
  console.log(fallos === 0 ? '\nCV-ATS: todo en orden' : `\nCV-ATS: ${fallos} problemas`)
  process.exit(fallos === 0 ? 0 : 1)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
