/**
 * El modelo del CV: una vista normalizada y ordenada, lista para un generador.
 *
 * ═══ POR QUÉ UN MODELO Y NO LA PLANTILLA LEYENDO EL JSON ═══
 *
 * La hoja web (`HojaCV.vue`) y el generador TeX cuentan el MISMO documento, y el
 * día que uno resuelva un destacado o agrupe por categoría distinto del otro, los
 * dos documentos divergen en silencio. Aquí se hace una sola vez: el modelo
 * resuelve cada slug contra el catálogo de proyectos, agrupa por categoría en el
 * orden que declara `etiquetas.categorias` (igual que `/cv`), y deja las secciones
 * en el orden fijo del documento. Los generadores solo pintan lo que reciben.
 *
 * ═══ SIN I/O ═══
 *
 * No lee archivos ni red: recibe el CV ya validado y el catálogo ya cargado. El
 * CLI es quien lee `content/`, y así la función se puede probar con datos en
 * memoria y siempre da el mismo resultado para la misma entrada.
 *
 * ═══ EL CATÁLOGO LLEGA COMO ARGUMENTO, NO IMPORTADO ═══
 *
 * `app/data/proyectos.ts` importa `content/proyectos.json` sin atributo de
 * importación, y eso lo resuelve Vite pero no Node:
 *
 *   ERR_IMPORT_ATTRIBUTE_MISSING · Module ".../content/proyectos.json" needs an
 *   import attribute of "type: json"
 *
 * (medido en este worktree). Como el CLI y las pruebas corren en Node, el
 * catálogo entra por parámetro: la app puede pasar `proyectos` de
 * `app/data/proyectos.ts` tal cual, y el CLI carga el mismo JSON y lo filtra con
 * el MISMO contrato (`esProyecto`). El tipo `Proyecto` es de allí, así que la
 * proyección (nombre, año, repo, demo, stack, categoría) no se duplica.
 */

import type {
  CodigoIdioma,
  Curso,
  CV,
  Estudio,
  GrupoHabilidad,
  Puesto,
} from '../data/cv-esquema.ts'
import { perfil } from '../data/perfil.ts'
import type { CategoriaProyecto, Proyecto } from '../data/proyectos.ts'

// ── Errores nombrados ────────────────────────────────────────────────────────

export type CodigoErrorCVTex =
  | 'CV_TEX_IDIOMA_INVALIDO'
  | 'CV_TEX_PROYECTO_AUSENTE'
  | 'CV_TEX_CATEGORIA_SIN_ROTULO'
  | 'CV_TEX_SIN_CLASIFICAR'
  | 'CV_TEX_CLASIFICACION_AMBIGUA'
  | 'CV_TEX_GOLDEN_DIFIERE'

export class ErrorCVTex extends Error {
  codigo: CodigoErrorCVTex

  constructor(codigo: CodigoErrorCVTex, mensaje: string) {
    super(`${codigo}: ${mensaje}`)
    this.name = 'ErrorCVTex'
    this.codigo = codigo
  }
}

// ── El modelo ────────────────────────────────────────────────────────────────

/**
 * La cabecera de contacto. Sale de `perfil` y no de `contactoCV` (en `cv.ts`)
 * porque `cv.ts` importa los JSON del CV sin atributo de importación y no se
 * puede cargar desde Node. `perfil.ts` no importa nada, así que sirve en los dos
 * mundos. La `ubicacion` de `cv.ts` es otra cadena fijada a mano; CV-04 la
 * localiza y esta pasa a ser la única.
 */
export interface ContactoCV {
  nombre: string
  ubicacion: string
  email: string
  telefono: string
  enlaces: { texto: string; href: string }[]
}

/** Un destacado con la ficha del proyecto ya resuelta. */
export interface DestacadoCV {
  slug: string
  nombre: string
  anio: string
  categoria: CategoriaProyecto
  repo?: string
  demo?: string
  stack: string[]
  lineas: string[]
}

export interface GrupoDestacados {
  categoria: CategoriaProyecto
  titulo: string
  destacados: DestacadoCV[]
}

