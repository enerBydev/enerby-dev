#!/usr/bin/env node
/**
 * El gate del PDF del CV: compila ES y un fixture EN, y mide lo que un .tex no
 * puede prometer por sí solo.
 *
 *   node --experimental-strip-types pruebas/cv-tex-pdf.mjs             # --only-cached
 *   node --experimental-strip-types pruebas/cv-tex-pdf.mjs --prefetch  # llena la caché
 *
 * Comprueba, sobre el PDF de verdad:
 *   - A4 (595.28 x 841.89 pts) y 2–3 páginas.
 *   - Todas las fuentes embebidas, las del CV presentes y ninguna base 14.
 *   - qpdf --check sin errores estructurales.
 *   - El log sin «Missing character» ni overfull por encima del umbral.
 *   - Ningún span de texto blanco (color #ffffff o alpha 00).
 *   - El orden de las secciones en el texto extraído es el del modelo.
 *
 * Y ejecuta mutaciones en COPIA (nunca sobre el golden): multicolumna, texto
 * blanco, emoji sin glifo, \hspace* enorme y una fuente base 14 sin embeber.
 * Cada una tiene que poner rojo lo que le toca; si una no se puede producir con
 * este motor, se dice en vez de fingir que se probó.
 *
 * NO es la verificación ATS profunda: eso es CV-11 (paridad web/PDF, extractor
 * por posición, texto oculto, imágenes). Aquí solo se mide lo que hoy se puede.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { construirModelo } from '../app/cv/modelo.ts'
import { motivoEstructura, revisarEstructura } from '../app/cv/plantilla.ts'
import { generarTeX } from '../app/cv/tex.ts'
import { esProyecto } from '../app/data/contrato-proyecto.ts'
import { cargarCV } from '../app/data/cv-esquema.ts'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SALIDA = join(RAIZ, 'build/cv-pdf')
const MUTACIONES = join(RAIZ, 'build/cv-mut')
const CACHE = join(RAIZ, '.cache')

/** Overfull a partir de este ancho es «grave»; por debajo se informa y no rompe. */
const UMBRAL_OVERFULL_PT = 2

const { values } = parseArgs({
  options: { prefetch: { type: 'boolean', default: false } },
})
const SOLO_CACHE = !values.prefetch

// ── Utilidades de medición ──────────────────────────────────────────────────

const fallos = []
const notas = []

function bien(mensaje) {
  console.log(`  ✓ ${mensaje}`)
}
function mal(mensaje) {
  fallos.push(mensaje)
  console.log(`  ✗ ${mensaje}`)
}
function nota(mensaje) {
  notas.push(mensaje)
  console.log(`  · ${mensaje}`)
}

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
    return {
      estado: error.status ?? -1,
      salida: `${error.stdout ?? ''}${error.stderr ?? ''}`,
    }
  }
}

function compilar(tex, directorio, etiqueta) {
  // --untrusted SIEMPRE: el documento sale de datos (content/cv) y el modo
  // desactiva las funciones conocidas como inseguras del motor (shell escape).
  // No impide \input de un fichero arbitrario: eso lo impide el escape
  // (CV-08-SEGURIDAD-TEX.md §8). Aquí es defensa en profundidad, no la única.
  const r = correr(
    'tectonic',
    [...(SOLO_CACHE ? ['--only-cached'] : []), '--untrusted', '--keep-logs', tex],
    {
      cwd: directorio,
      env: { ...process.env, XDG_CACHE_HOME: CACHE },
    },
  )
  if (r.estado !== 0) {
    mal(`${etiqueta}: tectonic salió ${r.estado}\n${r.salida.slice(-2000)}`)
    return false
  }
  return true
}

const leerTexto = (ruta) => readFileSync(ruta, 'utf8')

// ── Comprobaciones sobre un PDF ─────────────────────────────────────────────

