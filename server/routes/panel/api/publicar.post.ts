/**
 * Publica: escribe el JSON en el repositorio y devuelve la URL del commit.
 *
 * VALIDA ANTES DE ESCRIBIR. Un panel que commitea lo que le den convierte un
 * error de dedo en un despliegue roto que hay que revertir a mano. Aquí, lo que
 * no cumple la forma mínima se rechaza con un mensaje que dice qué campo falla.
 */
import type { CV } from '../../../../app/data/cv'
import type { Proyecto } from '../../../../app/data/proyectos'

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
      if (
        typeof (p as Record<string, unknown>)[campo] !== 'string' ||
        !(p as Record<string, string>)[campo].trim()
      ) {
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

  const que = archivos.map((a) => a.ruta.replace('content/', '').replace('.json', '')).join(' y ')
  const mensaje = cuerpo.mensaje?.trim()
    ? `contenido: ${cuerpo.mensaje.trim()}`
    : `contenido: ${que} desde el panel`

  const commit = await commitear(evento, archivos, mensaje, quien)
  return { ok: true, ...commit, archivos: archivos.map((a) => a.ruta) }
})
