/**
 * La interfaz de traducción del CV: qué es una unidad, quién traduce y cómo falla.
 *
 * ═══ UNA UNIDAD ES UN TEXTO, NO UNA SECCIÓN ═══
 *
 * La unidad más pequeña que un traductor puede mejorar sin arrastrar el resto es
 * una hoja de texto del CV: una viñeta, un puesto, un rótulo. La ruta usa `[]`
 * para los elementos de lista (`experiencia[].puntos[]`) y por eso es ESTABLE:
 * reordenar el JSON no cambia la ruta de ninguna unidad.
 *
 * El `contexto` dice qué clase de texto es (cabecera, viñeta, rótulo…) y entra en
 * el hash junto al texto. La RUTA NO ENTRA: dos entradas con el mismo texto y el
 * mismo contexto comparten traducción aunque vivan en sitios distintos, y mover
 * un campo de sitio no obliga a retraducirlo.
 *
 * ═══ ERRORES NOMBRADOS, NUNCA UN FALLBACK ═══
 *
 * Un traductor que no sabe traducir algo LANZA `ErrorTraduccion` con un código.
 * Nunca devuelve el texto de origen como si fuera la traducción: un EN que en
 * realidad es ES se lee bien y es el peor fallo posible, porque nadie lo nota.
 */

/**
 * Versión de la identidad de una unidad. Entra en el hash: subirla invalida
 * TODOS los fixtures a propósito, para que una traducción vieja no se reutilice
 * en silencio cuando cambie el contrato.
 */
export const VERSION_UNIDADES = 1

/** Un texto traducible, con su ruta estable y su contexto. */
export interface Unidad {
  /** Ruta en el CV, sin índices: `formacion[].nota`, `etiquetas.nombresVolver.cv`. */
  ruta: string
  /** Texto en el idioma de origen (hoy ES), tal cual está en content/cv/es.json. */
  texto: string
  /** Dominio y registro del texto. Entra en el hash; la ruta no. */
  contexto: string
}

/** Lo que devuelve un traductor para una unidad. */
export interface ResultadoTraduccion {
  unidad: Unidad
  /** SHA-256 hexadecimal de `[VERSION_UNIDADES, contexto, texto]`. */
  hash: string
  /** El texto traducido. Nunca vacío y nunca igual al de origen. */
  texto: string
  proveedor: string
  modelo: string
}

/**
 * El contrato que implementa el mock hoy y el proveedor OpenAI-compatible en
 * CV-14. `traducir` es asíncrona porque el proveedor real hará red; el mock no.
 */
export interface Traductor {
  readonly proveedor: string
  readonly modelo: string
  traducir(unidad: Unidad): Promise<ResultadoTraduccion>
}

/** Una entrada de fixture: la traducción EN de un texto ES en un contexto. */
export interface FixtureMock {
  es: string
  contexto: string
  en: string
}

/** Los códigos de error de la capa de traducción. Se prueban por código, no por texto. */
export type CodigoErrorTraduccion =
  | 'CV_TRAD_PROVEEDOR_DESCONOCIDO'
  | 'CV_TRAD_MOCK_EN_PRODUCCION'
  | 'CV_TRAD_MOCK_NO_PUBLICA'
  | 'CV_TRAD_UNIDAD_DESCONOCIDA'
  | 'CV_TRAD_FIXTURE_INCOHERENTE'
  | 'CV_TRAD_TRADUCCION_VACIA'
  | 'CV_TRAD_TRADUCCION_ES'
  | 'CV_TRAD_POLITICA_SIN_CLASIFICAR'
  | 'CV_TRAD_POLITICA_AMBIGUA'
  | 'CV_TRAD_RUTA_PROHIBIDA'
  | 'CV_TRAD_ENTRADA_INVALIDA'
  | 'CV_TRAD_SALIDA_INVALIDA'
  | 'CV_TRAD_SALIDA_AUSENTE'
  | 'CV_TRAD_SALIDA_DIFIERE'
  | 'CV_TRAD_SIN_UNIDADES'
  // Proveedor OpenAI-compatible (CV-14): configuración, red y salida del modelo.
  | 'CV_TRAD_PROVEEDOR_CONFIG'
  | 'CV_TRAD_PROVEEDOR_URL'
  | 'CV_TRAD_PROVEEDOR_REDIRECT'
  | 'CV_TRAD_PROVEEDOR_HTTP'
  | 'CV_TRAD_PROVEEDOR_RED'
  | 'CV_TRAD_PROVEEDOR_TIEMPO_AGOTADO'
  | 'CV_TRAD_PROVEEDOR_RESPUESTA'
  | 'CV_TRAD_PROVEEDOR_ESQUEMA'
  | 'CV_TRAD_PROVEEDOR_TEXTO'
  // Pipeline incremental (CV-15): estructura, lock, presupuesto y validación.
  | 'CV_TRAD_ESTRUCTURA'
  | 'CV_TRAD_CONFLICTO'
  | 'CV_TRAD_LOCK_INVALIDO'
  | 'CV_TRAD_PRESUPUESTO'
  | 'CV_TRAD_SALIDA_CARACTERES'
  | 'CV_TRAD_SALIDA_LARGA'
  | 'CV_TRAD_GLOSARIO_PERDIDO'

/** El error de la capa de traducción. Lleva código porque el mensaje puede cambiar. */
export class ErrorTraduccion extends Error {
  readonly codigo: CodigoErrorTraduccion

  constructor(codigo: CodigoErrorTraduccion, mensaje: string) {
    super(`${codigo}: ${mensaje}`)
    this.name = 'ErrorTraduccion'
    this.codigo = codigo
  }
}