export interface FilaAdicional {
  k: string
  v: string
}

/**
 * Una sección, ya ordenada y con su rótulo. Es una unión discriminada para que
 * el generador no pueda pintar una sección con la forma de otra.
 */
export type SeccionCV =
  | { tipo: 'perfil'; titulo: string; resumen: string }
  | { tipo: 'destacados'; titulo: string; grupos: GrupoDestacados[] }
  | { tipo: 'experiencia'; titulo: string; puestos: Puesto[] }
  | { tipo: 'habilidades'; titulo: string; grupos: GrupoHabilidad[] }
  | { tipo: 'blandas'; titulo: string; items: string[] }
  | { tipo: 'formacion'; titulo: string; estudios: Estudio[] }
  | { tipo: 'cursos'; titulo: string; cursos: Curso[] }
  | { tipo: 'idiomas'; titulo: string; items: string[] }
  | { tipo: 'adicional'; titulo: string; filas: FilaAdicional[] }

export interface ModeloCV {
  idioma: CodigoIdioma
  titular: string
  contacto: ContactoCV
  /** Rótulos que no pertenecen a una sección concreta. */
  rotulos: { stack: string }
  secciones: SeccionCV[]
}

/**
 * La ubicación de la cabecera, por idioma.
 *
 * Es la MISMA cadena que `contactoCV.ubicacion` de `app/data/cv.ts`: ese
 * archivo es la fuente para la hoja web, pero no se puede cargar desde Node
 * (importa los JSON del CV sin atributo de importación) y el generador corre en
 * Node. Se copia aquí y `pruebas/cv-tex.test.ts` lee el fuente de `cv.ts` para
 * exigir que las dos copias no diverjan: una ubicación en español en el CV
 * inglés es exactamente el defecto que CV-04 corrigió en la web.
 */
export const UBICACION_CV: Record<CodigoIdioma, string> = {
  es: 'Nuevo Laredo, Tamaulipas, México',
  en: 'Nuevo Laredo, Tamaulipas, Mexico',
}

