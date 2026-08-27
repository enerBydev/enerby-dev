/**
 * El aviso por correo, con un servidor de verdad al otro lado.
 *
 * ═══ POR QUÉ EXISTE ═══
 *
 * Porque la versión anterior terminaba en `.catch(() => undefined)` y un fallo del
 * envío era SILENCIO ABSOLUTO: el mensaje se guardaba en la base, el aviso no salía,
 * y nadie se enteraba. El propio comentario del endpoint admitía el agujero por
 * escrito sin taparlo.
 *
 * No era hipotético: el 2026-08-27, con la clave recién puesta y el dominio todavía
 * sin verificar en Resend, la API respondía **403 `validation_error`**. Ese era el
 * estado real del despliegue, y con el `catch` mudo habría durado semanas.
 *
 * Lo que se prueba aquí no es que el correo llegue —eso depende de Resend— sino que
 * cuando NO llega, se sepa POR QUÉ. Un log que solo diga «falló» no distingue «el
 * dominio no está verificado» de «la clave solo puede enviar», y esos dos piden
 * arreglos completamente distintos.
 *
 * Sin dependencias nuevas: `node:http` y el runner de Node 22.
 */
import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import { after, before, describe, it } from 'node:test'
import { enviarAviso } from '../server/utils/aviso.ts'

let servidor: Server
let base = ''
let siguiente = { estado: 200, tipo: 'application/json', cuerpo: '{"id":"abc"}' }
let recibido: { auth?: string; cuerpo?: string } = {}

const AVISO = {
  clave: 'clave-de-prueba',
  remitente: 'enerby.dev <hola@enerby.dev>',
  destino: 'hola@enerby.dev',
  responderA: 'cliente@example.com',
  asunto: '[enerby.dev] api · Cliente',
  texto: 'De: Cliente <cliente@example.com>\n\nHola.',
}

before(async () => {
  servidor = createServer((peticion, respuesta) => {
    let datos = ''
    peticion.on('data', (trozo) => {
      datos += trozo
    })
    peticion.on('end', () => {
      recibido = { auth: peticion.headers.authorization, cuerpo: datos }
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

describe('enviarAviso', () => {
  it('un 200 es un envío correcto', async () => {
    siguiente = { estado: 200, tipo: 'application/json', cuerpo: '{"id":"abc"}' }
    assert.deepEqual(await enviarAviso(AVISO, base), { ok: true, detalle: 'enviado' })
  })

  it('el dominio sin verificar se DICE, y se dice por qué', async () => {
    // El caso real del 2026-08-27. Con el `catch` mudo, esto era invisible.
    siguiente = {
      estado: 403,
      tipo: 'application/json',
      cuerpo:
        '{"statusCode":403,"message":"The enerby.dev domain is not verified. Please, add and verify your domain on https://resend.com/domains","name":"validation_error"}',
    }
    const r = await enviarAviso(AVISO, base)
    assert.equal(r.ok, false)
    assert.match(r.detalle, /403/)
    assert.match(r.detalle, /validation_error/)
    assert.match(r.detalle, /not verified/)
  })

  it('una clave restringida se distingue del dominio sin verificar', async () => {
    // Los dos son fallos de configuración y los dos piden arreglos distintos: un
    // log que solo dijera «falló» los confundiría, y ahí se pierde media tarde.
    siguiente = {
      estado: 401,
      tipo: 'application/json',
      cuerpo:
        '{"statusCode":401,"message":"This API key is restricted to only send emails","name":"restricted_api_key"}',
    }
    const r = await enviarAviso(AVISO, base)
    assert.equal(r.ok, false)
    assert.match(r.detalle, /restricted_api_key/)
    assert.doesNotMatch(r.detalle, /validation_error/)
  })

  it('un cuerpo que no es JSON no rompe el aviso ni se pierde', async () => {
    // La página de error de un intermediario: Cloudflare protege api.resend.com y
    // devuelve HTML a los clientes que no le gustan. Medido con `urllib`: 403 con
    // código 1010 y cuerpo vacío, que no es un fallo de Resend sino del camino.
    siguiente = { estado: 403, tipo: 'text/html', cuerpo: '<html>error code: 1010</html>' }
    const r = await enviarAviso(AVISO, base)
    assert.equal(r.ok, false)
    assert.match(r.detalle, /1010/)
  })

  it('si no hay nadie escuchando, lo dice sin lanzar', async () => {
    // Nunca puede lanzar: el mensaje ya está en la base y una excepción aquí haría
    // que la persona recibiera un error por algo que sí llegó, y escribiera otra vez.
    const r = await enviarAviso(AVISO, 'http://127.0.0.1:1/')
    assert.equal(r.ok, false)
    assert.match(r.detalle, /no se pudo llegar/)
  })

  it('manda la clave como bearer y el cuerpo que espera Resend', async () => {
    siguiente = { estado: 200, tipo: 'application/json', cuerpo: '{"id":"abc"}' }
    await enviarAviso(AVISO, base)
    assert.equal(recibido.auth, 'Bearer clave-de-prueba')
    assert.deepEqual(JSON.parse(recibido.cuerpo ?? '{}'), {
      from: 'enerby.dev <hola@enerby.dev>',
      to: ['hola@enerby.dev'],
      reply_to: 'cliente@example.com',
      subject: '[enerby.dev] api · Cliente',
      text: 'De: Cliente <cliente@example.com>\n\nHola.',
    })
  })

  it('el detalle NUNCA lleva la clave dentro', async () => {
    // El detalle acaba en el log del worker. Una clave ahí es una clave filtrada.
    siguiente = {
      estado: 401,
      tipo: 'application/json',
      cuerpo: '{"name":"unauthorized","message":"clave-de-prueba no vale"}',
    }
    const r = await enviarAviso({ ...AVISO, clave: 'sk_secreta_de_verdad' }, base)
    assert.doesNotMatch(r.detalle, /sk_secreta_de_verdad/)
  })
})
