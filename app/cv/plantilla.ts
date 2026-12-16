/**
 * La plantilla del CV: preámbulo, sistema visual y guardas estructurales.
 *
 * ═══ POR QUÉ UN MÓDULO Y NO UN .tex SUELTO ═══
 *
 * El generador es TypeScript y corre en Node sin plugin de importación de texto:
 * un `plantilla.tex` habría que leerlo del disco en cada corrida, y eso mete I/O
 * y una ruta de la máquina dentro de una función que hoy es pura. Aquí el
 * preámbulo es una función de datos → líneas: mismo modelo, mismas líneas.
 *
 * ═══ LO QUE ESTA PLANTILLA GARANTIZA ═══
 *
 * - A4 de una sola columna, márgenes de 13–14 mm como el CV que se imprimía
 *   desde el navegador, y cuerpo a la izquierda (\raggedright) sin partición.
 * - Las cuatro fuentes vendorizadas por fontspec, con la ruta relativa al
 *   directorio de salida (dos niveles bajo la raíz del repo).
 * - Los colores del sitio sobre papel claro: azul de estructura, tinta, gris.
 * - Metadatos PDF reales (título, autor, asunto, idioma, palabras clave) con
 *   hyperref sin recuadros.
 * - Nada del contenido principal en columnas ni tablas: el ATS recorre el
 *   documento por orden de flujo y dos columnas le mezclan las frases.
 *
 * Las líneas se componen con la etiqueta `tex` de `tex-escape.ts`: las partes
 * literales son la plantilla y cada dato interpolado se valida y se escapa.
 */

import { type MarcadoTeX, tex } from './tex-escape.ts'

export type IdiomaCV = 'es' | 'en'

/** Los datos que necesita el preámbulo. Ya vienen escapados para TeX. */
export interface MetadatosCV {
  idioma: IdiomaCV
  titulo: MarcadoTeX
  autor: MarcadoTeX
  asunto: MarcadoTeX
  palabrasClave: string
}

/**
 * Ruta a las fuentes desde el .tex generado.
 *
 * El .tex se escribe en `build/cv/` (o `build/cv-pdf/`): dos niveles bajo la
 * raíz. Una ruta absoluta haría el documento dependiente de la máquina y
 * rompería el determinismo del golden.
 */
export const RUTA_FUENTES = '../../content/cv/fuentes/'

/** Código BCP 47 que se declara en `pdflang`. */
export function idiomaPDF(idioma: IdiomaCV): string {
  return idioma === 'es' ? 'es-MX' : 'en-US'
}

