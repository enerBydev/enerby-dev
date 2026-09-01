/**
 * El reparto entre lo que el panel puede editar y lo que ni siquiera es una ficha.
 *
 * Existe porque el arreglo anterior cumplía media promesa. El endpoint pasó a
 * servir las fichas crudas «para que se vean y se puedan arreglar», y medido en el
 * navegador resultó que: una entrada `null` tumbaba el panel entero —ni editar el
 * CV, ni ver los mensajes, ni salir— y una ficha sin `aporte` dejaba el botón
 * «+ añadir» muerto, porque `[...undefined]` lanza dentro del manejador y Vue se
 * traga el error. O sea, se veía el problema y no se podía arreglar: exactamente lo
 * contrario de lo que el comentario del endpoint afirmaba.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { repartirFichas } from '../app/utils/fichas.ts'

const vacia = () => ({ slug: '', nombre: '', aporte: [''], stack: [''] })

describe('repartirFichas', () => {
  it('completa lo que falta sin tocar lo que viene', () => {
    // Sin esto, `aporte` es `undefined` y «+ añadir» no hace nada.
    const { editables } = repartirFichas([{ slug: 'x', nombre: 'X' }], vacia)
    assert.equal(editables[0]?.slug, 'x')
    assert.equal(editables[0]?.nombre, 'X')
    assert.deepEqual(editables[0]?.aporte, [''])
    assert.deepEqual(editables[0]?.stack, [''])
  })

  it('CONSERVA las claves que el panel no conoce', () => {
    // Es la mitad que impide reintroducir el borrado silencioso: si el spread se
    // sustituyera por una copia campo a campo, una clave nueva del archivo
    // desaparecería en el siguiente «Publicar».
    const { editables } = repartirFichas([{ slug: 'x', categoria: 'web', extra: 42 }], vacia)
    assert.equal((editables[0] as Record<string, unknown>).categoria, 'web')
    assert.equal((editables[0] as Record<string, unknown>).extra, 42)
  })

  it('aparta lo que no es una ficha en vez de tirarlo', () => {
    // `null` es el caso que tumbaba el panel entero.
    const { editables, noSonFichas } = repartirFichas([{ slug: 'a' }, null, 7, 'x'], vacia)
    assert.equal(editables.length, 1)
    assert.deepEqual(noSonFichas, [null, 7, 'x'])
  })

  it('un array NO es una ficha, aunque typeof diga object', () => {
    // Sin el chequeo, produciría una ficha con claves «0», «1», «2».
    const { editables, noSonFichas } = repartirFichas([['a', 'b']], vacia)
    assert.equal(editables.length, 0)
    assert.equal(noSonFichas.length, 1)
  })

  it('nada de lo que entra se pierde: se edita o se aparta', () => {
    // La propiedad que de verdad importa, y la única que impide que un refactor
    // futuro vuelva a perder contenido.
    const entrada: unknown[] = [{ slug: 'a' }, null, { slug: 'b' }, 3, [], 'x']
    const { editables, noSonFichas } = repartirFichas(entrada, vacia)
    assert.equal(editables.length + noSonFichas.length, entrada.length)
  })

  it('una ficha con un campo de lista ROTO no es editable', () => {
    // Completar lo que falta no basta: un `aporte` que existe pero no es lista
    // sobrevive al spread y rompe el formulario. Medido en el navegador:
    // «+ añadir» lanza y no hace nada, y la única salida que quedaba era el «×»
    // que borra la ficha entera — la pérdida silenciosa de vuelta.
    for (const roto of [7, {}, true, 'texto']) {
      const { editables, noSonFichas } = repartirFichas([{ slug: 'a', aporte: roto }], vacia)
      assert.equal(editables.length, 0, `aporte: ${JSON.stringify(roto)} pasó como editable`)
      assert.equal(noSonFichas.length, 1)
    }
  })

  it('pero null o ausente SÍ se completan, que es lo normal', () => {
    // Es la diferencia entre «falta un dato» y «el dato es de otro tipo».
    const { editables } = repartirFichas([{ slug: 'a', aporte: null }, { slug: 'b' }], vacia)
    assert.equal(editables.length, 2)
    assert.deepEqual(editables[0]?.aporte, [''])
  })

  it('un archivo que no es una lista se APARTA, no se da por vacío', () => {
    // Devolver dos listas vacías diría que no había nada, y el siguiente
    // «Publicar» escribiría un array vacío encima del archivo. Es la mentira más
    // cara posible aquí.
    for (const v of [null, 42, {}, 'x']) {
      const r = repartirFichas(v, vacia)
      assert.deepEqual(r.editables, [])
      assert.equal(r.noSonFichas.length, 1, `${JSON.stringify(v)} se dio por vacío`)
    }
    // Sin datos todavía (la carga inicial) no es lo mismo que datos rotos.
    assert.deepEqual(repartirFichas(undefined, vacia), { editables: [], noSonFichas: [] })
  })
})
