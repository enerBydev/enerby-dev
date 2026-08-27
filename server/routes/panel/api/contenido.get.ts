/**
 * Devuelve el contenido editable tal y como está en ESTE despliegue.
 *
 * No lo lee de GitHub a propósito: lo que el panel debe editar es lo que está
 * publicado, no lo que hay en una rama que quizá aún no se ha desplegado. Si los
 * dos difieren, es que hay un despliegue en curso — y editar sobre la versión
 * vieja produciría un commit que deshace el que va en camino.
 */
import { cvEn, cvEs } from '../../../../app/data/cv'
import { proyectos } from '../../../../app/data/proyectos'

export default defineEventHandler(async (evento) => {
  await exigirPanel(evento)
  return { proyectos, cv: { es: cvEs, en: cvEn } }
})
