/**
 * El CV: que los dos idiomas cuenten lo mismo y que la hoja encuentre lo que pide.
 *
 * ═══ POR QUÉ NO BASTABA EL COMPILADOR ═══
 *
 * `app/data/cv.ts` afirmaba que «un JSON que se salga del contrato lo rompe
 * `just typecheck`». Es falso a medias, y está medido: una aserción `as` solo falla
 * cuando ninguno de los dos tipos es comparable con el otro, y con una propiedad
 * AUSENTE el destino sigue siendo asignable.
 *
 *   cv.json intacto                    tsc exit 0
 *   sin la clave `es.idiomas`          tsc exit 0   ← el contrato NO se cumple
 *   `es.idiomas` con el tipo cambiado  tsc exit 2
 *
 * O sea que el compilador caza los tipos equivocados y NO las claves que faltan. Y
 * este archivo lo edita un panel, así que las claves que faltan son exactamente el
 * fallo probable. De ahí estas pruebas.
 *
 * ═══ Y POR QUÉ COMPARAR LOS DOS IDIOMAS ENTRE SÍ ═══
 *
 * Porque son dos documentos paralelos mantenidos a mano, y el defecto natural de
 * eso es que uno avance y el otro no. Nada lo impedía: se puede añadir una sección
 * en español y dejar el CV inglés sin ella, con todo en verde.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const raiz = new URL('../', import.meta.url)
const cv = JSON.parse(readFileSync(new URL('content/cv.json', raiz), 'utf8'))
const proyectos = JSON.parse(readFileSync(new URL('content/proyectos.json', raiz), 'utf8'))
const hoja = readFileSync(new URL('app/components/HojaCV.vue', raiz), 'utf8')

const IDIOMAS = ['es', 'en'] as const

describe('el CV en dos idiomas', () => {
  it('los dos existen y tienen las MISMAS claves', () => {
    for (const i of IDIOMAS) assert.ok(cv[i], `falta el idioma «${i}»`)
    assert.deepEqual(
      Object.keys(cv.es).sort(),
      Object.keys(cv.en).sort(),
      'un idioma tiene secciones que el otro no',
    )
  })

  it('y las mismas etiquetas', () => {
    assert.deepEqual(
      Object.keys(cv.es.etiquetas).sort(),
      Object.keys(cv.en.etiquetas).sort(),
      'una etiqueta existe en un idioma y no en el otro',
    )
  })

  it('ninguna etiqueta está vacía', () => {
    // Una etiqueta vacía no rompe nada: pinta un encabezado en blanco.
    for (const i of IDIOMAS) {
      for (const [k, v] of Object.entries(cv[i].etiquetas)) {
        if (typeof v === 'string') assert.ok(v.trim(), `cv.${i}.etiquetas.${k} está vacía`)
      }
    }
  })

  it('la hoja no pide ninguna etiqueta que no exista', () => {
    // Si la plantilla usa `cv.etiquetas.cursos` y el JSON no la tiene, sale un
    // encabezado en blanco en producción sin que nada falle.
    const pedidas = new Set(
      [...hoja.matchAll(/cv\.etiquetas\.([a-zA-Z]+)/g)].map((m) => m[1] ?? ''),
    )
    assert.ok(pedidas.size > 0, 'no se encontró ninguna etiqueta en HojaCV.vue')
    for (const clave of pedidas) {
      for (const i of IDIOMAS) {
        assert.ok(clave in cv[i].etiquetas, `HojaCV pide «${clave}» y falta en cv.${i}`)
      }
    }
  })
})

describe('los destacados del CV', () => {
  it('apuntan a proyectos que EXISTEN', () => {
    // La hoja los resuelve con un `.filter(d => d.p !== undefined)`, así que un
    // slug que ya no está borra un bloque entero del CV en silencio.
    const slugs = new Set(proyectos.map((p: { slug: string }) => p.slug))
    for (const i of IDIOMAS) {
      for (const d of cv[i].destacados) {
        assert.ok(slugs.has(d.slug), `cv.${i} destaca «${d.slug}», que no existe`)
      }
    }
  })

  it('los dos idiomas destacan LOS MISMOS proyectos', () => {
    // Dos CV que enseñan proyectos distintos según el idioma no son el mismo
    // documento traducido: son dos documentos, y uno de los dos está desactualizado.
    assert.deepEqual(
      cv.es.destacados.map((d: { slug: string }) => d.slug),
      cv.en.destacados.map((d: { slug: string }) => d.slug),
    )
  })

  it('ninguno se queda sin prosa', () => {
    for (const i of IDIOMAS) {
      for (const d of cv[i].destacados) {
        assert.ok(Array.isArray(d.lineas) && d.lineas.length > 0, `cv.${i}.${d.slug}: sin líneas`)
        for (const l of d.lineas) assert.ok(String(l).trim(), `cv.${i}.${d.slug}: línea vacía`)
      }
    }
  })
})

describe('cursos y certificaciones', () => {
  it('si la clave está, es una lista', () => {
    for (const i of IDIOMAS) {
      if (cv[i].cursos !== undefined) assert.ok(Array.isArray(cv[i].cursos), `cv.${i}.cursos`)
    }
  })

  it('y ninguno se pinta a medias', () => {
    // La hoja recorre la lista y pinta título, emisor y periodo. Un elemento a
    // medias sale como una fila con huecos en un documento que se manda a una
    // candidatura.
    for (const i of IDIOMAS) {
      for (const c of cv[i].cursos ?? []) {
        for (const k of ['titulo', 'emisor', 'periodo']) {
          assert.ok(String(c[k] ?? '').trim(), `cv.${i}.cursos: falta «${k}» en ${c.titulo ?? '?'}`)
        }
      }
    }
  })

  it('los dos idiomas tienen los mismos, si tienen alguno', () => {
    assert.equal((cv.es.cursos ?? []).length, (cv.en.cursos ?? []).length)
  })
})

describe('el panel puede cuadrar el CV con los proyectos', () => {
  /**
   * El defecto que motiva esto, reportado y medido: el panel editaba 5 fichas y el
   * CV destacaba 3, con `oc-diagdoc` y `affinity-legacy-bridge` fuera — y NO había
   * forma de arreglarlo desde el panel, porque no tocaba `destacados` en absoluto
   * (cero ocurrencias en el archivo).
   *
   * Un CV no lleva todo el portafolio a propósito, que es una página. Pero la
   * selección tiene que poder hacerse donde se edita el contenido.
   *
   * Se comprueba sobre el FUENTE porque montar el panel exige un navegador y una
   * sesión de Access. Lo que se afirma es que las piezas están, no que se vean
   * bonitas: si alguien quita el editor, esto se pone rojo.
   */
  const panel = readFileSync(new URL('app/pages/panel.vue', raiz), 'utf8')

  it('el panel edita los destacados del CV', () => {
    assert.match(panel, /cvActual\.destacados/, 'el panel no toca los destacados del CV')
    for (const fn of ['anadirDestacado', 'quitarDestacado', 'moverDestacado']) {
      assert.match(panel, new RegExp(`function ${fn}\\b`), `falta ${fn}`)
    }
  })

  it('y el slug se ELIGE de los proyectos, no se teclea', () => {
    // Un campo de texto convierte una errata en un error al final del proceso:
    // `publicar` rechaza el lote entero si el slug no existe entre los proyectos.
    assert.match(panel, /<select v-model="d\.slug"/, 'el slug del destacado no es un desplegable')
  })

  it('y dice qué proyectos se quedan fuera', () => {
    // Sin esto, la diferencia entre las 5 fichas y los 3 destacados es invisible:
    // hay que contarlos a mano en dos pestañas distintas.
    assert.match(panel, /sinDestacar/, 'el panel no señala los proyectos fuera del CV')
  })

  it('y edita los cursos, que si no la sección nunca aparecería', () => {
    assert.match(panel, /anadirCurso/)
    assert.match(panel, /cvActual\.cursos/)
  })
})
