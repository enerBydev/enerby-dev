/**
 * El gate visual contra datos sintéticos: la geometría de una página.
 *
 * ═══ QUÉ SE PRUEBA ═══
 *
 * La medición pura (`paginasDeBbox` + `medirPagina`), no el render: que una
 * palabra fuera del papel o un margen mínimo se detecten, y que una página
 * sana no produzca problemas. El render PNG es el artefacto de revisión de
 * `just cv-visual`; aquí se fija lo que puede ponerse rojo.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { A4, MARGEN_MINIMO_MM, medirPagina, paginasDeBbox } from '../verificacion/cv-visual.mjs'

/** Una página A4 con las cajas dadas. */
const pagina = (palabras) => ({ ancho: A4.ancho, alto: A4.alto, palabras })

const caja = (xMin, yMin, xMax, yMax, texto = 'palabra') => ({ xMin, yMin, xMax, yMax, texto })

describe('paginasDeBbox', () => {
  it('separa las páginas y sus palabras', () => {
    const html = `<page width="595.28" height="841.89">
      <word xMin="39.7" yMin="35.3" xMax="80.0" yMax="47.0">Hola</word>
      <word xMin="90.0" yMin="35.3" xMax="120.0" yMax="47.0">mundo</word>
    </page>
    <page width="595.28" height="841.89">
      <word xMin="39.7" yMin="35.3" xMax="80.0" yMax="47.0">Dos</word>
    </page>`
    const paginas = paginasDeBbox(html)
    assert.equal(paginas.length, 2)
    assert.equal(paginas[0].palabras.length, 2)
    assert.equal(paginas[0].palabras[0].texto, 'Hola')
    assert.equal(paginas[1].palabras[0].texto, 'Dos')
  })
})

describe('medirPagina', () => {
  it('una página con márgenes sanos no produce problemas', () => {
    const m = medirPagina(pagina([caja(40, 40, 200, 60), caja(300, 700, 550, 720)]))
    assert.deepEqual(m.problemas, [])
    assert.equal(m.palabras, 2)
    assert.ok(m.margenes.izquierda > MARGEN_MINIMO_MM)
    assert.ok(m.margenes.inferior > MARGEN_MINIMO_MM)
  })

  it('una palabra fuera de la página es un problema', () => {
    const m = medirPagina(pagina([caja(40, 40, 200, 60), caja(-10, 100, 50, 120)]))
    assert.ok(m.problemas.some((p) => p.includes('fuera de la página')))
  })

  it('un margen menor al mínimo es un problema y lo dice con el lado', () => {
    const m = medirPagina(pagina([caja(A4.ancho - 5, 40, A4.ancho - 1, 60)]))
    assert.ok(m.problemas.some((p) => p.includes('margen derecha')))
  })

  it('una página sin texto es un problema, no un cero silencioso', () => {
    const m = medirPagina(pagina([]))
    assert.equal(m.palabras, 0)
    assert.deepEqual(m.problemas, ['página sin texto'])
  })
})
