/**
 * El CV, en dos idiomas.
 *
 * ═══ LOS DATOS VIVEN EN content/cv/es.json Y content/cv/en.json ═══
 *
 * Un archivo por idioma, para que el panel y el pipeline de traducción puedan
 * tocar uno sin reescribir el otro. Desde CV-04 el panel carga esos dos archivos
 * (crudos, sin reconstruir) y al publicar escribe los dos MÁS el agregado.
 *
 * `content/cv.json` sigue existiendo durante la ventana de compatibilidad como
 * agregado EXACTO `{ es, en }`, generado desde los dos y comprobado por prueba.
 * Ya no lo lee el panel: quedan `recorrido.mjs` (que lo usa para saber si hay
 * cursos) y la prueba de contrato. Se retira cuando esos consumidores migren.
 *
 * Aquí solo quedan los TIPOS (reexportados desde `cv-esquema.ts`), la carga y lo
 * derivado. El contrato de verdad —el que mira el VALOR y no solo el tipo— vive
 * en `cv-esquema.ts`, para que app, panel, pruebas, generador y traductor usen el
 * mismo.
 *
 * El tipo sigue mandando: un JSON que se salga del contrato lo rompe `just
 * typecheck` o la carga, no un visitante. Verificado midiendo, porque una versión
 * anterior de este comentario afirmó lo contrario con una tabla inventada:
 *
 *   es.json intacto                   tsc exit 0
 *   sin la clave `es.idiomas`         tsc exit 2   TS2352
 *   `es.idiomas` con el tipo cambiado tsc exit 2   TS2352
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
 * fallo probable. De ahí `pruebas/cv.test.ts` y `pruebas/cv-contrato.test.ts`.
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

import type { CodigoIdioma, CV } from './cv-esquema'
import { cargarCV } from './cv-esquema'
import { perfil } from './perfil'

export type {
  CodigoIdioma,
  Curso,
  CV,
  DestacadoCV,
  Estudio,
  Etiquetas,
  GrupoHabilidad,
  Puesto,
} from './cv-esquema'

import datosEn from '../../content/cv/en.json'
import datosEs from '../../content/cv/es.json'

const cargado = cargarCV({ es: datosEs, en: datosEn })

if (!cargado.ok) {
  const detalle = cargado.errores.map((e) => `${e.codigo} en ${e.ruta}: ${e.mensaje}`).join('\n  ')
  throw new Error(`El CV no cumple el contrato:\n  ${detalle}`)
}

export const cvEs: CV = cargado.es
export const cvEn: CV = cargado.en

/**
 * Los dos documentos TAL CUAL, para que el panel los edite sin recortarlos.
 *
 * Es la misma razón que `proyectosCrudos`: el panel republica lo que carga, así
 * que servirle un objeto RECONSTRUIDO campo a campo borraría cualquier clave que
 * el formulario no conozca. Se sirven los archivos por idioma, crudos, y no el
 * agregado: el agregado es un artefacto derivado (`{ es, en }`, exacto por
 * contrato) y editar sobre él devolvería al panel a la fuente equivocada.
 *
 * El tipo es `unknown` a propósito: el panel decide qué forma tiene lo que edita
 * y el servidor lo valida antes de escribir. Afirmar aquí que es `CV` sería una
 * aserción, no una comprobación.
 */
export const cvCrudo: { es: unknown; en: unknown } = { es: datosEs, en: datosEn }

/** Datos de contacto de la cabecera del CV. Salen de `perfil`, no se repiten. */
export const contactoCV = {
  nombre: perfil.nombreCompleto,
  /**
   * POR IDIOMA, y no es cosmético: la cabecera del CV inglés enseñaba la
   * dirección en español. Es un dato de contacto del documento, así que se
   * traduce como el resto de la hoja; lo que no se traduce es el nombre.
   */
  ubicacion: {
    es: 'Nuevo Laredo, Tamaulipas, México',
    en: 'Nuevo Laredo, Tamaulipas, Mexico',
  } satisfies Record<CodigoIdioma, string>,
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
