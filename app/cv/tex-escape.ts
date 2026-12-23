/**
 * Marcado TeX seguro por tipos: la puerta única por la que un dato entra al .tex.
 *
 * ═══ EL PROBLEMA ═══
 *
 * Un generador de TeX concatena cadenas, y una cadena de datos con \input,
 * \write18, \directlua, % o una llave desbalanceada deja de ser texto y pasa a
 * ser estructura. Escapar «en el sitio de uso» falla el día que alguien añade
 * una interpolación nueva y se olvida: el compilador de TypeScript no lo ve.
 *
 * ═══ LA SOLUCIÓN: QUE EL TIPO LO PROHÍBA ═══
 *
 * MarcadoTeX es un tipo opaco (una marca que no se exporta) que SOLO producen
 * las funciones de este módulo. Las plantillas TeX se escriben con la etiqueta
 *
 *   tex`\section{${tex.dato(titulo)}}`
 *
 * donde las partes literales son código (crudas por definición de la etiqueta)
 * y CADA interpolación pasa por la validación y el escape. Un `string` crudo no
 * es `MarcadoTeX`: no compila. `tex.crudo()` es la única excepción y solo para
 * constantes de plantilla (literales de este repositorio), nunca para datos;
 * `pruebas/cv-tex.test.ts` recorre el fuente y exige que su argumento sea un
 * literal.
 *
 * ═══ QUÉ SE ESCAPA ═══
 *
 * Los diez especiales de TeX (\ { } $ & # ^ _ % ~) con comandos de LaTeX base
 * (TS1): \textbackslash{}, \textbraceleft{}, \textdollar{}, \textasciicircum{},
 * \textasciitilde{}. Un salto de línea se convierte en espacio: en TeX un
 * párrafo en blanco es \par (estructura), y un dato no decide estructura.
 *
 * ═══ QUÉ SE RECHAZA (no se «limpia» en silencio) ═══
 *
 * - NUL, y los controles C0/C1 salvo \n y \t (CR/CRLF y U+2028/U+2029 se
 *   normalizan antes a \n: son saltos, no controles).
 * - Los controles bidi (U+200E/F, U+202A–E, U+2066–9 y U+061C): invierten el
 *   orden visual y esconden texto.
 * - U+FFFD (carácter de reemplazo: algo ya se perdió) y subrogados sueltos.
 * - Más de LIMITE_DATO caracteres.
 *
 * El texto se normaliza a NFC antes de validar y escapar.
 *
 * ═══ EMOJI: DECISIÓN EXPLÍCITA ═══
 *
 * No se filtran ni se sustituyen. Si la fuente no tiene glifo, XeTeX escribe
 * «Missing character» en el log y el gate del PDF (`just cv-tex-pdf`) falla:
 * preferimos un rojo ruidoso a un emoji que desaparece del papel sin que nadie
 * se entere. Ver docs/trabajo/cv-latex/CV-08-SEGURIDAD-TEX.md.
 *
 * ═══ URLS ═══
 *
 * `tex.url` y `tex.enlace` solo aceptan http, https y mailto. \url es verbatim:
 * admite % # & _ $ ^ ~; \href es un argumento normal: además rechaza esos
 * caracteres (un % comenta el cierre de la llave y un # es un parámetro). En los
 * dos se rechazan saltos, llaves, barra invertida y controles.
 */

/** La marca nominal. No se exporta: desde fuera no se puede fabricar un MarcadoTeX. */
declare const marcaTeX: unique symbol

/**
 * Un fragmento de TeX ya validado y escapado. Opaco a propósito: el único
 * productor es este módulo.
 */
export interface MarcadoTeX {
  readonly [marcaTeX]: true
  readonly texto: string
}

/** Lo que acepta una interpolación: un dato (se escapa) o marcado (ya seguro). */
export type ValorTeX = string | MarcadoTeX

/** Longitud máxima de UN dato, en code units UTF-16. */
export const LIMITE_DATO = 4096

/** Longitud máxima de una URI, en code units UTF-16. */
export const LIMITE_URI = 512

/**
 * Longitud máxima de una racha SIN espacios (una «palabra»).
 *
 * No es estética: XeTeX revienta la pila al partir una palabra larguísima con
 * \tolerance alto. Medido en este repo: 800 caracteres compilan, 1500 abortan
 * con «thread 'main' has overflowed its stack». 512 es la mitad del primero.
 */
export const LIMITE_PALABRA = 512

