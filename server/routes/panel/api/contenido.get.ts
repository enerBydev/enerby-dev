/**
 * Devuelve el contenido editable tal y como está en ESTE despliegue.
 *
 * No lo lee de GitHub a propósito: lo que el panel debe editar es lo que está
 * publicado, no lo que hay en una rama que quizá aún no se ha desplegado. Si los
 * dos difieren, es que hay un despliegue en curso — y editar sobre la versión
 * vieja produciría un commit que deshace el que va en camino.
 */

import { leerGlosario } from '../../../../app/cv/traduccion/glosario'
import { planificar, validarLockPipeline } from '../../../../app/cv/traduccion/pipeline'
import { cvCrudo, cvEn, cvEs } from '../../../../app/data/cv'
import { proyectosCrudos } from '../../../../app/data/proyectos'
import glosarioCrudo from '../../../../content/cv/glosario.json'
import traduccionCrudo from '../../../../content/cv/traduccion.lock.json'
import { huellasDelContenido, puntaDeRama } from '../../../utils/panel'
import type { TraduccionDelCv } from '../../../utils/publicacion'
import { proyectarTraduccion, traduccionNoLeida } from '../../../utils/publicacion'

/**
 * El estado del CV inglés, unidad a unidad, y qué bloquea un release.
 *
 * Sale del MISMO plan que usa el CLI de CV-15 (`verificacion/cv-traducir.mjs`):
 * empareja por hash, conserva lo humano y dice qué es de máquina, qué está
 * pendiente y qué hay que revisar. Reimplementarlo aquí daría dos verdades sobre
 * el mismo lock, y la del panel se creería.
 *
 * El EN se sirve aparte, crudo (`cv: cvCrudo`): esto solo ACOMPAÑA al documento,
 * no lo reconstruye. Un estado calculado sobre un EN reconstruido campo a campo
 * hablaría de otro documento.
 */
async function estadoDelCvIngles(): Promise<TraduccionDelCv> {
  try {
    const lock = validarLockPipeline((traduccionCrudo as { pipeline?: unknown }).pipeline)
    const plan = await planificar({
      es: cvEs,
      en: cvEn,
      lock,
      glosario: leerGlosario(glosarioCrudo),
      // Sin identidad: el panel ENSEÑA el estado guardado. Invalidar por un
      // proveedor que quizá no sea el de este despliegue convertiría la vista
      // en una lista de «hay que traducir» que nadie pidió.
      identidad: null,
    })
    return proyectarTraduccion(plan, lock)
  } catch (e) {
    // Un EN editado por fuera del pipeline (CV_TRAD_CONFLICTO) no puede tumbar
    // el panel entero: se dice, y el ES y los proyectos se siguen pudiendo
    // editar. Arreglar el EN es justo lo que hace falta poder hacer después.
    return traduccionNoLeida(e instanceof Error ? e.message : String(e))
  }
}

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
    // Acompaña al EN; no lo sustituye. Ver `estadoDelCvIngles`.
    traduccion: await estadoDelCvIngles(),
    // La rama viaja con el contenido para que la UI diga dónde publica sin
    // repetir el literal: si cambia la configuración, cambia el texto.
    rama: config.public.githubRama,
    baseSha,
    huellas: await huellasDelContenido(proyectosCrudos, cvCrudo),
  }
})
