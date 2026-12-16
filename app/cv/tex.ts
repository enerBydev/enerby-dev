/**
 * El generador TeX: del modelo a un .tex completo, determinista y escapado.
 *
 * ═══ NADA DEL CV SE INTERPOLA COMO TeX ═══
 *
 * Todo dato del documento pasa por `escaparTeX` antes de entrar en la plantilla.
 * No hay una sola interpolación cruda: si un campo del JSON trae `\input`,
 * `%`, llaves o `$`, sale como texto. La lista de caracteres es conservadora a
 * propósito; CV-08 la endurece (Unicode, controles, URLs) y CV-07 es quien
 * diseña la plantilla completa. Aquí solo hay una plantilla MÍNIMA que compila
 * con Tectonic y las fuentes vendorizadas.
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
 */

import type { ModeloCV, SeccionCV } from './modelo.ts'

const FUENTES = '../../content/cv/fuentes/'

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

// ── Piezas de la plantilla ───────────────────────────────────────────────────

function tituloSeccion(texto: string): string[] {
  return [
    `\\vspace{4pt}{\\cvmedium\\fontsize{10pt}{12pt}\\selectfont ${escaparTeX(texto)}}\\par`,
    '\\vspace{1pt}\\hrule height 0.4pt\\vspace{2pt}',
  ]
}

/** Título de una entrada con su metadato (periodo, año) alineado a la derecha. */
function entrada(titulo: string, meta?: string): string {
  const derecha = meta
    ? `\\hfill{\\cvmono\\fontsize{8pt}{10pt}\\selectfont ${escaparTeX(meta)}}`
    : ''
  return `{\\cvmedium ${escaparTeX(titulo)}}${derecha}\\par`
}

function sub(texto: string): string {
  return `{\\cvbook\\itshape ${escaparTeX(texto)}}\\par`
}

function mono(texto: string): string {
  return `{\\cvmono\\fontsize{8pt}{10pt}\\selectfont ${escaparTeX(texto)}}\\par`
}

/** Una viñeta. El guion es ASCII y el diseño de la marca es CV-07. */
function vineta(texto: string): string {
  return `- ${escaparTeX(texto)}\\par`
}

// ── Secciones ───────────────────────────────────────────────────────────────

