/**
 * Que el contenido cumpla el contrato que el tipo dice que cumple.
 *
 * Existía un `datos as Proyecto[]` y un comentario que afirmaba: «si el JSON se
 * desincroniza del contrato, lo rompe `just typecheck`, no un visitante». Era falso:
 * un `as` no comprueba nada, le dice al compilador que se calle. Una revisión
 * adversarial metió una ficha sin `problema`, sin `aporte`, con `estado` inventado y
 * `anio` numérico, y salió publicada con el gate en verde y encabezados vacíos.
 *
 * El camino no es hipotético: el panel interno escribe ese JSON.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { esProyecto } from '../app/data/contrato-proyecto.ts'

// Se lee con `readFileSync` y no con `import`: el import de JSON lo resuelve Vite,
// no Node, y arrastrarlo aquí haría fallar la prueba por la razón equivocada.
const lista = JSON.parse(
  readFileSync(new URL('../content/proyectos.json', import.meta.url), 'utf8'),
) as unknown[]

describe('el contenido de proyectos.json cumple el contrato', () => {
  it('hay proyectos, y no está vacío', () => {
    assert.ok(Array.isArray(lista) && lista.length > 0)
  })

  it('TODOS pasan la validación, uno por uno', () => {
    for (const p of lista) {
      const nombre = (p as { slug?: string }).slug ?? JSON.stringify(p).slice(0, 60)
      assert.ok(esProyecto(p), `ficha inválida: ${nombre}`)
    }
  })

  it('no hay slugs repetidos: dos rutas iguales se pisan al prerrenderizar', () => {
    const slugs = lista.map((p) => (p as { slug: string }).slug)
    assert.equal(new Set(slugs).size, slugs.length)
  })
})

describe('esProyecto rechaza lo que debe', () => {
  const bueno = {
    slug: 'x-y',
    nombre: 'X',
    resumen: 'r',
    problema: 'p',
    aporte: ['a'],
    stack: ['s'],
    estado: 'activo',
    categoria: 'software',
    anio: '2026',
    clave: 'k',
  }

  it('acepta una ficha completa', () => assert.ok(esProyecto(bueno)))

  it('la categoría es OBLIGATORIA y de la lista', () => {
    // Hacerla opcional habría evitado tocar los datos, y a cambio dejaría fichas
    // sin agrupar: no aparecerían en ninguna de las dos secciones del portafolio,
    // invisibles sin que nada fallara.
    const { categoria: _, ...sinCategoria } = bueno
    assert.equal(esProyecto(sinCategoria), false, 'aceptó una ficha sin categoría')
    for (const mala of ['', 'Web', 'movil', 'SOFTWARE', 7, null, ['web']]) {
      assert.equal(
        esProyecto({ ...bueno, categoria: mala }),
        false,
        `aceptó ${JSON.stringify(mala)}`,
      )
    }
    for (const buena of ['software', 'web']) {
      assert.ok(esProyecto({ ...bueno, categoria: buena }), `rechazó ${buena}`)
    }
  })

  it('rechaza la ficha exacta que se coló en la revisión', () => {
    assert.equal(
      esProyecto({
        slug: 'ficha-rota',
        nombre: 'Rota',
        resumen: 'r',
        stack: ['x'],
        estado: 'inventado',
        anio: 2026,
        clave: 'k',
      }),
      false,
    )
  })

  it('rechaza cada campo obligatorio que falte o esté vacío', () => {
    for (const campo of ['slug', 'nombre', 'resumen', 'problema', 'anio', 'clave']) {
      assert.equal(esProyecto({ ...bueno, [campo]: undefined }), false, `sin ${campo}`)
      assert.equal(esProyecto({ ...bueno, [campo]: '   ' }), false, `${campo} en blanco`)
      assert.equal(esProyecto({ ...bueno, [campo]: 7 }), false, `${campo} numérico`)
    }
  })

  it('rechaza listas vacías o con basura dentro', () => {
    assert.equal(esProyecto({ ...bueno, aporte: [] }), false)
    assert.equal(esProyecto({ ...bueno, stack: [] }), false)
    assert.equal(esProyecto({ ...bueno, aporte: [''] }), false)
    assert.equal(esProyecto({ ...bueno, stack: [1] }), false)
    assert.equal(esProyecto({ ...bueno, aporte: 'texto' }), false)
  })

  it('rechaza un estado inventado y un slug con formato malo', () => {
    assert.equal(esProyecto({ ...bueno, estado: 'inventado' }), false)
    assert.equal(esProyecto({ ...bueno, slug: 'Con Mayúsculas' }), false)
    assert.equal(esProyecto({ ...bueno, slug: 'con/barra' }), false)
  })

  it('acepta que falten los campos opcionales', () => {
    assert.ok(esProyecto({ ...bueno, repo: undefined, demo: undefined }))
    assert.ok(esProyecto({ ...bueno, repo: 'https://x', demo: 'https://y' }))
  })
})