function revisarInfoPDF(etiqueta, pdf) {
  const r = correr('pdfinfo', [pdf])
  if (r.estado !== 0) return mal(`${etiqueta}: pdfinfo salió ${r.estado}`)
  const info = Object.fromEntries(
    r.salida
      .split('\n')
      .filter((l) => l.includes(':'))
      .map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]),
  )
  const paginas = Number(info.Pages)
  if (paginas >= 2 && paginas <= 3) bien(`${etiqueta}: ${paginas} páginas (2–3)`)
  else mal(`${etiqueta}: ${paginas} páginas, fuera de 2–3`)

  const m = /([\d.]+) x ([\d.]+) pts/.exec(info['Page size'] ?? '')
  if (!m) return mal(`${etiqueta}: pdfinfo no da tamaño de página`)
  const [ancho, alto] = [Number(m[1]), Number(m[2])]
  // A4 = 595.276 x 841.89 pts; se tolera medio punto por el redondeo del motor.
  if (Math.abs(ancho - 595.28) < 0.5 && Math.abs(alto - 841.89) < 0.5) {
    bien(`${etiqueta}: A4 (${ancho} x ${alto} pts)`)
  } else {
    mal(`${etiqueta}: página ${ancho} x ${alto} pts, no A4`)
  }

  for (const campo of ['Title', 'Author', 'Subject', 'Keywords']) {
    if (info[campo]) bien(`${etiqueta}: metadato ${campo} presente`)
    else mal(`${etiqueta}: falta el metadato ${campo}`)
  }

  // pdflang no lo imprime pdfinfo: vive en el catálogo del PDF.
  const q = correr('qpdf', ['--qdf', '--object-streams=disable', pdf, '-'])
  const lang = /\/Lang\s*\(([^)]*)\)/.exec(q.salida)?.[1]
  if (lang) bien(`${etiqueta}: pdflang «${lang}»`)
  else mal(`${etiqueta}: falta /Lang en el catálogo`)
}

/** Las fuentes del PDF: todas embebidas, las del CV presentes, ninguna base 14. */
function revisarFuentes(etiqueta, pdf) {
  const r = correr('pdffonts', [pdf])
  if (r.estado !== 0) return mal(`${etiqueta}: pdffonts salió ${r.estado}`)
  const lineas = r.salida
    .split('\n')
    .slice(2)
    .filter((l) => l.trim())
  if (lineas.length === 0) return mal(`${etiqueta}: pdffonts no lista ninguna fuente`)
  const nombres = []
  const noEmbebidas = []
  for (const linea of lineas) {
    const partes = linea.trim().split(/\s{2,}/)
    const nombre = partes[0]
    // La columna emb va pegada a sub/uni/objeto: «yes yes yes  4  0».
    const estado = partes.find((p) => /^(yes|no)\s+(yes|no)\s+(yes|no)/.test(p.trim()))
    const emb = estado?.trim().split(/\s+/)[0]
    nombres.push(nombre)
    if (emb !== 'yes') {
      noEmbebidas.push(nombre)
      mal(`${etiqueta}: la fuente «${nombre}» NO está embebida`)
    }
    if (/^(Helvetica|Times|Courier|Symbol|ZapfDingbats)/.test(nombre)) {
      mal(`${etiqueta}: fuente base 14 «${nombre}» en el documento`)
    }
  }
  for (const requerida of ['Jost-Book', 'JetBrainsMono-Regular']) {
    if (nombres.some((n) => n.includes(requerida))) bien(`${etiqueta}: ${requerida} presente`)
    else mal(`${etiqueta}: falta ${requerida} (¿sustitución silenciosa?)`)
  }
  if (!nombres.some((n) => /Jost-(Book|Medium)/.test(n))) mal(`${etiqueta}: falta Jost`)
  if (noEmbebidas.length === 0) bien(`${etiqueta}: ${nombres.length} fuentes, todas embebidas`)
}

function revisarQpdf(etiqueta, pdf) {
  const r = correr('qpdf', ['--check', pdf])
  if (r.estado === 0 && !/^qpdf:/.test(r.salida)) bien(`${etiqueta}: qpdf --check OK`)
  else mal(`${etiqueta}: qpdf --check salió ${r.estado}\n${r.salida.slice(0, 1000)}`)
}

/** Overfull y Missing character del log de TeX. */
function revisarLog(etiqueta, log) {
  const texto = leerTexto(log)
  const faltantes = texto.split('\n').filter((l) => l.includes('Missing character'))
  if (faltantes.length === 0) bien(`${etiqueta}: sin Missing character`)
  else for (const l of faltantes.slice(0, 5)) mal(`${etiqueta}: ${l.trim()}`)

  const overfull = [...texto.matchAll(/Overfull \\[hv]box \(([\d.]+)pt too (?:wide|high)\)/g)].map(
    (m) => Number(m[1]),
  )
  const graves = overfull.filter((n) => n > UMBRAL_OVERFULL_PT)
  if (overfull.length === 0) bien(`${etiqueta}: sin Overfull`)
  else if (graves.length === 0) nota(`${etiqueta}: Overfull leves: ${overfull.join(', ')} pt`)
  else mal(`${etiqueta}: Overfull graves (> ${UMBRAL_OVERFULL_PT} pt): ${graves.join(', ')} pt`)
}

