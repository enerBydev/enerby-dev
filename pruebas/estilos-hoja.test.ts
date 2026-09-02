/**
 * Que `.cristal` no recupere el `backdrop-filter`.
 *
 * ═══ POR QUÉ ESTO ES UNA PRUEBA Y NO UN COMENTARIO ═══
 *
 * Porque el comentario ya estaba, y el defecto vivió meses igual. La declaración
 * estuvo ahí sin hacer nada: el build publicaba **solo** la variante `-webkit-`, y
 * los dos motores del recorrido soportan exactamente la contraria — medido:
 *
 *   chromium  { sinPrefijo: true, conWebkit: false }
 *   firefox   { sinPrefijo: true, conWebkit: false }
 *
 * Y el arreglo que cualquiera intentaría —publicar la declaración sin prefijo— es
 * PEOR que el defecto: `backdrop-filter` convierte al elemento en containing block
 * de sus descendientes `position: fixed`, y el header es antecesor del panel del
 * menú móvil. Medido en los dos motores: el panel colapsa de 844 px a 136 y los
 * enlaces se dibujan fuera de su propio fondo, encima del contenido de la página.
 *
 * O sea que la próxima persona que vea la `-webkit-` huérfana y «arregle el
 * prefijo» rompe la navegación móvil. Un comentario no lo impide; esto sí.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const css = readFileSync(new URL('../app/assets/css/main.css', import.meta.url), 'utf8')

/** El cuerpo de la regla `.cristal`, sea cual sea su indentación. */
function reglaCristal(fuente: string): string {
  const i = fuente.indexOf('.cristal {')
  if (i === -1) return ''
  return fuente.slice(i, fuente.indexOf('}', i))
}

describe('.cristal', () => {
  it('existe y pinta un fondo casi opaco', () => {
    const regla = reglaCristal(css)
    assert.ok(regla, 'no se encontró la regla .cristal')
    assert.match(regla, /background:/, '.cristal dejó de pintar fondo')
  })

  it('NO hay backdrop-filter en NINGÚN sitio de la hoja de estilos', () => {
    // Los dos casos rompen algo distinto: sin prefijo hunde el menú móvil, y con
    // prefijo no hace nada en chromium ni firefox mientras lo hunde en Safari.
    //
    // Se busca en TODO el archivo, no dentro de `.cristal`. Mirar solo esa regla se
    // rodeaba de tres maneras, las tres medidas y las tres realistas: una segunda
    // regla `.cristal` más abajo, la propiedad en `header { … }`, y un comentario
    // con una llave dentro que cortaba el trozo analizado antes de tiempo.
    //
    // Y esta prueba pesa más de lo que parece: el recorrido —que sí cazaría el
    // colapso midiendo la caja— NO corre en el CI. Es la única defensa automática.
    const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '')
    assert.doesNotMatch(
      sinComentarios,
      /backdrop-filter\s*:/,
      'volvió el backdrop-filter: hunde el panel del menú móvil de 844px a 136px',
    )
  })

  it('y la legibilidad no depende de él', () => {
    // El fondo tiene que ser casi opaco por sí solo. Si alguien lo baja «porque
    // ahora hay desenfoque», el titular de la portada se lee a través de la barra.
    const regla = reglaCristal(css)
    const mezcla = regla.match(/(\d+)\s*%,\s*transparent/)
    assert.ok(mezcla, 'el fondo de .cristal dejó de ser una mezcla con porcentaje')
    assert.ok(Number(mezcla[1]) >= 95, `el fondo bajó a ${mezcla[1]}%: se lee a través`)
  })
})
