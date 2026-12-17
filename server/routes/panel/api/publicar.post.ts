/**
 * Publica: escribe el JSON en el repositorio y devuelve la URL del commit.
 *
 * VALIDA ANTES DE ESCRIBIR. Un panel que commitea lo que le den convierte un
 * error de dedo en un despliegue roto que hay que revertir a mano. Aquí, lo que
 * no cumple la forma mínima se rechaza con un mensaje que dice qué campo falla.
 */

import { esProyecto } from '../../../../app/data/contrato-proyecto'
import type { CV } from '../../../../app/data/cv'
import { cvEn, cvEs } from '../../../../app/data/cv'
import { cargarCV, leerParDeIdiomasCV, problemasDeParejaCV } from '../../../../app/data/cv-esquema'
import type { Proyecto } from '../../../../app/data/proyectos'
import { proyectos as proyectosPublicados } from '../../../../app/data/proyectos'
import { archivosDelCv, mismoCV } from '../../../utils/publicacion'

interface Cuerpo {
  proyectos?: Proyecto[]
  cv?: { es: CV; en: CV }
  mensaje?: string
  /**
   * La punta de rama que el panel cargó, y la huella de cada archivo que leyó.
   * Las pone `/panel/api/contenido`; el panel las devuelve sin tocarlas.
   */
  baseSha?: unknown
  huellas?: unknown
}

/** Comprobación mínima: lo que rompería el sitio si llegara mal. */
function validarProyectos(lista: unknown): asserts lista is Proyecto[] {
  if (!Array.isArray(lista) || lista.length === 0) {
    throw createError({ statusCode: 400, message: 'proyectos: debe ser una lista no vacía' })
  }
  const slugs = new Set<string>()
  for (const [i, p] of lista.entries()) {
    const donde = `proyectos[${i}]`
    // Antes que nada: que sea un objeto. `[null]` entraba al bucle y reventaba con
    // un 500 en el mismo endpoint que acaba de recibir el tratamiento «400
    // esperado, NUNCA 500» para los destacados del CV.
    if (!p || typeof p !== 'object' || Array.isArray(p)) {
      throw createError({ statusCode: 400, message: `${donde}: no es una ficha` })
    }
    for (const campo of ['slug', 'nombre', 'resumen', 'problema', 'anio', 'clave'] as const) {
      const valor = (p as Record<string, unknown>)[campo]
      if (typeof valor !== 'string' || !valor.trim()) {
        throw createError({ statusCode: 400, message: `${donde}.${campo}: obligatorio` })
      }
    }
    if (!/^[a-z0-9-]+$/.test((p as Proyecto).slug)) {
      throw createError({
        statusCode: 400,
        message: `${donde}.slug: solo minúsculas, números y guiones`,
      })
    }
    // Un slug repetido genera dos rutas iguales y el prerenderizado escribe una
    // encima de la otra, en silencio.
    if (slugs.has((p as Proyecto).slug)) {
      throw createError({
        statusCode: 400,
        message: `${donde}.slug: repetido («${(p as Proyecto).slug}»)`,
      })
    }
    slugs.add((p as Proyecto).slug)
    if (!['activo', 'entregado', 'archivado'].includes((p as Proyecto).estado)) {
      throw createError({
        statusCode: 400,
        message: `${donde}.estado: activo, entregado o archivado`,
      })
    }
    // Con mensaje propio, como los demás campos obligatorios. Sin él, una ficha sin
    // categoría caía en el mensaje genérico de más abajo, que enumera tres causas
    // —«qué hice», «stack», un enlace— y ninguna era la real: se mandaba a mirar
    // donde no estaba el problema.
    if (!['software', 'web'].includes((p as Proyecto).categoria)) {
      throw createError({
        statusCode: 400,
        message: `${donde}.categoria: software o web`,
      })
    }
    if (!Array.isArray((p as Proyecto).aporte) || !Array.isArray((p as Proyecto).stack)) {
      throw createError({ statusCode: 400, message: `${donde}: aporte y stack deben ser listas` })
    }

    // ── Y EL MISMO CONTRATO QUE DECIDE QUÉ SE PINTA ──────────────────────────
    //
    // Todo lo de arriba da mensajes POR CAMPO, que es lo que hace útil el
    // formulario. Pero era MÁS FLOJO que `esProyecto`, y quien decide si un
    // proyecto existe para el resto del sitio es `esProyecto`.
    //
    // La diferencia no era teórica. Medido contra workerd real, mutando un
    // proyecto que el CV destaca: `stack: []`, `aporte: []`, `aporte: ['']`,
    // `aporte: [123]`, `repo: 123` y `demo: null` pasaban esta función, llegaban
    // al commit, y luego desaparecían del sitio Y del CV — con el build en verde.
    // Es exactamente el daño que `validarDestacados` existe para impedir, y era
    // alcanzable desde la UI: el «×» de una lista la deja vacía, y «+ añadir» sin
    // teclear deja [''].
    //
    // Dos validadores para un mismo dato ERAN el defecto. Esto los ata: los
    // mensajes por campo se conservan, y lo que no cazan lo caza el contrato.
    if (!esProyecto(p)) {
      throw createError({
        statusCode: 400,
        message:
          `${donde}: no cumple el contrato. Suele ser «qué hice» o «stack» vacíos, ` +
          `con alguna línea en blanco, o un enlace que no es texto.`,
      })
    }
  }
}

