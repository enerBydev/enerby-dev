/**
 * El teléfono: DENTRO del PDF y FUERA del HTML indexable.
 *
 * ═══ DÓNDE VIVE CADA MITAD AHORA ═══
 *
 * El PDF ya no lo imprime un navegador desde /cv: lo compila Tectonic desde
 * content/cv/{es,en}.json (verificacion/cv-pdf.mjs, promovido por `just cv`). El
 * teléfono ya no se comprueba en un guion de Playwright que no existe: se
 * comprueba donde vive de verdad.
 *
 *   DENTRO del PDF   el .tex generado lo lleva, y el PDF versionado lo lleva al
 *                    extraerlo con pdftotext. Extraer, no buscar en los bytes:
 *                    el texto de un PDF va comprimido y con los glifos
 *                    subconjuntados, así que un grep del número no lo encuentra
 *                    —probado, y es por lo que la prueba vieja solo podía mirar
 *                    el DOM antes de imprimir—.
 *   FUERA del HTML   verificacion/telefono.mjs, tras `build` en `just ci`, lee
 *                    los ficheros de dist/ ENTEROS; y la hoja solo pinta el
 *                    teléfono con ?imprimir=1 (impresión web), nunca en el HTML
 *                    prerrenderizado.
 *
 * ═══ POR QUÉ ESTA PRUEBA NO MIDE dist/ ═══
 *
 * `just ci` ejecuta `probar` ANTES de `build`. Una prueba que lea dist/ nació
 * aquí, pasó en local porque había un dist/ de antes, y en CI dio «solo 0
 * páginas en dist/. ¿Falta construir?». Por eso la ausencia en el HTML servido
 * la mide `telefono` después del build, y aquí se mide la PUERTA del fuente: si
 * alguien quita el `v-if`, esta prueba se pone roja sin necesitar un navegador.
 *
 * ═══ Y EL PIPELINE ANTERIOR NO VUELVE ═══
 *
 * Un generador de PDF sustituido puede reaparecer por inercia (una receta, un
 * import). Estas pruebas atan el justfile al flujo LaTeX y la ausencia del
 * guion viejo, para que reintroducirlo sea un rojo y no una decisión silenciosa.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { construirModelo } from '../app/cv/modelo.ts'
import { generarTeX } from '../app/cv/tex.ts'
import type { CV } from '../app/data/cv-esquema.ts'
import type { Proyecto } from '../app/data/proyectos.ts'

const raiz = new URL('../', import.meta.url)
const ruta = (r: string) => fileURLToPath(new URL(r, raiz))
const leer = (r: string) => readFileSync(new URL(r, raiz), 'utf8')
const leerJson = (r: string): unknown => JSON.parse(leer(r))

/** Las formas en que el número puede aparecer escrito. */
const TELEFONO = /\+?52[\s.\-‑–—]*867[\s.\-‑–—]*272[\s.\-‑–—]*8017|8672728017/

const IDIOMAS = ['es', 'en'] as const
const proyectos = leerJson('content/proyectos.json') as Proyecto[]
const texDe = (idioma: (typeof IDIOMAS)[number]): string =>
  generarTeX(construirModelo(leerJson(`content/cv/${idioma}.json`) as CV, proyectos))

describe('el teléfono está en el PDF', () => {
  for (const idioma of IDIOMAS) {
    it(`${idioma}: el .tex generado lo lleva`, () => {
      assert.match(texDe(idioma), TELEFONO, 'el documento LaTeX salió sin teléfono')
    })

    it(`${idioma}: el PDF versionado lo lleva al extraerlo`, () => {
      const pdf = `public/cv/enerby-cv-${idioma}.pdf`
      assert.ok(existsSync(ruta(pdf)), `falta ${pdf}: ejecuta «just cv»`)
      // pdftotext viene del devShell (poppler): el toolchain lo pone el flake.
      const texto = execFileSync('pdftotext', [ruta(pdf), '-'], { encoding: 'utf8' })
      assert.match(
        texto,
        TELEFONO,
        `el ${idioma} servido en public/ no lleva el teléfono: un CV sin teléfono es un CV peor`,
      )
    })
  }
})

describe('y no está en el HTML indexable', () => {
  it('la hoja solo lo pinta con ?imprimir=1, nunca en el HTML prerrenderizado', () => {
    const lineas = leer('app/components/HojaCV.vue').split('\n')
    // La puerta: la query, y solo la query.
    assert.ok(
      lineas.some((l) => /query\.imprimir === '1'/.test(l)),
      'la hoja dejó de decidir la impresión por la query',
    )
    // Y el número, DENTRO de la puerta.
    const apertura = lineas.findIndex((l) => l.includes('<template v-if="paraImprimir">'))
    const numero = lineas.findIndex((l) => l.includes('contactoCV.telefono'))
    assert.ok(apertura >= 0, 'no está el bloque <template v-if="paraImprimir">')
    assert.ok(numero > apertura, 'el teléfono se pinta fuera del bloque de impresión')
    const cierre = lineas.findIndex((l, i) => i > numero && l.includes('</template>'))
    assert.ok(cierre > numero, 'el bloque de impresión no cierra después del teléfono')
    // Una sola aparición: otra fuera del bloque sería otro camino al HTML.
    assert.equal(
      lineas.filter((l) => l.includes('contactoCV.telefono')).length,
      1,
      'el teléfono se pinta en más de un sitio de la hoja',
    )
  })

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
    // Se quitan los COMENTARIOS antes de mirar: la cabecera de `telefono.mjs`
    // explica el bypass y por tanto contiene la palabra `innerText`, así que la
    // aserción se puso roja acusando a la explicación de ser el defecto. Un gate
    // que no distingue el código de lo que se dice sobre el código castiga
    // documentar, que es justo al revés de lo que se quiere.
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
})

describe('el pipeline anterior no vuelve', () => {
  it('verificacion/cv.mjs no existe', () => {
    assert.ok(
      !existsSync(ruta('verificacion/cv.mjs')),
      'reapareció el generador de PDF por navegador; el PDF es LaTeX (just cv)',
    )
  })

  it('el justfile no lo referencia: `just cv` compone las recetas LaTeX', () => {
    const lineas = leer('justfile').split('\n')
    const receta = lineas.join('\n')
    assert.doesNotMatch(receta, /cv\.mjs/, 'el justfile vuelve a llamar al generador de Playwright')

    const inicio = lineas.findIndex((l) => /^cv:/.test(l))
    assert.ok(inicio >= 0, 'no hay receta `cv:`')
    const bloque: string[] = []
    for (const linea of lineas.slice(inicio + 1)) {
      if (linea.trim() && !/^\s/.test(linea)) break
      bloque.push(linea)
    }
    const cuerpo = bloque.join('\n')
    for (const verbo of ['cv-tex', 'cv-tex-en', 'cv-pdf', 'cv-lock-verificar']) {
      assert.ok(
        cuerpo.includes(`just ${verbo}`),
        `la receta cv no compone «just ${verbo}»:\n${cuerpo}`,
      )
    }
    for (const viejo of ['PLAYWRIGHT_BROWSERS_PATH', 'http.server', 'cv.mjs']) {
      assert.ok(!cuerpo.includes(viejo), `la receta cv conserva el pipeline viejo: ${viejo}`)
    }
  })
})