export type CodigoErrorTeX =
  | 'CV_TEX_DATO_NO_TEXTO'
  | 'CV_TEX_CARACTER_NULO'
  | 'CV_TEX_CONTROL_PROHIBIDO'
  | 'CV_TEX_CONTROL_BIDI'
  | 'CV_TEX_CARACTER_REEMPLAZO'
  | 'CV_TEX_SUBROGADO_SUELTO'
  | 'CV_TEX_LONGITUD'
  | 'CV_TEX_PALABRA_LARGA'
  | 'CV_TEX_ETIQUETA_INVALIDA'
  | 'CV_TEX_VALOR_NO_MARCADO'
  | 'CV_TEX_URI_INVALIDA'
  | 'CV_TEX_URI_ESQUEMA'
  | 'CV_TEX_URI_CARACTER'
  | 'CV_TEX_URI_LONGITUD'

/** Un dato que no se puede imprimir en TeX, con nombre y posición. */
export class ErrorTeX extends Error {
  codigo: CodigoErrorTeX

  constructor(codigo: CodigoErrorTeX, mensaje: string) {
    super(`${codigo}: ${mensaje}`)
    this.name = 'ErrorTeX'
    this.codigo = codigo
  }
}

// ── Marcado opaco ───────────────────────────────────────────────────────────

/**
 * Los objetos marcados se reconocen en tiempo de ejecución por identidad (un
 * WeakSet), no por una propiedad que un dato pueda traer: un objeto JSON con
 * `texto` y `marca: true` NO es marcado.
 */
const marcados = new WeakSet<object>()

function marcar(texto: string): MarcadoTeX {
  const objeto = Object.freeze({ texto }) as MarcadoTeX
  marcados.add(objeto)
  return objeto
}

/** ¿Es un fragmento ya marcado por este módulo? */
export function esMarcado(valor: unknown): valor is MarcadoTeX {
  return typeof valor === 'object' && valor !== null && marcados.has(valor)
}

// ── Validación del dato ────────────────────────────────────────────────────

const hex = (cp: number): string => `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`

/**
 * Controles bidireccionales: los que la tarea nombra más U+061C (marca árabe),
 * que hace lo mismo. Se rechazan, no se eliminan: un texto que los traía es un
 * texto en el que no se puede confiar.
 */
const CONTROLES_BIDI = new Set([
  0x061c, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069,
])

/**
 * Normaliza y valida un dato. Devuelve el texto NFC, con los saltos como \n.
 * Lanza ErrorTeX con el código del primer problema encontrado.
 */
export function normalizarDato(valor: string): string {
  if (typeof valor !== 'string') {
    throw new ErrorTeX(
      'CV_TEX_DATO_NO_TEXTO',
      `se esperaba texto y llegó ${valor === null ? 'null' : typeof valor}`,
    )
  }
  // Un salto de línea es \n: CRLF, CR y los separadores Unicode se reducen a él.
  const saltos = valor.replace(/\r\n?/g, '\n').replace(/[\u2028\u2029]/g, '\n')
  const normalizado = saltos.normalize('NFC')
  if (normalizado.length > LIMITE_DATO) {
    throw new ErrorTeX(
      'CV_TEX_LONGITUD',
      `un dato de ${normalizado.length} caracteres supera el límite de ${LIMITE_DATO}`,
    )
  }
  let posicion = 0
  let racha = 0
  for (const caracter of normalizado) {
    const cp = caracter.codePointAt(0) ?? -1
    if (cp === 0x0000) {
      throw new ErrorTeX('CV_TEX_CARACTER_NULO', `NUL en la posición ${posicion}`)
    }
    if (CONTROLES_BIDI.has(cp)) {
      throw new ErrorTeX(
        'CV_TEX_CONTROL_BIDI',
        `control bidireccional ${hex(cp)} en la posición ${posicion}`,
      )
    }
    if (cp === 0xfffd) {
      throw new ErrorTeX(
        'CV_TEX_CARACTER_REEMPLAZO',
        `U+FFFD (carácter de reemplazo) en la posición ${posicion}: algo ya se perdió`,
      )
    }
    if (cp >= 0xd800 && cp <= 0xdfff) {
      throw new ErrorTeX(
        'CV_TEX_SUBROGADO_SUELTO',
        `subrogado suelto ${hex(cp)} en la posición ${posicion}`,
      )
    }
    const permitido = cp === 0x09 || cp === 0x0a
    if (!permitido && (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f))) {
      throw new ErrorTeX(
        'CV_TEX_CONTROL_PROHIBIDO',
        `control ${hex(cp)} en la posición ${posicion}`,
      )
    }
    if (/\s/u.test(caracter)) {
      racha = 0
    } else if (++racha > LIMITE_PALABRA) {
      throw new ErrorTeX(
        'CV_TEX_PALABRA_LARGA',
        `una racha de ${racha} caracteres sin espacios supera el límite de ${LIMITE_PALABRA} (XeTeX desborda la pila al partirla)`,
      )
    }
    posicion++
  }
  return normalizado
}

// ── Escape ────────────────────────────────────────────────────────────────

