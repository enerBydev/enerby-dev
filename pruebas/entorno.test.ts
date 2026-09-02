/**
 * El centinela que impide que un preview escriba en la base de producción.
 *
 * Existe porque el arreglo por configuración NO se queda hecho: Pages deriva la
 * configuración del `wrangler.toml` de la rama que construye, así que empujar una
 * rama que no declare `[env.preview]` devuelve preview a la base real. Se midió:
 * duró dieciséis minutos.
 *
 * Lo que se prueba aquí es el REPARTO DE RIESGO, que es asimétrico a propósito y es
 * la parte fácil de romper sin darse cuenta al tocar esto.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { esHostDeProduccion, motivoParaNoEscribir } from '../server/utils/entorno.ts'

describe('esHostDeProduccion', () => {
  it('los tres hosts que sirven el build de producción', () => {
    assert.equal(esHostDeProduccion('enerby.dev'), true)
    assert.equal(esHostDeProduccion('www.enerby.dev'), true)
    // Pages sirve el despliegue de producción también aquí, sin subdominio.
    assert.equal(esHostDeProduccion('enerbydev.pages.dev'), true)
  })

  it('un preview NO es producción, aunque acabe en pages.dev', () => {
    assert.equal(esHostDeProduccion('6753161f.enerbydev.pages.dev'), false)
    assert.equal(esHostDeProduccion('menu-movil.enerbydev.pages.dev'), false)
  })

  it('ni el punto final, que es la forma absoluta del DNS', () => {
    // `enerby.dev.` la escribe algún cliente y producción la sirve con 200.
    // Rechazarla era rechazar tráfico legítimo del propio dominio — y las dos
    // funciones que comparan hosts discrepaban: una lo aceptaba y la otra no.
    assert.equal(esHostDeProduccion('enerby.dev.'), true)
    assert.equal(esHostDeProduccion('www.enerby.dev.:443'), true)
    assert.equal(esHostDeProduccion('otro.com.'), false)
  })

  it('el puerto no cuenta, y las mayúsculas tampoco', () => {
    // `getRequestHost` lo incluye, y en desarrollo siempre lo hay.
    assert.equal(esHostDeProduccion('enerby.dev:443'), true)
    assert.equal(esHostDeProduccion('ENERBY.DEV'), true)
    assert.equal(esHostDeProduccion('127.0.0.1:8788'), false)
  })

  it('sin host no se asume producción', () => {
    assert.equal(esHostDeProduccion(undefined), false)
    assert.equal(esHostDeProduccion(''), false)
  })
})

describe('motivoParaNoEscribir', () => {
  it('EL CASO QUE MOTIVA TODO: un preview contra la base real se bloquea', () => {
    const m = motivoParaNoEscribir(false, 'produccion')
    assert.notEqual(m, '')
    assert.match(m, /produccion/)
  })

  it('fuera de producción se falla CERRADO si la base no se declara', () => {
    // Es el caso real de una base recién creada y sin marcar. Dejar pasar aquí
    // sería exactamente el agujero que este archivo existe para tapar.
    assert.notEqual(motivoParaNoEscribir(false, null), '')
    assert.notEqual(motivoParaNoEscribir(false, 'otra-cosa'), '')
  })

  it('un preview contra su propia base escribe con normalidad', () => {
    assert.equal(motivoParaNoEscribir(false, 'preview'), '')
  })

  it('producción NO se cae por una tabla que falte', () => {
    // La asimetría es deliberada: tumbar el formulario real por un centinela
    // sería peor que el problema que evita.
    assert.equal(motivoParaNoEscribir(true, null), '')
    assert.equal(motivoParaNoEscribir(true, 'produccion'), '')
  })

  it('pero producción SÍ se planta si le han dado la base de preview', () => {
    // Ese caso es inequívoco, y significa mensajes de clientes cayendo en una
    // base de usar y tirar. Ahí callar es peor que fallar.
    assert.notEqual(motivoParaNoEscribir(true, 'preview'), '')
  })

  it('el motivo DICE cuál de los dos casos es', () => {
    // Un centinela que solo dice «no» obliga a adivinar, y esto acaba en un log.
    assert.notEqual(
      motivoParaNoEscribir(true, 'preview'),
      motivoParaNoEscribir(false, 'produccion'),
    )
  })
})
