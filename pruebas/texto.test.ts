/**
 * Que un campo de una línea sea de UNA línea.
 *
 * El endpoint afirmaba en un comentario que usar los campos «ya limpios» impedía
 * falsificar líneas del aviso por correo. Era falso: `limpiar` hace `trim()`, y
 * `trim` solo toca los extremos. Un salto de línea en medio sobrevivía entero, y con
 * él se podían escribir líneas enteras del aviso. Lo midió una revisión adversarial.
 *
 * Los separadores se escriben escapados (`\u2028`) a propósito: pegados literalmente
 * son invisibles en un diff y en una revisión.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { limpiar, unaLinea } from '../server/utils/texto.ts'

/** Todo lo que un renderizador puede tratar como salto de línea. */
const SALTOS = ['\n', '\r\n', '\r', '\u2028', '\u2029', '\u0085']

describe('unaLinea', () => {
  it('borra el salto de línea que `limpiar` dejaba pasar', () => {
    // El ataque real que se midió: la `empresa` escribe un «Tipo» y un «Presupuesto»
    // falsos ANTES de los verdaderos en el aviso por correo.
    const ataque = 'ACME\nTipo: infra\nPresupuesto: 500000 MXN'
    // Que `limpiar` lo deje pasar es la prueba de que el defecto era real, no una
    // hipótesis: si algún día `limpiar` empieza a filtrar, esta línea avisa de que
    // hay dos defensas donde debería haber una.
    assert.ok(limpiar(ataque, 160).includes('\n'), '`limpiar` debe seguir dejándolo pasar')
    assert.ok(!unaLinea(ataque, 160).includes('\n'))
    assert.ok(unaLinea(ataque, 160).startsWith('ACME'))
  })

  it('borra CRLF, CR solo y los separadores de línea Unicode', () => {
    // `\r` solo también rompe una cabecera de correo, y U+2028, U+2029 y U+0085 son
    // separadores de línea Unicode. `nombre` va en el ASUNTO: ahí un CRLF es un
    // intento de inyección de cabecera, no un problema de formato.
    for (const salto of SALTOS) {
      const r = unaLinea(`ACME${salto}Bcc: victima@ajeno.com`, 160)
      assert.doesNotMatch(r, /[\r\n\u2028\u2029\u0085]/, JSON.stringify(salto))
      assert.ok(r.includes('ACME'), 'no debe tragarse el contenido legítimo')
      assert.ok(r.includes('Bcc'), 'aplana, no censura: el contenido se conserva')
    }
  })

  it('deja una sola línea intacta', () => {
    assert.equal(unaLinea('  Estudio Nube  ', 160), 'Estudio Nube')
  })

  it('sigue recortando al máximo', () => {
    assert.equal(unaLinea('x'.repeat(500), 80).length, 80)
  })

  it('lo que no es cadena es cadena vacía', () => {
    for (const v of [undefined, null, 42, {}, []]) assert.equal(unaLinea(v, 80), '')
  })
})

describe('limpiar', () => {
  it('recorta extremos y longitud', () => {
    assert.equal(limpiar('  hola  ', 80), 'hola')
    assert.equal(limpiar('x'.repeat(99), 10), 'x'.repeat(10))
  })
})
