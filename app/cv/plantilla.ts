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

import { DISENO } from './diseno.ts'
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
    tex`\usepackage[a4paper,top=${DISENO.espacio.margenes.arriba},bottom=${DISENO.espacio.margenes.abajo},left=${DISENO.espacio.margenes.izquierda},right=${DISENO.espacio.margenes.derecha}]{geometry}`,
    tex`% ── Tipografía ───────────────────────────────────────────────────────────`,
    tex`\usepackage{fontspec}`,
    tex`\usepackage[${opcionesBabel}]{babel}`,
    tex`\usepackage{microtype}`,
    tex`% SIN ligaduras TeX: con ellas ' se pinta ’ y -- se vuelve –. El ATS
    % compara el texto del PDF con el JSON y deja de encontrarlo (medido:
    % «I've» del EN). Common deja kerning y ligaduras reales de la fuente.
    \defaultfontfeatures{Ligatures=Common}`,
    tex`\setmainfont{Jost-400-Book}[Path=${f}, Extension=.ttf]`,
    tex`\newfontfamily\cvlight{Jost-300-Light}[Path=${f}, Extension=.ttf]`,
    tex`\newfontfamily\cvbook{Jost-400-Book}[Path=${f}, Extension=.ttf]`,
    tex`\newfontfamily\cvmedium{Jost-500-Medium}[Path=${f}, Extension=.ttf]`,
    tex`\newfontfamily\cvmono{JetBrainsMono-Regular}[Path=${f}, Extension=.ttf]`,
    tex`% Tracking por ROL, no inline: cada familia lleva el suyo y así el`,
    tex`% documento no reparte \addfontfeatures por el cuerpo.`,
    tex`\newfontfamily\cvnombre{Jost-500-Medium}[Path=${f}, Extension=.ttf,LetterSpace=${String(DISENO.tipo.nombre.tracking)}]`,
    tex`\newfontfamily\cvseccion{JetBrainsMono-Regular}[Path=${f}, Extension=.ttf,LetterSpace=${String(DISENO.tipo.seccion.tracking)}]`,
    tex`\newfontfamily\cvcategoria{JetBrainsMono-Regular}[Path=${f}, Extension=.ttf,LetterSpace=${String(DISENO.tipo.categoria.tracking)}]`,
    tex`% ── Color ────────────────────────────────────────────────────────────────`,
    tex`% Los valores viven en app/cv/diseno.ts, medidos del CV original. El aqua`,
    tex`% del sitio no se usa como texto: sobre blanco no se lee.`,
    tex`\usepackage{xcolor}`,
    tex`\definecolor{cvazul}{HTML}{${DISENO.color.azul}}`,
    tex`\definecolor{cvtinta}{HTML}{${DISENO.color.tinta}}`,
    tex`\definecolor{cvcuerpo}{HTML}{${DISENO.color.cuerpo}}`,
    tex`\definecolor{cvgris}{HTML}{${DISENO.color.gris}}`,
    tex`\definecolor{cvfilete}{HTML}{${DISENO.color.filete}}`,
    tex`% ── Listas y secciones ───────────────────────────────────────────────────`,
    tex`\usepackage{enumitem}`,
    tex`\usepackage{titlesec}`,
    tex`\usepackage{needspace}`,
    tex`% La viñeta es un punto con espacio real tras la etiqueta: el guion pegado al
    % texto (labelsep=0pt) se leía como parte de la frase.
    \setlist[itemize]{leftmargin=4mm,labelwidth=2.2mm,labelsep=1.8mm,`,
    tex`  topsep=${DISENO.espacio.listaArriba},itemsep=${DISENO.espacio.listaEntre},parsep=0pt,partopsep=0pt,`,
    tex`  label={\color{cvazul}\textbullet}}`,
    tex`\titleformat{\section}`,
    tex`  {\cvseccion\fontsize{${DISENO.tipo.seccion.tamano}}{${DISENO.tipo.seccion.interlineado}}\selectfont\color{cvazul}}`,
    tex`  {}{0pt}{\MakeUppercase}`,
    tex`  [\vspace{-0.5pt}{\color{cvfilete}\titlerule[0.5pt]}]`,
    tex`\titlespacing*{\section}{0pt}{${DISENO.espacio.seccionAntes}}{${DISENO.espacio.seccionDespues}}`,
    tex`% ── Página ───────────────────────────────────────────────────────────────`,
    tex`% Sin número de página: el ATS no gana nada con él y puede mezclarse
    % con el texto extraído (medido: «2 IDIOMAS»). El CV no es un libro.
    \pagestyle{empty}`,
    tex`\raggedbottom`,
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
    tex`\setlength{\parskip}{${DISENO.espacio.parrafo}}`,
    tex`\begin{document}`,
    tex`\color{cvcuerpo}`,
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
