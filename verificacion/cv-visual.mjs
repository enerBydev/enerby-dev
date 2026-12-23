#!/usr/bin/env node
/**
 * El gate VISUAL del CV: renderiza cada página a PNG y mide la mancha.
 *
 * ═══ POR QUÉ EXISTE ═══
 *
 * Los demás gates del CV son textuales o estructurales (fuentes, metadatos,
 * extracción, texto invisible). Ninguno mira la PÁGINA: por eso un diseño
 * apretado, con viñetas pegadas al texto o una cabecera desequilibrada, pasó
 * todos los gates sin que nadie lo notara. El ojo tiene que poder ver, y lo
 * que se ve tiene que quedar archivado junto al PDF.
 *
 * Hace dos cosas y ninguna sustituye a la otra:
 *
 *   1. Renderiza cada página a PNG (pdftoppm) en build/cv-visual/ para
 *      revisión humana. Es un artefacto de revisión: no se versiona.
 *   2. Mide la mancha con pdftotext -bbox: márgenes reales por página, número
 *      de palabras y palabras fuera de la página. Lo segundo SÍ es un gate:
 *      un texto que cae fuera del papel es un defecto, no un estilo.
 *
 *   just cv-visual               # ES y EN, 110 dpi
 *   just cv-visual --idioma en   # uno solo
 *   just cv-visual --dpi 150     # más resolución para mirar
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')

/** A4 en puntos PostScript (72 por pulgada). */
export const A4 = { ancho: 595.28, alto: 841.89 }

export const PDFS = {
  es: 'public/cv/enerby-cv-es.pdf',
  en: 'public/cv/enerby-cv-en.pdf',
}

/** Menos de este margen (mm) es un defecto: el contenido roza el borde. */
export const MARGEN_MINIMO_MM = 5

const ptAMm = (pt) => (pt / 72) * 25.4

/**
 * Las páginas de la salida de `pdftotext -bbox`: una lista de cajas por palabra.
 * Se exporta para poder probar la medición sin invocar poppler.
 */
export function paginasDeBbox(html) {
  return [...html.matchAll(/<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g)].map(
    ([, ancho, alto, cuerpo]) => ({
      ancho: Number(ancho),
      alto: Number(alto),
      palabras: [
        ...cuerpo.matchAll(
          /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g,
        ),
      ].map(([, xMin, yMin, xMax, yMax, texto]) => ({
        xMin: Number(xMin),
        yMin: Number(yMin),
        xMax: Number(xMax),
        yMax: Number(yMax),
        texto,
      })),
    }),
  )
}

/**
 * Mide una página: márgenes en mm (izquierda, derecha, superior, inferior),
 * palabras y problemas. Un margen negativo o menor al mínimo, o una palabra
 * fuera de la página, es un problema.
 */
export function medirPagina({ ancho, alto, palabras }, minimoMm = MARGEN_MINIMO_MM) {
  const problemas = []
  if (palabras.length === 0) {
    return { palabras: 0, margenes: null, problemas: ['página sin texto'] }
  }
  const xMin = Math.min(...palabras.map((p) => p.xMin))
  const xMax = Math.max(...palabras.map((p) => p.xMax))
  const yMin = Math.min(...palabras.map((p) => p.yMin))
  const yMax = Math.max(...palabras.map((p) => p.yMax))
  const margenes = {
    izquierda: ptAMm(xMin),
    derecha: ptAMm(ancho - xMax),
    superior: ptAMm(yMin),
    inferior: ptAMm(alto - yMax),
  }
  for (const [lado, mm] of Object.entries(margenes)) {
    if (mm < 0) problemas.push(`texto fuera de la página por el lado ${lado}: ${mm.toFixed(1)} mm`)
    else if (mm < minimoMm) problemas.push(`margen ${lado} de ${mm.toFixed(1)} mm < ${minimoMm} mm`)
  }
  return { palabras: palabras.length, margenes, problemas }
}

function argumentos(arv) {
  const valores = { idioma: undefined, dpi: 110, salida: join(RAIZ, 'build/cv-visual') }
  for (let i = 0; i < arv.length; i++) {
    const a = arv[i]
    if (a === '--idioma') valores.idioma = arv[++i]
    else if (a === '--dpi') valores.dpi = Number(arv[++i])
    else if (a === '--salida') valores.salida = arv[++i]
    else {
      console.error(`cv-visual: argumento desconocido «${a}»`)
      process.exit(2)
    }
  }
  if (valores.idioma !== undefined && !(valores.idioma in PDFS)) {
    console.error(`cv-visual: idioma «${valores.idioma}» no es es|en`)
    process.exit(2)
  }
  if (!Number.isInteger(valores.dpi) || valores.dpi <= 0) {
    console.error('cv-visual: --dpi necesita un entero positivo')
    process.exit(2)
  }
  return valores
}

function main() {
  const { idioma, dpi, salida } = argumentos(process.argv.slice(2))
  mkdirSync(salida, { recursive: true })
  let problemas = 0
  let paginas = 0
  for (const [codigo, ruta] of Object.entries(PDFS)) {
    if (idioma !== undefined && codigo !== idioma) continue
    const pdf = join(RAIZ, ruta)
    const html = execFileSync('pdftotext', ['-bbox', pdf, '-'], { encoding: 'utf8' })
    const medidas = paginasDeBbox(html).map((pagina) => medirPagina(pagina))
    execFileSync('pdftoppm', ['-r', String(dpi), '-png', pdf, join(salida, codigo)])
    console.log(`\n${ruta}`)
    medidas.forEach((m, i) => {
      paginas++
      const png = join(salida, `${codigo}-${i + 1}.png`)
      const margenes = m.margenes
        ? `L${m.margenes.izquierda.toFixed(1)} R${m.margenes.derecha.toFixed(1)} T${m.margenes.superior.toFixed(1)} B${m.margenes.inferior.toFixed(1)} mm`
        : 'sin texto'
      console.log(
        `  pág ${i + 1}  palabras ${String(m.palabras).padStart(3)}  márgenes ${margenes}  → ${png}`,
      )
      for (const p of m.problemas) {
        problemas++
        console.error(`    ✗ ${p}`)
      }
    })
  }
  if (problemas > 0) {
    console.error(`\ncv-visual: ${problemas} problemas de geometría`)
    process.exit(1)
  }
  console.log(`\ncv-visual: ${paginas} páginas renderizadas en ${salida} · sin problemas`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
