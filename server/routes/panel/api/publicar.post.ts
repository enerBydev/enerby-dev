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
    // `destacados` se recorre más abajo para cruzarlo con los proyectos. Sin esta
    // comprobación, un `destacados` que no fuera una lista de objetos con `slug`
    // daba 500 en vez de 400 — medido con `{}`, `7` y `[null]`. Este repo tiene
    // siete comprobaciones de cableado tituladas «400 esperado, NUNCA 500» para el
    // formulario público; el panel tiene que llegar al mismo listón.
    // `cursos` es opcional, pero si viene tiene que ser utilizable: la hoja lo
    // recorre y pinta título, emisor y periodo. Un elemento a medias pintaría una
    // fila con huecos en un documento que se manda a una candidatura.
    if (v.cursos !== undefined) {
      const incompleto = (c: unknown) => {
        if (!c || typeof c !== 'object') return true
        const campos = c as Record<string, unknown>
        return !['titulo', 'emisor', 'periodo'].every(
          (k) => typeof campos[k] === 'string' && (campos[k] as string).trim(),
        )
      }
      const malos = !Array.isArray(v.cursos)
        ? 'no es una lista'
        : v.cursos.some(incompleto)
          ? 'tiene alguno sin título, emisor o periodo'
          : ''
      if (malos) {
        throw createError({
          statusCode: 400,
          message: `cv.${idioma}.cursos: ${malos}`,
        })
      }
    }
    if (
      !Array.isArray(v.destacados) ||
      !v.destacados.every(
        (d) => d && typeof d === 'object' && typeof (d as { slug?: unknown }).slug === 'string',
      )
    ) {
      throw createError({
        statusCode: 400,
        message: `cv.${idioma}: destacados debe ser una lista de objetos con «slug»`,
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
            `cv.${idioma}: el destacado «${d.slug}» no existe entre los proyectos, ` +
            `así que esa sección desaparecería del CV publicado sin avisar. ` +
            `Recupéralo en la pestaña «Proyectos» — los destacados del CV todavía no ` +
            `se editan desde el panel. Disponibles: ${[...slugs].join(', ')}`,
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