function renderSeccion(seccion: SeccionCV, rotulos: ModeloCV['rotulos']): string[] {
  const lineas: string[] = [...tituloSeccion(seccion.titulo)]

  switch (seccion.tipo) {
    case 'perfil':
      lineas.push(`${escaparTeX(seccion.resumen)}\\par`)
      break

    case 'destacados':
      for (const grupo of seccion.grupos) {
        lineas.push(
          `\\vspace{2pt}{\\cvmono\\fontsize{8pt}{10pt}\\selectfont ${escaparTeX(grupo.titulo)}}\\par`,
        )
        for (const d of grupo.destacados) {
          lineas.push(entrada(d.nombre, d.anio))
          const enlaces = [d.repo, d.demo].filter((u): u is string => Boolean(u))
          if (enlaces.length > 0) {
            lineas.push(mono(enlaces.map((u) => u.replace(/^https?:\/\//, '')).join(' | ')))
          }
          for (const linea of d.lineas) lineas.push(vineta(linea))
          lineas.push(mono(`${rotulos.stack}: ${d.stack.join(' · ')}`))
        }
      }
      break

    case 'experiencia':
      for (const puesto of seccion.puestos) {
        lineas.push(entrada(puesto.rol, puesto.periodo))
        lineas.push(
          `{\\cvbook\\itshape ${escaparTeX(puesto.org)}}` +
            `\\hfill{\\cvmono\\fontsize{8pt}{10pt}\\selectfont ${escaparTeX(puesto.lugar)}}\\par`,
        )
        for (const punto of puesto.puntos) lineas.push(vineta(punto))
        if (puesto.tecnologias) lineas.push(mono(puesto.tecnologias))
      }
      break

    case 'habilidades':
      for (const grupo of seccion.grupos) {
        lineas.push(`{\\cvmedium ${escaparTeX(grupo.titulo)}}\\par`)
        for (const linea of grupo.lineas) lineas.push(`${escaparTeX(linea)}\\par`)
      }
      break

    case 'blandas':
      for (const item of seccion.items) lineas.push(vineta(item))
      break

    case 'formacion':
      for (const estudio of seccion.estudios) {
        lineas.push(entrada(estudio.titulo, estudio.periodo))
        lineas.push(sub(estudio.centro))
        lineas.push(`${escaparTeX(estudio.nota)}\\par`)
      }
      break

    case 'cursos':
      for (const curso of seccion.cursos) {
        lineas.push(entrada(curso.titulo, curso.periodo))
        lineas.push(sub(curso.credencial ? `${curso.emisor} | ${curso.credencial}` : curso.emisor))
      }
      break

    case 'idiomas':
      for (const item of seccion.items) lineas.push(vineta(item))
      break

    case 'adicional':
      for (const fila of seccion.filas) {
        lineas.push(
          `{\\cvmono\\fontsize{8pt}{10pt}\\selectfont ${escaparTeX(fila.k)}}: ` +
            `${escaparTeX(fila.v)}\\par`,
        )
      }
      break
  }

  return lineas
}

// ── El documento ────────────────────────────────────────────────────────────

/**
 * Genera el .tex completo. El único argumento es el modelo ya construido: la
 * función no lee nada, no mira el reloj y no conoce el entorno.
 */
export function generarTeX(modelo: ModeloCV): string {
  const e = escaparTeX
  const lineas: string[] = [
    `% Generado por app/cv/tex.ts desde content/cv/${modelo.idioma}.json. NO EDITAR A MANO.`,
    '% Regenerar: nix develop -c just cv-tex',
    '\\documentclass[11pt,a4paper]{article}',
    '\\usepackage{fontspec}',
    '\\setlength{\\parindent}{0pt}',
    '\\setlength{\\parskip}{4pt}',
    // Válvula de seguridad de TeX: sin patrones de partición en español (babel
    // llega con la plantilla de CV-07) una palabra larga puede desbordar la caja.
    '\\setlength{\\emergencystretch}{3em}',
    `\\newfontfamily\\cvbook{Jost-400-Book}[Path=${FUENTES}, Extension=.ttf]`,
    `\\newfontfamily\\cvmedium{Jost-500-Medium}[Path=${FUENTES}, Extension=.ttf]`,
    `\\newfontfamily\\cvmono{JetBrainsMono-Regular}[Path=${FUENTES}, Extension=.ttf]`,
    `\\setmainfont{Jost-400-Book}[Path=${FUENTES}, Extension=.ttf]`,
    '\\begin{document}',
    '',
    // Cabecera: nombre, titular y contacto. El teléfono va aquí a propósito: es
    // el PDF que alguien descarga, no el HTML indexado (CV-11 lo verifica).
    `{\\cvmedium\\fontsize{20pt}{24pt}\\selectfont ${e(modelo.contacto.nombre)}}\\par`,
    `{\\cvbook\\fontsize{11pt}{14pt}\\selectfont ${e(modelo.titular)}}\\par`,
    mono([modelo.contacto.ubicacion, modelo.contacto.email, modelo.contacto.telefono].join(' | ')),
  ]

  if (modelo.contacto.enlaces.length > 0) {
    lineas.push(mono(modelo.contacto.enlaces.map((enlace) => enlace.texto).join(' | ')))
  }

  lineas.push('\\vspace{2pt}\\hrule height 0.8pt\\vspace{4pt}', '')

  for (const seccion of modelo.secciones) {
    lineas.push(...renderSeccion(seccion, modelo.rotulos), '')
  }

  lineas.push('\\end{document}')
  return `${lineas.join('\n')}\n`
}
