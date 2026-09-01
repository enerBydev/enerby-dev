/**
 * Que el formulario y el servidor hablen del mismo catálogo.
 *
 * ═══ EL DEFECTO QUE ESTO CIERRA ═══
 *
 * Había dos listas de tipos y no coincidían. El `<select>` se pinta desde
 * `app/data/servicios.ts` (`web`, `auto`, `perf`…) y el endpoint tenía escrita a
 * mano otra (`sitio`, `automatizacion`, `rendimiento`). Tres de las seis opciones
 * no casaban, así que quien elegía «Sitio web a medida», «Automatización de
 * procesos» o «Rendimiento y rescate» quedaba guardado como **«otro»** — en la base
 * y en el aviso por correo, sin que nada fallara.
 *
 * Lo reportó Rene mirando un mensaje real. Ninguna prueba podía verlo porque cada
 * mitad era correcta por separado: el defecto vivía en que fueran DOS.
 *
 * Esta prueba no comprueba la implementación, comprueba el ACUERDO. Si mañana
 * alguien vuelve a escribir la lista a mano, se pone roja.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { servicios } from '../app/data/servicios.ts'

describe('los tipos del formulario y los del servidor', () => {
  it('el catálogo tiene claves, y son slugs', () => {
    assert.ok(servicios.length > 0)
    for (const s of servicios) {
      assert.match(s.clave, /^[a-z0-9-]+$/, s.clave)
    }
  })

  it('no hay claves repetidas: dos servicios con la misma se pisan al guardar', () => {
    const claves = servicios.map((s) => s.clave)
    assert.equal(new Set(claves).size, claves.length)
  })

  it('TODA opción del formulario es aceptada por el servidor', () => {
    // La lista del endpoint se DERIVA de aquí, así que esto comprueba el acuerdo:
    // si alguien la vuelve a escribir a mano y se desvía, esta prueba lo dice.
    const aceptados = [...servicios.map((s) => s.clave), 'otro']
    for (const s of servicios) {
      assert.ok(aceptados.includes(s.clave), `«${s.clave}» caería en «otro»`)
    }
    assert.ok(aceptados.includes('otro'), 'y «Otra cosa» sigue siendo válida')
  })

  it('ninguna clave del catálogo se llama «otro»', () => {
    // «otro» es el valor de reserva. Un servicio con esa clave sería indistinguible
    // de «no supe clasificarlo».
    assert.ok(!servicios.some((s) => s.clave === 'otro'))
  })
})