/**
 * Carácter → sustitución TeX, en UNA pasada: encadenar replace() sobre el
 * resultado volvería a escapar las llaves que introduce la sustitución.
 * Comandos de LaTeX base (TS1), sin paquetes extra.
 */
const MAPA_ESCAPE: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '{': '\\textbraceleft{}',
  '}': '\\textbraceright{}',
  $: '\\textdollar{}',
  '&': '\\&',
  '#': '\\#',
  // \\% pide una fuente matemática (cmmi) a tamaño 20pt y el bundle no la
  // trae: «Font OML/cmm/m/it/20 not loadable». \\char"0025 es el mismo glifo
  // del texto, sin matemáticas. Medido en el corpus adversarial.
  '%': '\\char"0025{}',
  _: '\\_',
  // La comilla simple ASCII sale del PDF como ’ (U+2019) con Jost: el glifo de
  // U+0027 comparte dibujo con el de U+2019 y el ToUnicode de xdvipdfmx elige
  // el segundo (medido: «I've» del EN no se encontraba en el gate ATS;
  // \\char"0027 tampoco bastó). \\textquotesingle sí es un glifo distinto que
  // extrae como ' (verificado con un documento mínimo y pdftotext).
  "'": '\\textquotesingle{}',
  '^': '\\textasciicircum{}',
  '~': '\\textasciitilde{}',
}

/**
 * Convierte un dato en texto TeX: valida, normaliza a NFC y escapa los diez
 * especiales. Un salto de línea se convierte en espacio (nunca en \par).
 */
export function escaparDato(valor: string): MarcadoTeX {
  const normalizado = normalizarDato(valor)
  let salida = ''
  for (const caracter of normalizado) {
    if (caracter === '\n') {
      salida += ' '
      continue
    }
    salida += MAPA_ESCAPE[caracter] ?? caracter
  }
  return marcar(salida)
}

// ── URLs ──────────────────────────────────────────────────────────────────

/** Los únicos esquemas que entran al documento. */
const ESQUEMAS_URI = new Set(['http', 'https', 'mailto'])

/** \url es verbatim; \href es un argumento normal y tiene más restricciones. */
export type UsoURI = 'url' | 'href'

/** Los caracteres que un argumento normal de TeX interpreta. */
const ESPECIALES_HREF = new Set(['{', '}', '\\', '$', '&', '#', '^', '_', '%', '~'])

/**
 * Valida una URI para \url o \href y la devuelve (NFC).
 *
 * Lista blanca de esquema: http, https, mailto. Se rechaza javascript:, data:,
 * file:, vbscript:, ftp: y cualquier otra, además de saltos de línea, espacios,
 * llaves, barra invertida y controles, que romperían el argumento. Para \href
 * se rechazan también los diez especiales de TeX: el primer argumento de \href
 * no es verbatim y un % comentaría el cierre.
 */
export function exigirURI(valor: string, uso: UsoURI = 'url'): string {
  if (typeof valor !== 'string') {
    throw new ErrorTeX('CV_TEX_URI_INVALIDA', `se esperaba texto y llegó ${typeof valor}`)
  }
  const normalizado = valor.normalize('NFC')
  if (normalizado.length > LIMITE_URI) {
    throw new ErrorTeX(
      'CV_TEX_URI_LONGITUD',
      `una URI de ${normalizado.length} caracteres supera el límite de ${LIMITE_URI}`,
    )
  }
  let posicion = 0
  for (const caracter of normalizado) {
    const cp = caracter.codePointAt(0) ?? -1
    if (cp < 0x20 || cp === 0x7f || (cp >= 0x80 && cp <= 0x9f)) {
      throw new ErrorTeX(
        'CV_TEX_URI_CARACTER',
        `control ${hex(cp)} en la URI, posición ${posicion}`,
      )
    }
    if (/\s/.test(caracter)) {
      throw new ErrorTeX('CV_TEX_URI_CARACTER', `espacio o salto en la URI, posición ${posicion}`)
    }
    if (cp >= 0xd800 && cp <= 0xdfff) {
      // El mismo rechazo que normalizarDato: un subrogado suelto no es texto.
      throw new ErrorTeX(
        'CV_TEX_SUBROGADO_SUELTO',
        `subrogado suelto ${hex(cp)} en la URI, posición ${posicion}`,
      )
    }
    if (CONTROLES_BIDI.has(cp) || cp === 0xfffd) {
      throw new ErrorTeX('CV_TEX_URI_CARACTER', `${hex(cp)} en la URI, posición ${posicion}`)
    }
    if (caracter === '{' || caracter === '}' || caracter === '\\') {
      throw new ErrorTeX(
        'CV_TEX_URI_CARACTER',
        `«${caracter}» rompería el argumento de \\url/\\href, posición ${posicion}`,
      )
    }
    if (uso === 'href' && ESPECIALES_HREF.has(caracter)) {
      throw new ErrorTeX(
        'CV_TEX_URI_CARACTER',
        `«${caracter}» no es seguro en el argumento de \\href, posición ${posicion}: usa \\url o codifícalo`,
      )
    }
    posicion++
  }
  const esquema = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(normalizado)?.[1]?.toLowerCase()
  if (!esquema) {
    throw new ErrorTeX('CV_TEX_URI_ESQUEMA', `«${normalizado}» no tiene esquema`)
  }
  if (!ESQUEMAS_URI.has(esquema)) {
    throw new ErrorTeX(
      'CV_TEX_URI_ESQUEMA',
      `«${esquema}:» no está permitido; solo http, https y mailto`,
    )
  }
  return normalizado
}

