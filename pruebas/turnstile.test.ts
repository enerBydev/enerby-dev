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
import {
  clasificarFalloTurnstile,
  codigosDeRespuesta,
  debeCerrarSinSecreto,
  hostAceptable,
  normalizarHost,
  SIN_RESPUESTA,
} from '../server/utils/turnstile.ts'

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
    assert.match(r.message, /caducó/i)
  })

  it('un token reutilizado da el mismo mensaje', () => {
    assert.match(clasificarFalloTurnstile(['timeout-or-duplicate']).message, /caducó/i)
  })

  it('un token que nunca llegó manda a MARCAR LA CASILLA, no a reenviar', () => {
    // El caso más frecuente con un widget en modo *managed*: la casilla está ahí
    // sin marcar. Medido en producción el 2026-08-27.
    //
    // La versión anterior de esta prueba solo comprobaba que no dijera «no eres un
    // bot», y por eso pasaba EN VERDE mientras el mensaje era «caducó o ya se usó»
    // — que es falso (no caducó: nunca existió) y manda a repetir exactamente lo
    // que acaba de fallar. Una prueba que no distingue el defecto del arreglo no
    // es un gate, es decoración.
    const r = clasificarFalloTurnstile(['missing-input-response'])
    assert.equal(r.statusCode, 400)
    assert.match(r.message, /casilla/i)
    assert.doesNotMatch(r.message, /caducó|ya se usó/i)
    assert.doesNotMatch(r.message, /no eres un bot/)
    assert.equal(r.registrar, false)
  })

  it('un token caducado dice que CADUCÓ; el que nunca existió, no', () => {
    // El espejo de la anterior. Sin esto, un arreglo perezoso —dar el mismo mensaje
    // a los tres códigos— dejaría las dos pruebas verdes y le diría a quien SÍ marcó
    // exactamente lo mismo que a quien no marcó.
    //
    // Los dos mencionan la casilla, porque en modo *managed* los dos se resuelven
    // marcándola; lo que NO pueden compartir es el diagnóstico.
    for (const c of ['invalid-input-response', 'timeout-or-duplicate']) {
      assert.match(clasificarFalloTurnstile([c]).message, /caducó/i, c)
    }
    assert.doesNotMatch(clasificarFalloTurnstile(['missing-input-response']).message, /caducó/i)
  })

  it('ningún mensaje promete que la verificación «se renueva sola»', () => {
    // Lo prometía, y era falso en modo *managed*: `reset` repinta la casilla sin
    // marcar. El comentario del código afirmaba que sí era cierto.
    for (const c of [
      'invalid-input-response',
      'timeout-or-duplicate',
      'missing-input-response',
      'invalid-input-secret',
      'internal-error',
    ]) {
      assert.doesNotMatch(clasificarFalloTurnstile([c]).message, /se renueva sola/i, c)
    }
  })

  it('sin token pero con la clave rota, manda la clave: lo otro es consecuencia', () => {
    const r = clasificarFalloTurnstile(['missing-input-response', 'invalid-input-secret'])
    assert.equal(r.statusCode, 503)
    assert.match(r.message, /por mi parte/)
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

  it('una petición mal formada también es culpa nuestra', () => {
    assert.equal(clasificarFalloTurnstile(['bad-request']).statusCode, 503)
  })

  it('lo que es culpa nuestra NO pide reintentar', () => {
    // Un `Retry-After` sobre un fallo permanente invita a reintentar para siempre.
    assert.equal(clasificarFalloTurnstile(['invalid-input-secret']).reintentarEn, undefined)
  })

  it('un token muerto NO se registra: es la propiedad antispam del log', () => {
    // El endpoint es público y sin límite de tasa: registrar cada token caducado
    // es amplificación de logs gratis para quien la provoque.
    for (const c of ['timeout-or-duplicate', 'invalid-input-response', 'missing-input-response']) {
      assert.equal(clasificarFalloTurnstile([c]).registrar, false, c)
    }
  })
})

describe('codigosDeRespuesta · la costura donde vivía el defecto', () => {
  it('sin respuesta devuelve el centinela', () => {
    // `siteverify` caído, o un corte de red: `$fetch` rechaza y llega `null`.
    assert.deepEqual(codigosDeRespuesta(null), [SIN_RESPUESTA])
  })

  it('una respuesta 400 con códigos SÍ llega al clasificador', () => {
    // Éste es el caso que estaba roto: siteverify responde 400 —no 200— para los
    // errores de clave, `$fetch` lanzaba, el cuerpo se perdía y la rama de «culpa
    // nuestra» era código muerto. Con `ignoreResponseError` el cuerpo llega aquí.
    const codigos = codigosDeRespuesta({ 'error-codes': ['invalid-input-secret'] })
    assert.deepEqual(codigos, ['invalid-input-secret'])
    assert.equal(clasificarFalloTurnstile(codigos).statusCode, 503)
    assert.match(clasificarFalloTurnstile(codigos).message, /por mi parte/)
  })

  it('una respuesta sin el campo de códigos no revienta', () => {
    assert.deepEqual(codigosDeRespuesta({}), [])
  })
})

