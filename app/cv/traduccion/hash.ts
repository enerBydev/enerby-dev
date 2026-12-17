/**
 * La huella de una unidad: SHA-256 de versión + contexto + texto.
 *
 * Se reutiliza `hashUnidad` de `app/data/cv-esquema.ts` (Web Crypto, sin
 * `node:crypto`) para que el mismo hash salga en navegador, Node y Workers. El
 * valor que se hashea es una LISTA de tres elementos, cuyo orden es fijo: el
 * JSON canónico del esquema ordena claves de objeto pero conserva el orden de
 * las listas, que aquí es justo lo que queremos.
 *
 * La ruta NO entra en el hash (ver tipos.ts): mismo texto y mismo contexto en
 * dos sitios distintos comparten traducción.
 */
import { hashUnidad as hashDeValor } from '../../data/cv-esquema.ts'
import { type Unidad, VERSION_UNIDADES } from './tipos.ts'

/** La clave estable de una traducción: contexto + texto, sin ruta ni índices. */
export function claveUnidad(contexto: string, texto: string): string {
  return `${contexto}\u0000${texto}`
}

/** El valor exacto que se hashea. Exportado para poderlo probar. */
export function valorHasheable(unidad: Unidad, version: number = VERSION_UNIDADES): unknown[] {
  return [version, unidad.contexto, unidad.texto]
}

/** SHA-256 hexadecimal de una unidad. Determinista y sin red. */
export async function hashUnidad(
  unidad: Unidad,
  version: number = VERSION_UNIDADES,
): Promise<string> {
  return hashDeValor(valorHasheable(unidad, version))
}
