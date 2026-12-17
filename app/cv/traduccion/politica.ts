/**
 * La política de la HOJA: qué hace el pipeline con cada campo del CV.
 *
 * ═══ CUATRO CLASES, NINGUNA HOJA SIN CLASIFICAR ═══
 *
 * - `traducible` — el proveedor puede escribir su EN cuando la unidad es nueva
 *   o cambió. Es la única clase que gasta llamadas.
 * - `intacta`   — el texto es el MISMO en los dos idiomas (un slug, una lista de
 *   tecnologías, «Stack»). El pipeline copia el ES y no llama a nadie.
 * - `revisar`   — lo escribe una persona: fechas, nombres de organización,
 *   lugares, líneas que mezclan tecnologías con prosa. El pipeline NUNCA lo
 *   manda a máquina; si el ES cambió o falta el EN, lo marca `pendiente`.
 * - `estructura`— no es texto del documento (`codigo`): el pipeline lo fija al
 *   idioma destino.
 *
 * Una hoja nueva sin clasificar LANZA un error con nombre: el campo no se cuela
 * al documento EN en español ni desaparece en silencio.
 *
 * ═══ SE DERIVA DE LA TABLA DE CV-13, CON CAMBIOS EXPLÍCITOS ═══
 *
 * La tabla de `unidades.ts` ya recorre el esquema y define el `contexto` de
 * cada texto (que entra en el hash de las unidades traducibles). Repetirla aquí
 * habría creado dos fuentes que se desincronizan en cuanto se añada un campo.
 * Así que se hereda, y cada cambio de clase vive en `CAMBIOS` con su motivo:
 *
 *   - intacta de CV-13 → `revisar` por defecto: una fecha o un nombre propio no
 *     se toca a máquina, y el EN actual ya está localizado a mano.
 *   - solo se quedan `intacta` las hojas que HOY son idénticas en ES y EN.
 *
 * ═══ SIN I/O ═══
 *
 * Este módulo no lee archivos: recibe el CV cargado. Quien lee es el CLI.
 */

import { ErrorTraduccion } from './tipos.ts'
import { coincide, POLITICA_UNIDADES } from './unidades.ts'

export type ClaseHoja = 'traducible' | 'intacta' | 'estructura' | 'revisar'

export interface EntradaPoliticaPipeline {
  /** Ruta con `[]` para listas y `*` para un nivel abierto. */
  patron: string
  clase: ClaseHoja
  /** Dominio y registro del texto. Entra en el hash de las unidades traducibles. */
  contexto: string
  justificacion: string
}

/**
 * Los cambios respecto a la tabla de CV-13. Un patrón que no exista allí es un
 * error de este módulo, no una entrada que se ignora.
 */
const CAMBIOS: Readonly<Record<string, { clase: ClaseHoja; justificacion: string }>> = {
  'destacados[].slug': {
    clase: 'intacta',
    justificacion: 'Identificador del proyecto: ES y EN comparten el mismo slug.',
  },
  'experiencia[].tecnologias': {
    clase: 'intacta',
    justificacion: 'Nombres de tecnología: se copian del ES, no se traducen.',
  },
  'etiquetas.stack': {
    clase: 'intacta',
    justificacion: '«Stack» es el término que se usa igual en inglés.',
  },
  'cursos[].emisor': {
    clase: 'revisar',
    justificacion: 'Emisor de un curso: nombre propio o entidad, lo decide una persona.',
  },
  'cursos[].credencial': {
    clase: 'revisar',
    justificacion: 'Folio o URL de la credencial: una persona decide si se copia o se adapta.',
  },
}

/** La tabla completa: cada patrón de CV-13 con su clase de pipeline. */
export const POLITICA_PIPELINE: readonly EntradaPoliticaPipeline[] = POLITICA_UNIDADES.map(
  (entrada) => {
    const cambio = CAMBIOS[entrada.patron]
    if (cambio) return { ...entrada, ...cambio }
    return {
      ...entrada,
      clase: entrada.clase === 'intacta' ? 'revisar' : entrada.clase,
      justificacion:
        entrada.clase === 'intacta'
          ? 'Texto que una persona escribe en cada idioma (fecha, nombre propio, mezcla de prosa y tecnología): nunca a máquina.'
          : entrada.justificacion,
    }
  },
)

/** Los patrones que CAMBIAN de clase tienen que existir en la tabla heredada. */
for (const patron of Object.keys(CAMBIOS)) {
  if (!POLITICA_UNIDADES.some((entrada) => entrada.patron === patron)) {
    throw new ErrorTraduccion(
      'CV_TRAD_POLITICA_SIN_CLASIFICAR',
      `el cambio de política «${patron}» no corresponde a ningún patrón del esquema`,
    )
  }
}

/**
 * La entrada de política de una ruta lógica (`experiencia[].puntos[]`).
 * Falla si no hay exactamente una coincidencia.
 */
export function clasificarHoja(ruta: string): EntradaPoliticaPipeline {
  const coincidencias = POLITICA_PIPELINE.filter((entrada) => coincide(entrada.patron, ruta))
  const [primera] = coincidencias
  if (!primera) {
    throw new ErrorTraduccion(
      'CV_TRAD_POLITICA_SIN_CLASIFICAR',
      `«${ruta}» no está en POLITICA_PIPELINE; una hoja nueva se clasifica ` +
        '(traducible/intacta/estructura/revisar) con su justificación, no se deja desaparecer.',
    )
  }
  if (coincidencias.length > 1) {
    throw new ErrorTraduccion(
      'CV_TRAD_POLITICA_AMBIGUA',
      `«${ruta}» casa con varios patrones: ${coincidencias.map((e) => e.patron).join(', ')}`,
    )
  }
  return primera
}

/** Cuántas hojas de cada clase hay en una lista de rutas. */
export function contarClases(rutas: Iterable<string>): Record<ClaseHoja, number> {
  const cuenta: Record<ClaseHoja, number> = {
    traducible: 0,
    intacta: 0,
    estructura: 0,
    revisar: 0,
  }
  for (const ruta of rutas) cuenta[clasificarHoja(ruta).clase] += 1
  return cuenta
}
