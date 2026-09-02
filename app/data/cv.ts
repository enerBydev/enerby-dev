/**
 * El CV, en dos idiomas.
 *
 * ═══ LOS DATOS VIVEN EN content/cv.json ═══
 *
 * Aquí solo quedan los TIPOS y lo derivado. El contenido salió a JSON para que el
 * panel interno pueda editarlo sin generar TypeScript.
 *
 * El tipo sigue mandando: un JSON que se salga del contrato lo rompe `just
 * typecheck`, no un visitante. Verificado midiendo, porque una versión anterior de
 * este comentario afirmó lo contrario con una tabla inventada:
 *
 *   cv.json intacto                    tsc exit 0
 *   sin la clave `es.idiomas`          tsc exit 2   TS2352
 *   `es.idiomas` con el tipo cambiado  tsc exit 2   TS2352
 *
 * Una aserción `as` falla cuando ninguno de los dos tipos es comparable con el
 * otro, y a un objeto al que le falta una propiedad requerida le pasa exactamente
 * eso. La tabla falsa decía «exit 0» en la fila del medio, y sobre esa falsedad se
 * apoyaban tres decisiones de diseño. La lección no es el error: es que una tabla
 * con cifras se lee como medición aunque nadie la haya ejecutado.
 *
 * ═══ Y AUN ASÍ HAY PRUEBAS DEL CV, POR OTRA RAZÓN ═══
 *
 * El compilador ve el contrato de UN idioma contra el tipo. No ve que los dos
 * idiomas se hayan quedado desparejados —un destacado que existe en español y no
 * en inglés cumple el tipo perfectamente— ni que la plantilla pida una etiqueta que
 * el JSON no tiene. Y este archivo lo edita un panel, así que esas dos cosas son el
 * fallo probable. De ahí `pruebas/cv.test.ts`.
 *
 * ═══ QUÉ SE REUTILIZA Y QUÉ NO ═══
 *
 * Lo que NO depende del idioma —el nombre de un proyecto, su repositorio, su año,
 * su stack— sale de `proyectos.ts`. El CV solo declara QUÉ proyectos destaca, por
 * slug, y escribe su propia prosa: la de un CV es más apretada que la de la web,
 * y además hay que traducirla. Así, el día que un proyecto cambie de nombre o de
 * repositorio, cambia en un sitio y el CV se entera.
 *
 * Lo mismo con `perfil`: nombre completo, ubicación, correo, teléfono y enlaces
 * vienen de allí. Aquí no se repite ni un dato de contacto.
 *
 * ═══ POR QUÉ UNA SOLA COLUMNA Y SOBRE PAPEL CLARO ═══
 *
 * Un CV lo lee primero un ATS y después una persona con prisa. Las dos columnas
 * confunden al ATS —lee el documento por orden de flujo y mezcla las dos— y el
 * fondo oscuro arruina la impresión. La identidad de enerby entra por la
 * tipografía, el filete y un único acento; no por invertir el papel.
 */
import { perfil } from './perfil'
import type { CategoriaProyecto } from './proyectos'

export interface Puesto {
  rol: string
  org: string
  periodo: string
  lugar: string
  puntos: string[]
  /** Línea de tecnologías al pie del puesto. Solo donde aporta. */
  tecnologias?: string
}

export interface Estudio {
  titulo: string
  centro: string
  periodo: string
  nota: string
}

export interface GrupoHabilidad {
  titulo: string
  lineas: string[]
}

/**
 * Un curso o una certificación.
 *
 * `credencial` es opcional a propósito: un curso sin folio verificable sigue
 * valiendo la pena contarlo, y obligar a inventarse uno es peor que no tenerlo.
 */
export interface Curso {
  titulo: string
  emisor: string
  periodo: string
  /** URL o folio de verificación, si lo hay. */
  credencial?: string
}

export interface DestacadoCV {
  /** Slug en proyectos.ts — de ahí salen nombre, repo, año y stack. */
  slug: string
  /** La prosa del CV, más apretada que la de la web. */
  lineas: string[]
}

