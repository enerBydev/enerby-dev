/**
 * Qué se traduce del CV, con qué contexto, y cómo se vuelve a montar el documento.
 *
 * ═══ LA POLÍTICA ES UNA TABLA, COMO LA COBERTURA DEL .TEX ═══
 *
 * Cada hoja de texto de `content/cv/es.json` tiene que estar clasificada UNA vez:
 *
 *   - `traducible` — es una unidad; el traductor decide su EN.
 *   - `intacta`    — se copia tal cual: nombre propio, nombre de tecnología,
 *                     fecha o ruta. No es pereza: es que su traducción correcta
 *                     ES el mismo texto, y un traductor que las tocara estaría
 *                     inventando.
 *   - `estructura` — no es texto del documento: `codigo` lo fija el pipeline
 *                     al idioma destino.
 *
 * Una hoja nueva sin clasificar rompe el gate con un error NOMBRADO en vez de
 * colarse al documento EN en español o desaparecer.
 *
 * ═══ SIN I/O ═══
 *
 * Este módulo recibe el CV ya cargado. Quien lee archivos es el CLI, y así se
 * puede probar con datos en memoria y siempre da el mismo resultado.
 */

import { claveUnidad } from './hash.ts'
import type { ResultadoTraduccion, Traductor } from './tipos.ts'
import { ErrorTraduccion } from './tipos.ts'

export type ClaseUnidad = 'traducible' | 'intacta' | 'estructura'

export interface EntradaPolitica {
  /** Ruta con `[]` para listas y `*` para un nivel abierto. */
  patron: string
  clase: ClaseUnidad
  /** Qué clase de texto es. Entra en el hash de las unidades traducibles. */
  contexto: string
  justificacion: string
}

/**
 * La tabla. Los patrones se comprueban contra el JSON de verdad, no contra el
 * tipo: un campo que el panel añada mañana aparece aquí igualmente.
 */
