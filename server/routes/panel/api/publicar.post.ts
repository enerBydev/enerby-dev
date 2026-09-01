/**
 * Publica: escribe el JSON en el repositorio y devuelve la URL del commit.
 *
 * VALIDA ANTES DE ESCRIBIR. Un panel que commitea lo que le den convierte un
 * error de dedo en un despliegue roto que hay que revertir a mano. Aquí, lo que
 * no cumple la forma mínima se rechaza con un mensaje que dice qué campo falla.
 */

import type { CV } from '../../../../app/data/cv'
import { cvEn, cvEs } from '../../../../app/data/cv'
import type { Proyecto } from '../../../../app/data/proyectos'
import { proyectos as proyectosPublicados } from '../../../../app/data/proyectos'

interface Cuerpo {
  proyectos?: Proyecto[]
  cv?: { es: CV; en: CV }
  mensaje?: string
}

/** Comprobación mínima: lo que rompería el sitio si llegara mal. */
function validarProyectos(lista: unknown): asserts lista is Proyecto[] {
  if (!Array.isArray(lista) || lista.length === 0) {
    throw createError({ statusCode: 400, message: 'proyectos: debe ser una lista no vacía' })
  }
  const slugs = new Set<string>()
  for (const [i, p] of lista.entries()) {
    const donde = `proyectos[${i}]`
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
    if (!Array.isArray((p as Proyecto).aporte) || !Array.isArray((p as Proyecto).stack)) {
      throw createError({ statusCode: 400, message: `${donde}: aporte y stack deben ser listas` })
    }
  }
}

function validarCV(cv: unknown): asserts cv is { es: CV; en: CV } {
  const c = cv as { es?: CV; en?: CV }
  for (const idioma of ['es', 'en'] as const) {
    const v = c?.[idioma]
    if (!v || typeof v.titular !== 'string' || typeof v.resumen !== 'string') {
      throw createError({ statusCode: 400, message: `cv.${idioma}: faltan titular o resumen` })
    }
    if (!Array.isArray(v.experiencia) || !Array.isArray(v.formacion)) {
      throw createError({
        statusCode: 400,
        message: `cv.${idioma}: experiencia y formación deben ser listas`,
      })
    }
  }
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
            `cv.${idioma}: el destacado «${d.slug}» no existe entre los proyectos. ` +
            `Quítalo del CV o conserva el proyecto — si no, esa sección desaparece ` +
            `del CV publicado sin avisar. Proyectos disponibles: ${[...slugs].join(', ')}`,
        })
      }
    }
  }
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
    archivos.push({ ruta: 'content/cv.json', texto: `${JSON.stringify(cuerpo.cv, null, 2)}\n` })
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

  const commit = await commitear(evento, archivos, mensaje, quien)
  return { ok: true, ...commit, archivos: archivos.map((a) => a.ruta) }
})
