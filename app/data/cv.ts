/**
 * El CV, en dos idiomas.
 *
 * ═══ LOS DATOS VIVEN EN content/cv.json ═══
 *
 * Aquí solo quedan los TIPOS y lo derivado. El contenido salió a JSON para que el
 * panel interno pueda editarlo sin generar TypeScript. El tipo sigue mandando: un
 * JSON que se salga del contrato lo rompe `just typecheck`, no un visitante.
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
