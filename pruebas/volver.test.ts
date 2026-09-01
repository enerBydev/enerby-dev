/**
 * Las decisiones del botón «volver».
 *
 * ═══ POR QUÉ ESTAS PRUEBAS Y NO EL RECORRIDO ═══
 *
 * Porque el gate del navegador **no puede distinguir** si `esLaMisma` está o no.
 * Con el `replace` del conmutador de idioma puesto, el historial ya no guarda la
 * ruta hermana, así que quitar `esLaMisma` deja el recorrido en verde — medido.
 *
 * Eso no significa que `esLaMisma` sobre: significa que su gate no puede ser el
 * navegador, porque el único camino que la necesita es el que `replace` ya cierra.
 * Es defensa en profundidad, y la defensa en profundidad se prueba aquí o no se
 * prueba en ninguna parte.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { nombreDeRuta, normalizar, rutaDeVuelta } from '../app/utils/volver.ts'

const enMenu = (r: string) =>
  ({ '/': 'Inicio', '/portafolio': 'Portafolio', '/servicios': 'Servicios' })[r]

describe('normalizar', () => {
  it('quita query, fragmento y barras', () => {
    // La barra final NO es cosmética: el `back` real es '/cv/', porque Cloudflare
    // Pages responde 308 a '/cv'. Comparar contra '/cv' a secas no cazaba nada.
    assert.equal(normalizar('/cv/'), '/cv')
    assert.equal(normalizar('/cv?x=1'), '/cv')
    assert.equal(normalizar('/cv#seccion'), '/cv')
    assert.equal(normalizar('//cv//'), '/cv')
    assert.equal(normalizar('/'), '/')
  })
})

describe('rutaDeVuelta', () => {
  const esElCV = (r: string) => r === '/cv' || r.startsWith('/cv/')

  it('EL CASO QUE MOTIVA TODO: no se vuelve a otra cara del mismo documento', () => {
    // Sin esto: /cv → English → Volver aterriza en /cv, y desde ahí Volver apunta
    // a /cv/en. Ping-pong, y el visitante atrapado.
    assert.equal(rutaDeVuelta('/cv/', esElCV), null)
    assert.equal(rutaDeVuelta('/cv/en/', esElCV), null)
    assert.equal(rutaDeVuelta('/cv?x=1', esElCV), null)
  })

  it('pero sí a donde se estaba de verdad', () => {
    assert.equal(rutaDeVuelta('/portafolio/', esElCV), '/portafolio/')
    assert.equal(rutaDeVuelta('/', esElCV), '/')
  })

  it('y no confunde una ruta que EMPIEZA por cv con el CV', () => {
    // `/cvitae` no es el CV. Un `startsWith('/cv')` a secas lo excluiría.
    assert.equal(rutaDeVuelta('/cvitae', esElCV), '/cvitae')
  })

  it('sin historial devuelve null, para que se use la reserva', () => {
    for (const v of [undefined, null, '', 42, {}, 'https://otro.com/', 'sin-barra']) {
      assert.equal(rutaDeVuelta(v, esElCV), null)
    }
  })
})

describe('nombreDeRuta', () => {
  const es = { proyecto: 'al proyecto', cv: 'al CV', '/portafolio': 'al portafolio' }
  const en = { proyecto: 'to the project', cv: 'to the CV', '/portafolio': 'to the portfolio' }

  it('la ruta literal GANA sobre el texto del menú', () => {
    // Es lo único que permite traducir el destino: el menú está en un solo idioma.
    // Sin esta precedencia, el CV en inglés decía «back a Portafolio».
    assert.equal(nombreDeRuta('/portafolio/', en, enMenu), 'to the portfolio')
    assert.equal(nombreDeRuta('/portafolio/', es, enMenu), 'al portafolio')
  })

  it('sin ruta literal cae al menú, con la preposición suelta', () => {
    assert.equal(nombreDeRuta('/servicios', es, enMenu), 'a Servicios')
  })

  it('las rutas dinámicas van por su clave', () => {
    assert.equal(nombreDeRuta('/proyectos/algo', en, enMenu), 'to the project')
    assert.equal(nombreDeRuta('/cv/en/', en, enMenu), 'to the CV')
  })

  it('la preposición viene YA contraída, no compuesta', () => {
    // Componer `volver a ${n}` producía «volver a el CV»: mal escrito, y absurdo
    // estando en el CV.
    for (const n of Object.values(es)) {
      assert.ok(!/^el\b|^la\b/.test(n), `«${n}» obligaría a componer «a ${n}»`)
    }
  })

  it('lo que no se reconoce no se inventa', () => {
    assert.equal(nombreDeRuta('/algo-raro', es, enMenu), null)
  })
})
