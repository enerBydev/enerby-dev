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
  it('un nombre normal pasa reconocible, acentos incluidos', () => {
    assert.equal(nombreParaCabecera('Ana García'), 'Ana García')
    assert.equal(nombreParaCabecera('José-María O Brien'), 'José-María O Brien')
    assert.equal(nombreParaCabecera('  Rene  Mendoza  '), 'Rene Mendoza')
    // Nombres que no se escriben en alfabeto latino tienen que pasar enteros.
    assert.equal(nombreParaCabecera('Аня Иванова'), 'Аня Иванова')
    assert.equal(nombreParaCabecera('田中 太郎'), '田中 太郎')
  })

  // ═══ LOS CINCO VECTORES QUE DERROTARON A LA PRIMERA VERSIÓN ═══
  //
  // La primera versión era una lista NEGRA de trece specials de RFC 5322. Una
  // revisión adversarial probó trece vectores y los trece pasaron enteros — y lo
  // que es peor, los trece pasaban también la prueba que decía cubrir esto, porque
  // aquella prueba iteraba sobre la MISMA constante que el código: no podía fallar
  // salvo que alguien editara la constante. Estos casos son el complemento.

  it('un encoded-word de RFC 2047 no puede reconstruir la dirección al mostrarse', () => {
    // El peor de los cinco: un cliente conforme DECODIFICA esto y pinta
    // «Ana <jefe@banco.com>» en la bandeja. Reintroduce en pantalla los mismos
    // caracteres que el saneado acababa de quitar.
    const r = nombreParaCabecera('=?utf-8?B?QW5hIDxqZWZlQGJhbmNvLmNvbT4=?=')
    assert.ok(!r.includes('=?'), r)
    assert.ok(!r.includes('?='), r)
  })

  it('los homoglifos fullwidth tampoco', () => {
    // U+FF1C U+FF20 U+FF0E U+FF1E no son «<@.>», así que una lista negra los deja
    // pasar, y en pantalla se leen igual.
    const r = nombreParaCabecera('Ana ＜jefe＠banco．com＞')
    for (const c of ['＜', '＠', '．', '＞']) assert.ok(!r.includes(c), `${c} en ${r}`)
    assert.equal(r, 'Ana jefe banco com')
  })

  it('un carácter de control no puede tumbar el envío', () => {
    // RFC 5322 prohíbe NUL en una cabecera: Resend responde 422 y el aviso NO
    // llega. Lo dispara quien rellena el formulario, o sea que cualquiera podría
    // silenciar el aviso de su propio mensaje.
    for (const c of ['\u0000', '\u0001', '\u0008', '\u001f', '\u007f']) {
      const r = nombreParaCabecera(`Ana${c}Garcia`)
      assert.ok(!r.includes(c), `sobrevivió U+${c.codePointAt(0)!.toString(16)}`)
    }
  })

  it('ni los bidi ni los de ancho cero, que mienten sobre lo que se lee', () => {
    // U+202E invierte el render del texto que le sigue.
    assert.ok(!nombreParaCabecera('Ana\u202EnedluaG').includes('\u202E'))
    assert.ok(!nombreParaCabecera('Ana\u200BGarcia').includes('\u200B'))
    assert.ok(!nombreParaCabecera('Ana\u180EGarcia').includes('\u180E'))
  })

  it('no deja aparentar OTRA dirección dentro del nombre', () => {
    const r = nombreParaCabecera('Ana <jefe@banco.com>')
    for (const c of ['<', '>', '@']) assert.ok(!r.includes(c), r)
  })

  it('acota por CODE POINT, sin partir un par sustituto', () => {
    // El vector TIENE que ser una letra astral. El primero que se eligió fue un
    // emoji, y un emoji es `\p{So}`: la lista blanca lo pasa a espacio y el `trim`
    // se lo lleva ANTES de llegar al recorte, así que la prueba pasaba igual con el
    // troceado por code point quitado. No ejercitaba nada.
    //
    // U+1D400 (A matemática) sí es `\p{L}`, sí sobrevive a la lista blanca, y sí
    // llega al slice: con `.slice()` a secas deja un sustituto huérfano al final.
    //
    // Y la 'a' de delante NO es adorno: con solo letras astrales, el corte en 60
    // unidades UTF-16 cae JUSTO entre dos pares y no parte ninguno, así que la
    // prueba pasaba igual con el troceado quitado. Con un carácter impar delante,
    // el corte cae DENTRO del par 30. Un vector que no ejercita el defecto es una
    // prueba que no puede ponerse roja.
    const r = nombreParaCabecera(`a${'\u{1D400}'.repeat(40)}`)
    const huerfano = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/
    assert.ok(!huerfano.test(r), `sustituto partido: ${JSON.stringify(r)}`)
    assert.ok([...r].length <= 60)
    assert.ok([...nombreParaCabecera('a'.repeat(500))].length <= 60)
    assert.equal([...nombreParaCabecera('ab'.repeat(500), 10)].length, 10)
  })

  it('una letra que NO SE VE no vale como nombre', () => {
    // Los rellenos Hangul son `\p{Lo}` —letras de pleno derecho— y se pintan en
    // blanco. La lista blanca los dejaba pasar, así que un nombre compuesto solo de
    // ellos no era cadena vacía: el respaldo «Formulario» no disparaba y el `From`
    // salía con el nombre visible EN BLANCO. Reabría el defecto entero.
    for (const c of ['\u3164', '\u115F', '\u1160', '\uFFA0', '\u17B4']) {
      assert.equal(
        nombreParaCabecera(c.repeat(5)),
        '',
        `sobrevivió U+${c.codePointAt(0)?.toString(16)}`,
      )
      assert.ok(!nombreParaCabecera(`Ana${c}Garcia`).includes(c))
    }
  })

  it('devuelve vacío cuando no queda nada, para que quien llame ponga respaldo', () => {
    // Importa de verdad: un nombre visible vacío en un `From` es un 422 de Resend.
    assert.equal(nombreParaCabecera('@@@'), '')
    assert.equal(nombreParaCabecera('=?=?=?'), '')
    assert.equal(nombreParaCabecera('   '), '')
    assert.equal(nombreParaCabecera(''), '')
    for (const v of [undefined, null, 42, {}, []]) {
      assert.equal(nombreParaCabecera(v), '')
    }
  })
})