/** El color real de cada span: nada de texto blanco ni transparente. */
/** Mide los spans del PDF. Devuelve el veredicto en vez de acumularlo: la mutación
 *  espera justo lo contrario que el documento bueno. */
function medirSpans(pdf) {
  const r = correr('mutool', ['draw', '-F', 'stext', '-o', '-', pdf])
  if (r.estado !== 0) return { error: `mutool stext salió ${r.estado}` }
  const colores = [...r.salida.matchAll(/color="(#[0-9a-f]{6})"/gi)].map((m) => m[1].toLowerCase())
  const alfas = [...r.salida.matchAll(/alpha="(#[0-9a-f]{2})"/gi)].map((m) => m[1].toLowerCase())
  if (colores.length === 0) return { error: 'mutool no dio ningún span de texto' }
  const blancos = colores.filter((c) => c === '#ffffff').length
  const transparentes = alfas.filter((a) => a === '#00').length
  return { total: colores.length, blancos, transparentes, ok: blancos === 0 && transparentes === 0 }
}

function revisarSpans(etiqueta, pdf) {
  const m = medirSpans(pdf)
  if (m.error) return mal(`${etiqueta}: ${m.error}`)
  if (m.ok) bien(`${etiqueta}: ${m.total} spans, ninguno blanco ni transparente`)
  else mal(`${etiqueta}: ${m.blancos} spans blancos y ${m.transparentes} transparentes`)
}

const normalizar = (texto) => texto.replace(/\s+/g, ' ').trim().toUpperCase()

/** Ningún glifo fuera de la caja de la página (lo que un recorte se comería). */
function revisarDentroDePagina(etiqueta, pdf) {
  const r = correr('mutool', ['draw', '-F', 'stext', '-o', '-', pdf])
  if (r.estado !== 0) return mal(`${etiqueta}: mutool stext salió ${r.estado}`)
  const pagina = /<page id="page1" width="([\d.]+)" height="([\d.]+)"/.exec(r.salida)
  if (!pagina) return mal(`${etiqueta}: mutool no dio la caja de la página`)
  const [ancho, alto] = [Number(pagina[1]), Number(pagina[2])]
  const fuera = []
  for (const m of r.salida.matchAll(/quad="([^"]+)"/g)) {
    const n = m[1].trim().split(/\s+/).map(Number)
    for (let i = 0; i < n.length; i += 2) {
      const [x, y] = [n[i], n[i + 1]]
      if (x < -0.5 || x > ancho + 0.5 || y < -0.5 || y > alto + 0.5) fuera.push(`${x},${y}`)
    }
  }
  if (fuera.length === 0)
    bien(`${etiqueta}: todo el texto dentro de la página (${ancho} x ${alto})`)
  else
    mal(
      `${etiqueta}: ${fuera.length} coordenadas fuera de la página: ${fuera.slice(0, 3).join(' ')}`,
    )
}

/** Ninguna página termina con un título de sección: el encabezado huérfano. */
function revisarCortes(etiqueta, pdf, modelo) {
  const info = correr('pdfinfo', [pdf]).salida
  const paginas = Number(/Pages:\s+(\d+)/.exec(info)?.[1] ?? 0)
  const titulos = new Set(modelo.secciones.map((s) => normalizar(s.titulo)))
  let huerfanos = 0
  for (let n = 1; n <= paginas; n++) {
    const texto = correr('pdftotext', ['-f', String(n), '-l', String(n), pdf, '-']).salida
    const lineas = texto
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !/^\d+$/.test(l))
    const ultima = normalizar(lineas.at(-1) ?? '')
    if (titulos.has(ultima)) {
      huerfanos++
      mal(`${etiqueta}: la página ${n} termina con la sección «${lineas.at(-1)}»`)
    }
  }
  if (huerfanos === 0) bien(`${etiqueta}: ninguna sección queda huérfana al pie de página`)
}

