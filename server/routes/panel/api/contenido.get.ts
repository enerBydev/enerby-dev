/**
 * Devuelve el contenido editable tal y como está en ESTE despliegue.
 *
 * No lo lee de GitHub a propósito: lo que el panel debe editar es lo que está
 * publicado, no lo que hay en una rama que quizá aún no se ha desplegado. Si los
 * dos difieren, es que hay un despliegue en curso — y editar sobre la versión
 * vieja produciría un commit que deshace el que va en camino.
 */
import { cvCrudo } from '../../../../app/data/cv'
import { proyectosCrudos } from '../../../../app/data/proyectos'
import { huellasDelContenido, puntaDeRama } from '../../../utils/panel'

export default defineEventHandler(async (evento) => {
  await exigirPanel(evento)
  const config = useRuntimeConfig(evento)
  // CRUDAS, no filtradas. El panel republica lo que carga, así que devolver la
  // lista ya validada convertía cualquier ficha que no cumpliera el contrato en
  // una baja silenciosa en el siguiente «Publicar». Ahora se ve, se puede
  // arreglar, y `publicar` sigue negándose a subirla rota — que es el reparto
  // correcto: enseñar el problema en vez de tragárselo.
  // Las dos, crudas. El CV va POR ARCHIVO (`es.json` y `en.json`, tal cual):
  // reconstruirlo campo a campo borraría las claves que el formulario no conoce,
  // y servir el agregado devolvería al panel a editar un artefacto derivado.
  // La punta de rama y las huellas son la mitad del seguro contra pisar trabajo
  // ajeno: el panel las devuelve tal cual al publicar y el endpoint comprueba que
  // la rama y los archivos sigan así. Si GitHub no responde, `baseSha` queda
  // vacío y el panel no deja publicar: se dice, no se publica a ciegas.
  let baseSha = ''
  if (config.githubToken) {
    try {
      baseSha = await puntaDeRama(
        config.githubToken,
        config.public.githubRepo,
        config.public.githubRama,
      )
    } catch {
      baseSha = ''
    }
  }

  return {
    proyectos: proyectosCrudos,
    cv: cvCrudo,
    // La rama viaja con el contenido para que la UI diga dónde publica sin
    // repetir el literal: si cambia la configuración, cambia el texto.
    rama: config.public.githubRama,
    baseSha,
    huellas: await huellasDelContenido(proyectosCrudos, cvCrudo),
  }
})