/** La cabecera de contacto a partir de `perfil`, sin repetir ni un dato. */
export function contactoDesdePerfil(idioma: CodigoIdioma): ContactoCV {
  const sinEsquema = (url: string): string => url.replace(/^https?:\/\//, '')
  return {
    nombre: perfil.nombreCompleto,
    ubicacion: UBICACION_CV[idioma],
    email: perfil.email,
    telefono: perfil.telefono,
    enlaces: [
      ...perfil.enlaces.map((e) => ({ texto: sinEsquema(e.href), href: e.href })),
      { texto: sinEsquema(perfil.sitio), href: perfil.sitio },
    ],
  }
}

function resolverDestacados(cv: CV, catalogo: readonly Proyecto[]): GrupoDestacados[] {
  const porSlug = new Map(catalogo.map((p) => [p.slug, p]))
  // Los rótulos son datos: el tipo promete las dos categorías, pero el JSON que
  // edita el panel puede no traerlas. Se comprueba el valor, no el tipo.
  const rotulos = cv.etiquetas.categorias as Record<string, string | undefined>

  const resueltos = cv.destacados.map((d, i) => {
    const p = porSlug.get(d.slug)
    if (!p) {
      throw new ErrorCVTex(
        'CV_TEX_PROYECTO_AUSENTE',
        `destacados[${i}] apunta a «${d.slug}», que no existe en content/proyectos.json`,
      )
    }
    if (!rotulos[p.categoria]) {
      throw new ErrorCVTex(
        'CV_TEX_CATEGORIA_SIN_ROTULO',
        `el proyecto «${p.slug}» es de la categoría «${p.categoria}» y ` +
          'cv.etiquetas.categorias no la rotula',
      )
    }
    return {
      slug: p.slug,
      nombre: p.nombre,
      anio: p.anio,
      categoria: p.categoria,
      repo: p.repo,
      demo: p.demo,
      stack: p.stack,
      lineas: d.lineas,
    }
  })

  // El orden de las categorías es el del objeto de rótulos, igual que en /cv; un
  // grupo vacío no se pinta (una cabecera sobre una lista sin piezas anuncia algo
  // que no está).
  return Object.keys(rotulos)
    .map((clave) => {
      const categoria = clave as CategoriaProyecto
      return {
        categoria,
        titulo: rotulos[clave] ?? clave,
        destacados: resueltos.filter((d) => d.categoria === categoria),
      }
    })
    .filter((g) => g.destacados.length > 0)
}

/**
 * Construye la vista. El orden de las secciones es el del documento impreso:
 * perfil, proyectos, experiencia, habilidades, blandas, formación, cursos,
 * idiomas e información adicional.
 *
 * Las secciones sin contenido NO se incluyen. `cursos` es opcional en el
 * contrato; las demás son obligatorias y no vacías, así que la omisión solo
 * actúa de red si un dato inválido llega saltándose el validador.
 */
export function construirModelo(cv: CV, catalogo: readonly Proyecto[]): ModeloCV {
  const e = cv.etiquetas
  const secciones: SeccionCV[] = []

  secciones.push({ tipo: 'perfil', titulo: e.perfil, resumen: cv.resumen })

  const grupos = resolverDestacados(cv, catalogo)
  if (grupos.length > 0) secciones.push({ tipo: 'destacados', titulo: e.destacados, grupos })

  if (cv.experiencia.length > 0) {
    secciones.push({ tipo: 'experiencia', titulo: e.experiencia, puestos: cv.experiencia })
  }
  if (cv.habilidades.length > 0) {
    secciones.push({ tipo: 'habilidades', titulo: e.habilidades, grupos: cv.habilidades })
  }
  if (cv.blandas.length > 0) {
    secciones.push({ tipo: 'blandas', titulo: e.blandas, items: cv.blandas })
  }
  if (cv.formacion.length > 0) {
    secciones.push({ tipo: 'formacion', titulo: e.formacion, estudios: cv.formacion })
  }
  const cursos = cv.cursos ?? []
  if (cursos.length > 0) {
    secciones.push({ tipo: 'cursos', titulo: e.cursos, cursos })
  }
  if (cv.idiomas.length > 0) {
    secciones.push({ tipo: 'idiomas', titulo: e.idiomas, items: cv.idiomas })
  }
  if (cv.adicional.length > 0) {
    secciones.push({ tipo: 'adicional', titulo: e.adicional, filas: cv.adicional })
  }

  return {
    idioma: cv.codigo,
    titular: cv.titular,
    contacto: contactoDesdePerfil(cv.codigo),
    rotulos: { stack: e.stack },
    secciones,
  }
}

// ── Cobertura del esquema ────────────────────────────────────────────────────
//
// Toda hoja del CV tiene que estar clasificada. «Hoja» es un valor que ya no se
// recorre: un texto, un número, o una lista/objeto VACÍO. Las rutas de los
// elementos de una lista se escriben con `[]`: `destacados[].slug`.
//
// La clasificación se comprueba contra el JSON de verdad, no contra el tipo: un
// campo que el panel añada mañana y el esquema no conozca aparece igualmente en
// el documento (el validador lo conserva y avisa), y aquí se ve y rompe el gate.
// Un campo que solo viva en el tipo y no en los datos no se puede ver desde aquí;
// de eso se encarga `vue-tsc`.

export type ClaseCobertura = 'visible' | 'estructura' | 'i18n' | 'excluida'

export interface EntradaCobertura {
  /** Ruta con `*` para un nivel abierto: `etiquetas.nombresVolver.*`. */
  patron: string
  clase: ClaseCobertura
  justificacion: string
}

/**
 * La tabla. `visible` se imprime en el .tex; `estructura` decide orden o
 * resolución; `i18n` es texto de interfaz web que el documento no pinta;
 * `excluida` sería un dato descartado a propósito (hoy no hay ninguno: no se
 * tira nada en silencio).
 */
export const COBERTURA_CV: readonly EntradaCobertura[] = [
  {
    patron: 'codigo',
    clase: 'estructura',
    justificacion: 'Elige idioma, etiquetas y contrato; el documento no lo imprime.',
  },
  { patron: 'titular', clase: 'visible', justificacion: 'Cabecera, bajo el nombre.' },
  { patron: 'resumen', clase: 'visible', justificacion: 'Sección de perfil.' },
  {
    patron: 'destacados[].slug',
    clase: 'estructura',
    justificacion: 'Resuelve la ficha del proyecto; no se imprime.',
  },
  { patron: 'destacados[].lineas[]', clase: 'visible', justificacion: 'Viñetas del proyecto.' },
  { patron: 'experiencia[].rol', clase: 'visible', justificacion: 'Título del puesto.' },
  { patron: 'experiencia[].org', clase: 'visible', justificacion: 'Organización del puesto.' },
  {
    patron: 'experiencia[].periodo',
    clase: 'visible',
    justificacion: 'Fechas, a la derecha del puesto.',
  },
  { patron: 'experiencia[].lugar', clase: 'visible', justificacion: 'Lugar del puesto.' },
  { patron: 'experiencia[].puntos[]', clase: 'visible', justificacion: 'Viñetas del puesto.' },
  {
    patron: 'experiencia[].tecnologias',
    clase: 'visible',
    justificacion: 'Línea de tecnologías, cuando existe.',
  },
  { patron: 'habilidades[].titulo', clase: 'visible', justificacion: 'Grupo de habilidades.' },
  { patron: 'habilidades[].lineas[]', clase: 'visible', justificacion: 'Líneas del grupo.' },
  { patron: 'blandas[]', clase: 'visible', justificacion: 'Lista de habilidades blandas.' },
  { patron: 'formacion[].titulo', clase: 'visible', justificacion: 'Título del estudio.' },
  { patron: 'formacion[].centro', clase: 'visible', justificacion: 'Centro del estudio.' },
  { patron: 'formacion[].periodo', clase: 'visible', justificacion: 'Fechas del estudio.' },
  { patron: 'formacion[].nota', clase: 'visible', justificacion: 'Nota del estudio.' },
  {
    patron: 'cursos',
    clase: 'visible',
    justificacion: 'Lista opcional vacía: la sección se omite, así que no se pinta nada.',
  },
  { patron: 'cursos[].titulo', clase: 'visible', justificacion: 'Título del curso.' },
  { patron: 'cursos[].emisor', clase: 'visible', justificacion: 'Emisor del curso.' },
  { patron: 'cursos[].periodo', clase: 'visible', justificacion: 'Fechas del curso.' },
  {
    patron: 'cursos[].credencial',
    clase: 'visible',
    justificacion: 'Credencial, cuando existe.',
  },
  { patron: 'idiomas[]', clase: 'visible', justificacion: 'Lista de idiomas.' },
  { patron: 'adicional[].k', clase: 'visible', justificacion: 'Clave de la fila adicional.' },
  { patron: 'adicional[].v', clase: 'visible', justificacion: 'Valor de la fila adicional.' },
  { patron: 'etiquetas.perfil', clase: 'visible', justificacion: 'Rótulo de la sección.' },
  { patron: 'etiquetas.destacados', clase: 'visible', justificacion: 'Rótulo de la sección.' },
  { patron: 'etiquetas.experiencia', clase: 'visible', justificacion: 'Rótulo de la sección.' },
  { patron: 'etiquetas.habilidades', clase: 'visible', justificacion: 'Rótulo de la sección.' },
  { patron: 'etiquetas.blandas', clase: 'visible', justificacion: 'Rótulo de la sección.' },
  { patron: 'etiquetas.formacion', clase: 'visible', justificacion: 'Rótulo de la sección.' },
  { patron: 'etiquetas.cursos', clase: 'visible', justificacion: 'Rótulo de la sección opcional.' },
  { patron: 'etiquetas.idiomas', clase: 'visible', justificacion: 'Rótulo de la sección.' },
  { patron: 'etiquetas.adicional', clase: 'visible', justificacion: 'Rótulo de la sección.' },
  { patron: 'etiquetas.stack', clase: 'visible', justificacion: 'Rótulo de la línea de stack.' },
  {
    patron: 'etiquetas.categorias.software',
    clase: 'visible',
    justificacion: 'Cabecera del grupo de destacados.',
  },
  {
    patron: 'etiquetas.categorias.web',
    clase: 'visible',
    justificacion: 'Cabecera del grupo de destacados.',
  },
  {
    patron: 'etiquetas.descargar',
    clase: 'i18n',
    justificacion: 'Texto del botón de descarga de la web; el .tex no lo pinta.',
  },
  {
    patron: 'etiquetas.volver',
    clase: 'i18n',
    justificacion: 'Navegación de la web; no significa nada en el papel.',
  },
  {
    patron: 'etiquetas.verboVolver',
    clase: 'i18n',
    justificacion: 'Navegación de la web; no significa nada en el papel.',
  },
  {
    patron: 'etiquetas.otroIdioma',
    clase: 'i18n',
    justificacion: 'Enlace al otro idioma en la web; el .tex es un solo documento.',
  },
  {
    patron: 'etiquetas.otroIdiomaRuta',
    clase: 'i18n',
    justificacion: 'Ruta del enlace al otro idioma; solo existe en la web.',
  },
  {
    patron: 'etiquetas.nombresVolver.*',
    clase: 'i18n',
    justificacion:
      'Registro abierto de ruta → texto para el botón «volver»; toda ruta nueva es navegación web.',
  },
]

export interface HojaCV {
  ruta: string
  valor: unknown
}

/** Recorre un documento y devuelve sus hojas con la ruta normalizada. */
export function hojasDeCV(valor: unknown): HojaCV[] {
  const hojas: HojaCV[] = []
  const recorrer = (v: unknown, ruta: string): void => {
    if (Array.isArray(v)) {
      if (v.length === 0) {
        hojas.push({ ruta, valor: v })
        return
      }
      for (const item of v) recorrer(item, `${ruta}[]`)
      return
    }
    if (v !== null && typeof v === 'object') {
      const claves = Object.keys(v as Record<string, unknown>)
      if (claves.length === 0) {
        hojas.push({ ruta, valor: v })
        return
      }
      for (const clave of claves) {
        recorrer((v as Record<string, unknown>)[clave], ruta ? `${ruta}.${clave}` : clave)
      }
      return
    }
    hojas.push({ ruta, valor: v })
  }
  recorrer(valor, '')
  return hojas
}

function coincide(patron: string, ruta: string): boolean {
  const p = patron.split('.')
  const r = ruta.split('.')
  return p.length === r.length && p.every((segmento, i) => segmento === '*' || segmento === r[i])
}

export interface ErrorCobertura {
  codigo: 'CV_TEX_SIN_CLASIFICAR' | 'CV_TEX_CLASIFICACION_AMBIGUA'
  ruta: string
  mensaje: string
}

export interface ResultadoCobertura {
  errores: ErrorCobertura[]
  /** Rutas únicas por clase. */
  resumen: Record<ClaseCobertura, number>
}

/**
 * Comprueba que cada hoja del documento esté clasificada UNA vez.
 *
 * Dos fallos posibles: sin clasificar (campo nuevo que nadie decidió) y ambiguo
 * (dos patrones casan la misma ruta; se corrige la tabla, no se elige uno).
 */
export function revisarCobertura(cv: unknown): ResultadoCobertura {
  const resumen: Record<ClaseCobertura, number> = {
    visible: 0,
    estructura: 0,
    i18n: 0,
    excluida: 0,
  }
  const errores: ErrorCobertura[] = []
  const vistas = new Set<string>()

  for (const hoja of hojasDeCV(cv)) {
    if (vistas.has(hoja.ruta)) continue
    vistas.add(hoja.ruta)
    const [primera, ...resto] = COBERTURA_CV.filter((e) => coincide(e.patron, hoja.ruta))
    if (!primera) {
      errores.push({
        codigo: 'CV_TEX_SIN_CLASIFICAR',
        ruta: hoja.ruta,
        mensaje:
          `«${hoja.ruta}» no está en COBERTURA_CV. Un campo nuevo se clasifica ` +
          '(visible/estructura/i18n/excluida) con su justificación; no se deja desaparecer.',
      })
      continue
    }
    if (resto.length > 0) {
      errores.push({
        codigo: 'CV_TEX_CLASIFICACION_AMBIGUA',
        ruta: hoja.ruta,
        mensaje:
          `«${hoja.ruta}» casa con varios patrones: ` +
          [primera, ...resto].map((e) => e.patron).join(', '),
      })
      continue
    }
    resumen[primera.clase] += 1
  }

  return { errores, resumen }
}

// ── Paridad ES/EN ───────────────────────────────────────────────────────────
//
// Dos CV que se llaman «el mismo documento en dos idiomas» y no cuentan lo
// mismo son dos documentos, y uno de los dos está viejo. La prueba del
// contrato ya compara claves y slugs del JSON; aquí se compara lo que de verdad
// llega al papel: las secciones, sus longitudes y que ningún texto inglés sea
// el español copiado.

export interface ProblemaParidad {
  codigo: 'CV_TEX_PARIDAD'
  aspecto: string
  mensaje: string
}

/**
 * Rótulos que pueden coincidir en los dos idiomas.
 *
 * «Stack» es un término técnico que se escribe igual en los dos documentos, y
 * «Español» es el nombre propio del idioma tal como se ofrece en el EN (el
 * enlace al otro idioma se rotula en su propio idioma). Cualquier otra
 * coincidencia es un rótulo que no se tradujo.
 */
const ROTULOS_PERMITIDOS = new Set(['Stack', 'Español'])

/** Todas las cadenas de un valor anidado, para comparar rótulos sin conocer la forma. */
const cadenas = (valor: unknown): string[] => {
  if (typeof valor === 'string') return [valor]
  if (valor !== null && typeof valor === 'object') return Object.values(valor).flatMap(cadenas)
  return []
}

/** Las rutas de todas las claves de un objeto anidado: `a.b.c`. */
const rutasDeClaves = (valor: unknown, prefijo = ''): string[] => {
  if (valor === null || typeof valor !== 'object' || Array.isArray(valor)) return [prefijo]
  return Object.entries(valor).flatMap(([clave, hijo]) =>
    rutasDeClaves(hijo, prefijo ? `${prefijo}.${clave}` : clave),
  )
}

/**
 * La prosa que un idioma no puede dejar igual al otro.
 *
 * Quedan fuera los nombres propios, las fechas, los lugares y las listas de
 * tecnologías: «SeCe», «Nuevo Laredo, Tamaulipas» o «Rust · Tokio · Axum» se
 * escriben igual en los dos idiomas y no son traducción pendiente. Lo que entra
 * es texto que alguien tuvo que escribir dos veces.
 */
function prosaDeCV(cv: CV): Map<string, string> {
  const prosa = new Map<string, string>()
  const poner = (ruta: string, texto: string): void => {
    prosa.set(ruta, texto)
  }
  poner('titular', cv.titular)
  poner('resumen', cv.resumen)
  cv.destacados.forEach((d, i) => {
    d.lineas.forEach((linea, j) => {
      poner(`destacados[${i}].lineas[${j}]`, linea)
    })
  })
  cv.experiencia.forEach((puesto, i) => {
    poner(`experiencia[${i}].rol`, puesto.rol)
    puesto.puntos.forEach((punto, j) => {
      poner(`experiencia[${i}].puntos[${j}]`, punto)
    })
  })
  cv.habilidades.forEach((grupo, i) => {
    poner(`habilidades[${i}].titulo`, grupo.titulo)
  })
  cv.blandas.forEach((item, i) => {
    poner(`blandas[${i}]`, item)
  })
  cv.formacion.forEach((estudio, i) => {
    poner(`formacion[${i}].titulo`, estudio.titulo)
    poner(`formacion[${i}].nota`, estudio.nota)
  })
  ;(cv.cursos ?? []).forEach((curso, i) => {
    poner(`cursos[${i}].titulo`, curso.titulo)
  })
  cv.idiomas.forEach((item, i) => {
    poner(`idiomas[${i}]`, item)
  })
  cv.adicional.forEach((fila, i) => {
    poner(`adicional[${i}].k`, fila.k)
    poner(`adicional[${i}].v`, fila.v)
  })
  return prosa
}

/**
 * Compara los dos documentos ya resueltos. Devuelve TODOS los problemas, no el
 * primero: quien corrige quiere la lista entera de una vez.
 *
 * Comprueba:
 *   1. las mismas secciones en el mismo orden;
 *   2. los mismos destacados, por slug y en el mismo orden, en las mismas
 *      categorías y con el mismo número de viñetas;
 *   3. las mismas longitudes de lista (experiencia y sus puntos, habilidades y
 *      sus líneas, blandas, formación, cursos, idiomas, adicional);
 *   4. las mismas claves de etiquetas;
 *   5. que ningún rótulo EN sea el texto de uno de ES (salvo la lista blanca);
 *   6. que ninguna prosa EN sea idéntica a la ES.
 */
export function revisarParidad(es: CV, en: CV, catalogo: readonly Proyecto[]): ProblemaParidad[] {
  const problemas: ProblemaParidad[] = []
  const anotar = (aspecto: string, mensaje: string): void => {
    problemas.push({ codigo: 'CV_TEX_PARIDAD', aspecto, mensaje })
  }
  const modeloEs = construirModelo(es, catalogo)
  const modeloEn = construirModelo(en, catalogo)

  const seccion = <T extends SeccionCV['tipo']>(
    modelo: ModeloCV,
    tipo: T,
  ): Extract<SeccionCV, { tipo: T }> | undefined =>
    modelo.secciones.find((s): s is Extract<SeccionCV, { tipo: T }> => s.tipo === tipo)

  // 1 · Las mismas secciones, en el mismo orden.
  const tiposEs = modeloEs.secciones.map((s) => s.tipo)
  const tiposEn = modeloEn.secciones.map((s) => s.tipo)
  if (tiposEs.join('|') !== tiposEn.join('|')) {
    anotar('secciones', `ES: ${tiposEs.join(', ')} · EN: ${tiposEn.join(', ')}`)
  }

  // 2 · Destacados: mismos slugs, mismo orden, mismas categorías, mismas viñetas.
  const destacadosDe = (modelo: ModeloCV): DestacadoCV[] =>
    seccion(modelo, 'destacados')?.grupos.flatMap((g) => g.destacados) ?? []
  const slugsEs = destacadosDe(modeloEs).map((d) => d.slug)
  const slugsEn = destacadosDe(modeloEn).map((d) => d.slug)
  if (slugsEs.join('|') !== slugsEn.join('|')) {
    anotar('destacados', `ES: [${slugsEs.join(', ')}] · EN: [${slugsEn.join(', ')}]`)
  }
  const categoriasEs = (seccion(modeloEs, 'destacados')?.grupos ?? []).map((g) => g.categoria)
  const categoriasEn = (seccion(modeloEn, 'destacados')?.grupos ?? []).map((g) => g.categoria)
  if (categoriasEs.join('|') !== categoriasEn.join('|')) {
    anotar('categorias', `ES: ${categoriasEs.join(', ')} · EN: ${categoriasEn.join(', ')}`)
  }
  const lineasPorSlug = new Map(destacadosDe(modeloEs).map((d) => [d.slug, d.lineas.length]))
  for (const destacado of destacadosDe(modeloEn)) {
    const esperadas = lineasPorSlug.get(destacado.slug)
    if (esperadas !== undefined && esperadas !== destacado.lineas.length) {
      anotar(
        'destacados.lineas',
        `${destacado.slug}: ES ${esperadas} · EN ${destacado.lineas.length}`,
      )
    }
  }

  // 3 · Longitudes de lista, sección por sección.
  const experienciaEs = seccion(modeloEs, 'experiencia')?.puestos ?? []
  const experienciaEn = seccion(modeloEn, 'experiencia')?.puestos ?? []
  if (experienciaEs.length !== experienciaEn.length) {
    anotar('experiencia', `ES ${experienciaEs.length} · EN ${experienciaEn.length}`)
  }
  experienciaEs.forEach((puesto, i) => {
    const otro = experienciaEn[i]
    if (!otro) return
    if (puesto.puntos.length !== otro.puntos.length) {
      anotar(`experiencia[${i}].puntos`, `ES ${puesto.puntos.length} · EN ${otro.puntos.length}`)
    }
    if (Boolean(puesto.tecnologias) !== Boolean(otro.tecnologias)) {
      anotar(`experiencia[${i}].tecnologias`, 'solo uno de los idiomas la trae')
    }
  })

  const habilidadesEs = seccion(modeloEs, 'habilidades')?.grupos ?? []
  const habilidadesEn = seccion(modeloEn, 'habilidades')?.grupos ?? []
  if (habilidadesEs.length !== habilidadesEn.length) {
    anotar('habilidades', `ES ${habilidadesEs.length} · EN ${habilidadesEn.length}`)
  }
  habilidadesEs.forEach((grupo, i) => {
    const otro = habilidadesEn[i]
    if (!otro) return
    if (grupo.lineas.length !== otro.lineas.length) {
      anotar(`habilidades[${i}].lineas`, `ES ${grupo.lineas.length} · EN ${otro.lineas.length}`)
    }
  })

  const listas: Array<[string, readonly unknown[], readonly unknown[]]> = [
    [
      'blandas',
      seccion(modeloEs, 'blandas')?.items ?? [],
      seccion(modeloEn, 'blandas')?.items ?? [],
    ],
    [
      'formacion',
      seccion(modeloEs, 'formacion')?.estudios ?? [],
      seccion(modeloEn, 'formacion')?.estudios ?? [],
    ],
    [
      'cursos',
      seccion(modeloEs, 'cursos')?.cursos ?? [],
      seccion(modeloEn, 'cursos')?.cursos ?? [],
    ],
    [
      'idiomas',
      seccion(modeloEs, 'idiomas')?.items ?? [],
      seccion(modeloEn, 'idiomas')?.items ?? [],
    ],
    [
      'adicional',
      seccion(modeloEs, 'adicional')?.filas ?? [],
      seccion(modeloEn, 'adicional')?.filas ?? [],
    ],
  ]
  for (const [nombre, listaEs, listaEn] of listas) {
    if (listaEs.length !== listaEn.length) {
      anotar(nombre, `ES ${listaEs.length} · EN ${listaEn.length}`)
    }
  }

  // 4 · Las mismas claves de etiquetas.
  const clavesEs = new Set(rutasDeClaves(es.etiquetas))
  const clavesEn = new Set(rutasDeClaves(en.etiquetas))
  for (const clave of clavesEs) {
    if (!clavesEn.has(clave)) anotar('etiquetas.claves', `falta en EN: etiquetas.${clave}`)
  }
  for (const clave of clavesEn) {
    if (!clavesEs.has(clave)) anotar('etiquetas.claves', `sobra en EN: etiquetas.${clave}`)
  }

  // 5 · Ningún rótulo EN es el texto de uno de ES.
  const rotulosEs = new Set(cadenas(es.etiquetas))
  for (const valor of new Set(cadenas(en.etiquetas))) {
    if (valor.length > 0 && rotulosEs.has(valor) && !ROTULOS_PERMITIDOS.has(valor)) {
      anotar('etiquetas.idioma', `el rótulo EN «${valor}» es el mismo texto que uno de ES`)
    }
  }

  // 6 · La prosa EN no puede ser la ES copiada.
  const prosaEs = prosaDeCV(es)
  for (const [ruta, texto] of prosaDeCV(en)) {
    if (texto.trim().length > 0 && prosaEs.get(ruta) === texto) {
      anotar('prosa', `${ruta} es idéntico en ES y EN: «${texto.slice(0, 60)}»`)
    }
  }

  return problemas
}