/** El preámbulo completo, del \documentclass a hyperref. */
export function preambulo(meta: MetadatosCV): MarcadoTeX[] {
  const opcionesBabel = meta.idioma === 'es' ? 'spanish,es-noindentfirst' : 'english'
  const f = RUTA_FUENTES
  return [
    tex`\documentclass[10pt,a4paper]{article}`,
    tex`% ── Extracción de texto ──────────────────────────────────────────────────`,
    tex`% \XeTeXgenerateactualtext=1 NO se activa: medido con el Tectonic 0.17.0 del`,
    tex`% flake, escribe /ActualText <00000000> en cada span (NUL, no el texto) y`,
    tex`% pdftotext devuelve basura. Con 0 la extracción es limpia. Ver`,
    tex`% docs/trabajo/cv-latex/CV-07-PLANTILLA.md §6. Se reactivará cuando CV-10 fije`,
    tex`% un bundle/motor donde el primitivo funcione.`,
    tex`\XeTeXgenerateactualtext=0`,
    tex`% ── Geometría ────────────────────────────────────────────────────────────`,
    tex`% A4, una columna, los márgenes del CV que se imprimía desde el navegador`,
    tex`% (13–14 mm). Sin multicol y sin tablas para el contenido.`,
    tex`\usepackage[a4paper,top=13mm,bottom=13mm,left=14mm,right=14mm,footskip=7mm]{geometry}`,
    tex`% ── Tipografía ───────────────────────────────────────────────────────────`,
    tex`\usepackage{fontspec}`,
    tex`\usepackage[${opcionesBabel}]{babel}`,
    tex`\usepackage{microtype}`,
    tex`\setmainfont{Jost-400-Book}[Path=${f}, Extension=.ttf]`,
    tex`\newfontfamily\cvlight{Jost-300-Light}[Path=${f}, Extension=.ttf]`,
    tex`\newfontfamily\cvbook{Jost-400-Book}[Path=${f}, Extension=.ttf]`,
    tex`\newfontfamily\cvmedium{Jost-500-Medium}[Path=${f}, Extension=.ttf]`,
    tex`\newfontfamily\cvmono{JetBrainsMono-Regular}[Path=${f}, Extension=.ttf]`,
    tex`% ── Color ────────────────────────────────────────────────────────────────`,
    tex`% El kit del sitio, sobre papel claro. El aqua no se usa como texto:`,
    tex`% sobre blanco no se lee; el acento legible es el azul.`,
    tex`\usepackage{xcolor}`,
    tex`\definecolor{cvazul}{HTML}{2E7FB8}`,
    tex`\definecolor{cvtinta}{HTML}{14181A}`,
    tex`\definecolor{cvgris}{HTML}{5A686B}`,
    tex`\definecolor{cvfilete}{HTML}{B7CFDF}`,
    tex`\definecolor{cvtenue}{HTML}{7C9497}`,
    tex`% El glifo de la marca, vectorial: corchetes y aspa en TikZ. Nunca una`,
    tex`% imagen de texto: un ATS no vería lo que hay dentro, y aquí no hay nada`,
    tex`% que ver (es decoración).`,
    tex`\usepackage{tikz}`,
    tex`\newcommand{\cvglifo}{%`,
    tex`  \begin{tikzpicture}[baseline=-0.5ex,line width=0.5pt,line cap=round,color=cvazul]`,
    tex`    \draw (0,0.35) -- (0,-0.35) -- (0.10,-0.35);`,
    tex`    \draw (0.62,0.35) -- (0.62,-0.35) -- (0.52,-0.35);`,
    tex`    \draw (0.14,0.27) -- (0.48,-0.27);`,
    tex`    \draw (0.48,0.27) -- (0.14,-0.27);`,
    tex`  \end{tikzpicture}}`,
    tex`% ── Listas y secciones ───────────────────────────────────────────────────`,
    tex`\usepackage{enumitem}`,
    tex`\usepackage{titlesec}`,
    tex`\usepackage{needspace}`,
    tex`\setlist[itemize]{leftmargin=3.6mm,labelwidth=3.6mm,labelsep=0pt,`,
    tex`  topsep=0.5pt,itemsep=0.2pt,parsep=0pt,partopsep=0pt,`,
    tex`  label={\color{cvazul}\rule[0.35ex]{2.2mm}{0.5pt}}}`,
    tex`\titleformat{\section}`,
    tex`  {\cvmono\fontsize{8.5pt}{10pt}\selectfont\color{cvazul}}`,
    tex`  {}{0pt}{\MakeUppercase}`,
    tex`  [\vspace{-1pt}{\color{cvfilete}\titlerule[0.4pt]}]`,
    tex`\titlespacing*{\section}{0pt}{7pt plus 2pt minus 1pt}{3pt}`,
    tex`% ── Página ───────────────────────────────────────────────────────────────`,
    tex`\usepackage{fancyhdr}`,
    tex`\pagestyle{fancy}`,
    tex`\fancyhf{}`,
    tex`\renewcommand{\headrulewidth}{0pt}`,
    tex`\fancyfoot[C]{\cvmono\fontsize{6.5pt}{8pt}\selectfont\color{cvtenue}\thepage}`,
    tex`% ── Metadatos ────────────────────────────────────────────────────────────`,
    tex`\usepackage[hidelinks,unicode,`,
    tex`  pdftitle={${meta.titulo}},`,
    tex`  pdfauthor={${meta.autor}},`,
    tex`  pdfsubject={${meta.asunto}},`,
    tex`  pdflang={${idiomaPDF(meta.idioma)}},`,
    tex`  pdfkeywords={${meta.palabrasClave}}]{hyperref}`,
    tex`% ── Cuerpo ───────────────────────────────────────────────────────────────`,
    tex`% Una columna, alineado a la izquierda y SIN partición de palabras: la`,
    tex.crudo('% extracción del ATS no tiene que reconstruir guiones. `\\emergencystretch`'),
    tex`% es la válvula para las palabras largas (URLs), no una licencia para`,
    tex`% desbordar: los overfull se miden en el gate del PDF.`,
    tex`\raggedright`,
    tex`\hyphenpenalty=10000`,
    tex`\exhyphenpenalty=10000`,
    tex`\tolerance=9999`,
    tex`\emergencystretch=3em`,
    tex`\widowpenalty=10000`,
    tex`\clubpenalty=10000`,
    tex`\setlength{\parindent}{0pt}`,
    tex`\setlength{\parskip}{2.5pt}`,
    tex`\begin{document}`,
    tex`% La primera página no lleva número: el CV no es un libro.`,
    tex`\thispagestyle{empty}`,
    tex`\setcounter{secnumdepth}{0}`,
  ]
}

