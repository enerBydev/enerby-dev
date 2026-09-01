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
  volver: string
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
  enlaces: ['github.com/enerBydev', 'linkedin.com/in/enerbydev', 'enerby.dev'],
}
