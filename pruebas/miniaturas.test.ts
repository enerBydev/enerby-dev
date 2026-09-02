/**
 * Que el índice de miniaturas y los ficheros de disco digan lo mismo.
 *
 * ═══ POR QUÉ HACE FALTA MEDIRLO ═══
 *
 * Porque son DOS artefactos que tienen que ir de la mano y nada en el lenguaje los
 * ata. `content/miniaturas.json` es una lista de cadenas: TypeScript la compila
 * igual de contento nombre un fichero que exista o uno que se borró a mano. Y la
 * consecuencia de que se desincronicen no es un error, es una caja rota en el
 * portafolio — que se ve, pero solo si alguien mira esa tarjeta.
 *
 * Se miden las dos direcciones, y la segunda es la que menos se piensa:
 *
 *   índice → disco   el índice nombra algo que no está        → hueco en la web
 *   disco → índice   hay un .webp que el índice no nombra     → peso muerto en el
 *                                                               repositorio, y una
 *                                                               tarjeta que debería
 *                                                               tener foto y no la
 *                                                               tiene
 *
 * ═══ LO QUE ESTO NO MIDE, Y DÓNDE SE MIDE ═══
 *
 * Que la captura sea del sitio correcto, o que no sea una pantalla de carga. Eso no
 * lo puede saber un `readFileSync`: hace falta mirarla. El recorrido comprueba que
 * la imagen se sirve y tiene píxeles; que enseñe lo que debe se mira a ojo, una vez,
 * al capturarla — y por eso el generador registra qué URL usó para cada una.
 */
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { describe, it } from 'node:test'

const raiz = new URL('../', import.meta.url)
const CARPETA = new URL('public/miniaturas/', raiz)

/**
 * Los dos JSON se leen a mano, sin pasar por `app/data/`.
 *
 * No es una preferencia: `app/data/miniaturas.ts` y `app/data/proyectos.ts` hacen
 * `import … from '…json'`, que resuelve Vite. Node puro exige un
 * `with { type: 'json' }` que Vite no necesita, así que importar esos módulos aquí
 * revienta con ERR_IMPORT_ATTRIBUTE_MISSING antes de ejecutar una sola aserción.
 * Es la misma razón que ya está escrita en `panel-no-borra.test.ts`.
 *
 * El efecto secundario es bueno: esto mide el ARTEFACTO —lo que se versiona y se
 * despliega— y no lo que un módulo diga sobre él.
 */
const leerJson = (ruta: string): unknown => JSON.parse(readFileSync(new URL(ruta, raiz), 'utf8'))

const miniaturas = leerJson('content/miniaturas.json') as string[]
const proyectos = leerJson('content/proyectos.json') as { slug: string; demo?: string }[]

const enDisco = existsSync(CARPETA)
  ? readdirSync(CARPETA)
      .filter((f) => f.endsWith('.webp'))
      .map((f) => f.replace(/\.webp$/, ''))
      .sort()
  : []

describe('el índice de miniaturas', () => {
  it('nombra solo ficheros que existen y pesan', () => {
    for (const slug of miniaturas) {
      const f = new URL(`${slug}.webp`, CARPETA)
      assert.ok(
        existsSync(f),
        `el índice nombra ${slug} pero public/miniaturas/${slug}.webp no está`,
      )
      assert.ok(statSync(f).size > 0, `public/miniaturas/${slug}.webp está vacío`)
    }
  })

  it('nombra TODO .webp que hay en disco', () => {
    assert.deepEqual(
      [...miniaturas].sort(),
      enDisco,
      'el índice y public/miniaturas/ se desincronizaron: se regeneran juntos con «just miniaturas»',
    )
  })

  it('solo nombra proyectos que existen y tienen demo', () => {
    for (const slug of miniaturas) {
      const p = proyectos.find((x) => x.slug === slug)
      assert.ok(p, `el índice nombra ${slug}, que no es ningún proyecto de content/proyectos.json`)
      assert.ok(p.demo, `el índice nombra ${slug}, que no tiene demo: la captura sería de nada`)
    }
  })

  it('los ficheros son WebP de verdad, no un PNG con la extensión cambiada', () => {
    // Un `.webp` que en realidad es PNG se sirve igual y pesa tres veces más. El
    // navegador lo pinta —va por el sniffing, no por la extensión—, así que el
    // defecto es invisible salvo mirando los bytes. RIFF….WEBP es la firma.
    for (const slug of miniaturas) {
      const b = readFileSync(new URL(`${slug}.webp`, CARPETA))
      assert.equal(b.subarray(0, 4).toString('ascii'), 'RIFF', `${slug}.webp no empieza por RIFF`)
      assert.equal(b.subarray(8, 12).toString('ascii'), 'WEBP', `${slug}.webp no es WEBP`)
    }
  })
})

describe('el workflow que las regenera', () => {
  const flujo = readFileSync(new URL('.github/workflows/miniaturas.yml', raiz), 'utf8')

  it('se dispara con lo que cambia el resultado', () => {
    // Las dos entradas del generador. Un filtro incompleto NO da error: no
    // dispara, y las capturas se quedan viejas sin que nada lo diga — el mismo
    // defecto que el workflow del CV ya tuvo dos veces.
    for (const ruta of ['content/proyectos.json', 'verificacion/miniaturas.mjs']) {
      assert.ok(flujo.includes(ruta), `miniaturas.yml no se dispara con ${ruta}`)
    }
  })

  it('NO se dispara con lo que él mismo escribe', () => {
    // Un workflow que se activa con su propia escritura es un bucle infinito que
    // consume minutos hasta que alguien lo ve en la factura.
    for (const suyo of ['content/miniaturas.json', 'public/miniaturas']) {
      const enPaths = flujo.split('\n').some((l) => /^\s+- ".*/.test(l) && l.includes(suyo))
      assert.ok(!enPaths, `miniaturas.yml se dispara con ${suyo}, que es lo que él escribe: bucle`)
    }
  })

  it('instala un navegador antes de capturar', () => {
    // Sin esto el script sale con 1 en CI y en local funciona, que es la clase de
    // fallo que se descubre el día que hace falta.
    assert.match(flujo, /playwright install .*chromium/)
  })
})