/** El cierre del documento. */
export function cierre(): MarcadoTeX[] {
  return [tex`\end{document}`]
}

// ── Guardas estructurales ───────────────────────────────────────────────────

export type CodigoEstructura =
  | 'CV_TEX_MULTICOLUMNA'
  | 'CV_TEX_TABLA'
  | 'CV_TEX_IMAGEN'
  | 'CV_TEX_TEXTO_BLANCO'
  | 'CV_TEX_COMANDO_PELIGROSO'

export interface ProblemaEstructura {
  codigo: CodigoEstructura
  linea: number
  fragmento: string
}

interface ReglaEstructura {
  codigo: CodigoEstructura
  patron: RegExp
  motivo: string
}

/**
 * Lo que el cuerpo del documento no puede hacer. Es una lista corta a
 * propósito: cada regla aquí es algo que el ATS o la lectura en papel no
 * toleran, no una preferencia de estilo.
 */
const REGLAS: readonly ReglaEstructura[] = [
  {
    codigo: 'CV_TEX_MULTICOLUMNA',
    patron: /\\begin\{multicols\*?\}/,
    motivo: 'el ATS recorre por orden de flujo y dos columnas le mezclan las frases',
  },
  {
    codigo: 'CV_TEX_TABLA',
    patron: /\\begin\{(tabular|tabularx|longtable|tabulary|tabu)\}/,
    motivo: 'una tabla de contenido principal rompe el orden de lectura',
  },
  {
    codigo: 'CV_TEX_IMAGEN',
    patron: /\\includegraphics/,
    motivo: 'el texto nunca se convierte en imagen: un ATS no ve lo que hay dentro',
  },
  {
    codigo: 'CV_TEX_TEXTO_BLANCO',
    patron:
      /\\(?:textcolor|color)\s*(?:\[[^\]]*\])?\s*\{\s*(?:white|#?ffffff)\s*\}|\\(?:textcolor|color)\s*\[\s*(?:gray|rgb|RGB|HTML)\s*\]\s*\{\s*(?:1(?:\.0*)?\s*,?\s*){3}(?:1(?:\.0*)?\s*)?\}/i,
    motivo: 'texto blanco sobre papel blanco es texto que nadie lee (ni ve)',
  },
  {
    // La segunda red, por si una interpolación se colara cruda: un dato
    // escapado nunca produce estos comandos (serían \textbackslash{}input).
    codigo: 'CV_TEX_COMANDO_PELIGROSO',
    patron:
      /\\(?:input|include|write18|directlua|catcode|csname|openout|openin|read|usepackage|documentclass)(?![a-zA-Z])|\\end\s*\{document\}/,
    motivo:
      'comandos que leen, escriben o ejecutan: el cuerpo solo pinta texto, y un dato escapado jamás los produce',
  },
]

/**
 * Revisa el CUERPO del documento (entre `\begin{document}` y el ÚLTIMO
 * `\end{document}`) contra las reglas. El preámbulo no se mira: ahí viven los
 * comandos legítimos que el cuerpo no puede usar.
 *
 * Se llega hasta el ÚLTIMO cierre a propósito: si un dato inyectara un
 * `\end{document}` anterior, cortar en el primero lo escondería justo cuando
 * hay que verlo.
 *
 * No sustituye a la verificación del PDF: una tabla puede colarse por un
 * comando definido en el preámbulo, y el color blanco real se mide sobre los
 * spans del PDF, no sobre el fuente. Es la guarda barata que corre en las
 * pruebas; el gate que compila está en `pruebas/cv-tex-pdf.mjs`.
 */
export function revisarEstructura(documento: string): ProblemaEstructura[] {
  const lineas = documento.split('\n')
  const inicio = lineas.findIndex((l) => l.includes('\\begin{document}'))
  const fin = lineas.findLastIndex((l) => l.includes('\\end{document}'))
  const desde = inicio === -1 ? 0 : inicio + 1
  const hasta = fin === -1 ? lineas.length : fin
  const problemas: ProblemaEstructura[] = []
  for (let i = desde; i < hasta; i++) {
    const linea = lineas[i] ?? ''
    for (const regla of REGLAS) {
      if (regla.patron.test(linea)) {
        problemas.push({ codigo: regla.codigo, linea: i + 1, fragmento: linea.trim() })
      }
    }
  }
  return problemas
}

/** El motivo legible de un código, para los mensajes de error. */
export function motivoEstructura(codigo: CodigoEstructura): string {
  return REGLAS.find((r) => r.codigo === codigo)?.motivo ?? codigo
}