/**
 * El CV del cuerpo: exactamente { es, en }, y los dos cumpliendo el contrato.
 *
 * Exactamente, porque el agregado derivado también lo es: una clave de primer
 * nivel que no sea un idioma se perdería al regenerarlo, y un idioma ausente se
 * borraría del repositorio. Un cuerpo con solo ES no borra EN: se rechaza.
 *
 * La forma la decide el MISMO validador que usa la app al cargar (`cargarCV`),
 * no una copia más floja escrita aquí: dos validadores para un mismo dato es cómo
 * el panel acababa aceptando lo que el sitio luego no podía pintar.
 */
function validarCV(cv: unknown): asserts cv is { es: CV; en: CV } {
  const par = leerParDeIdiomasCV(cv)
  if (!par.ok) throw createError({ statusCode: 400, message: par.mensaje })
  const resultado = cargarCV({ es: par.es, en: par.en })
  if (!resultado.ok) {
    throw createError({
      statusCode: 400,
      message:
        'cv: no cumple el contrato. ' +
        resultado.errores.map((e) => `${e.codigo} en ${e.ruta}: ${e.mensaje}`).join(' · '),
    })
  }
}

/**
 * El EN no se publica desde aquí: lo escribe el pipeline de traducción.
 *
 * El panel manda el CV entero que cargó, EN incluido, porque es la forma de
 * demostrar que no perdió ninguna clave y de regenerar el agregado exacto. Pero
 * ESCRIBIRLO no: el inglés lo produce `verificacion/cv-traducir.mjs` con su
 * lock, su validación por unidad y su revisión humana (`--revisar`). Aceptar un
 * EN editado a mano desde el panel devolvería dos escritores al mismo archivo y
 * ningún registro de qué texto es de máquina y cuál de persona.
 *
 * Si llega distinto del vigente es un intento de escritura (o un panel viejo):
 * 400, se dice qué hacer, y no se escribe nada.
 */
async function exigirEnSinCambios(en: CV): Promise<void> {
  if (await mismoCV(en, cvEn)) return
  throw createError({
    statusCode: 400,
    message:
      'cv.en: el CV inglés lo escribe el pipeline de traducción, no el panel. ' +
      'Corrige el ES, corre `node --experimental-strip-types verificacion/cv-traducir.mjs --proveedor <p> --revisar` ' +
      'para revisar el EN, y vuelve a cargar el panel. Nada se ha escrito.',
  })
}