export const POLITICA_UNIDADES: readonly EntradaPolitica[] = [
  {
    patron: 'codigo',
    clase: 'estructura',
    contexto: 'CV · idioma del documento',
    justificacion: 'Marca el idioma del archivo; el pipeline lo fija al destino y no se traduce.',
  },
  {
    patron: 'titular',
    clase: 'traducible',
    contexto: 'CV · cabecera · titular',
    justificacion: 'Titular profesional: prosa que se lee en el documento.',
  },
  {
    patron: 'resumen',
    clase: 'traducible',
    contexto: 'CV · cabecera · resumen',
    justificacion: 'Párrafo de perfil: prosa.',
  },
  {
    patron: 'destacados[].slug',
    clase: 'intacta',
    contexto: 'CV · intacta · identificador de proyecto',
    justificacion: 'Identificador: resuelve la ficha del proyecto y no se pinta como texto.',
  },
  {
    patron: 'destacados[].lineas[]',
    clase: 'traducible',
    contexto: 'CV · destacados · viñeta de proyecto',
    justificacion: 'Viñetas descriptivas de un proyecto: prosa.',
  },
  {
    patron: 'experiencia[].rol',
    clase: 'traducible',
    contexto: 'CV · experiencia · puesto',
    justificacion: 'Nombre del puesto: prosa.',
  },
  {
    patron: 'experiencia[].org',
    clase: 'intacta',
    contexto: 'CV · intacta · nombre de la organización',
    justificacion: 'Nombre propio de la empresa u organización; no se traduce.',
  },
  {
    patron: 'experiencia[].periodo',
    clase: 'intacta',
    contexto: 'CV · intacta · fecha',
    justificacion: 'Fecha: se formatea por locale, no se traduce como texto libre.',
  },
  {
    patron: 'experiencia[].lugar',
    clase: 'intacta',
    contexto: 'CV · intacta · topónimo',
    justificacion: 'Topónimo; los sufijos de modalidad se resolverán campo a campo en CV-15.',
  },
  {
    patron: 'experiencia[].puntos[]',
    clase: 'traducible',
    contexto: 'CV · experiencia · viñeta',
    justificacion: 'Viñetas de lo hecho en el puesto: prosa.',
  },
  {
    patron: 'experiencia[].tecnologias',
    clase: 'intacta',
    contexto: 'CV · intacta · nombres de tecnología',
    justificacion: 'Lista de nombres de tecnología y productos: el término es el mismo en EN.',
  },
  {
    patron: 'habilidades[].titulo',
    clase: 'traducible',
    contexto: 'CV · habilidades · nombre de grupo',
    justificacion: 'Rótulo del grupo de habilidades: prosa corta.',
  },
  {
    patron: 'habilidades[].lineas[]',
    clase: 'intacta',
    contexto: 'CV · intacta · nombres de tecnología',
    justificacion:
      'Listas de tecnologías y productos; el título del grupo sí se traduce. La prosa suelta que haya dentro queda pendiente de CV-15, documentada como limitación.',
  },
  {
    patron: 'blandas[]',
    clase: 'traducible',
    contexto: 'CV · habilidades blandas · elemento',
    justificacion: 'Habilidad blanda: prosa.',
  },
  {
    patron: 'formacion[].titulo',
    clase: 'traducible',
    contexto: 'CV · formación · título',
    justificacion: 'Nombre del estudio: prosa.',
  },
  {
    patron: 'formacion[].centro',
    clase: 'intacta',
    contexto: 'CV · intacta · nombre del centro',
    justificacion: 'Nombre propio de la institución; el sufijo de modalidad queda para CV-15.',
  },
  {
    patron: 'formacion[].periodo',
    clase: 'intacta',
    contexto: 'CV · intacta · fecha o estado',
    justificacion: 'Fechas y estados administrativos: se formatean, no se traducen.',
  },
  {
    patron: 'formacion[].nota',
    clase: 'traducible',
    contexto: 'CV · formación · nota',
    justificacion: 'Nota explicativa del estudio: prosa.',
  },
  {
    patron: 'cursos[].titulo',
    clase: 'traducible',
    contexto: 'CV · cursos · título',
    justificacion: 'Título del curso: prosa.',
  },
  {
    patron: 'cursos[].emisor',
    clase: 'traducible',
    contexto: 'CV · cursos · emisor',
    justificacion:
      'Emisor del curso: puede ser nombre propio, pero es texto de documento y se decide caso a caso.',
  },
  {
    patron: 'cursos[].periodo',
    clase: 'intacta',
    contexto: 'CV · intacta · fecha',
    justificacion: 'Fecha del curso: se formatea por locale.',
  },
  {
    patron: 'cursos[].credencial',
    clase: 'traducible',
    contexto: 'CV · cursos · credencial',
    justificacion: 'Identificador o nombre de la credencial: texto de documento.',
  },
  {
    patron: 'idiomas[]',
    clase: 'traducible',
    contexto: 'CV · idiomas · elemento',
    justificacion: 'Nombre del idioma y nivel: prosa.',
  },
  {
    patron: 'adicional[].k',
    clase: 'traducible',
    contexto: 'CV · información adicional · clave',
    justificacion: 'Rótulo de la fila: prosa corta.',
  },
  {
    patron: 'adicional[].v',
    clase: 'traducible',
    contexto: 'CV · información adicional · valor',
    justificacion: 'Valor de la fila: prosa corta.',
  },
  // Rótulos de sección.
  ...[
    'perfil',
    'destacados',
    'experiencia',
    'habilidades',
    'blandas',
    'formacion',
    'idiomas',
    'adicional',
    'cursos',
  ].map(
    (clave): EntradaPolitica => ({
      patron: `etiquetas.${clave}`,
      clase: 'traducible',
      contexto: 'CV · rótulo de sección',
      justificacion: 'Rótulo de una sección del documento: prosa de interfaz que el .tex pinta.',
    }),
  ),
  {
    patron: 'etiquetas.stack',
    clase: 'intacta',
    contexto: 'CV · intacta · término ya en inglés',
    justificacion: '«Stack» es el término que se usa igual en EN.',
  },
  {
    patron: 'etiquetas.descargar',
    clase: 'traducible',
    contexto: 'CV · navegación · texto',
    justificacion: 'Texto del botón de descarga: prosa de interfaz.',
  },
  {
    patron: 'etiquetas.volver',
    clase: 'traducible',
    contexto: 'CV · navegación · texto',
    justificacion: 'Texto del enlace de vuelta: prosa de interfaz.',
  },
  {
    patron: 'etiquetas.otroIdioma',
    clase: 'intacta',
    contexto: 'CV · intacta · nombre del otro idioma',
    justificacion: '«English» ya está en inglés; el rótulo del otro idioma lo decide CV-16.',
  },
  {
    patron: 'etiquetas.otroIdiomaRuta',
    clase: 'intacta',
    contexto: 'CV · intacta · ruta',
    justificacion: 'Ruta de navegación, no texto: no se traduce.',
  },
  {
    patron: 'etiquetas.verboVolver',
    clase: 'traducible',
    contexto: 'CV · navegación · texto',
    justificacion: 'Verbo del enlace de vuelta: prosa de interfaz.',
  },
  {
    patron: 'etiquetas.nombresVolver.*',
    clase: 'traducible',
    contexto: 'CV · navegación · texto',
    justificacion: 'Registro abierto ruta → texto de navegación; cada valor es prosa de interfaz.',
  },
  {
    patron: 'etiquetas.categorias.*',
    clase: 'traducible',
    contexto: 'CV · rótulo de categoría',
    justificacion: 'Cabecera del grupo de proyectos destacados: prosa.',
  },
]

/** ¿El patrón (con `[]` ya colapsado en la ruta y `*` comodín) casa con la ruta? */
export function coincide(patron: string, ruta: string): boolean {
  const p = patron.split('.')
  const r = ruta.split('.')
  return p.length === r.length && p.every((segmento, i) => segmento === '*' || segmento === r[i])
}

