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
 * Siete piezas, no veinte. Un portafolio con veinte proyectos no dice que sabes
 * veinte cosas, dice que no sabes cuáles importan. El número está en el comentario
 * a propósito: si se añade una octava sin pensarlo, esta línea deja de ser cierta y
 * eso se ve en el diff.
 *
 * Las dos primeras son las de más peso técnico y estaban solo en el CV: se
 * trajeron aquí el 2026-08-27 para que el portafolio y el CV cuenten lo mismo.
 * Un CV que destaca proyectos que la web no enseña se lee como inconsistencia.
 *
 * Pickando entró ese mismo día por la razón contraria: estaba en GitHub y no en el
 * portafolio. Es la pieza que sostiene el énfasis en backend —Rust de punta a
 * punta, con emparejamiento en tiempo real y WebSocket— y por eso va la tercera.
 * NO lleva enlace de demo: la que anuncia su README está caída (Railway responde
 * «Application not found», medido el 2026-08-27), y un enlace muerto en un
 * portafolio hace más daño que la ausencia del enlace.
 *
 * Cada ficha responde lo mismo, en el orden en que se pregunta:
 *   qué es · qué problema resolvía · qué hice yo · con qué · dónde verlo
 *
 * El campo `problema` es el que casi nunca aparece en los portafolios y es el
 * que separa "usé estas tecnologías" de "resolví esto".
 */

export type EstadoProyecto = 'activo' | 'entregado' | 'archivado'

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
