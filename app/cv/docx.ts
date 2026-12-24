/**
 * El generador del DOCX: del ModeloCV a Markdown neutral, que pandoc compone.
 *
 * ═══ POR QUÉ DESDE EL MODELO Y NO DESDE EL .tex ═══
 *
 * El .tex lleva macros propias (\cvmedium con Jost, titlesec, enumitem) que
 * pandoc descarta o interpreta mal: el DOCX resultante perdería la jerarquía
 * que un ATS usa para navegar. El ModeloCV es la misma fuente que consume
 * tex.ts, así que los dos documentos no pueden contar cosas distintas.
 *
 * ═══ POR QUÉ MARKDOWN Y NO OOXML A MANO ═══
 *
 * pandoc ya sabe escribir OOXML con estilos de Word (Heading 1–4, listas
 * reales, numbering). Construir el XML a mano sería más código y otra cosa
 * que mantener sin ganar nada que el ATS note.
 *
 * ═══ LO QUE ESTE MÓDULO GARANTIZA ═══
 *
 * - Una sola columna, sin tablas: solo encabezados, párrafos y listas.
 * - El nombre es Heading 1 y cada sección Heading 2, en el orden del modelo.
 * - Nada de LaTeX ni HTML: el texto se escapa como DATO de Markdown.
 */
import type { ModeloCV, SeccionCV } from './modelo.ts'

/** Un bloque del documento, antes de convertirlo a Markdown. */
export type TipoBloqueDOCX = 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'li'

export interface BloqueDOCX {
  tipo: TipoBloqueDOCX
  texto: string
}

/**
 * Los caracteres que Markdown (pandoc) interpreta en cualquier posición.
 *
 * Se escapa de más a propósito: un dato del CV con \$ o _ no puede cambiar la
 * estructura del documento. Lo que pandoc recibe es literal y lo que sale en el
 * DOCX es el texto original, que es lo que el verificador compara.
 */
const ESPECIALES = /([\\`*_{}[\]<>#$^~])/g

/**
 * Un dato como texto literal de Markdown.
 *
 * El orden importa: la barra invertida se escapa PRIMERO; si no, se escaparían
 * las barras que introducen los demás escapes.
 */
export function escaparMarkdown(texto: string): string {
  const plano = texto.replace(/\s+/g, ' ').trim()
  return plano
    .replace(/\\/g, '\\\\')
    .replace(ESPECIALES, '\\$1')
    .replace(/^([-+=])/, '\\$1')
    .replace(/^(\d+)\./, '$1\\.')
}

/** Los enlaces se pintan como texto sin esquema, igual que en el PDF. */
const sinEsquema = (url: string): string => url.replace(/^https?:\/\//, '')

/**
 * El documento como bloques tipados. Es lo que se prueba contra el modelo:
 * cada texto que sale del ModeloCV tiene que estar aquí exactamente una vez.
 */
export function bloquesDOCX(modelo: ModeloCV): BloqueDOCX[] {
  const bloques: BloqueDOCX[] = []
  const meter = (tipo: TipoBloqueDOCX, texto: string): void => {
    if (texto.trim()) bloques.push({ tipo, texto })
  }

  // Cabecera: nombre, rol, contacto y enlaces. El nombre va como h1 porque un
  // ATS (y Word) lo leen como título del documento.
  meter('h1', modelo.contacto.nombre)
  meter('p', modelo.titular)
  meter(
    'p',
    [modelo.contacto.ubicacion, modelo.contacto.email, modelo.contacto.telefono]
      .filter(Boolean)
      .join(' | '),
  )
  if (modelo.contacto.enlaces.length > 0) {
    meter('p', modelo.contacto.enlaces.map((e) => e.texto).join(' | '))
  }

  const seccion = (s: SeccionCV): void => {
    meter('h2', s.titulo)
    switch (s.tipo) {
      case 'perfil':
        meter('p', s.resumen)
        break
      case 'destacados':
        for (const g of s.grupos) {
          meter('h3', g.titulo)
          for (const d of g.destacados) {
            meter('h4', d.nombre)
            if (d.anio) meter('p', String(d.anio))
            const enlaces = [d.repo, d.demo].filter((u): u is string => Boolean(u))
            if (enlaces.length > 0) meter('p', enlaces.map(sinEsquema).join(' | '))
            for (const l of d.lineas) meter('li', l)
            meter('p', `${modelo.rotulos.stack}: ${d.stack.join(' · ')}`)
          }
        }
        break
      case 'experiencia':
        for (const p of s.puestos) {
          meter('h3', p.rol)
          meter('p', [p.org, p.lugar, p.periodo].filter(Boolean).join(' | '))
          for (const punto of p.puntos) meter('li', punto)
          if (p.tecnologias) meter('p', p.tecnologias)
        }
        break
      case 'habilidades':
        for (const g of s.grupos) {
          meter('h3', g.titulo)
          for (const l of g.lineas) meter('p', l)
        }
        break
      case 'blandas':
      case 'idiomas':
        for (const item of s.items) meter('li', item)
        break
      case 'formacion':
        for (const e of s.estudios) {
          meter('h3', e.titulo)
          meter('p', [e.centro, e.periodo].filter(Boolean).join(' | '))
          if (e.nota) meter('p', e.nota)
        }
        break
      case 'cursos':
        for (const c of s.cursos) {
          meter('h3', c.titulo)
          meter(
            'p',
            [c.emisor, c.periodo, c.credencial && sinEsquema(c.credencial)]
              .filter(Boolean)
              .join(' | '),
          )
        }
        break
      case 'adicional':
        for (const fila of s.filas) meter('p', `${fila.k}: ${fila.v}`)
        break
    }
  }

  for (const s of modelo.secciones) seccion(s)
  return bloques
}

const PREFIJO: Record<TipoBloqueDOCX, string> = {
  h1: '# ',
  h2: '## ',
  h3: '### ',
  h4: '#### ',
  p: '',
  li: '- ',
}

/** Los bloques como Markdown: listas agrupadas y bloques separados por línea vacía. */
export function markdownDe(bloques: readonly BloqueDOCX[]): string {
  const partes: string[] = []
  let lista: string[] = []
  const cerrarLista = (): void => {
    if (lista.length > 0) {
      partes.push(lista.join('\n'))
      lista = []
    }
  }
  for (const bloque of bloques) {
    if (bloque.tipo === 'li') {
      lista.push('- ' + escaparMarkdown(bloque.texto))
      continue
    }
    cerrarLista()
    partes.push(PREFIJO[bloque.tipo] + escaparMarkdown(bloque.texto))
  }
  cerrarLista()
  return partes.join('\n\n') + '\n'
}

/** El Markdown completo de un idioma. */
export function generarMarkdown(modelo: ModeloCV): string {
  return markdownDe(bloquesDOCX(modelo))
}
