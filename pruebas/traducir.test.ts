/**
 * Las decisiones de la traducción de cortesía.
 *
 * ═══ QUÉ SE MIDE AQUÍ Y QUÉ NO ═══
 *
 * Aquí, lo que decide: a qué idioma se va, cuándo se navega en vez de traducir,
 * y qué trozos de texto merecen pasar por el traductor. Es lógica pura y se
 * ejecuta en milisegundos.
 *
 * La manipulación del DOM necesita un DOM, y montar uno de mentira sería probar
 * el simulacro — la doctrina que ya está escrita en el `justfile`. Eso lo mide el
 * recorrido, en dos motores reales.
 *
 * ═══ LA AFIRMACIÓN QUE MÁS IMPORTA ═══
 *
 * Que pedir inglés en `/cv/` NO traduzca a máquina. El CV inglés existe y está
 * revisado (base escrita a mano + borradores de máquina aprobados); sustituirlo
 * por una traducción automática sin revisar teniendo el bueno a un enlace sería
 * empeorar el producto por consistencia mal entendida, y es exactamente el error
 * que comete cualquier widget de traducción genérico.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  IDIOMA_BASE,
  IDIOMAS,
  queOfrecer,
  rutaBase,
  vaTraducido,
  versionEscrita,
} from '../app/utils/traducir.ts'

describe('a dónde lleva pedir un idioma', () => {
  it('en /cv, inglés va al documento ESCRITO, no al traductor', () => {
    assert.deepEqual(queOfrecer('/cv', 'es', 'en'), { modo: 'ir', a: '/cv/en' })
    // Con barra final y con region: la misma decisión. Un `/cv/` que traduzca a
    // máquina y un `/cv` que navegue sería la peor clase de inconsistencia,
    // porque depende de cómo se tecleó la URL.
    assert.deepEqual(queOfrecer('/cv/', 'es', 'en-US'), { modo: 'ir', a: '/cv/en' })
  })

  it('y desde /cv/en, español vuelve al original escrito', () => {
    assert.deepEqual(queOfrecer('/cv/en', 'en', 'es'), { modo: 'ir', a: '/cv' })
  })

  it('en el resto del sitio, inglés SÍ traduce', () => {
    // No hay `/portafolio/en`: aquí la traducción automática es la única opción, y
    // es justo el caso que este trabajo existe para cubrir sin reescribir nada.
    assert.deepEqual(queOfrecer('/portafolio', 'es', 'en'), { modo: 'traducir', idioma: 'en' })
    assert.deepEqual(queOfrecer('/', 'es', 'ja'), { modo: 'traducir', idioma: 'ja' })
  })

  it('pedir el idioma en el que ya estás no hace nada', () => {
    assert.deepEqual(queOfrecer('/portafolio', 'es', 'es'), { modo: 'ya-esta' })
    assert.deepEqual(queOfrecer('/portafolio', 'ja', 'ja-JP'), { modo: 'ya-esta' })
  })

  it('la tabla de versiones existentes solo conoce lo que existe de verdad', () => {
    // Si esta tabla nombrara una página inexistente, el control llevaría a un 404.
    assert.equal(versionEscrita('/cv', 'en'), '/cv/en')
    assert.equal(versionEscrita('/portafolio', 'en'), undefined)
    assert.equal(versionEscrita('/cv', 'ja'), undefined)
  })

  it('rutaBase normaliza barra, query y ancla', () => {
    assert.equal(rutaBase('/cv/'), '/cv')
    assert.equal(rutaBase('/cv?imprimir=1'), '/cv')
    assert.equal(rutaBase('/cv#datos'), '/cv')
    assert.equal(rutaBase('/'), '/')
  })
})

describe('qué texto se manda al traductor', () => {
  it('sí: cualquier cosa con letras, en cualquier alfabeto', () => {
    assert.ok(vaTraducido('Desarrollador de Software'))
    assert.ok(vaTraducido('日本語'))
    assert.ok(vaTraducido('  Rust  '))
  })

  it('no: separadores, cifras y espacios', () => {
    // Cada llamada al traductor local cuesta latencia. Mandarle «·» o «2026» gasta
    // el presupuesto en devolver lo mismo que se envió.
    for (const t of ['·', ' ', '\n  ', '—', '/', '2026', '·  ·', 'x']) {
      assert.ok(!vaTraducido(t), `«${t}» no debería mandarse al traductor`)
    }
  })
})

describe('la lista de idiomas', () => {
  it('no ofrece el idioma en el que ya está escrito', () => {
    assert.ok(
      !IDIOMAS.some((i) => i.codigo === IDIOMA_BASE),
      'el español está en la lista de destinos: sería una opción que no hace nada',
    )
  })

  it('el inglés va primero, y por una razón', () => {
    // Decisión de Rene: es el idioma profesional de facto y el que probablemente
    // hable quien evalúa el CV. Si algún día deja de ir primero, que sea porque
    // alguien lo decidió, no porque se reordenó la lista sin darse cuenta.
    assert.equal(IDIOMAS[0]?.codigo, 'en')
  })

  it('cada idioma se nombra en su propio idioma', () => {
    // El menú lo lee alguien que precisamente NO entiende la página. «日本語», no
    // «japonés». La comprobación es indirecta pero honesta: ninguno de los nombres
    // puede ser el nombre español del idioma.
    const enEspanol = ['inglés', 'portugués', 'francés', 'alemán', 'japonés', 'chino', 'ruso']
    for (const i of IDIOMAS) {
      assert.ok(
        !enEspanol.includes(i.nombre.toLowerCase()),
        `«${i.nombre}» está nombrado en español: quien lo busca no lee español`,
      )
    }
  })

  it('sin códigos repetidos', () => {
    const codigos = IDIOMAS.map((i) => i.codigo)
    assert.equal(new Set(codigos).size, codigos.length)
  })
})

describe('lo que el traductor no debe tocar', () => {
  const raiz = new URL('../', import.meta.url)

  /**
   * Toda clave de marca lleva `translate="no"`.
   *
   * ═══ POR QUÉ ES UN GATE Y NO UNA LISTA REVISADA A MANO ═══
   *
   * Las claves (`identity://enerby`, `proxy/llm`, `edge/telemetria`) son
   * identificadores, no prosa. Traducidas salen «identidad://enerby» y la
   * traducción entera pierde credibilidad por un detalle de tres palabras.
   *
   * Marcarlas una por una funciona hasta que alguien añade un componente nuevo
   * con una clave y no se acuerda — y no hay nada que se lo recuerde, porque la
   * página sigue viéndose perfecta en español. Ya faltó una la primera vez que se
   * hizo esto: `TarjetaProyecto.vue` vivía en otra rama y se quedó fuera.
   *
   * Esto busca CUALQUIER interpolación de `clave` en cualquier plantilla y exige
   * que su elemento lleve la marca. El atributo es el estándar: lo respetan
   * también Google Translate y el traductor de Firefox, así que una sola marca
   * sirve para los tres.
   */
  const plantillas = [
    ...readdirSync(new URL('app/components/', raiz))
      .filter((f) => f.endsWith('.vue'))
      .map((f) => `app/components/${f}`),
    'app/pages/proyectos/[slug].vue',
  ]

  it('las claves de marca no se traducen', () => {
    const sinMarcar: string[] = []
    for (const rel of plantillas) {
      const texto = readFileSync(new URL(rel, raiz), 'utf8')
      for (const linea of texto.split('\n')) {
        // Una interpolación cuyo contenido termine en `clave` (`clave`,
        // `p.clave`, `servicio.clave`, `proyecto.clave`).
        if (!/\{\{\s*[\w.]*\bclave\s*\}\}/.test(linea)) continue
        // El `defineProps` y las definiciones de tipo no son plantilla.
        if (linea.includes('defineProps') || linea.trim().startsWith('*')) continue
        if (!linea.includes('translate="no"')) sinMarcar.push(`${rel}: ${linea.trim()}`)
      }
    }
    assert.deepEqual(
      sinMarcar,
      [],
      `estas claves se traducirían y saldría «identidad://enerby»:\n${sinMarcar.join('\n')}`,
    )
  })

  it('el propio control de idioma queda fuera de la traducción', () => {
    const c = readFileSync(new URL('app/components/Cortesia.vue', raiz), 'utf8')
    assert.match(c, /data-cortesia/, 'sin la marca, el menú se traduce a sí mismo mientras se usa')
    assert.match(c, /translate="no"/)
  })
})

describe('el CV declara a quién servir cuando no se sabe el idioma', () => {
  const raiz = new URL('../', import.meta.url)
  it('las dos páginas llevan x-default, y apunta al original', () => {
    // Sin `x-default`, Google elige por su cuenta cuál de las dos servir a quien
    // no habla ni español ni inglés. Apunta al español porque es el original.
    for (const p of ['app/pages/cv/index.vue', 'app/pages/cv/en.vue']) {
      const s = readFileSync(new URL(p, raiz), 'utf8')
      assert.match(s, /hreflang: 'x-default', href: urlCanonica\('\/cv'\)/, `${p} sin x-default`)
    }
  })
})
