/**
 * Que las dos mitades de la defensa del teléfono sigan enchufadas.
 *
 * ═══ QUÉ MIDE CADA COSA, Y POR QUÉ ESTO NO MIDE `dist/` ═══
 *
 * La defensa tiene dos mitades opuestas:
 *
 *   fuera del HTML indexable   `verificacion/telefono.mjs`, tras `build` en `just ci`
 *   DENTRO del PDF             `verificacion/cv.mjs`, en el DOM antes de imprimir
 *
 * Ninguna de las dos cabe aquí. La primera lee `dist/`, y `ci` ejecuta `probar`
 * ANTES de `build`: nació en este archivo, pasó en local porque había un `dist/` de
 * antes, y en CI dio «solo 0 páginas en dist/. ¿Falta construir?». La segunda no
 * puede ser un grep: el texto de un PDF va comprimido y con los glifos
 * subconjuntados, así que buscar el número en los bytes no lo encuentra —probado—.
 *
 * ═══ ENTONCES, ¿QUÉ SÍ ═══
 *
 * Que las dos EXISTAN Y ESTÉN CABLEADAS. Que no es poco: el defecto que este repo
 * documenta una y otra vez no es una comprobación que falle, es una que deja de
 * ejecutarse sin que nadie lo note. `just recorrido` estuvo fuera de todo workflow
 * mientras su cabecera afirmaba defender algo; el `cableado` tuvo el mismo agujero
 * antes. Una comprobación que nadie invoca es un comentario, no un gate.
 *
 * Y cuesta milisegundos, que es lo que tiene que costar un gate barato.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const raiz = new URL('../', import.meta.url)
const leer = (r: string) => readFileSync(new URL(r, raiz), 'utf8')

describe('la defensa del teléfono sigue enchufada', () => {
  it('el verificador del HTML corre en `just ci`, y después de build', () => {
    const receta = leer('justfile')
    const linea = receta.split('\n').find((l) => l.startsWith('ci:'))
    assert.ok(linea, 'no hay receta `ci:` en el justfile')

    const verbos = linea.replace(/^ci:/, '').trim().split(/\s+/)
    assert.ok(
      verbos.includes('telefono'),
      `«telefono» no está en el gate: ci = ${verbos.join(' ')}. Sin esto, el número ` +
        'puede volver al HTML indexable sin que nada falle.',
    )
    // El ORDEN importa tanto como la presencia: antes de `build` mediría un `dist/`
    // viejo, o ninguno. Eso es exactamente lo que ya pasó.
    assert.ok(
      verbos.indexOf('telefono') > verbos.indexOf('build'),
      `«telefono» corre antes que «build»: ci = ${verbos.join(' ')}`,
    )
  })

  it('y mira el fichero entero, no el texto pintado', () => {
    // El bypass medido: un JSON-LD `Person` con `telephone` deja el número en el
    // HTML servido y `document.body.innerText` no lo ve. Si este verificador
    // volviera a medir texto renderizado, el agujero se reabre.
    //
    // Se quitan los COMENTARIOS antes de mirar, y lo aprendí a la primera: la
    // cabecera de `telefono.mjs` explica el bypass y por tanto contiene la palabra
    // `innerText`, así que la aserción se puso roja acusando a la explicación de
    // ser el defecto. Un gate que no distingue el código de lo que se dice sobre
    // el código castiga documentar, que es justo al revés de lo que se quiere.
    const sinComentarios = leer('verificacion/telefono.mjs')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1')
    assert.match(sinComentarios, /readFileSync/, 'el verificador no lee los ficheros de dist/')
    assert.doesNotMatch(
      sinComentarios,
      /innerText/,
      'volvió a medir texto pintado: el JSON-LD lo rodea',
    )
  })

  it('el generador de PDF comprueba que el teléfono SÍ está', () => {
    // La otra mitad, y no es simetría de adorno: sin ella, borrar el teléfono del
    // todo pasaría verde y los PDF saldrían sin él. Un CV sin teléfono es un CV
    // peor, y el fallo llegaría a una candidatura sin que nadie lo viera.
    const generador = leer('verificacion/cv.mjs')
    assert.match(
      generador,
      /imprimir=1/,
      'el generador dejó de pedir la versión imprimible: los PDF saldrían sin teléfono',
    )
    assert.match(
      generador,
      /8017/,
      'el generador no comprueba que el teléfono esté en la página antes de imprimir',
    )
  })
})