export interface Etiquetas {
  perfil: string
  destacados: string
  experiencia: string
  habilidades: string
  blandas: string
  formacion: string
  cursos: string
  idiomas: string
  adicional: string
  stack: string
  descargar: string
  /** El texto del botón cuando NO hay historial: llegada directa. */
  volver: string
  /**
   * El verbo, para cuando SÍ hay historial y el texto se compone.
   *
   * Sin esto, el CV en inglés enseñaba «volver al portafolio» a un lector inglés:
   * `volver` estaba traducido pero solo cubría el camino sin historial, que es el
   * menos frecuente. Una traducción a medias es una traducción rota.
   */
  verboVolver: string
  /**
   * Cómo se llama cada mitad del oficio en este idioma.
   *
   * Los mismos grupos que `/portafolio`, y por la misma razón: dos documentos del
   * mismo trabajo contando la misma historia de dos formas distintas se lee como
   * descuido. Van aquí y no compartidos con el portafolio porque el CV se traduce
   * y el portafolio, hoy, no.
   *
   * `Record<CategoriaProyecto, …>` y no un objeto escrito a mano, por lo mismo que
   * en `portafolio.vue`: un literal no está atado al tipo. La primera versión de
   * este campo SÍ era un literal, y una revisión midió la consecuencia — añadir una
   * categoría ponía rojo el portafolio (que sí usa `Record`) y NO el CV, así que
   * quien arreglara el rojo del portafolio dejaría el CV silenciosamente incompleto,
   * y el PDF que se manda a una candidatura con él.
   */
  categorias: Record<CategoriaProyecto, string>
  /**
   * Cada destino, con su preposición ya contraída.
   *
   * Las claves `proyecto` y `cv` son las rutas dinámicas; las que empiezan por `/`
   * son rutas literales y ganan sobre el texto del menú, que está en español. Sin
   * ellas, el CV en inglés decía «back a Portafolio» — y ése era justo el camino
   * por el que llega un visitante de verdad.
   */
  nombresVolver: Record<string, string>
  otroIdioma: string
  otroIdiomaRuta: string
}

export interface CV {
  codigo: 'es' | 'en'
  titular: string
  resumen: string
  destacados: DestacadoCV[]
  experiencia: Puesto[]
  habilidades: GrupoHabilidad[]
  blandas: string[]
  formacion: Estudio[]
  /**
   * OPCIONAL, y la razón correcta no es la que decía la versión anterior.
   *
   * No es que el compilador no lo mire —sí lo mira, ver la tabla de arriba—. Es que
   * **un CV sin cursos es un estado legítimo**, y declararlo requerido obligaría a
   * llevar un `cursos: []` que no significa nada, solo para satisfacer al tipo. Con
   * `?` más el `v-if` de la hoja, un CV sin cursos simplemente no enseña la
   * sección: una sección vacía dice más de ti que no tenerla, y lo que dice no es
   * bueno. Es la misma doctrina del interruptor de Recursos en `sitio.ts`.
   */
  cursos?: Curso[]
  idiomas: string[]
  adicional: { k: string; v: string }[]
  etiquetas: Etiquetas
}

import datosCV from '../../content/cv.json'

const datos = datosCV as { es: CV; en: CV }

export const cvEs: CV = datos.es
export const cvEn: CV = datos.en

/**
 * El archivo del CV TAL CUAL, para que el panel lo edite sin recortarlo.
 *
 * Es la misma razón que `proyectosCrudos`: el panel republica lo que carga, así
 * que servirle un objeto RECONSTRUIDO —`{ es, en }`— borra cualquier clave de
 * primer nivel que no esté en esa lista. Hoy el archivo solo tiene `es` y `en`,
 * así que no se pierde nada; el día que alguien añada un tercer idioma, un
 * `$schema` o metadatos, el siguiente «Publicar» los borraría en silencio.
 *
 * Se arregla antes de que ocurra porque el defecto gemelo ya ocurrió una vez.
 */
export const cvCrudo: unknown = datosCV

/** Datos de contacto de la cabecera del CV. Salen de `perfil`, no se repiten. */
export const contactoCV = {
  nombre: perfil.nombreCompleto,
  ubicacion: 'Nuevo Laredo, Tamaulipas, México',
  email: perfil.email,
  telefono: perfil.telefono,
  /**
   * Con `href`, y no es un detalle de maquetación.
   *
   * Antes era un `string[]` de texto de pantalla, así que la hoja no tenía ningún
   * `href` que poner y los pintaba como `<span>`. Resultado medido en producción:
   * **un solo `<a>` en todo el CV**, el del correo. Un CV que se lee en pantalla y
   * cuyos enlaces no se pueden pulsar obliga a copiar la URL a mano, y en un PDF
   * enviado a una candidatura eso es casi lo mismo que no ponerlos.
   *
   * Salen de `perfil`, que ya los tenía completos, en vez de mantener una copia
   * recortada al lado — que es exactamente cómo se perdió el `href` la primera vez.
   */
  enlaces: [
    ...perfil.enlaces.map((e) => ({ texto: e.href.replace(/^https?:\/\//, ''), href: e.href })),
    { texto: perfil.sitio.replace(/^https?:\/\//, ''), href: perfil.sitio },
  ],
}