/**
 * Que ningún destacado del CV apunte a un proyecto que no existe.
 *
 * ═══ POR QUÉ ESTO NO ES CELO, SINO UN AGUJERO MEDIDO ═══
 *
 * El CV declara qué destaca POR SLUG (`DestacadoCV.slug`), y la hoja resuelve cada
 * uno contra los proyectos con un `.filter((d) => d.p !== undefined)`. Ese filtro
 * descarta EN SILENCIO el destacado cuyo proyecto ya no está: publicar sale verde,
 * el CI sale verde, y el CV publicado pierde una sección entera sin que nadie lo
 * sepa hasta que alguien abre el PDF.
 *
 * Y el camino no es hipotético: el commit `1e54214` («se elimino Pikando y
 * VideoGeniusAI») es exactamente esa operación hecha desde el panel. Se salvó por
 * suerte, porque ninguno de esos dos slugs estaba en `destacados`.
 *
 * Se cruza contra LO QUE VA A QUEDAR PUBLICADO, no solo contra lo que viene en el
 * cuerpo: el panel puede mandar solo los proyectos (quitando uno que el CV
 * destaca) o solo el CV (destacando uno que no existe). Los dos rompen igual.
 */
/**
 * Que los dos idiomas cuenten LO MISMO.
 *
 * El editor del panel cuelga de `cv[idioma]`, así que añadir un destacado en la
 * pestaña ES no lo añade en EN. Sin esta comprobación el commit sale, Pages ejecuta
 * `pnpm run build` —no `just ci`— y despliega un CV español con el proyecto y uno
 * inglés sin él. El CI se pondría rojo DESPUÉS, con la prueba que compara los dos
 * idiomas: tarde y sin detener el despliegue.
 *
 * Es el defecto reportado —«los proyectos del panel no concuerdan con los del CV»—
 * movido de sitio: ahora la discordancia sería entre idiomas.
 *
 * Solo se compara la ESTRUCTURA. La prosa es por idioma y debe diferir; lo que no
 * puede diferir es qué se destaca ni cuántos cursos hay.
 */
function validarParejaDeIdiomas(cv: { es: CV; en: CV }): void {
  const problemas = problemasDeParejaCV(cv)
  if (problemas.length > 0) {
    throw createError({
      statusCode: 400,
      message:
        `${problemas.join(' ')} El EN no se edita desde el panel: si el cambio es del ES, ` +
        'corre el pipeline de traducción (--revisar) para regenerar el EN antes de publicar.',
    })
  }
}

function validarDestacados(
  proyectos: Proyecto[] | undefined,
  cv: { es: CV; en: CV } | undefined,
): void {
  const quedaran = proyectos ?? proyectosPublicados
  const slugs = new Set(quedaran.map((p) => p.slug))
  const cvFinal = cv ?? { es: cvEs, en: cvEn }

  for (const idioma of ['es', 'en'] as const) {
    for (const d of cvFinal[idioma]?.destacados ?? []) {
      if (!slugs.has(d.slug)) {
        throw createError({
          statusCode: 400,
          message:
            `cv.${idioma}: el destacado «${d.slug}» no existe entre los proyectos, ` +
            `así que esa sección desaparecería del CV publicado sin avisar. ` +
            `Recupéralo en la pestaña «Proyectos», o quítalo de los destacados del CV. ` +
            `Disponibles: ${[...slugs].join(', ')}`,
        })
      }
    }
  }
}

/**
 * La prueba de que el panel no publica sobre una rama que ya no es la que leyó.
 *
 * Sin esto, dos publicaciones a la vez se pisan: la segunda crea un commit con el
 * árbol viejo ENCIMA del de la primera, y como es un descendiente directo GitHub
 * lo acepta sin force. El trabajo ajeno desaparece sin un solo error.
 *
 * `baseSha` es obligatorio a propósito. Un valor por defecto («la punta actual»)
 * convertiría la comprobación en decoración: siempre coincidiría.
 */
