/**
 * Trabajo seleccionado.
 *
 * ═══ LOS DATOS VIVEN EN content/proyectos.json ═══
 *
 * Aquí solo quedan el TIPO y las funciones. El contenido salió a JSON para que el
 * panel interno pueda editarlo sin generar TypeScript — generar código desde un
 * formulario es frágil y produce diffs ilegibles. El tipo sigue mandando: si el
 * JSON se desincroniza del contrato, lo rompe `just typecheck`, no un visitante.
 *
 * Pocas piezas, no veinte. Un portafolio con veinte proyectos no dice que sabes
 * veinte cosas, dice que no sabes cuáles importan.
 *
 * AQUÍ NO VA EL NÚMERO, y eso es un arreglo, no una omisión. Este comentario decía
 * «siete piezas» y describía a Pickando como la tercera. Hoy son cinco y Pickando
 * no está: lo quitaste tú desde el panel el 2026-08-27, junto con VideoGeniusAI.
 * El panel edita `content/proyectos.json`, no este archivo, así que **la cifra se
 * volvía falsa por diseño en cuanto alguien usaba el producto bien**. Lo irónico es
 * que la frase decía cifrarse «a propósito, para que si se añade una octava esta
 * línea deje de ser cierta y se vea en el diff» — y no se vio, porque el diff que
 * la invalida es de otro archivo.
 *
 * Tampoco hay un gate que compare la cifra con el JSON: se pondría rojo cada vez
 * que edites contenido desde el panel, que es uso normal. Un gate que falla por
 * usar bien el producto acaba ignorado, y entonces no protege nada.
 *
 * Las dos primeras son las de más peso técnico y estaban solo en el CV: se
 * trajeron aquí el 2026-08-27 para que el portafolio y el CV cuenten lo mismo.
 * Un CV que destaca proyectos que la web no enseña se lee como inconsistencia.
 *
 * Cada ficha responde lo mismo, en el orden en que se pregunta:
 *   qué es · qué problema resolvía · qué hice yo · con qué · dónde verlo
 *
 * El campo `problema` es el que casi nunca aparece en los portafolios y es el
 * que separa "usé estas tecnologías" de "resolví esto".
 */

export type EstadoProyecto = 'activo' | 'entregado' | 'archivado'

/**
 * En qué mitad del oficio cae cada pieza.
 *
 * ═══ EL CRITERIO, ESCRITO PARA QUE NO DERIVE ═══
 *
 * ¿El entregable es una interfaz que una persona abre en un navegador? → `web`.
 * ¿Es un binario, un servicio o una herramienta que consume otro programa, el
 * sistema o la red? → `software`.
 *
 * No es «lleva frontend» ni «corre en la nube»: un microservicio desplegado en el
 * edge sigue siendo software, porque quien lo usa es otro programa. Sin este
 * criterio por escrito, la categoría se convierte en lo que a cada uno le parezca
 * el día que añade una ficha.
 */
export type CategoriaProyecto = 'software' | 'web'

export interface Proyecto {
  slug: string
  nombre: string
  /** Una línea, la que se lee en la tarjeta. */
  resumen: string
  /** Qué había que resolver. Sin esto, la ficha es un listado de tecnologías. */
  problema: string
  /** Qué hice, en primera persona y en concreto. */
  aporte: string[]
  stack: string[]
  estado: EstadoProyecto
  /** Ver `CategoriaProyecto`: el criterio está escrito ahí, no aquí. */
  categoria: CategoriaProyecto
  anio: string
  repo?: string
  demo?: string
  /** Aparece en la ficha como marca de agua discreta. Del kit: el registro mono. */
  clave: string
}

import datos from '../../content/proyectos.json'
import { esProyecto } from './contrato-proyecto'

/**
 * Las fichas TAL CUAL están en el archivo, sin filtrar.
 *
 * Existe porque el panel las edita y las vuelve a publicar enteras, y hasta ahora
 * cargaba la lista ya filtrada: una ficha que no pasara el contrato era invisible
 * en el formulario y **el siguiente «Publicar» la borraba del repositorio**, sin
 * decir nada. Perder contenido por no entenderlo es peor que enseñarlo roto.
 *
 * Para pintar el sitio se usa `proyectos`, que sí filtra. Esto es solo para editar.
 */
export const proyectosCrudos: unknown[] = datos as unknown[]

/**
 * Las fichas que cumplen el contrato, que son las que se pintan.
 *
 * `filter` y no `map`+throw a propósito: una ficha rota no puede tumbar el sitio
 * entero. Pero eso la hace desaparecer EN SILENCIO, así que quien la edita tiene
 * que verla igual — de ahí `proyectosCrudos`.
 */
export const proyectos: Proyecto[] = proyectosCrudos.filter(esProyecto)

export const proyectoPorSlug = (slug: string): Proyecto | undefined =>
  proyectos.find((p) => p.slug === slug)
