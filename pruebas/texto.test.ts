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
import { limpiar, nombreParaCabecera, unaLinea } from '../server/utils/texto.ts'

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

describe('nombreParaCabecera', () => {
  it('un nombre normal pasa reconocible', () => {
    assert.equal(nombreParaCabecera('Ana García'), 'Ana García')
    assert.equal(nombreParaCabecera('José-María O Brien'), 'José-María O Brien')
    assert.equal(nombreParaCabecera('  Rene  Mendoza  '), 'Rene Mendoza')
  })

  it('no deja aparentar OTRA dirección dentro del nombre', () => {
    // El ataque concreto: que la bandeja muestre un remitente de confianza.
    // `From: Ana <jefe@banco.com> vía enerby.dev <formulario@enerby.dev>`
    const r = nombreParaCabecera('Ana <jefe@banco.com>')
    assert.ok(!r.includes('<'), r)
    assert.ok(!r.includes('>'), r)
    assert.ok(!r.includes('@'), r)
  })

  it('quita los specials que rompen el parseo de la cabecera', () => {
    // Cada uno de estos hace que Resend devuelva 422, o sea: aviso que no llega.
    for (const c of ['<', '>', '(', ')', '[', ']', ':', ';', '@', '\\', ',', '.', '"']) {
      assert.ok(!nombreParaCabecera(`Ana${c}Lopez`).includes(c), `sobrevivió ${c}`)
    }
  })

  it('no deja inyectar cabeceras nuevas con saltos de línea', () => {
    const r = nombreParaCabecera('Ana\r\nBcc: otro@ejemplo.com')
    assert.ok(!/[\r\n]/.test(r), r)
    assert.ok(!r.includes('@'), r)
  })

  it('acota, para que un nombre kilométrico no reviente la cabecera', () => {
    assert.ok(nombreParaCabecera('a'.repeat(500)).length <= 60)
    assert.equal(nombreParaCabecera('ab'.repeat(500), 10).length, 10)
  })

  it('devuelve vacío cuando no queda nada, para que quien llame ponga respaldo', () => {
    // Importa de verdad: un nombre visible vacío en un `From` es un 422 de Resend.
    assert.equal(nombreParaCabecera('@@@'), '')
    assert.equal(nombreParaCabecera('   '), '')
    assert.equal(nombreParaCabecera(''), '')
    for (const v of [undefined, null, 42, {}, []]) {
      assert.equal(nombreParaCabecera(v), '')
    }
  })
})