/** El orden de lectura del texto extraído: nombre y secciones en su orden. */
function revisarOrden(etiqueta, pdf, modelo) {
  const r = correr('pdftotext', [pdf, '-'])
  if (r.estado !== 0) return mal(`${etiqueta}: pdftotext salió ${r.estado}`)
  const texto = normalizar(r.salida)
  if (texto.length < 200) return mal(`${etiqueta}: el texto extraído es sospechosamente corto`)

  let cursor = 0
  const nombre = normalizar(modelo.contacto.nombre)
  const posNombre = texto.indexOf(nombre)
  if (posNombre === -1) mal(`${etiqueta}: el nombre no aparece en el texto extraído`)
  else cursor = posNombre + nombre.length

  for (const seccion of modelo.secciones) {
    const titulo = normalizar(seccion.titulo)
    const pos = texto.indexOf(titulo, cursor)
    if (pos === -1) {
      mal(
        `${etiqueta}: «${seccion.titulo}» no aparece en orden (tras «${texto.slice(cursor, cursor + 60)}…»)`,
      )
      return
    }
    cursor = pos + titulo.length
  }
  bien(`${etiqueta}: ${modelo.secciones.length} secciones en el orden del modelo`)
}

// ── Mutaciones ─────────────────────────────────────────────────────────────

function mutar(tex, lineasAntesDeCerrar) {
  const lineas = tex.split('\n')
  const i = lineas.lastIndexOf('\\end{document}')
  lineas.splice(i, 0, ...lineasAntesDeCerrar)
  return lineas.join('\n')
}

function prepararMutacion(nombre, tex) {
  mkdirSync(MUTACIONES, { recursive: true })
  const ruta = join(MUTACIONES, `${nombre}.tex`)
  writeFileSync(ruta, tex)
  return ruta
}

function esperaGuarda(nombre, tex, codigo) {
  const problemas = revisarEstructura(tex)
  if (problemas.some((p) => p.codigo === codigo)) {
    bien(`mutación ${nombre}: rechazada · ${codigo} (${motivoEstructura(codigo)})`)
  } else {
    mal(
      `mutación ${nombre}: la guarda NO detectó ${codigo} (vio ${problemas.map((p) => p.codigo).join(', ') || 'nada'})`,
    )
  }
}

function esperaLog(nombre, rutaTex, patron, etiqueta) {
  if (!compilar(rutaTex, MUTACIONES, nombre)) return
  const log = rutaTex.replace(/\.tex$/, '.log')
  const texto = leerTexto(log)
  if (patron.test(texto)) bien(`mutación ${nombre}: ${etiqueta} detectado en el log`)
  else mal(`mutación ${nombre}: el log NO muestra ${etiqueta}`)
}

/** Un PDF mínimo con Helvetica SIN embeber, para probar el detector de fuentes. */
function pdfBase14(ruta) {
  const contenido = 'BT /F1 18 Tf 72 720 Td (Helvetica sin embeber) Tj ET\n'
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${contenido.length} >>\nstream\n${contenido}endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let pdf = '%PDF-1.4\n'
  const desplazamientos = []
  objetos.forEach((objeto, i) => {
    desplazamientos.push(pdf.length)
    pdf += `${i + 1} 0 obj\n${objeto}\nendobj\n`
  })
  const inicioXref = pdf.length
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`
  for (const d of desplazamientos) pdf += `${String(d).padStart(10, '0')} 00000 n \n`
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`
  writeFileSync(ruta, pdf, 'latin1')
}

