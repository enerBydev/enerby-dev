/**
 * El generador TeX: del modelo a un .tex completo, determinista y escapado.
 *
 * ═══ NADA DEL CV SE INTERPOLA COMO TeX ═══
 *
 * Todo dato del documento pasa por `escaparTeX` antes de entrar en la plantilla.
 * No hay una sola interpolación cruda: si un campo del JSON trae `\input`,
 * `%`, llaves o `$`, sale como texto. La lista de caracteres es conservadora a
 * propósito; CV-08 la endurece (Unicode, controles, URLs).
 *
 * ═══ DETERMINISTA ═══
 *
 * Sin fechas, sin entorno, sin orden de objetos dependiente de la máquina: el
 * mismo modelo produce el mismo texto, byte a byte. El golden lo comprueba.
 *
 * ═══ LAS FUENTES, POR RUTA RELATIVA A build/cv/ ═══
 *
 * El .tex se genera en `build/cv/`, así que `../../content/cv/fuentes/` resuelve
 * a la raíz del repo. Se compila desde esa carpeta (`cd build/cv && tectonic
 * --only-cached es.tex`). Una ruta absoluta haría el documento dependiente de la
 * máquina y rompería el determinismo.
 *
 * ═══ EL SISTEMA VISUAL VIVE EN plantilla.ts ═══
 *
 * Aquí solo se decide QUÉ se pinta y en qué orden; CÓMO se pinta (geometría,
 * fuentes, colores, listas, metadatos) está en `app/cv/plantilla.ts`. Así la
 * guarda estructural (`revisarEstructura`) y el preámbulo son la misma fuente
 * de verdad para las pruebas y para el documento.
 */

import type { ModeloCV, SeccionCV } from './modelo.ts'
import { cierre, type IdiomaCV, type MetadatosCV, preambulo } from './plantilla.ts'

/**
 * Carácter → sustitución TeX. En UNA pasada: encadenar `replace` sobre el
 * resultado volvería a escapar las llaves que introduce la sustitución del
 * backslash.
 *
 * `\textbackslash{}` y compañía son comandos de LaTeX base (TS1), no paquetes
 * adicionales: el bundle mínimo de Tectonic los tiene.
 */
const MAPA_ESCAPE: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '{': '\\textbraceleft{}',
  '}': '\\textbraceright{}',
  $: '\\textdollar{}',
  '&': '\\&',
  '#': '\\#',
  '%': '\\%',
  _: '\\_',
  '^': '\\textasciicircum{}',
  '~': '\\textasciitilde{}',
}

/** Escapa un dato para que sea TEXTO y nunca estructura. */
export function escaparTeX(valor: string): string {
  let salida = ''
  for (const caracter of valor) salida += MAPA_ESCAPE[caracter] ?? caracter
  return salida
}

// ── Piezas del documento ────────────────────────────────────────────────────

/** Tamaños en un solo sitio: el cuerpo y sus dos voces auxiliares. */
const CUERPO = '\\fontsize{9.6pt}{12.2pt}\\selectfont'
const META = '\\cvmono\\fontsize{7.6pt}{9.4pt}\\selectfont\\color{cvgris}'
const MONO = '\\cvmono\\fontsize{7.6pt}{9.4pt}\\selectfont'

/** Una sección de verdad: título, filete (titlesec) y salto de página digno. */
function tituloSeccion(texto: string): string[] {
  // Cuatro líneas: el encabezado no se queda solo al pie de página. El
  // `\needspace` de cada entrada protege la entrada; este, la sección.
  return ['\\needspace{4\\baselineskip}', `\\section{${escaparTeX(texto)}}`]
}

/** Título de una entrada con su metadato (periodo, año) alineado a la derecha. */
function entrada(titulo: string, meta?: string): string[] {
  const derecha = meta ? `\\hfill{${META} ${escaparTeX(meta)}}` : ''
  return [
    // Media entrada arriba y media abajo es el defecto más común de un CV.
    '\\needspace{3\\baselineskip}',
    `{\\cvmedium\\fontsize{10.2pt}{12.4pt}\\selectfont ${escaparTeX(titulo)}}${derecha}\\par`,
  ]
}

/** La segunda línea de una entrada: organización, centro, emisor. */
function sub(texto: string): string {
  return `{\\cvbook\\fontsize{9.2pt}{11.6pt}\\selectfont\\color{cvgris} ${escaparTeX(texto)}}\\par`
}

/** La línea técnica: stack, tecnologías, enlaces en mono. */
function mono(texto: string): string {
  return `{${MONO}\\color{cvgris} ${escaparTeX(texto)}}\\par`
}

/** Un grupo de viñetas como UNA lista real (enumitem), no guiones sueltos. */
function lista(items: readonly string[], compacta = false): string[] {
  if (items.length === 0) return []
  const entorno = compacta ? 'itemize' : 'itemize'
  return [
    `\\begin{${entorno}}`,
    ...items.map((item) => `\\item ${escaparTeX(item)}`),
    `\\end{${entorno}}`,
  ]
}

// ── Secciones ───────────────────────────────────────────────────────────────

