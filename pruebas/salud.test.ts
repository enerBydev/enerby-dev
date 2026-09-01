/**
 * El estado de las integraciones, con servidores de verdad al otro lado.
 *
 * Existe porque los dos fallos que cubre son SILENCIOSOS por diseño y los dos ya han
 * pasado en este proyecto: un token de GitHub de solo lectura no se nota hasta que
 * intentas publicar y recibes un 403 tras dos minutos de despliegue; una clave de
 * Resend mal puesta no se nota hasta que echas de menos un correo que nunca llegó.
 *
 * Lo que se prueba aquí es que cada fallo se DISTINGA del otro. Un «no funciona» que
 * no dice cuál de los cuatro motivos es no ahorra ni un minuto.
 */
import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import { after, before, describe, it } from 'node:test'
import { saludGithub, saludResend } from '../server/utils/salud.ts'

let servidor: Server
let base = ''
let siguiente = { estado: 200, cuerpo: '{}' }

before(async () => {
  servidor = createServer((peticion, respuesta) => {
    peticion.resume()
    peticion.on('end', () => {
      respuesta.writeHead(siguiente.estado, { 'content-type': 'application/json' })
      respuesta.end(siguiente.cuerpo)
    })
  })
  await new Promise<void>((listo) => {
    servidor.listen(0, '127.0.0.1', listo)
  })
  const dir = servidor.address()
  base = `http://127.0.0.1:${typeof dir === 'object' && dir ? dir.port : 0}`
})

after(() => {
  servidor.close()
})

describe('saludGithub', () => {
  it('sin token lo dice, sin llamar a nadie', async () => {
    const r = await saludGithub('', 'a/b')
    assert.equal(r.ok, false)
    assert.match(r.detalle, /sin token/)
  })

  it('un token que no llega a la API no revienta', async () => {
    const r = await saludGithub('x', 'a/b')
    // Contra la API real con un token basura: 401. Lo que importa es que no lance.
    assert.equal(typeof r.ok, 'boolean')
    assert.ok(r.detalle.length > 0)
  })
})

describe('saludResend', () => {
  it('sin clave lo dice, y explica la consecuencia', async () => {
    const r = await saludResend('')
    assert.equal(r.ok, false)
    assert.match(r.detalle, /se guardan pero no se avisan/)
  })
})

// Los casos con servidor propio prueban el REPARTO, que es lo que aporta valor:
// distinguir los cuatro motivos por los que una integración puede estar rota.
describe('el reparto de motivos', () => {
  const conServidor = async (estado: number, cuerpo: string, fn: () => Promise<unknown>) => {
    siguiente = { estado, cuerpo }
    return fn()
  }

  it('Resend: una clave de SOLO ENVÍO es buena señal, no un fallo', async () => {
    // Es la clave correcta para este sitio: no puede listar dominios y no debe.
    // Tratar su 401 como fallo diría que algo está roto cuando está bien puesto.
    await conServidor(401, '{"name":"restricted_api_key"}', async () => {
      const original = globalThis.fetch
      globalThis.fetch = ((u: string, o: RequestInit) =>
        original(`${base}/${String(u).split('/').pop()}`, o)) as typeof fetch
      try {
        const r = await saludResend('clave')
        assert.equal(r.ok, true)
        assert.match(r.detalle, /solo envío/)
      } finally {
        globalThis.fetch = original
      }
    })
  })

  it('Resend: una clave inválida SÍ es un fallo', async () => {
    await conServidor(401, '{"name":"unauthorized"}', async () => {
      const original = globalThis.fetch
      globalThis.fetch = ((u: string, o: RequestInit) =>
        original(`${base}/${String(u).split('/').pop()}`, o)) as typeof fetch
      try {
        const r = await saludResend('clave')
        assert.equal(r.ok, false)
        assert.match(r.detalle, /no vale/)
      } finally {
        globalThis.fetch = original
      }
    })
  })

  it('Resend: se comprueba el dominio DEL REMITENTE, no uno cualquiera', async () => {
    // El caso que dejaba pasar la versión anterior: hay un dominio verificado, pero
    // NO es desde el que se envía. El panel decía «Resend OK» mientras el 100 % de
    // los avisos se rechazaban por el `from`.
    await conServidor(
      200,
      '{"data":[{"name":"otro-dominio.com","status":"verified"},{"name":"enerby.dev","status":"pending"}]}',
      async () => {
        const original = globalThis.fetch
        globalThis.fetch = ((u: string, o: RequestInit) =>
          original(`${base}/${String(u).split('/').pop()}`, o)) as typeof fetch
        try {
          const r = await saludResend('clave', 'formulario@enerby.dev')
          assert.equal(r.ok, false)
          assert.match(r.detalle, /enerby\.dev/)
          assert.match(r.detalle, /pending/)
        } finally {
          globalThis.fetch = original
        }
      },
    )
  })

  it('Resend: el dominio del remitente verificado sí es un OK', async () => {
    await conServidor(200, '{"data":[{"name":"enerby.dev","status":"verified"}]}', async () => {
      const original = globalThis.fetch
      globalThis.fetch = ((u: string, o: RequestInit) =>
        original(`${base}/${String(u).split('/').pop()}`, o)) as typeof fetch
      try {
        const r = await saludResend('clave', 'formulario@enerby.dev')
        assert.equal(r.ok, true)
        assert.match(r.detalle, /enerby\.dev verificado/)
      } finally {
        globalThis.fetch = original
      }
    })
  })

  it('Resend: si el remitente NO está dado de alta, se dice así', async () => {
    await conServidor(200, '{"data":[{"name":"otro.com","status":"verified"}]}', async () => {
      const original = globalThis.fetch
      globalThis.fetch = ((u: string, o: RequestInit) =>
        original(`${base}/${String(u).split('/').pop()}`, o)) as typeof fetch
      try {
        const r = await saludResend('clave', 'formulario@enerby.dev')
        assert.equal(r.ok, false)
        assert.match(r.detalle, /NO está dado de alta/)
      } finally {
        globalThis.fetch = original
      }
    })
  })

  it('Resend: sin dominio verificado se dice cuál y en qué estado', async () => {
    // El caso exacto del 2026-08-27: clave puesta, dominio en `pending`, y el aviso
    // fallando con 403 sin que nadie lo supiera.
    await conServidor(200, '{"data":[{"name":"enerby.dev","status":"pending"}]}', async () => {
      const original = globalThis.fetch
      globalThis.fetch = ((u: string, o: RequestInit) =>
        original(`${base}/${String(u).split('/').pop()}`, o)) as typeof fetch
      try {
        const r = await saludResend('clave')
        assert.equal(r.ok, false)
        assert.match(r.detalle, /enerby\.dev: pending/)
      } finally {
        globalThis.fetch = original
      }
    })
  })
})
