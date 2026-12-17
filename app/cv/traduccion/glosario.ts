/**
 * El glosario del CV: los términos que no se traducen.
 *
 * ═══ PARA QUÉ ═══
 *
 * Marcas y tecnologías (`Rust`, `Cloudflare`, `SSE`, `NVIDIA NIM`…) se escriben
 * igual en los dos idiomas. El glosario es la lista explícita de esos términos:
 *
 * - el pipeline COMPRUEBA que una traducción de máquina los conserva todos: si
 *   el ES dice `SSE` y el EN no, la traducción se rechaza (no se escribe);
 * - el hash del glosario entra en el lock: cambiarlo invalida las entradas de
 *   máquina, que se hicieron con otro glosario;
 * - `--revisar` lo enseña junto a cada unidad para que la persona lo compruebe.
 *
 * ═══ LO QUE NO ES ═══
 *
 * No es un diccionario: no dice cómo traducir nada, solo qué NO tocar. Un
 * término que se traduce (p. ej. `backend` → `backend` en este CV) no necesita
 * estar aquí; si se añade, la comprobación exige que aparezca literal.
 *
 * La comparación respeta límites de palabra: `API` casa en «API traffic» pero
 * no en «APIs», y `Git` no casa en «GitHub». Es a propósito: el glosario declara
 * términos, no prefijos.
 */

export interface Glosario {
  version: number
  /** Términos que se escriben igual en todos los idiomas. */
  conservar: readonly string[]
}

/** Lee y valida el glosario de un JSON ya parseado. */
export function leerGlosario(valor: unknown): Glosario {
  if (valor === null || typeof valor !== 'object' || Array.isArray(valor)) {
    throw new Error('glosario: debe ser un objeto { version, conservar }')
  }
  const objeto = valor as Record<string, unknown>
  const version = objeto.version
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new Error('glosario: «version» debe ser un entero positivo')
  }
  const conservar = objeto.conservar
  if (!Array.isArray(conservar)) {
    throw new Error('glosario: «conservar» debe ser una lista de términos')
  }
  const vistos = new Set<string>()
  for (const [i, termino] of conservar.entries()) {
    if (typeof termino !== 'string' || termino.trim() === '') {
      throw new Error(`glosario: conservar[${i}] debe ser un término no vacío`)
    }
    if (termino !== termino.trim()) {
      throw new Error(
        `glosario: conservar[${i}] tiene espacios en los extremos: ${JSON.stringify(termino)}`,
      )
    }
    if (vistos.has(termino)) {
      throw new Error(`glosario: el término «${termino}» está repetido`)
    }
    vistos.add(termino)
  }
  return { version, conservar: [...conservar] as string[] }
}

/** ¿El carácter cuenta como parte de una palabra? (letra o número, cualquier alfabeto) */
function esDePalabra(caracter: string | undefined): boolean {
  return caracter !== undefined && /[\p{L}\p{N}]/u.test(caracter)
}

/** ¿Aparece `termino` en `texto` con límites de palabra a los dos lados? */
export function contieneTermino(texto: string, termino: string): boolean {
  let desde = 0
  for (;;) {
    const i = texto.indexOf(termino, desde)
    if (i === -1) return false
    const antes = i === 0 ? undefined : texto[i - 1]
    const despues = texto[i + termino.length]
    if (!esDePalabra(antes) && !esDePalabra(despues)) return true
    desde = i + 1
  }
}

/** Los términos del glosario presentes en un texto. */
export function terminosPresentes(texto: string, glosario: Glosario): string[] {
  return glosario.conservar.filter((termino) => contieneTermino(texto, termino))
}

/**
 * Los términos que el ES usa y el EN perdió.
 *
 * Vacío significa que la traducción conserva todo lo que el glosario protege.
 */
export function terminosPerdidos(textoEs: string, textoEn: string, glosario: Glosario): string[] {
  return terminosPresentes(textoEs, glosario).filter(
    (termino) => !contieneTermino(textoEn, termino),
  )
}
