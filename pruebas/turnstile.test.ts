/**
 * El reparto de fallos de Turnstile, por tabla.
 *
 * Existe porque esta lógica NO se puede ejercitar desde fuera: Turnstile rechaza
 * navegadores automatizados a propósito, así que no hay forma de provocar un
 * `invalid-input-secret` real sin romper producción. Sin estas pruebas, el mapeo se
 * integraba sin que nadie lo hubiera visto funcionar nunca — y la primera versión
 * colgaba el mensaje de «caducó» del código equivocado sin que nada lo delatara.
 *
 * Sin dependencias nuevas: el runner es el de Node 22.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { clasificarFalloTurnstile } from '../server/utils/turnstile.ts'

describe('clasificarFalloTurnstile', () => {
  it('la clave secreta equivocada es culpa nuestra, no del visitante', () => {
    const r = clasificarFalloTurnstile(['invalid-input-secret'])
    assert.equal(r.statusCode, 503)
    assert.match(r.message, /por mi parte, no por la tuya/)
    assert.equal(r.registrar, true)
  })

  it('la clave secreta ausente también', () => {
    assert.equal(clasificarFalloTurnstile(['missing-input-secret']).statusCode, 503)
  })

  it('un fallo de transporte NO se le echa al visitante y pide reintentar', () => {
    const r = clasificarFalloTurnstile(['sin-respuesta'])
    assert.equal(r.statusCode, 503)
    assert.equal(r.reintentarEn, 60)
    assert.doesNotMatch(r.message, /bot/i)
  })

  it('un fallo interno de Cloudflare es reintentable', () => {
    assert.equal(clasificarFalloTurnstile(['internal-error']).reintentarEn, 60)
  })

  it('un token CADUCADO llega como invalid-input-response, no como timeout', () => {
    // Éste es el caso que la primera versión mapeaba mal: `invalid-input-response`
    // es «inválido O CADUCADO»; `timeout-or-duplicate` es reutilización.
    const r = clasificarFalloTurnstile(['invalid-input-response'])
    assert.equal(r.statusCode, 400)
    assert.match(r.message, /caducó o ya se usó/)
  })

  it('un token reutilizado da el mismo mensaje', () => {
    assert.match(clasificarFalloTurnstile(['timeout-or-duplicate']).message, /caducó o ya se usó/)
  })

  it('un token que nunca llegó tampoco acusa de bot', () => {
    // Pasa cuando el widget no se pinta — por ejemplo, con el dominio fuera de la
    // lista permitida. Antes el visitante recibía la acusación.
    const r = clasificarFalloTurnstile(['missing-input-response'])
    assert.doesNotMatch(r.message, /no eres un bot/)
  })

  it('con varios códigos manda el nuestro: si el despliegue está roto, lo demás es ruido', () => {
    const r = clasificarFalloTurnstile(['timeout-or-duplicate', 'invalid-input-secret'])
    assert.equal(r.statusCode, 503)
    assert.match(r.message, /por mi parte/)
  })

  it('un código desconocido cae en el genérico PERO se registra', () => {
    // Es la única forma de enterarse de que Cloudflare añadió uno nuevo.
    const r = clasificarFalloTurnstile(['codigo-que-cloudflare-invente-manana'])
    assert.equal(r.statusCode, 400)
    assert.equal(r.registrar, true)
  })

  it('sin códigos no revienta', () => {
    assert.equal(clasificarFalloTurnstile([]).statusCode, 400)
  })
})