/** La entrada de política de una ruta. Falla si no hay exactamente una. */
export function clasificarRuta(ruta: string): EntradaPolitica {
  const coincidencias = POLITICA_UNIDADES.filter((entrada) => coincide(entrada.patron, ruta))
  const [primera] = coincidencias
  if (!primera) {
    throw new ErrorTraduccion(
      'CV_TRAD_POLITICA_SIN_CLASIFICAR',
      `«${ruta}» no está en POLITICA_UNIDADES; un campo nuevo se clasifica ` +
        '(traducible/intacta/estructura) con su justificación, no se deja desaparecer.',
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

export interface HojaTexto {
  ruta: string
  texto: string
}

/** Todas las hojas de TEXTO de un documento, con ruta normalizada (`[]`). */
export function hojasDeTexto(valor: unknown): HojaTexto[] {
  const hojas: HojaTexto[] = []
  const recorrer = (v: unknown, ruta: string): void => {
    if (typeof v === 'string') {
      hojas.push({ ruta, texto: v })
      return
    }
    if (Array.isArray(v)) {
      for (const item of v) recorrer(item, `${ruta}[]`)
      return
    }
    if (v !== null && typeof v === 'object') {
      for (const [clave, hijo] of Object.entries(v as Record<string, unknown>)) {
        recorrer(hijo, ruta ? `${ruta}.${clave}` : clave)
      }
    }
  }
  recorrer(valor, '')
  return hojas
}

export interface UnidadClasificada {
  ruta: string
  texto: string
  contexto: string
  clase: ClaseUnidad
}

/** Todas las hojas de texto, clasificadas. */
export function unidadesDeCV(cv: unknown): UnidadClasificada[] {
  return hojasDeTexto(cv).map(({ ruta, texto }) => {
    const entrada = clasificarRuta(ruta)
    return { ruta, texto, contexto: entrada.contexto, clase: entrada.clase }
  })
}

/** Solo las unidades que el traductor debe resolver. */
export function unidadesTraducibles(cv: unknown): UnidadClasificada[] {
  return unidadesDeCV(cv).filter((unidad) => unidad.clase === 'traducible')
}

export interface CVTraducido {
  /** El documento con la misma forma, el EN traducido y lo intacto copiado. */
  documento: unknown
  /** Todas las hojas de texto de la entrada, clasificadas. */
  unidades: UnidadClasificada[]
  /** Una por hash único, en el orden en que aparecen. */
  traducciones: ResultadoTraduccion[]
}

/**
 * Traduce el CV entero y vuelve a montarlo.
 *
 * Cada hash se pide UNA vez aunque el texto aparezca en varias hojas: el
 * proveedor real cobra por petición y el resultado es el mismo para la misma
 * clave. El documento conserva el orden y todas las claves de la entrada.
 */
export async function traducirCV(
  cv: unknown,
  traductor: Traductor,
  idiomaDestino: 'en' = 'en',
): Promise<CVTraducido> {
  const unidades = unidadesDeCV(cv)
  if (unidades.length === 0) {
    throw new ErrorTraduccion('CV_TRAD_SIN_UNIDADES', 'el documento no tiene hojas de texto')
  }

  const traducciones: ResultadoTraduccion[] = []
  const porClave = new Map<string, string>()
  for (const unidad of unidades) {
    if (unidad.clase !== 'traducible') continue
    const clave = claveUnidad(unidad.contexto, unidad.texto)
    if (porClave.has(clave)) continue
    const resultado = await traductor.traducir({
      ruta: unidad.ruta,
      texto: unidad.texto,
      contexto: unidad.contexto,
    })
    porClave.set(clave, resultado.texto)
    traducciones.push(resultado)
  }

  const documento = reconstruir(cv, '', porClave, idiomaDestino)
  return { documento, unidades, traducciones }
}

function reconstruir(
  valor: unknown,
  ruta: string,
  traducciones: Map<string, string>,
  idiomaDestino: 'en',
): unknown {
  if (typeof valor === 'string') {
    const entrada = clasificarRuta(ruta)
    if (entrada.clase === 'intacta') return valor
    if (entrada.clase === 'estructura') return ruta === 'codigo' ? idiomaDestino : valor
    const texto = traducciones.get(claveUnidad(entrada.contexto, valor))
    if (texto === undefined) {
      throw new ErrorTraduccion(
        'CV_TRAD_UNIDAD_DESCONOCIDA',
        `no hay traducción para «${ruta}»; el documento no se monta a medias`,
      )
    }
    return texto
  }
  if (Array.isArray(valor)) {
    return valor.map((item) => reconstruir(item, `${ruta}[]`, traducciones, idiomaDestino))
  }
  if (valor !== null && typeof valor === 'object') {
    const salida: Record<string, unknown> = {}
    for (const [clave, hijo] of Object.entries(valor as Record<string, unknown>)) {
      salida[clave] = reconstruir(
        hijo,
        ruta ? `${ruta}.${clave}` : clave,
        traducciones,
        idiomaDestino,
      )
    }
    return salida
  }
  return valor
}