function renderSeccion(seccion: SeccionCV, rotulos: ModeloCV['rotulos']): string[] {
  const lineas: string[] = [...tituloSeccion(seccion.titulo)]

  switch (seccion.tipo) {
    case 'perfil':
      lineas.push(`{${CUERPO} ${escaparTeX(seccion.resumen)}}\\par`)
      break

    case 'destacados':
      for (const grupo of seccion.grupos) {
        lineas.push(
          `{\\cvmono\\fontsize{7.8pt}{9.6pt}\\selectfont\\color{cvgris}\\MakeUppercase{${escaparTeX(grupo.titulo)}}}\\par`,
        )
        for (const d of grupo.destacados) {
          lineas.push(...entrada(d.nombre, d.anio))
          const enlaces = [d.repo, d.demo].filter((u): u is string => Boolean(u))
          if (enlaces.length > 0) {
            lineas.push(mono(enlaces.map((u) => u.replace(/^https?:\/\//, '')).join(' | ')))
          }
          lineas.push(...lista(d.lineas))
          lineas.push(mono(`${rotulos.stack}: ${d.stack.join(' · ')}`))
          lineas.push('\\vspace{2pt}')
        }
      }
      break

    case 'experiencia':
      for (const puesto of seccion.puestos) {
        lineas.push(...entrada(puesto.rol, puesto.periodo))
        lineas.push(
          `{\\cvbook\\fontsize{9.2pt}{11.6pt}\\selectfont\\color{cvgris} ${escaparTeX(puesto.org)}}` +
            `\\hfill{${META} ${escaparTeX(puesto.lugar)}}\\par`,
        )
        lineas.push(...lista(puesto.puntos))
        if (puesto.tecnologias) lineas.push(mono(puesto.tecnologias))
        lineas.push('\\vspace{2pt}')
      }
      break

    case 'habilidades':
      for (const grupo of seccion.grupos) {
        lineas.push('\\needspace{2\\baselineskip}')
        lineas.push(
          `{\\cvmedium\\fontsize{9.4pt}{11.6pt}\\selectfont ${escaparTeX(grupo.titulo)}}\\par`,
        )
        for (const linea of grupo.lineas) lineas.push(`{${CUERPO} ${escaparTeX(linea)}}\\par`)
      }
      break

    case 'blandas':
      lineas.push(...lista(seccion.items))
      break

    case 'formacion':
      for (const estudio of seccion.estudios) {
        lineas.push(...entrada(estudio.titulo, estudio.periodo))
        lineas.push(sub(estudio.centro))
        lineas.push(`{${CUERPO} ${escaparTeX(estudio.nota)}}\\par`)
        lineas.push('\\vspace{2pt}')
      }
      break

    case 'cursos':
      for (const curso of seccion.cursos) {
        lineas.push(...entrada(curso.titulo, curso.periodo))
        lineas.push(sub(curso.credencial ? `${curso.emisor} | ${curso.credencial}` : curso.emisor))
      }
      break

    case 'idiomas':
      lineas.push(...lista(seccion.items))
      break

    case 'adicional':
      for (const fila of seccion.filas) {
        lineas.push(
          `{${MONO}\\color{cvgris} ${escaparTeX(fila.k)}}: {${CUERPO} ${escaparTeX(fila.v)}}\\par`,
        )
      }
      break
  }

  return lineas
}

// ── La cabecera ────────────────────────────────────────────────────────────

function cabecera(modelo: ModeloCV): string[] {
  const e = escaparTeX
  // La cabecera se centra como en la hoja web; el CUERPO sigue \raggedright.
  // Es la única excepción y es deliberada: el glifo y el nombre forman el
  // membrete, no un párrafo.
  const lineas = [
    '\\begin{center}',
    '{\\cvglifo}\\par',
    '\\vspace{1pt}',
    `{\\cvmedium\\fontsize{20pt}{23pt}\\selectfont\\color{cvtinta} ${e(modelo.contacto.nombre)}}\\par`,
    '\\vspace{1pt}',
    `{\\cvbook\\fontsize{10.5pt}{13pt}\\selectfont\\color{cvgris} ${e(modelo.titular)}}\\par`,
    '\\vspace{2pt}',
    mono([modelo.contacto.ubicacion, modelo.contacto.email, modelo.contacto.telefono].join(' | ')),
  ]

  if (modelo.contacto.enlaces.length > 0) {
    lineas.push(mono(modelo.contacto.enlaces.map((enlace) => enlace.texto).join(' | ')))
  }

  lineas.push('\\end{center}', '{\\color{cvtinta}\\hrule height 0.8pt}', '\\vspace{2pt}')
  return lineas
}

// ── Metadatos del PDF ──────────────────────────────────────────────────────

const PALABRAS_CLAVE: Record<IdiomaCV, string> = {
  es: 'CV, desarrollo de software, Rust, TypeScript, backend',
  en: 'resume, software development, Rust, TypeScript, backend',
}

/**
 * Los metadatos que hyperref escribe en el PDF. Los tres campos que vienen del
 * modelo se escapan como cualquier otro dato; `pdflang` y las palabras clave
 * los fija la plantilla.
 */
export function metadatosPDF(modelo: ModeloCV): MetadatosCV {
  return {
    idioma: modelo.idioma,
    titulo: escaparTeX(`CV · ${modelo.contacto.nombre}`),
    autor: escaparTeX(modelo.contacto.nombre),
    asunto: escaparTeX(modelo.titular),
    palabrasClave: PALABRAS_CLAVE[modelo.idioma],
  }
}

// ── El documento ────────────────────────────────────────────────────────────

/**
 * Genera el .tex completo. El único argumento es el modelo ya construido: la
 * función no lee nada, no mira el reloj y no conoce el entorno.
 */
export function generarTeX(modelo: ModeloCV): string {
  const lineas: string[] = [
    `% Generado por app/cv/tex.ts desde content/cv/${modelo.idioma}.json. NO EDITAR A MANO.`,
    '% Regenerar: nix develop -c just cv-tex',
    ...preambulo(metadatosPDF(modelo)),
    '',
    ...cabecera(modelo),
    '',
  ]

  for (const seccion of modelo.secciones) {
    lineas.push(...renderSeccion(seccion, modelo.rotulos), '')
  }

  lineas.push(...cierre())
  return `${lineas.join('\n')}\n`
}
