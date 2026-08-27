/**
 * La costura: la llamada a `siteverify`, con un servidor de verdad al otro lado.
 *
 * ═══ POR QUÉ ESTE ARCHIVO EXISTE ═══
 *
 * Porque las pruebas que decían cubrir esto no lo cubrían. Había tres bajo el título
 * «la costura donde vivía el defecto» que en realidad ejercitaban
 * `codigosDeRespuesta`, que está AGUAS ABAJO de la costura. Una revisión adversarial
 * quitó el arreglo del código de producción y las diecinueve pruebas siguieron en
 * verde.
 *
 * Una prueba que pasa con el defecto reintroducido no es un gate: es decoración que
 * da confianza falsa, que es peor que no tener nada. Aquí se levanta un `node:http`
 * que responde EXACTAMENTE como responde Cloudflare —400 con cuerpo JSON, medido
 * contra el servicio real— y se comprueba que el código llega hasta el clasificador.
 *
 * Sin dependencias nuevas: `node:http` y el runner de Node 22.
 */
import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import { after, before, describe, it } from 'node:test'
import { SIN_RESPUESTA, verificarToken } from '../server/utils/turnstile.ts'

let servidor: Server
let base = ''
/** Lo que el servidor falso responderá a la siguiente petición. */
let siguiente = { estado: 200, tipo: 'application/json', cuerpo: '{"success":true}' }
/** Lo último que recibió, para comprobar que mandamos lo que decimos mandar. */
let recibido: { tipo?: string; cuerpo?: string } = {}

before(async () => {
  servidor = createServer((peticion, respuesta) => {
    let datos = ''
    peticion.on('data', (trozo) => {
      datos += trozo
    })
    peticion.on('end', () => {
      recibido = { tipo: peticion.headers['content-type'], cuerpo: datos }
      respuesta.writeHead(siguiente.estado, { 'content-type': siguiente.tipo })
      respuesta.end(siguiente.cuerpo)
    })
  })
  await new Promise<void>((listo) => {
    servidor.listen(0, '127.0.0.1', listo)
  })
  const dir = servidor.address()
  base = `http://127.0.0.1:${typeof dir === 'object' && dir ? dir.port : 0}/`
})

after(() => {
  servidor.close()
})

describe('verificarToken · la costura donde vivía el defecto', () => {
  it('un 400 con JSON ENTREGA sus códigos, no los pierde', async () => {
    // ÉSTE es el caso. Medido contra el servicio real de Cloudflare:
    // `invalid-input-secret` y `missing-input-secret` llegan con HTTP 400, no 200.
    // Con el `$fetch` de Nitro eso LANZABA, el cuerpo se perdía, y la rama de «esto
    // es culpa mía» quedaba en código muerto: un despliegue mal configurado decía
    // «vuelve en un minuto» para siempre, señalando un corte de red inexistente.
    siguiente = {
      estado: 400,
      tipo: 'application/json',
      cuerpo: '{"success":false,"error-codes":["invalid-input-secret"]}',
    }
    const r = await verificarToken('secreto', 'token', '1.2.3.4', base)
    assert.equal(r.exito, false)
    assert.deepEqual(r.codigos, ['invalid-input-secret'])
  })

  it('un 200 con success:true es éxito y no trae códigos', async () => {
    siguiente = { estado: 200, tipo: 'application/json', cuerpo: '{"success":true}' }
    const r = await verificarToken('secreto', 'token', '', base)
    assert.equal(r.exito, true)
    assert.deepEqual(r.codigos, [])
  })

  it('un 200 con success:false entrega sus códigos', async () => {
    siguiente = {
      estado: 200,
      tipo: 'application/json',
      cuerpo: '{"success":false,"error-codes":["invalid-input-response"]}',
    }
    assert.deepEqual((await verificarToken('s', 't', '', base)).codigos, ['invalid-input-response'])
  })

  it('un cuerpo HTML es «no respondió», NO una acusación al visitante', async () => {
    // Un 502 del edge durante un incidente de Cloudflare. Con el parseo por
    // `content-type` de `$fetch` esto devolvía una CADENA, que es truthy: los
    // códigos salían vacíos, se caía al genérico, y TODO el que enviara el
    // formulario leía «No se pudo verificar que no eres un bot» por un fallo que no
    // tenía nada que ver con él. Ahora es un 503 transitorio, que es lo que es.
    siguiente = { estado: 502, tipo: 'text/html', cuerpo: '<html>502 Bad Gateway</html>' }
    assert.deepEqual((await verificarToken('s', 't', '', base)).codigos, [SIN_RESPUESTA])
  })

  it('un cuerpo vacío también', async () => {
    siguiente = { estado: 500, tipo: 'text/plain', cuerpo: '' }
    assert.deepEqual((await verificarToken('s', 't', '', base)).codigos, [SIN_RESPUESTA])
  })

  it('un JSON que no es objeto tampoco pasa por respuesta', async () => {
    siguiente = { estado: 200, tipo: 'application/json', cuerpo: '"vaya"' }
    assert.deepEqual((await verificarToken('s', 't', '', base)).codigos, [SIN_RESPUESTA])
  })

  it('un error-codes que no es array NO revienta', async () => {
    // Antes: `codigos.some is not a function` → 500 al visitante.
    siguiente = {
      estado: 400,
      tipo: 'application/json',
      cuerpo: '{"success":false,"error-codes":"invalid-input-secret"}',
    }
    assert.deepEqual((await verificarToken('s', 't', '', base)).codigos, [])
  })

  it('si no hay nadie escuchando, es un fallo de transporte', async () => {
    // Puerto cerrado: `fetch` rechaza. Es el ÚNICO caso que de verdad es «la red».
    const r = await verificarToken('s', 't', '', 'http://127.0.0.1:1/')
    assert.equal(r.exito, false)
    assert.deepEqual(r.codigos, [SIN_RESPUESTA])
  })

  it('manda JSON con los tres campos que espera Cloudflare', async () => {
    siguiente = { estado: 200, tipo: 'application/json', cuerpo: '{"success":true}' }
    await verificarToken('mi-secreto', 'mi-token', '9.9.9.9', base)
    assert.match(recibido.tipo ?? '', /application\/json/)
    assert.deepEqual(JSON.parse(recibido.cuerpo ?? '{}'), {
      secret: 'mi-secreto',
      response: 'mi-token',
      remoteip: '9.9.9.9',
    })
  })
})
