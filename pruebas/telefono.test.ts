/**
 * Que el teléfono no vuelva al HTML indexable.
 *
 * ═══ POR QUÉ ESTA PRUEBA Y NO SOLO EL RECORRIDO ═══
 *
 * Porque `just recorrido` **no lo ejecuta ninguna automatización**. Los workflows
 * corren `just ci` y `just cableado`, y el recorrido solo se lanza a mano desde
 * `just antes-de-subir`. Es literalmente el defecto que `.github/workflows/ci.yml`
 * documenta haber cerrado para el cableado, y dejar la única defensa de una
 * propiedad de seguridad ahí es dejarla en que alguien se acuerde de teclearla.
 *
 * Esta corre en el gate barato, tras `build`, sin navegador y en milisegundos.
 *
 * ═══ Y POR QUÉ SOBRE EL FUENTE Y NO SOBRE EL TEXTO PINTADO ═══
 *
 * El gate del recorrido medía `document.body.innerText`, que no ve `<script>`, ni
 * atributos, ni `<meta>`. Una revisión lo rodeó con lo más natural del mundo: un
 * JSON-LD `Person` con `telephone` —el siguiente paso recomendado para una página de
 * CV que quiere ser indexada—. El número quedaba en el HTML servido, en texto plano,
 * legible por cualquier rastreador que solo lea HTML, y el gate en verde.
 *
 * Aquí se mira el fichero entero, que es lo que un rastreador descarga.
 *
 * ═══ LO QUE ESTO NO PROMETE ═══
 *
 * El número sigue en el bundle de JavaScript, y ese chunk se declara con
 * `modulepreload` desde las doce páginas — o sea que está a UN GET de distancia de
 * `/cv/`, sin ejecutar una línea de código. Lo mismo el PDF, enlazado con un `<a>`
 * normal y sin `Disallow` en robots.txt.
 *
 * Lo que se gana es real pero acotado: pasa de «el número en el cuerpo de una página
 * indexada» a «el número a un salto de esa página». Los bots que arman listas raspan
 * texto de HTML; un `wget -r` lo encontraría igual.
 */
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const raiz = new URL('../', import.meta.url).pathname

/** Las formas en que el número puede aparecer escrito. */
const TELEFONO = /\+?52[\s.\-‑–—]*867[\s.\-‑–—]*272[\s.\-‑–—]*8017|8672728017/

const paginas = globSync(`${raiz}dist/**/*.html`)
const otros = [`${raiz}dist/sitemap.xml`, `${raiz}dist/_headers`].filter((f) => {
  try {
    readFileSync(f)
    return true
  } catch {
    return false
  }
})

describe('el teléfono no está en lo que se indexa', () => {
  it('hay páginas construidas que mirar', () => {
    // Sin esto, un `dist/` vacío haría pasar la prueba sin comprobar nada — el
    // falso verde más fácil de conseguir.
    assert.ok(paginas.length >= 8, `solo ${paginas.length} páginas en dist/. ¿Falta construir?`)
  })

  it('en ninguna página HTML, ni siquiera dentro de un <script>', () => {
    const conTelefono = paginas.filter((f) => TELEFONO.test(readFileSync(f, 'utf8')))
    assert.deepEqual(
      conTelefono.map((f) => f.replace(raiz, '')),
      [],
      'el teléfono volvió al HTML que se indexa',
    )
  })

  it('ni en el sitemap ni en las cabeceras', () => {
    const conTelefono = otros.filter((f) => TELEFONO.test(readFileSync(f, 'utf8')))
    assert.deepEqual(
      conTelefono.map((f) => f.replace(raiz, '')),
      [],
    )
  })

  it('y el generador comprueba que SÍ está en el PDF', () => {
    // La otra mitad, y no es simetría de adorno: sin ella, borrar el teléfono del
    // todo pasaría verde y los PDF saldrían sin él. Un CV sin teléfono es un CV
    // peor, y el fallo llegaría a una candidatura sin que nadie lo viera.
    //
    // La comprobación no puede vivir aquí: el texto de un PDF va comprimido y con
    // los glifos subconjuntados, así que un grep sobre los bytes no lo encuentra
    // —lo probé—. Vive en `verificacion/cv.mjs`, en el DOM y justo antes de
    // imprimir, que es donde el generador ya está y donde el fallo es inequívoco.
    // Lo que se afirma aquí es que esa comprobación EXISTE.
    const generador = readFileSync(`${raiz}verificacion/cv.mjs`, 'utf8')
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
