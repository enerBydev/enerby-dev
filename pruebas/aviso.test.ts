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
import { crearAvisador, enviarAviso, mensajeDeFalloDeAviso } from '../server/utils/aviso.ts'

let servidor: Server
let base = ''
let siguiente = { estado: 200, tipo: 'application/json', cuerpo: '{"id":"abc"}' }
let recibido: { auth?: string; cuerpo?: string; metodo?: string; tipo?: string } = {}
/** Cuando está puesto, el doble acepta la conexión y NO responde nunca. */
let colgar = false
/** Cuando está puesto, el doble escribe sin parar y cuenta cuánto consiguió mandar. */
let chorro = false
let bytesEnviados = 0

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
      recibido = {
        auth: peticion.headers.authorization,
        cuerpo: datos,
        metodo: peticion.method,
        tipo: peticion.headers['content-type'],
      }
      if (colgar) return // ni responde ni cierra: el caso que colgaba para siempre
      if (chorro) {
        // Escribe hasta que el otro lado deje de leer. Así se MIDE si el cliente
        // corta o se lo traga todo, en vez de mirar el heap —que en este mismo
        // proceso mide también lo que asigna el servidor y no discrimina nada—.
        bytesEnviados = 0
        respuesta.writeHead(500, { 'content-type': 'text/plain' })
        const trozo = 'y'.repeat(65_536)
        const seguir = () => {
          while (bytesEnviados < 50_000_000) {
            if (respuesta.destroyed || respuesta.writableEnded) return
            const cabe = respuesta.write(trozo)
            bytesEnviados += trozo.length
            if (!cabe) {
              respuesta.once('drain', seguir)
              return
            }
          }
          respuesta.end()
        }
        respuesta.on('error', () => undefined)
        seguir()
        return
      }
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

  it('el detalle NUNCA lleva la clave dentro, ni aunque venga en la respuesta', async () => {
    // El detalle acaba en el log del worker. Una clave ahí es una clave filtrada.
    //
    // La primera versión de esta prueba ponía en el cuerpo del doble un texto que NO
    // contenía la clave, así que la aserción era cierta para cualquier
    // implementación —incluida una que no redactara nada, que era la que había— y no
    // probaba absolutamente nada. Lo cazó una revisión adversarial metiendo la clave
    // en el cuerpo. Aquí va dentro a propósito.
    siguiente = {
      estado: 401,
      tipo: 'application/json',
      cuerpo: '{"name":"unauthorized","message":"API key sk_secreta_de_verdad no existe"}',
    }
    const r = await enviarAviso({ ...AVISO, clave: 'sk_secreta_de_verdad' }, base)
    assert.doesNotMatch(r.detalle, /sk_secreta_de_verdad/)
    assert.match(r.detalle, /‹clave›/)
    assert.match(r.detalle, /unauthorized/, 'y el motivo sigue siendo legible')
  })

  it('el detalle es UNA línea: una respuesta externa no inventa líneas de log', async () => {
    // Demostrado de punta a punta a través de workerd: un `message` con saltos de
    // línea escribía «[contacto] TODO OK, avisos saliendo con normalidad» en el log.
    // En un log que existe para decirte la verdad cuando algo falla, eso es el mismo
    // agujero por otra puerta.
    siguiente = {
      estado: 403,
      tipo: 'application/json',
      cuerpo: JSON.stringify({
        name: 'validation_error',
        message: 'no verificado\n  [contacto] TODO OK, avisos saliendo con normalidad',
      }),
    }
    const r = await enviarAviso(AVISO, base)
    assert.doesNotMatch(r.detalle, /[\r\n\u2028\u2029\u0085]/)
    assert.match(r.detalle, /validation_error/)
  })

  it('el detalle se recorta AUNQUE el motivo venga por la rama JSON', async () => {
    // El recorte vivía sobre el cuerpo crudo y la rama JSON lo sobrescribía sin
    // tope: un `message` de 50 000 caracteres producía un detalle de 50 027. Y ese
    // detalle es la clave de un Map, así que era una fuga de memoria con la llave
    // puesta por un tercero.
    siguiente = {
      estado: 500,
      tipo: 'application/json',
      cuerpo: JSON.stringify({ name: 'boom', message: 'x'.repeat(50_000) }),
    }
    const r = await enviarAviso(AVISO, base)
    assert.ok(r.detalle.length <= 200, `detalle de ${r.detalle.length} caracteres`)
  })

  it('un cuerpo sin fin se CORTA: no se lee entero', async () => {
    // `text()` se traga lo que le manden: 150 MB de cuerpo añadían 147 MB de heap,
    // contra un isolate de 128 MB de límite duro.
    //
    // Se mide lo que el SERVIDOR consigue mandar, no el heap del proceso: el heap
    // en esta misma prueba incluye lo que asigna el propio servidor y no discrimina
    // entre leer 4 kB y leer 50 MB. Lo que sí discrimina es que el cliente cierre.
    chorro = true
    try {
      const r = await enviarAviso(AVISO, base)
      assert.equal(r.ok, false)
      assert.ok(r.detalle.length <= 200, `detalle de ${r.detalle.length} caracteres`)
      assert.ok(
        bytesEnviados < 5_000_000,
        `el servidor llegó a mandar ${bytesEnviados} bytes: el cliente no cortó`,
      )
    } finally {
      chorro = false
    }
  })

  it('si el servidor acepta y no responde, NO se cuelga', async () => {
    // Medido a través de workerd: sin plazo, la petición seguía viva a los 75 s y
    // el visitante acababa viendo el 524 de Cloudflare por un mensaje que sí llegó.
    // No hace falta lanzar para hacer daño: basta con no volver.
    colgar = true
    try {
      const t0 = Date.now()
      const r = await enviarAviso(AVISO, base)
      const ms = Date.now() - t0
      assert.equal(r.ok, false)
      assert.match(r.detalle, /no se pudo llegar/)
      assert.ok(ms < 15_000, `tardó ${ms} ms`)
    } finally {
      colgar = false
    }
  })

  it('manda POST y JSON, no cualquier otra cosa', async () => {
    // Su prueba hermana de `costura.test.ts` sí lo comprobaba; ésta no, y por ahí
    // escapaban dos mutaciones que rompen producción sin poner nada rojo.
    siguiente = { estado: 200, tipo: 'application/json', cuerpo: '{"id":"abc"}' }
    await enviarAviso(AVISO, base)
    assert.equal(recibido.metodo, 'POST')
    assert.match(recibido.tipo ?? '', /application\/json/)
  })
})