describe('debeCerrarSinSecreto', () => {
  it('sin secreto y fuera de desarrollo: se cierra', () => {
    // Es la decisión más peligrosa del endpoint: sin ella el formulario acepta
    // cualquier cosa y escribe en la base de producción.
    assert.equal(debeCerrarSinSecreto('', false), true)
  })

  it('sin secreto pero en desarrollo: se deja pasar', () => {
    assert.equal(debeCerrarSinSecreto('', true), false)
  })

  it('con secreto no se cierra, esté donde esté', () => {
    assert.equal(debeCerrarSinSecreto('abc', false), false)
    assert.equal(debeCerrarSinSecreto('abc', true), false)
  })
})

describe('hostAceptable · dónde se resolvió el reto', () => {
  it('la forma absoluta del DNS también es nuestra', () => {
    // `enerby.dev.` con punto final. La escribe algún cliente, producción la sirve
    // con 200, y esta función la rechazaba: un token legítimo del propio dominio
    // tratado como ajeno. Lo cazó una revisión probando 17 variantes.
    assert.equal(hostAceptable('enerby.dev.', false), true)
    assert.equal(hostAceptable('ENERBY.DEV', false), true)
    assert.equal(hostAceptable('abc123.enerbydev.pages.dev.', false), true)
    // Y lo ajeno sigue siendo ajeno con las mismas variaciones: normalizar no puede
    // convertirse en aceptar de más.
    assert.equal(hostAceptable('enerby.dev.evil.com', false), false)
    assert.equal(hostAceptable('otro.com.', false), false)
    assert.equal(hostAceptable('ENERBYDEV.PAGES.DEV.EVIL.COM', false), false)
  })

  it('y los bordes que ahora son el único cuello de botella de dos controles', () => {
    // `normalizarHost` la usan la comprobación antibot, el centinela de base y el
    // guardia del panel. Sus bordes merecen estar clavados aquí.
    //
    // Se quita UN punto final, no todos: `enerby.dev..` no es un host válido y
    // fallar cerrado es lo correcto.
    assert.equal(hostAceptable('enerby.dev..', false), false)
    // Los dos puntos de un IPv6 van DENTRO de los corchetes: un `split(':')` a
    // secas devolvía «[» y perdía el host entero.
    assert.equal(normalizarHost('[::1]:8788'), '[::1]')
    assert.equal(normalizarHost('[::1]'), '[::1]')
    // Y lo de siempre: puerto fuera, minúsculas, punto final fuera.
    assert.equal(normalizarHost('ENERBY.DEV.:443'), 'enerby.dev')
    assert.equal(normalizarHost(undefined), '')
    // Sin `trim`: un espacio no es un host, y aceptarlo sería normalizar de más.
    assert.equal(hostAceptable('enerby.dev ', false), false)
    // Un host que solo se PARECE al nuestro sigue siendo ajeno.
    assert.equal(hostAceptable('evil.com:enerby.dev', false), false)
  })

  it('acepta los hosts que sirven el sitio', () => {
    for (const h of ['enerby.dev', 'www.enerby.dev', 'enerbydev.pages.dev']) {
      assert.equal(hostAceptable(h, false), true, h)
    }
  })

  it('acepta cualquier preview de Pages', () => {
    assert.equal(hostAceptable('9092736e.enerbydev.pages.dev', false), true)
  })

  it('RECHAZA un host ajeno, que es para lo que existe', () => {
    // El widget admite `localhost` entre sus dominios porque hace falta para
    // desarrollar, y la sitekey es pública por definición: va en el HTML. Sin esta
    // comprobación, un token resuelto en una página servida por otro en su propia
    // máquina es, para `success`, indistinguible de uno resuelto aquí.
    for (const h of [
      'evil.example',
      'enerby.dev.evil.example',
      'pages.dev',
      'enerbydevXpages.dev',
      // El punto de `.enerbydev.pages.dev` es lo ÚNICO que sostiene la comprobación
      // del sufijo, y ninguna prueba lo defendía: quitándolo, estos dos pasaban a
      // aceptarse y las 71 pruebas seguían verdes. Y no son hipotéticos: cualquiera
      // crea un proyecto de Pages con ese nombre.
      'malo-enerbydev.pages.dev',
      'noenerbydev.pages.dev',
    ]) {
      assert.equal(hostAceptable(h, false), false, h)
    }
  })

  it('localhost solo vale en desarrollo', () => {
    assert.equal(hostAceptable('localhost', true), true)
    assert.equal(hostAceptable('127.0.0.1', true), true)
    assert.equal(hostAceptable('localhost', false), false)
    assert.equal(hostAceptable('127.0.0.1', false), false)
  })

  it('si siteverify no dice el host, se acepta', () => {
    // Permisivo A PROPÓSITO con lo que falta: un cambio de la API de un tercero no
    // puede convertirse en un formulario que rechaza a todo el mundo.
    assert.equal(hostAceptable(undefined, false), true)
  })

  it('los hosts extra se admiten pero no abren la puerta a lo demás', () => {
    // `example.com` es lo que devuelve el secreto de PRUEBA de Turnstile, y hace
    // falta para que la verificación de cableado ejercite el camino feliz.
    assert.equal(hostAceptable('example.com', false, 'example.com'), true)
    assert.equal(hostAceptable('otro.example', false, 'example.com'), false)
    assert.equal(hostAceptable('example.com', false, ''), false)
    assert.equal(hostAceptable('example.com', false, ' example.com , x.test '), true)
  })
})
