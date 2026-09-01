/**
 * Que `wrangler.toml` siga separando las dos bases.
 *
 * ═══ POR QUÉ ES UNA PRUEBA Y NO UN COMENTARIO ═══
 *
 * Porque la separación se perdió una vez ya, y porque perderla no rompe nada
 * visible: el sitio compila, despliega y funciona. Lo único que cambia es en qué
 * base acaban los mensajes, y eso no se nota hasta que alguien mira el panel y
 * encuentra pruebas mezcladas con clientes.
 *
 * ═══ LO QUE ESTA PRUEBA NO PUEDE HACER ═══
 *
 * Vale para la rama que la lleva, igual que el propio bloque del `wrangler.toml`.
 * Una rama antigua sin el bloque tampoco tiene esta prueba, así que pasa su CI y
 * revierte la configuración igual. Y Pages despliega aunque Actions falle.
 *
 * La defensa que sí aguanta eso es el centinela de `server/utils/entorno.ts`, que
 * vive en la base y no en el repositorio. Esto es la primera capa: caza el descuido
 * de aquí en adelante, no arregla el pasado.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8')

/** Los `database_id` que declara un bloque, en orden de aparición. */
const ids = [...toml.matchAll(/database_id\s*=\s*"([^"]+)"/g)].map((m) => m[1])

/** Y los nombres, en el mismo orden: sirven para afirmar CUÁL va con cuál. */
const nombres = [...toml.matchAll(/database_name\s*=\s*"([^"]+)"/g)].map((m) => m[1])

describe('wrangler.toml', () => {
  it('declara una base para preview, aparte de la de nivel superior', () => {
    // Sin esta sección, Pages cae al bloque de nivel superior —producción— y
    // además sobrescribe la configuración guardada del proyecto.
    assert.ok(
      /\[\[env\.preview\.d1_databases\]\]/.test(toml),
      'falta [[env.preview.d1_databases]]: preview escribirá en la base de producción',
    )
  })

  it('y NO es la misma base', () => {
    assert.equal(ids.length, 2, `se esperaban 2 database_id, hay ${ids.length}`)
    assert.notEqual(ids[0], ids[1], `los dos entornos comparten la base ${ids[0]}`)
  })

  it('cada bloque va con SU base: no basta con que sean dos', () => {
    // Intercambiar los dos ids deja `length === 2` y `ids[0] !== ids[1]` intactos, o
    // sea que la comprobación de arriba queda verde. Y el resultado en ejecución es
    // el peor de los dos mundos: producción apuntada a la base de preview, el
    // centinela detecta el caso inequívoco y devuelve 503 a TODO visitante real.
    assert.equal(nombres.length, 2, `se esperaban 2 database_name, hay ${nombres.length}`)
    assert.equal(
      nombres[0],
      'enerby-contacto',
      'el bloque de nivel superior no es el de producción',
    )
    assert.equal(
      nombres[1],
      'enerby-contacto-preview',
      '[env.preview] no apunta a la base de preview',
    )
    assert.ok(ids[0]?.startsWith('da82be93'), `producción apunta a ${ids[0]}`)
    assert.ok(ids[1]?.startsWith('22fd0769'), `preview apunta a ${ids[1]}`)
  })

  it('cada id es un uuid, no un hueco por rellenar', () => {
    // Un `database_id` inventado no falla el build: falla en tiempo de ejecución,
    // en el primer envío de un visitante.
    for (const id of ids) {
      assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, id)
    }
  })
})