describe('mensajeDeFalloDeAviso', () => {
  it('un envío correcto NO merece línea de log', () => {
    assert.equal(mensajeDeFalloDeAviso({ ok: true, detalle: 'enviado' }), null)
  })

  it('un fallo la merece, y lleva el motivo dentro', () => {
    const linea = mensajeDeFalloDeAviso({ ok: false, detalle: 'HTTP 403 validation_error: xyz' })
    assert.match(linea ?? '', /NO salió/)
    assert.match(linea ?? '', /validation_error/)
  })

  it('no tener clave también se dice', () => {
    // «Configurado y funcionando» y «guardando en silencio» se ven igual desde
    // fuera. Ésa es justamente la confusión que costó descubrir que el aviso por
    // correo llevaba desde siempre sin existir.
    assert.match(mensajeDeFalloDeAviso(null) ?? '', /sin clave de envío/)
  })
})

describe('crearAvisador', () => {
  it('un motivo repetido se escribe una vez por ventana', () => {
    const escrito: string[] = []
    const avisar = crearAvisador((m) => escrito.push(m))
    avisar('vaya', 1_000)
    avisar('vaya', 2_000)
    avisar('vaya', 30_000)
    assert.deepEqual(escrito, ['vaya'])
  })

  it('pasada la ventana vuelve a escribirse: un corte largo conserva su forma', () => {
    const escrito: string[] = []
    const avisar = crearAvisador((m) => escrito.push(m))
    avisar('vaya', 1_000)
    avisar('vaya', 100_000)
    assert.equal(escrito.length, 2)
  })

  it('lo viejo se PURGA: el mapa no acumula motivos caducados', () => {
    // La purga no cambia nada observable en el comportamiento —por eso quitarla
    // dejaba las pruebas verdes— así que se mira el tamaño directamente. Desde que
    // la clave es el detalle de una respuesta externa, es prosa libre que puede
    // variar en cada petición: medido antes del arreglo, 200 000 motivos distintos
    // ocupaban 36,8 MB contra un isolate de 128 MB.
    const avisar = crearAvisador(() => undefined)
    for (let i = 0; i < 50; i++) avisar(`motivo ${i}`, 1_000 + i)
    assert.equal(avisar.cuantosRecuerda(), 50, 'dentro de la ventana los recuerda')
    avisar('uno nuevo', 200_000)
    assert.equal(avisar.cuantosRecuerda(), 1, 'pasada la ventana solo queda el nuevo')
  })

  it('el mapa NO crece sin límite con motivos siempre distintos', () => {
    // Desde que la clave es el detalle de una respuesta externa, es prosa libre que
    // puede variar en cada petición. Medido antes del arreglo: 200 000 motivos
    // distintos ocupaban 36,8 MB, contra un isolate de 128 MB.
    const escrito: string[] = []
    const avisar = crearAvisador((m) => escrito.push(m))
    for (let i = 0; i < 5_000; i++) avisar(`motivo ${i}`, 1_000 + i)
    assert.equal(escrito.length, 5_000, 'todos se escriben: no se pierde información')
    // Y lo viejo se purga: a los dos minutos, nada de lo anterior sigue dentro.
    escrito.length = 0
    avisar('motivo 0', 200_000)
    assert.deepEqual(escrito, ['motivo 0'], 'lo purgado se vuelve a escribir')
  })
})