function ejecutarMutaciones(texEs) {
  console.log('\n── Mutaciones (en copia) ──')

  const multicol = mutar(texEs, [
    '\\begin{multicols}{2}',
    'texto en dos columnas',
    '\\end{multicols}',
  ])
  esperaGuarda('multicol', multicol, 'CV_TEX_MULTICOLUMNA')

  const blanco = mutar(texEs, ['\\textcolor{white}{TEXTO INVISIBLE}\\par'])
  esperaGuarda('texto-blanco', blanco, 'CV_TEX_TEXTO_BLANCO')
  const rutaBlanco = prepararMutacion('texto-blanco', blanco)
  if (compilar(rutaBlanco, MUTACIONES, 'texto-blanco')) {
    const m = medirSpans(rutaBlanco.replace(/\.tex$/, '.pdf'))
    if (!m.error && !m.ok)
      bien(`mutación texto-blanco: ${m.blancos} spans blancos detectados en el PDF`)
    else
      mal(
        `mutación texto-blanco: el chequeo de spans NO vio el texto blanco (${m.error ?? 'limpio'})`,
      )
  }

  const emoji = mutar(texEs, ['{\\cvbook 🚀}\\par'])
  esperaLog('emoji', prepararMutacion('emoji', emoji), /Missing character/, 'Missing character')

  const hspace = mutar(texEs, ['Texto antes \\hspace*{20cm} texto después\\par'])
  esperaLog(
    'hspace',
    prepararMutacion('hspace', hspace),
    /Overfull \\hbox \(\d+(\.\d+)?pt too wide\)/,
    'Overfull',
  )

  // Una fuente base 14 sin embeber no se puede producir con Tectonic/XeTeX:
  // el motor embebe todo lo que usa. Se prueba el DETECTOR con un PDF sintético
  // y se documenta la limitación en vez de fingir la mutación.
  const rutaBase14 = join(MUTACIONES, 'base14.pdf')
  pdfBase14(rutaBase14)
  const r = correr('pdffonts', [rutaBase14])
  if (r.estado === 0 && /\bno\b/.test(r.salida) && /Helvetica/.test(r.salida)) {
    bien('mutación base14: pdffonts ve Helvetica con emb=no (el detector la rechazaría)')
  } else {
    mal(`mutación base14: pdffonts no marcó la fuente sintética como no embebida\n${r.salida}`)
  }
  nota(
    'base14 sin embeber no se puede generar desde Tectonic/XeTeX: se prueba el detector, no el motor',
  )
}

// ── Principal ──────────────────────────────────────────────────────────────

function main() {
  mkdirSync(SALIDA, { recursive: true })

  const cvEs = JSON.parse(leerTexto(join(RAIZ, 'content/cv/es.json')))
  const cvEn = JSON.parse(leerTexto(join(RAIZ, 'content/cv/en.json')))
  const crudos = JSON.parse(leerTexto(join(RAIZ, 'content/proyectos.json')))
  const proyectos = crudos.filter(esProyecto)
  if (proyectos.length !== crudos.length) {
    console.error('cv-tex-pdf: content/proyectos.json tiene fichas que no cumplen el contrato')
    process.exit(1)
  }
  const carga = cargarCV({ es: cvEs, en: cvEn })
  if (!carga.ok) {
    for (const e of carga.errores)
      console.error(`cv-tex-pdf: ${e.codigo} en ${e.ruta}: ${e.mensaje}`)
    process.exit(1)
  }

  const casos = [
    { nombre: 'ES', idioma: 'es', modelo: construirModelo(carga.es, proyectos) },
    // El fixture EN compila la MISMA plantilla con babel english. El generador
    // EN completo (CLI, paridad, golden) es CV-09 y aquí no se implementa.
    { nombre: 'EN-fixture', idioma: 'en', modelo: construirModelo(carga.en, proyectos) },
  ]

  let texEs = ''
  for (const caso of casos) {
    console.log(`\n── ${caso.nombre} ──`)
    const tex = generarTeX(caso.modelo)
    if (caso.idioma === 'es') texEs = tex
    const rutaTex = join(SALIDA, `${caso.idioma}.tex`)
    writeFileSync(rutaTex, tex)
    const problemas = revisarEstructura(tex)
    if (problemas.length === 0) bien(`${caso.idioma}: guarda estructural limpia`)
    else for (const p of problemas) mal(`${caso.idioma}: ${p.codigo} en la línea ${p.linea}`)

    if (!compilar(rutaTex, SALIDA, caso.idioma)) continue
    const pdf = rutaTex.replace(/\.tex$/, '.pdf')
    revisarInfoPDF(caso.idioma, pdf)
    revisarFuentes(caso.idioma, pdf)
    revisarQpdf(caso.idioma, pdf)
    revisarLog(caso.idioma, rutaTex.replace(/\.tex$/, '.log'))
    revisarSpans(caso.idioma, pdf)
    revisarDentroDePagina(caso.idioma, pdf)
    revisarCortes(caso.idioma, pdf, caso.modelo)
    revisarOrden(caso.idioma, pdf, caso.modelo)
  }

  ejecutarMutaciones(texEs)

  console.log('\n── Resumen ──')
  if (fallos.length > 0) {
    console.log(`FALLOS (${fallos.length}):`)
    for (const f of fallos) console.log(`  ✗ ${f.split('\n')[0]}`)
    process.exit(1)
  }
  console.log('cv-tex-pdf: OK · ES y EN-fixture compilan y pasan las comprobaciones disponibles')
  for (const n of notas) console.log(`  · ${n}`)
}

main()
