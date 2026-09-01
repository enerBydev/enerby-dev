/**
 * Que el workflow del CV se dispare con TODO lo que compone la hoja.
 *
 * ═══ POR QUÉ ESTO ES UNA PRUEBA Y NO UN COMENTARIO ═══
 *
 * Porque un filtro de `paths` incompleto **no da error**: simplemente no dispara, y
 * los PDF se quedan mintiendo para siempre. No hay build en rojo, no hay aviso, no
 * hay nada. Y el PDF es justo el archivo que se manda en una candidatura.
 *
 * Ya pasó dos veces. La primera con `perfil.ts` y `cv.ts`. La segunda la dejó
 * abierta el arreglo de la primera: la hoja saca nombre, año, repo y stack de los
 * destacados desde `content/proyectos.json`, y ese archivo no estaba en la lista.
 * Medido: el commit `1e54214` tocó solo ese JSON y el workflow no se disparó.
 *
 * ═══ POR QUÉ SE DERIVA DE LOS IMPORTS Y NO ES UNA LISTA A MANO ═══
 *
 * Una lista escrita a mano tiene el mismo defecto que la que vigila: hay que
 * acordarse de actualizarla. Esto lee los `import` de `HojaCV.vue` y exige que cada
 * módulo del que depende esté en el filtro. Añadir un import nuevo sin tocar el
 * workflow pone la prueba en rojo sola.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const raiz = new URL('../', import.meta.url)
const flujo = readFileSync(new URL('.github/workflows/cv.yml', raiz), 'utf8')
const hoja = readFileSync(new URL('app/components/HojaCV.vue', raiz), 'utf8')

/** Los `paths` que el workflow vigila, en crudo. */
const vigilados = [...flujo.matchAll(/^\s+- "([^"]+)"/gm)].map((m) => m[1] ?? '')

describe('el workflow del CV', () => {
  it('vigila los datos de los que la hoja saca su contenido', () => {
    // Lo que se ve en el PDF y NO estaba vigilado: el commit que borró dos
    // proyectos no regeneró nada.
    for (const ruta of ['content/cv.json', 'content/proyectos.json', 'app/components/HojaCV.vue']) {
      assert.ok(vigilados.includes(ruta), `falta «${ruta}» en los paths de cv.yml`)
    }
  })

  it('vigila TODO módulo que la hoja importa, sin lista escrita a mano', () => {
    // De `~/data/cv` a `app/data/cv.ts`. Si mañana la hoja importa otro módulo de
    // datos y nadie toca el workflow, esta prueba se pone roja sola.
    const importados = [...hoja.matchAll(/from '~\/data\/([a-z-]+)'/g)].map((m) => m[1] ?? '')
    assert.ok(importados.length > 0, 'no se encontró ningún import de datos en HojaCV.vue')
    for (const modulo of new Set(importados)) {
      assert.ok(
        vigilados.includes(`app/data/${modulo}.ts`),
        `HojaCV.vue importa «~/data/${modulo}» y cv.yml no vigila «app/data/${modulo}.ts»`,
      )
    }
  })

  it('y el contrato que decide qué proyectos existen', () => {
    // `proyectos.ts` filtra por `esProyecto`: si el contrato cambia, cambia el
    // conjunto de destacados que la hoja resuelve, aunque ningún dato se toque.
    assert.ok(vigilados.includes('app/data/contrato-proyecto.ts'), 'falta el contrato')
  })
})