function validarLectura(
  cuerpo: Cuerpo,
  archivos: { ruta: string }[],
): { baseSha: string; huellas: Record<string, string> } {
  const baseSha = cuerpo.baseSha
  if (typeof baseSha !== 'string' || !/^[0-9a-f]{40}$/.test(baseSha)) {
    throw createError({
      statusCode: 400,
      message:
        'baseSha: falta la punta de rama que cargaste (o no es un SHA de commit). ' +
        'Recarga el panel antes de publicar: sin ella no se puede saber si la rama se movió.',
    })
  }
  if (!cuerpo.huellas || typeof cuerpo.huellas !== 'object' || Array.isArray(cuerpo.huellas)) {
    throw createError({
      statusCode: 400,
      message: 'huellas: falta el mapa de huellas de los archivos que leíste. Recarga el panel.',
    })
  }
  const huellas = cuerpo.huellas as Record<string, unknown>
  for (const [ruta, valor] of Object.entries(huellas)) {
    if (typeof valor !== 'string') {
      throw createError({ statusCode: 400, message: `huellas.${ruta}: debe ser texto` })
    }
  }
  for (const archivo of archivos) {
    // El agregado es derivado: se regenera de `es` y `en`, que sí llevan huella.
    if (archivo.ruta === 'content/cv.json') continue
    if (!huellas[archivo.ruta]) {
      throw createError({
        statusCode: 400,
        message: `huellas: falta la de ${archivo.ruta}. Recarga el panel antes de publicar.`,
      })
    }
  }
  // El agregado del CV se genera con el EN vigente, así que el EN es una
  // dependencia aunque no se escriba: sin su huella no se puede saber si cambió
  // en la rama y el agregado quedaría desfasado del par real.
  if (archivos.some((a) => a.ruta === 'content/cv/es.json') && !huellas['content/cv/en.json']) {
    throw createError({
      statusCode: 400,
      message:
        'huellas: falta la de content/cv/en.json. El agregado se regenera con el EN vigente: ' +
        'sin su huella no se sabe si cambió. Recarga el panel antes de publicar.',
    })
  }
  return { baseSha, huellas: huellas as Record<string, string> }
}

export default defineEventHandler(async (evento) => {
  const quien = await exigirPanel(evento)

  const cuerpo = await readBody<Cuerpo>(evento)
  const archivos: { ruta: string; texto: string }[] = []

  if (cuerpo.proyectos) {
    validarProyectos(cuerpo.proyectos)
    archivos.push({
      ruta: 'content/proyectos.json',
      texto: `${JSON.stringify(cuerpo.proyectos, null, 2)}\n`,
    })
  }

  if (cuerpo.cv) {
    validarCV(cuerpo.cv)
    await exigirEnSinCambios(cuerpo.cv.en)
    validarParejaDeIdiomas(cuerpo.cv)
    // El ES y el agregado, EN EL MISMO COMMIT. El agregado es EXACTAMENTE
    // {es, en vigente}, con la misma serialización que usa
    // `verificacion/cv-datos.ts`: una sola definición para no divergir en un
    // espacio ni en el orden de claves. El EN no se escribe: es del pipeline.
    archivos.push(...archivosDelCv(cuerpo.cv.es, cuerpo.cv.en))
  }

  if (archivos.length === 0) {
    throw createError({ statusCode: 400, message: 'No se envió nada que publicar' })
  }

  // Después de validar cada parte por separado, la coherencia ENTRE las dos. Va
  // aquí y no dentro de los dos `if` porque el cruce necesita saber qué queda
  // publicado al final, no qué venía en el cuerpo.
  validarDestacados(cuerpo.proyectos, cuerpo.cv)

  const que = archivos.map((a) => a.ruta.replace('content/', '').replace('.json', '')).join(' y ')
  const mensaje = cuerpo.mensaje?.trim()
    ? `contenido: ${cuerpo.mensaje.trim()}`
    : `contenido: ${que} desde el panel`

  const lectura = validarLectura(cuerpo, archivos)
  const commit = await commitear(evento, archivos, mensaje, lectura, quien)
  return { ok: true, ...commit, archivos: archivos.map((a) => a.ruta) }
})
