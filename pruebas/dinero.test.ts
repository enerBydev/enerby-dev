/**
 * El campo de dinero, con los formatos que la gente escribe de verdad.
 *
 * Existe porque el defecto valía un factor 100 en el presupuesto de un cliente, y
 * porque el PRIMER arreglo introdujo un factor 1/125 en casos que antes funcionaban:
 * llevaba un índice mutable que no se limpiaba al borrar, así que «1.5» → borrar
 * todo → teclear «250» salía **2**. Lo midió una revisión adversarial.
 *
 * Ahora es una función pura sobre el texto completo. Sin estado no hay estado rancio.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { digitosDePresupuesto } from '../app/utils/dinero.ts'

describe('digitosDePresupuesto', () => {
  it('descarta los decimales en formato español', () => {
    assert.equal(digitosDePresupuesto('1.234,56'), '1234')
    assert.equal(digitosDePresupuesto('1.234.567,89'), '1234567')
    assert.equal(digitosDePresupuesto('1234,5'), '1234')
  })

  it('descarta los decimales en formato inglés', () => {
    assert.equal(digitosDePresupuesto('1,234.56'), '1234')
    assert.equal(digitosDePresupuesto('1,234,567.89'), '1234567')
    assert.equal(digitosDePresupuesto('12,345.67'), '12345')
  })

  it('CONSERVA los millares: tres dígitos detrás no son decimales', () => {
    // La mitad de la regla que impide el error contrario. «1.234» es mil doscientos
    // treinta y cuatro en España; tratarlo como decimal lo dividiría entre mil.
    assert.equal(digitosDePresupuesto('1.234'), '1234')
    assert.equal(digitosDePresupuesto('1,234'), '1234')
    assert.equal(digitosDePresupuesto('50.000'), '50000')
    assert.equal(digitosDePresupuesto('1.234.567'), '1234567')
  })

  it('un número limpio pasa intacto', () => {
    assert.equal(digitosDePresupuesto('4654351'), '4654351')
    assert.equal(digitosDePresupuesto('25550'), '25550')
    assert.equal(digitosDePresupuesto('7'), '7')
  })

  it('aguanta lo que se pega desde un correo o una hoja de cálculo', () => {
    // El pegado era la puerta que quedaba abierta: llega la cadena entera de golpe.
    assert.equal(digitosDePresupuesto('$1,234.56'), '1234')
    assert.equal(digitosDePresupuesto('MXN 25,000'), '25000')
    assert.equal(digitosDePresupuesto('  1.500  '), '1500')
    assert.equal(digitosDePresupuesto('$ 50.000,00'), '50000')
  })

  it('un separador al final sin dígitos no descarta nada', () => {
    assert.equal(digitosDePresupuesto('1500.'), '1500')
    assert.equal(digitosDePresupuesto('1500,'), '1500')
  })

  it('no pierde dígitos buenos: el caso que rompió la primera versión', () => {
    // «1.5» → borrar todo → teclear «250». Con el índice mutable salía «2».
    assert.equal(digitosDePresupuesto('250'), '250')
    assert.equal(digitosDePresupuesto('99'), '99')
    assert.equal(digitosDePresupuesto('400'), '400')
  })

  it('respeta el tope de doce dígitos', () => {
    assert.equal(digitosDePresupuesto('9'.repeat(30)).length, 12)
  })

  it('lo que no es texto no revienta', () => {
    for (const v of [undefined, null, 42, {}, []]) {
      assert.equal(digitosDePresupuesto(v as unknown as string), '')
    }
    assert.equal(digitosDePresupuesto(''), '')
    assert.equal(digitosDePresupuesto('sin dígitos'), '')
  })
})
