/**
 * Que el teléfono no vuelva al HTML indexable.
 *
 * ═══ POR QUÉ AQUÍ Y NO EN `pruebas/` ═══
 *
 * Porque esto mide `dist/`, y `just ci` ejecuta `probar` ANTES de `build`. Nació
 * como `pruebas/telefono.test.ts` y en local salía verde — porque yo ya tenía un
 * `dist/` de antes. En CI, con el árbol limpio, la carpeta no existía todavía:
 *
 *   not ok 1 - hay páginas construidas que mirar
 *   error: 'solo 0 páginas en dist/. ¿Falta construir?'
 *
 * O sea que la afirmación que salvó el gate fue precisamente la de «no puedo estar
 * verde por vacío». Sin ella, la prueba habría pasado en CI sin mirar un solo
 * fichero y el teléfono podría haber vuelto al HTML sin que nada chistara. El
 * defecto era real; lo que falló fue el sitio donde estaba, no la afirmación.
 *
 * Un verificador post-build no tiene ese problema: corre después de `build`, en el
 * mismo `just ci`, sin navegador y en milisegundos.
 *
 * ═══ POR QUÉ SOBRE EL FICHERO Y NO SOBRE EL TEXTO PINTADO ═══
 *
 * El gate del recorrido medía `document.body.innerText`, que no ve `<script>`, ni
 * atributos, ni `<meta>`. Una revisión lo rodeó con lo más natural del mundo: un
 * JSON-LD `Person` con `telephone` —el siguiente paso recomendado para una página
 * de CV que quiere ser indexada—. El número quedaba en el HTML servido, en texto
 * plano, legible por cualquier rastreador que solo lea HTML, y el gate en verde.
 *
 * Aquí se lee el fichero entero, que es lo que un rastreador descarga.
 *
 * ═══ LO QUE ESTO NO PROMETE ═══
 *
 * El número sigue en el bundle de JavaScript, y ese chunk se declara con
 * `modulepreload` desde las doce páginas — o sea que está a UN GET de distancia de
 * `/cv/`, sin ejecutar una línea de código. Lo mismo el PDF, enlazado con un `<a>`
 * normal y sin `Disallow` en robots.txt.
 *
 * Lo que se gana es real pero acotado: pasa de «el número en el cuerpo de una
 * página indexada» a «el número a un salto de esa página». Los bots que arman
 * listas raspan texto de HTML; un `wget -r` lo encontraría igual.
 */
import { globSync, readFileSync } from 'node:fs'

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

let fallos = 0
const decir = (ok, etiqueta, detalle) => {
  if (!ok) fallos++
  console.log(`  ${etiqueta.padEnd(34)} ${ok ? 'OK ' : 'MAL'} ${detalle}`)
}

// Sin esto, un `dist/` vacío pasaría sin comprobar nada — el falso verde más fácil
// de conseguir, y el que de hecho destapó que esto vivía en el sitio equivocado.
decir(paginas.length >= 8, 'hay páginas que mirar', `${paginas.length} en dist/`)

const enHtml = paginas.filter((f) => TELEFONO.test(readFileSync(f, 'utf8')))
decir(
  enHtml.length === 0,
  'ni en el HTML, ni en un <script>',
  enHtml.length ? `VOLVIÓ EN ${enHtml.map((f) => f.replace(raiz, '')).join(', ')}` : 'limpio',
)

const enOtros = otros.filter((f) => TELEFONO.test(readFileSync(f, 'utf8')))
decir(
  enOtros.length === 0,
  'ni en el sitemap ni en _headers',
  enOtros.length ? `VOLVIÓ EN ${enOtros.map((f) => f.replace(raiz, '')).join(', ')}` : 'limpio',
)

console.log(fallos ? `\nTELÉFONO: ${fallos} PROBLEMAS` : '\nTELÉFONO: fuera de lo indexable')
process.exit(fallos ? 1 : 0)