/** Una URL como \url{...} (verbatim), validada contra la lista blanca. */
export function url(valor: string): MarcadoTeX {
  return marcar(`\\url{${exigirURI(valor, 'url')}}`)
}

/** Un enlace \href{...}{...}: la URI validada y el texto escapado. */
export function enlace(valor: string, texto?: ValorTeX): MarcadoTeX {
  const seguro = exigirURI(valor, 'href')
  const etiqueta =
    texto === undefined ? escaparDato(seguro) : esMarcado(texto) ? texto : escaparDato(texto)
  return marcar(`\\href{${seguro}}{${etiqueta.texto}}`)
}

// ── La etiqueta tex ───────────────────────────────────────────────────────

/** Une fragmentos ya marcados; el separador es texto de plantilla. */
export function unir(partes: readonly MarcadoTeX[], separador = ''): MarcadoTeX {
  for (const [i, parte] of partes.entries()) {
    if (!esMarcado(parte)) {
      throw new ErrorTeX(
        'CV_TEX_VALOR_NO_MARCADO',
        `la parte ${i} no es MarcadoTeX: pasa los datos por tex.dato() o por la etiqueta tex`,
      )
    }
  }
  return marcar(partes.map((parte) => parte.texto).join(separador))
}

/** El fragmento vacío, para ramas opcionales sin un condicional de cadena. */
export function vacio(): MarcadoTeX {
  return marcar('')
}

/**
 * Una constante de plantilla CRUDA: el único atajo del escape, para literales de
 * este repositorio (\needspace, \fontsize, preámbulo). NUNCA para datos.
 *
 * No se puede prohibir desde el tipo (un literal y una variable son `string`),
 * así que lo prohíbe la prueba estructural: en app/cv/tex.ts y
 * app/cv/plantilla.ts, todo `tex.crudo(...)` tiene que llevar un literal.
 */
export function crudo(texto: string): MarcadoTeX {
  return marcar(texto)
}

function etiqueta(partes: TemplateStringsArray, ...valores: readonly ValorTeX[]): MarcadoTeX {
  // .raw, no el valor cocinado: en una plantilla etiquetada, \n es un salto de
  // línea cocinado y \s es undefined; TeX necesita la barra invertida literal.
  if (!Array.isArray(partes) || !Array.isArray(partes.raw)) {
    throw new ErrorTeX('CV_TEX_ETIQUETA_INVALIDA', 'tex debe usarse como etiqueta: tex`…`')
  }
  let salida = partes.raw[0] ?? ''
  valores.forEach((valor, i) => {
    if (esMarcado(valor)) salida += valor.texto
    else if (typeof valor === 'string') salida += escaparDato(valor).texto
    else {
      throw new ErrorTeX(
        'CV_TEX_DATO_NO_TEXTO',
        `interpolación ${i}: se esperaba texto o MarcadoTeX y llegó ${valor === null ? 'null' : typeof valor}`,
      )
    }
    salida += partes.raw[i + 1] ?? ''
  })
  return marcar(salida)
}

/** La etiqueta y sus funciones, en un solo objeto. */
export interface EtiquetaTeX {
  (partes: TemplateStringsArray, ...valores: readonly ValorTeX[]): MarcadoTeX
  crudo(texto: string): MarcadoTeX
  dato(valor: string): MarcadoTeX
  url(valor: string): MarcadoTeX
  enlace(valor: string, texto?: ValorTeX): MarcadoTeX
  unir(partes: readonly MarcadoTeX[], separador?: string): MarcadoTeX
  vacio(): MarcadoTeX
  esMarcado(valor: unknown): valor is MarcadoTeX
}

/**
 * La puerta: `tex`...`` escapa por defecto, y `tex.crudo`/tex.url/tex.enlace/
 * tex.dato/tex.unir son los únicos otros productores de MarcadoTeX.
 */
export const tex: EtiquetaTeX = Object.assign(etiqueta, {
  crudo,
  dato: escaparDato,
  url,
  enlace,
  unir,
  vacio,
  esMarcado,
})
