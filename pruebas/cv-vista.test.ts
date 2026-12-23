/**
 * La vista web del CV pinta el mismo sistema de diseño que el PDF.
 *
 * ═══ POR QUÉ ESTA PRUEBA EXISTE ═══
 *
 * El PDF se pasó a LaTeX en CV-17 y se rediseñó en CV-23, pero la página /cv/
 * se sigue pintando con HojaCV.vue, que tenía su propio CSS con el diseño
 * anterior: azul #0f7fb5, glifo SVG «[X]», viñetas de guion azul y filetes
 * azules. El contenido sí era el nuevo (las dos leen content/cv/*.json) y el
 * PDF descargado también, así que la web mostraba OTRO CV sin que ningún gate
 * se pusiera rojo: el verificador de paridad compara texto, no estilos.
 *
 * Esta prueba fija las dos mitades:
 *   1. que todos los valores salgan de app/cv/diseno.ts (una sola fuente de
 *      verdad para la vista web y para el PDF);
 *   2. que no vuelvan los colores/el glifo antiguos ni literales sueltos.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { DISENO } from '../app/cv/diseno.ts'

const hoja = readFileSync(new URL('../app/components/HojaCV.vue', import.meta.url), 'utf8')
const estilo = hoja.slice(hoja.indexOf('<style scoped>'))

const VARIABLES_COLOR = {
  acento: '--cv-acento',
  cuerpo: '--cv-cuerpo',
  secundario: '--cv-secundario',
  filete: '--cv-filete',
} as const

/** Luminancia relativa WCAG 2.x de un hex de 6 dígitos sin «#». */
function luminancia(hex: string): number {
  const canales = [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
  const lineal = canales.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * lineal[0] + 0.7152 * lineal[1] + 0.0722 * lineal[2]
}

function contraste(hex: string, fondo = 'FFFFFF'): number {
  const a = luminancia(hex)
  const b = luminancia(fondo)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

describe('el build no hereda salidas viejas', () => {
  it('el script build limpia .output y dist antes de nuxt build', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
    const build = String(pkg.scripts?.build)
    // El prerenderer de Nitro se crea con el preset `node` por defecto
    // (output .output) y solo después se le cambia `output.dir` a dist: si
    // existe un .output/public de un build local `NITRO_PRESET=node-server`,
    // sirve SU HTML viejo en vez de renderizar el nuevo. Medido: dist/cv/index.html
    // salió con hoja-glifo y #0f7fb5 mientras los assets eran nuevos.
    assert.match(build, /^rm -rf \.output dist && nuxt build/)
    assert.match(build, /rm -f dist\/nitro\.json && test ! -f dist\/nitro\.json/)
  })
})

describe('la vista web del CV usa el sistema de diseño del PDF', () => {
  it('importa los tokens de app/cv/diseno.ts', () => {
    assert.match(hoja, /import \{ DISENO \} from '~\/cv\/diseno'/)
  })

  it('enlaza las cuatro variables de color desde DISENO.color y las aplica a la hoja', () => {
    for (const [clave, variable] of Object.entries(VARIABLES_COLOR)) {
      const esperado = `'${variable}': \`#\${DISENO.color.${clave}}\``
      assert.ok(hoja.includes(esperado), `${variable} no se enlaza desde DISENO.color.${clave}`)
      assert.ok(estilo.includes(`var(${variable})`), `${variable} no se usa en el CSS`)
    }
    assert.match(hoja, /<article[^>]*id="hoja"[^>]*:style="variablesDiseno"/)
  })

  it('toda la escala tipográfica sale de DISENO.tipo', () => {
    for (const rol of [
      'nombre',
      'titular',
      'seccion',
      'categoria',
      'entrada',
      'sub',
      'meta',
      'cuerpo',
    ]) {
      assert.ok(hoja.includes(`DISENO.tipo.${rol}.tamano`), `falta DISENO.tipo.${rol}.tamano`)
    }
    assert.doesNotMatch(estilo, /font-size:\s*[\d.]+(?:pt|px|em|rem|%)/)
  })

  it('no quedan los colores del diseño anterior', () => {
    for (const viejo of ['#0f7fb5', '#2e7fb8', '46, 127, 184', '#5a686b', '#0b0e10']) {
      assert.ok(!hoja.toLowerCase().includes(viejo), `quedó el color antiguo ${viejo}`)
    }
  })

  it('no queda el glifo [X]', () => {
    assert.doesNotMatch(hoja, /hoja-glifo/)
    assert.doesNotMatch(hoja, /viewBox="0 0 132 132"/)
  })

  it('el CSS no repite hex literales: el único es el blanco del papel', () => {
    const hexes = [
      ...new Set((estilo.match(/#[0-9a-fA-F]{3,8}/g) ?? []).map((h) => h.toLowerCase())),
    ]
    assert.deepEqual(hexes, ['#ffffff'])
  })

  it('las viñetas son el punto del PDF y en color de acento', () => {
    assert.match(estilo, /content: '•'/)
    assert.match(estilo, /\.hoja ul li::before \{[^}]*color: var\(--cv-acento\)/)
    assert.ok(!/width: 2\.2mm/.test(estilo), 'quedó la viñeta de guion antigua')
  })

  it('los enlaces heredan el color del contexto (sin azul)', () => {
    assert.match(estilo, /\.hoja-contacto a \{[^}]*color: inherit/)
    assert.match(estilo, /\.hoja-enlace \{[^}]*color: inherit/)
  })

  it('conserva las columnas solo-pantalla y el teléfono solo con ?imprimir=1', () => {
    assert.match(estilo, /@media screen/)
    assert.match(estilo, /columns: 2/)
    assert.match(hoja, /paraImprimir/)
  })

  it('la paleta de DISENO es monocromática y cumple contraste AAA en el texto', () => {
    const valores = Object.values(DISENO.color).map((v) => v.toUpperCase())
    assert.ok(!valores.includes('0F7FB5') && !valores.includes('2E7FB8'), 'volvió el azul anterior')
    for (const valor of valores) {
      assert.match(valor, /^[0-9A-F]{6}$/)
      const canales = [0, 2, 4].map((i) => Number.parseInt(valor.slice(i, i + 2), 16))
      assert.ok(
        Math.max(...canales) - Math.min(...canales) <= 16,
        `${valor} no es un gris monocromático (canales ${canales.join(',')})`,
      )
    }
    for (const rol of ['acento', 'cuerpo', 'secundario'] as const) {
      assert.ok(
        contraste(DISENO.color[rol]) >= 7,
        `${rol} no llega a AAA: ${contraste(DISENO.color[rol]).toFixed(2)}:1`,
      )
    }
  })
})
