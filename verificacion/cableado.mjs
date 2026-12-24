/**
 * El CABLEADO del endpoint de contacto, en workerd real.
 *
 * ═══ POR QUÉ EXISTE, SI YA HAY 56 PRUEBAS ═══
 *
 * Porque las pruebas cubren las FUNCIONES y el defecto vive en el CABLE. Una
 * revisión adversarial borró el `avisarUnaVez` del handler —o sea, reintrodujo el
 * silencio que todo este trabajo existe para matar— y las cuarenta y cuatro pruebas
 * siguieron en verde. Ya había pasado antes con la costura de Turnstile: tres
 * pruebas tituladas «la costura» que no tocaban la costura.
 *
 * A la tercera vez que un gate se declara y no existe, la respuesta deja de ser
 * «otra prueba de unidad» y pasa a ser «arrancar el runtime de verdad».
 *
 * ═══ QUÉ HACE ═══
 *
 * 1. Levanta un doble de Resend que se puede hacer fallar a voluntad.
 * 2. Levanta `wrangler pages dev` sobre el build, con:
 *      · el secreto de PRUEBA de Turnstile, el que siempre acepta;
 *      · `NUXT_RESEND_URL` apuntando al doble;
 *      · la base D1 local, con el esquema versionado ya aplicado.
 * 3. Manda mensajes de verdad y mira DOS cosas a la vez: qué se guarda en la base
 *    y qué sale por el log del worker.
 *
 * No toca nada remoto: ni la base de producción, ni Resend, ni Turnstile —el
 * secreto de prueba lo resuelve Cloudflare sin red—.
 */
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer, request as peticionHttp } from 'node:http'
import { setTimeout as esperar } from 'node:timers/promises'

const PUERTO_DOBLE = 8123
const PUERTO_WORKER = 8788
/** El equipo de Access de este sitio. Su JWKS es público a propósito. */
const DOMINIO_ACCESS = 'green-scene-ee00.cloudflareaccess.com'
/** Bearer de panel solo para esta corrida. En producción `panelToken` va vacío. */
const TOKEN_DE_PANEL = 'token-de-cableado-solo-para-esta-corrida'

/** Clave de prueba de Turnstile que SIEMPRE acepta. Es pública y documentada. */
const SECRETO_QUE_ACEPTA = '1x0000000000000000000000000000000AA'

let fallar = true
let peticionesAlDoble = 0
/** Milisegundos que el doble tarda en contestar. Para medir si el visitante espera. */
let retraso = 0

/** Lo último que el worker le mandó a Resend. Sirve para mirar el `from` de verdad. */
let ultimoEnvio = null

const doble = createServer((peticion, respuesta) => {
  peticionesAlDoble++
  const trozos = []
  peticion.on('data', (t) => trozos.push(t))
  peticion.on('end', async () => {
    try {
      ultimoEnvio = JSON.parse(Buffer.concat(trozos).toString())
    } catch {
      ultimoEnvio = null
    }
    if (retraso) await esperar(retraso)
    if (fallar) {
      respuesta.writeHead(403, { 'content-type': 'application/json' })
      respuesta.end(
        JSON.stringify({
          statusCode: 403,
          name: 'validation_error',
          message: 'The enerby.dev domain is not verified.',
        }),
      )
    } else {
      respuesta.writeHead(200, { 'content-type': 'application/json' })
      respuesta.end('{"id":"id-de-mentira"}')
    }
  })
})
await new Promise((listo) => doble.listen(PUERTO_DOBLE, '127.0.0.1', listo))

// Las variables van como `--binding`, NO en el entorno del proceso: `wrangler pages
// dev` no hereda el entorno hacia el worker, y con `env:` el worker arrancaba sin
// secreto de Turnstile y el formulario se cerraba con un 503 antes de llegar al
// aviso — que es justo lo que esto viene a medir.
const worker = spawn(
  'pnpm',
  [
    'exec',
    'wrangler',
    'pages',
    'dev',
    'dist',
    '--port',
    String(PUERTO_WORKER),
    '--ip',
    '127.0.0.1',
    '--binding',
    `NUXT_TURNSTILE_SECRET=${SECRETO_QUE_ACEPTA}`,
    '--binding',
    'NUXT_RESEND_KEY=clave-de-mentira',
    '--binding',
    // El secreto de PRUEBA resuelve los retos en example.com; sin esto, la
    // comprobación de host —correcta en producción— haría fallar el camino feliz.
    'NUXT_HOSTS_TURNSTILE=example.com',
    '--binding',
    `NUXT_RESEND_URL=http://127.0.0.1:${PUERTO_DOBLE}/`,
    '--binding',
    // Sin esto, el gate del panel de más abajo choca con Access (401) ANTES de
    // llegar a la puerta de escritura, y pasaría verde con la puerta quitada: sería
    // decoración. Con el bearer entra de verdad y lo que responde es el centinela.
    `NUXT_PANEL_TOKEN=${TOKEN_DE_PANEL}`,
  ],
  { stdio: ['ignore', 'pipe', 'pipe'] },
)

let salida = ''
worker.stdout.on('data', (t) => {
  salida += t
})
worker.stderr.on('data', (t) => {
  salida += t
})

const limpiar = () => {
  worker.kill('SIGTERM')
  doble.close()
}
process.on('exit', limpiar)

// Esperar a que el worker esté listo, sin `sleep` a ciegas.
let listo = false
for (let i = 0; i < 60 && !listo; i++) {
  await esperar(1000)
  listo = /Ready on http/.test(salida)
}
if (!listo) {
  console.error('CABLEADO: el worker no arrancó\n', salida.slice(-2000))
  limpiar()
  process.exit(1)
}

let fallos = 0
let bloqueados = 0
const anota = (etiqueta, bien, detalle) => {
  if (!bien) fallos++
  console.log(`${'cable'.padEnd(8)} ${etiqueta.padEnd(28)} ${bien ? 'OK ' : 'MAL'} ${detalle}`)
}
// Un caso que NO se puede medir aquí no es un caso que pasó. Se imprime aparte
// para que nadie lea la ausencia de rojo como verde.
const anotaBloqueado = (etiqueta, motivo) => {
  bloqueados++
  console.log(`${'cable'.padEnd(8)} ${etiqueta.padEnd(28)} BLOQ ${motivo}`)
}

const mandar = async (mensaje, nombre = 'Cableado') => {
  const r = await fetch(`http://127.0.0.1:${PUERTO_WORKER}/api/contacto`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      nombre,
      correo: 'cableado@example.com',
      mensaje,
      turnstile: 'lo-que-sea-el-secreto-de-prueba-acepta',
    }),
  })
  return { estado: r.status, cuerpo: await r.text() }
}

// ── 1 · el mensaje se guarda y Turnstile acepta con la clave de prueba ────────
salida = ''
const primero = await mandar('El camino feliz completo, con la clave de prueba de Turnstile.')
anota(
  'el mensaje entra',
  primero.estado === 200,
  `HTTP ${primero.estado} ${primero.cuerpo.slice(0, 60)}`,
)

// ── 2 · el aviso falla y SE DICE ──────────────────────────────────────────────
//
// El corazón de esto. Si alguien borra el `avisarUnaVez` del handler, o invierte la
// condición, esta comprobación se pone roja — y es la única que puede hacerlo.
await esperar(2500)
anota('se intentó avisar', peticionesAlDoble > 0, `${peticionesAlDoble} intento(s)`)
anota(
  'el aviso que falla SE DICE',
  /el aviso por correo NO salió/.test(salida),
  JSON.stringify((salida.match(/\[contacto\][^\n]{0,90}/) ?? ['(nada en el log)'])[0]),
)
anota(
  'y dice POR QUÉ, no solo que falló',
  /validation_error/.test(salida),
  /validation_error/.test(salida) ? 'motivo presente' : 'motivo perdido',
)
anota(
  'el detalle va en UNA línea',
  (salida.match(/\[contacto\] el aviso por correo NO salió[^\n]*/g) ?? []).length === 1,
  'sin líneas inventadas',
)

// ── 3 · cuando el aviso sale bien, el log CALLA ───────────────────────────────
//
// Sin esto, «avisar siempre» pasaría igual que «avisar cuando falla», y el gate no
// distinguiría el arreglo de una versión que grita en cada mensaje.
fallar = false
salida = ''
const segundo = await mandar('El segundo mensaje, con el aviso funcionando esta vez.')
await esperar(2500)
anota('con el aviso OK entra igual', segundo.estado === 200, `HTTP ${segundo.estado}`)
anota(
  'y el log CALLA',
  !/el aviso por correo NO salió/.test(salida),
  /el aviso por correo NO salió/.test(salida) ? 'gritó sin motivo' : 'silencio correcto',
)

// ── 3.5 · DE QUIÉN parece venir el aviso ─────────────────────────────────────
//
// Dos defectos distintos, y los dos solo se ven mirando lo que llega a Resend.
//
// El primero es de bandeja: el remitente y el destino eran la MISMA dirección, así
// que el aviso aparecía como enviado por uno mismo. Ni remitente reconocible, ni
// forma de ver de un vistazo quién había escrito.
//
// El segundo es de seguridad, y lo abre el arreglo del primero: para que la bandeja
// diga quién escribe hay que meter en la cabecera `From` un nombre que viene de un
// formulario público. Con `Ana <jefe@banco.com>` sin sanear, el aviso llegaría
// aparentando venir de un banco.
//
// Se comprueba AQUÍ y no solo en las pruebas de `nombreParaCabecera` porque lo que
// falla es el CABLEADO: la función puede estar perfecta y el endpoint no llamarla.
// Ya ha pasado en este proyecto — un arreglo entero que no estaba en el código.
//
// LAS ASERCIONES AFIRMAN EL BUZÓN CONCRETO, no «que no sea el destino». Con la
// versión anterior, una revisión midió CUATRO variantes del defecto que pasaban en
// VERDE: el `from` con `<undefined>`, el `from` sin dirección ninguna, el `from`
// apuntando a un dominio ajeno, y el saneador quitado con un ataque fullwidth. Y el
// `!from.includes(String(to))` se volvía vacuamente cierto con DOS destinatarios,
// porque `String(['a','b'])` es `'a,b'` y eso no aparece en ningún `from`.
const REMITENTE = 'formulario@enerby.dev'

const mirarElAviso = async (etiqueta, nombre, prohibido, debeVerse = 'Ana') => {
  ultimoEnvio = null
  await mandar('Un mensaje para mirar de quién parece venir el aviso.', nombre)
  await esperar(2500)
  const e = ultimoEnvio
  anota(`${etiqueta}: llegó al doble`, Boolean(e), e ? 'con cuerpo JSON' : 'sin cuerpo legible')
  anota(
    `${etiqueta}: sale del buzón de envío`,
    Boolean(e) && String(e.from).includes(`<${REMITENTE}>`),
    `from=${JSON.stringify(e?.from)}`,
  )
  anota(
    `${etiqueta}: NO sale del destino`,
    Boolean(e) && Array.isArray(e.to) && !e.to.some((d) => String(e.from).includes(d)),
    `to=${JSON.stringify(e?.to)}`,
  )
  if (debeVerse) {
    anota(
      `${etiqueta}: dice quién escribió`,
      Boolean(e) && String(e.from).includes(debeVerse),
      `from=${JSON.stringify(e?.from)}`,
    )
  }
  for (const trozo of prohibido) {
    anota(
      `${etiqueta}: sin «${trozo}»`,
      Boolean(e) && !String(e.from).includes(trozo),
      String(e?.from).includes(trozo) ? 'SE COLÓ' : 'saneado',
    )
  }
  return e
}

// El ataque textual directo.
const envio = await mirarElAviso('From', 'Ana <jefe@banco.com>', ['jefe@banco.com'])
// El mismo ataque en fullwidth: no son `<`, `@` ni `.`, así que una lista negra de
// specials los deja pasar y en la bandeja se leen igual.
await mirarElAviso('From fullwidth', 'Ana \uFF1Cjefe\uFF20banco\uFF0Ecom\uFF1E', [
  '\uFF1C',
  '\uFF20',
  '\uFF0E',
])
// Y un encoded-word de RFC 2047, que un cliente conforme DECODIFICA: si sobrevive,
// la bandeja vuelve a mostrar «Ana <jefe@banco.com>» con el saneado hecho.
// Aquí no se comprueba que se lea «Ana»: en el ataque el nombre viaja en base64,
// así que el resultado correcto es precisamente que NO se decodifique.
await mirarElAviso(
  'From encoded-word',
  '=?utf-8?B?QW5hIDxqZWZlQGJhbmNvLmNvbT4=?=',
  ['=?', '?='],
  '',
)

anota(
  'responder va a quien escribió',
  Boolean(envio) && String(envio.reply_to).includes('cableado@example.com'),
  `reply_to=${JSON.stringify(envio?.reply_to)}`,
)

// ── 4 · el visitante NO espera al correo ─────────────────────────────────────
//
// Medido, no afirmado. Con `await` la respuesta tardaba exactamente lo que tardara
// Resend —9 s de Resend eran 9 s de espera— por un mensaje que ya estaba guardado.
// Aquí el doble tarda tres segundos a propósito: si la respuesta también tarda tres,
// es que el `waitUntil` no está haciendo nada.
retraso = 3000
salida = ''
// El DELTA, no el total. La aserción de más abajo era `peticionesAlDoble >= 3`, un
// umbral absoluto, y el bloque 3.5 metió TRES envíos más por delante: el contador
// llegaba a 5 antes de mandar el mensaje lento, así que la condición ya estaba
// satisfecha. Si `waitUntil` perdiera el aviso lento —el defecto exacto que esta
// sección vigila— el gate habría seguido en verde. Lo desactivó un bloque nuevo,
// en silencio, y así es como se pudre un gate: nadie toca la línea que deja de
// medir. Con un delta, añadir secciones no vuelve a apagarlo.
const avisosAntesDelLento = peticionesAlDoble
const t0 = Date.now()
const tercero = await mandar('El tercer mensaje, con un Resend deliberadamente lento.')
const ms = Date.now() - t0
anota(
  'el visitante no espera al correo',
  tercero.estado === 200 && ms < 1500,
  `${(ms / 1000).toFixed(1)}s con un Resend de 3,0s`,
)
// Y el aviso, aunque llegue tarde, llega: `waitUntil` no debe perderlo.
await esperar(4000)
retraso = 0
anota(
  'y el aviso lento igual se intenta',
  peticionesAlDoble > avisosAntesDelLento,
  `${peticionesAlDoble - avisosAntesDelLento} intento(s) nuevo(s) tras el mensaje lento`,
)

// ── 5 · un cuerpo basura NO puede costar un 500 ──────────────────────────────
//
// Medido en producción el 2026-08-27: `curl -X POST /api/contacto` SIN CUERPO
// devolvía HTTP 500 con traza en el log. `readBody` da `undefined` con cuerpo vacío
// y el honeypot lo desreferenciaba sin mirar. Y lo peor no era el 500: esa petición
// —la más barata que existe, cero bytes y sin content-type— esquivaba el
// `avisarUnaVez` que existe justamente para que este endpoint público no sea
// amplificación de logs gratis. Una traza por petición, sin ventana.
for (const [nombre, opciones] of [
  ['sin cuerpo', {}],
  ['cuerpo vacio', { headers: { 'content-type': 'application/json' }, body: '' }],
  ['literal null', { headers: { 'content-type': 'application/json' }, body: 'null' }],
  ['un array', { headers: { 'content-type': 'application/json' }, body: '[]' }],
  ['un numero', { headers: { 'content-type': 'application/json' }, body: '42' }],
  ['json roto', { headers: { 'content-type': 'application/json' }, body: '{sin cerrar' }],
  ['texto plano', { headers: { 'content-type': 'text/plain' }, body: 'hola' }],
]) {
  const r = await fetch(`http://127.0.0.1:${PUERTO_WORKER}/api/contacto`, {
    method: 'POST',
    ...opciones,
  })
  anota(`basura: ${nombre}`, r.status === 400, `HTTP ${r.status} (400 esperado, NUNCA 500)`)
}

// ── 6 · un cuerpo enorme se rechaza ANTES de parsearlo ───────────────────────
//
// `readBody` bufferizaba y parseaba el cuerpo entero como primera instrucción, antes
// del honeypot, de la validación y de Turnstile. Medido en producción: 20 MB se
// parsearon completos y tardaron 1,3 s en ser rechazados, y por el motivo
// equivocado además. Es trabajo regalado a quien lo pida.
{
  const t0 = Date.now()
  const r = await fetch(`http://127.0.0.1:${PUERTO_WORKER}/api/contacto`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      nombre: 'a',
      correo: 'a@b.co',
      mensaje: 'x'.repeat(200_000),
      turnstile: 'x',
    }),
  })
  anota('cuerpo enorme: 413', r.status === 413, `HTTP ${r.status} en ${Date.now() - t0} ms`)
}

// ── 7 · las cabeceras de seguridad, también en lo que responde el WORKER ─────
//
// `_headers` solo lo aplica el manejador de estáticos. Medido en producción: `/`
// llevaba las cinco y `/no-existe` no llevaba ni Permissions-Policy ni COOP — o sea,
// las rutas dinámicas iban con menos protección que las páginas.
//
// CON Host: enerby.dev. El middleware relaja a propósito HSTS, X-Frame-Options y
// COOP fuera de producción (en local no tienen sentido y estorban al devtools);
// medir con 127.0.0.1 comprobaría justo el camino que no se sirve al público.
// `fetch` no deja fijar Host, así que se pide con node:http.
//
// agent: false → una conexión nueva por petición. El agente por defecto de Node
// mantiene las conexiones vivas y reutiliza un socket que workerd ya cerró
// mientras el helper esperaba: ECONNRESET y HTTP 0 en vez del 200/503 real.
const cabecerasDeProduccion = (ruta) =>
  new Promise((listo) => {
    const p = peticionHttp(
      {
        host: '127.0.0.1',
        port: PUERTO_WORKER,
        path: ruta,
        method: 'GET',
        agent: false,
        headers: { host: 'enerby.dev' },
      },
      (r) => {
        r.resume()
        listo(r.headers)
      },
    )
    p.on('error', () => listo({}))
    p.end()
  })

{
  const r = await cabecerasDeProduccion('/no-existe-esta-ruta')
  const exigidas = [
    'content-security-policy',
    'strict-transport-security',
    'x-frame-options',
    'x-content-type-options',
    'referrer-policy',
    'cross-origin-opener-policy',
    'permissions-policy',
  ]
  const faltan = exigidas.filter((h) => !r[h])
  anota(
    'cabeceras en el worker',
    faltan.length === 0,
    faltan.length ? `faltan: ${faltan.join(', ')}` : 'las siete',
  )
}

// ── 7b · la CSP de una respuesta EXITOSA del worker deja funcionar la página ──
//
// Importa porque `/panel` NO está prerrenderizado: lo sirve el worker. Una CSP con
// `script-src 'none'` ahí dejaría el panel sin JavaScript, o sea inservible.
//
// Nitro pone su propia CSP —`script-src 'none'; frame-ancestors 'none'`— en las
// respuestas de ERROR, y ahí está bien: una página de error no necesita ejecutar
// nada. Lo que hay que comprobar es que NO se cuela en las respuestas buenas. La
// primera versión de esta comprobación medía un 404 y daba rojo por eso: medía la
// ruta equivocada, no un defecto.
{
  const r = await fetch(`http://127.0.0.1:${PUERTO_WORKER}/panel`, { redirect: 'manual' })
  const csp = r.headers.get('content-security-policy') ?? ''
  anota(
    'la CSP del panel deja pasar su JS',
    r.status === 200 &&
      csp.includes("script-src 'self'") &&
      csp.includes('challenges.cloudflare.com'),
    `HTTP ${r.status} · ${csp.slice(0, 46)}…`,
  )
}

// ── 8 · nitro.json no se publica ────────────────────────────────────────────
{
  const r = await fetch(`http://127.0.0.1:${PUERTO_WORKER}/nitro.json`)
  anota('nitro.json no se sirve', r.status === 404, `HTTP ${r.status}`)
}

// ── 11 · el tope cuenta lo que LLEGA, no lo que se declara ──────────────────
//
// La primera versión solo miraba `content-length`, y esa cabecera es OPCIONAL en
// HTTP/2 y HTTP/3. Medido: mismo cuerpo, con la cabecera → 413 en 3 ms; con
// `Transfer-Encoding: chunked` → HTTP 200 y fila escrita en la base, también con 60
// MB. El tope solo protegía del atacante que se autodelata.
//
// `fetch` con un ReadableStream manda chunked y NO pone content-length: es la única
// forma de ejercitar el camino que estaba abierto.
{
  const grande = 'x'.repeat(200_000)
  const flujo = new ReadableStream({
    start(c) {
      c.enqueue(
        new TextEncoder().encode(
          JSON.stringify({
            nombre: 'a',
            correo: 'a@b.co',
            mensaje: grande,
            turnstile: 'x',
          }),
        ),
      )
      c.close()
    },
  })
  const r = await fetch(`http://127.0.0.1:${PUERTO_WORKER}/api/contacto`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: flujo,
    duplex: 'half',
  })
  anota('cuerpo enorme sin content-length', r.status === 413, `HTTP ${r.status}`)
}

// ── 12 · `origen` e `ip_pais` llegan ACOTADOS a la base ─────────────────────
//
// Iban crudos de la cabecera al INSERT mientras todo lo demás tenía tope, y `origen`
// ni siquiera se lee en el panel: peso muerto elegido por quien envía. Se comprueba
// EN LA BASE, no en la respuesta, porque el defecto vivía ahí.
{
  await fetch(`http://127.0.0.1:${PUERTO_WORKER}/api/contacto`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      referer: `https://x.example/${'A'.repeat(20_000)}`,
    },
    body: JSON.stringify({
      nombre: 'Cableado',
      correo: 'c@example.com',
      mensaje: 'Comprobacion de que el referer llega acotado a la base de datos.',
      turnstile: 'lo-que-sea',
    }),
  })
  const consulta = spawnSync(
    'pnpm',
    [
      'exec',
      'wrangler',
      'd1',
      'execute',
      'enerby-contacto',
      '--local',
      '--json',
      '--command',
      // La ÚLTIMA fila, no el máximo de la tabla: la base local sobrevive entre
      // ejecuciones, así que con `MAX` una fila contaminada de una corrida anterior
      // deja este gate en rojo para siempre. Lo descubrí probándolo en rojo.
      'SELECT LENGTH(origen) AS n FROM mensajes ORDER BY id DESC LIMIT 1',
    ],
    { encoding: 'utf8' },
  )
  const largo = Number((consulta.stdout.match(/"n":\s*(\d+)/) ?? [])[1] ?? -1)
  anota(
    'el referer llega acotado',
    largo >= 0 && largo <= 300,
    `largo de origen en la ultima fila: ${largo}`,
  )
}

// ── 13 · un JWT con firma basura cuesta un 401, no un 500 ───────────────────
//
// El JWKS de Access es PÚBLICO, así que un `kid` real es trivial de conseguir. Con
// el decode de la firma fuera del try/catch, `atob` lanzaba y el 401 se convertía en
// 500 con traza. Aquí basta un `kid` cualquiera: el camino que se prueba es que
// ninguna forma de token roto escale por encima de un 401.
// El `kid` se saca del JWKS REAL, que es público. Con uno inventado el código corta
// en `if (!clave) return null` y NUNCA llega a la línea de la firma — que es
// justamente la que se quiere vigilar. Probado: con `kid: "abc"` este gate seguía
// verde con el `try/catch` quitado, o sea que no vigilaba nada.
const jwks = await fetch(`https://${DOMINIO_ACCESS}/cdn-cgi/access/certs`)
  .then((r) => r.json())
  .catch(() => null)
const kidReal = jwks?.keys?.[0]?.kid
anota(
  'el JWKS de Access responde',
  Boolean(kidReal),
  kidReal ? `kid ${kidReal.slice(0, 12)}…` : 'sin claves',
)

const cabeceraConKidReal = Buffer.from(
  JSON.stringify({ alg: 'RS256', kid: kidReal ?? 'abc' }),
).toString('base64url')
const cargaCualquiera = Buffer.from(JSON.stringify({ aud: 'x' })).toString('base64url')

for (const [nombre, jwt] of [
  // ÉSTE es el que importa: kid real, así que llega hasta el decode de la firma.
  ['kid REAL + firma no-base64', `${cabeceraConKidReal}.${cargaCualquiera}.!!!!`],
  ['kid real + firma vacía', `${cabeceraConKidReal}.${cargaCualquiera}.`],
  ['firma no-base64', 'eyJhbGciOiJSUzI1NiIsImtpZCI6ImFiYyJ9.eyJhdWQiOiJ4In0.!!!!'],
  ['alg none', 'eyJhbGciOiJub25lIiwia2lkIjoiYWJjIn0.eyJhdWQiOiJ4In0.'],
  ['cabecera rota', '!!!.eyJhdWQiOiJ4In0.abc'],
  ['dos partes', 'eyJhbGciOiJSUzI1NiJ9.eyJhdWQiOiJ4In0'],
]) {
  const r = await fetch(`http://127.0.0.1:${PUERTO_WORKER}/panel/api/mensajes`, {
    headers: { 'cf-access-jwt-assertion': jwt },
  })
  anota(`jwt ${nombre}`, r.status !== 500, `HTTP ${r.status} (nunca 500)`)
}

// ── 10 · el 404 que ve un visitante es del SITIO, no de fábrica ───────────────
//
// Antes no había `app/error.vue`, así que quien llegaba por un enlace viejo o una
// URL mal tecleada aterrizaba en la pantalla del framework: en INGLÉS dentro de un
// documento con lang="es", con «Nuxt» en el título de la pestaña, sin cabecera ni
// pie y con un único enlace de salida.
//
// Se pide con `Accept: text/html` porque Nitro negocia por contenido: sin esa
// cabecera devuelve JSON, y comprobar el JSON no dice nada de lo que ve una persona.
{
  const r = await fetch(`http://127.0.0.1:${PUERTO_WORKER}/no-existe-esta-pagina`, {
    headers: { accept: 'text/html' },
  })
  const html = await r.text()
  const salidas = [...new Set(html.match(/href="(\/[a-z/]*)"/g) ?? [])]
  // Se afirma algo que SOLO tiene la página propia. `!html.includes('Nuxt')` era
  // cierto en los dos mundos —el framework escribe `__NUXT__` y `_nuxt`, nunca
  // «Nuxt» con mayúscula— así que borrando `app/error.vue` esta comprobación seguía
  // en verde: vigilaba exactamente la regresión que no podía ver.
  anota(
    '404: es del sitio',
    r.status === 404 && /Esta página no existe/.test(html) && /Ir al inicio/.test(html),
    `HTTP ${r.status}`,
  )
  anota('404: en español', /lang="es"/.test(html) && /no existe/i.test(html), 'lang y texto')
  anota('404: da por dónde salir', salidas.length >= 3, `${salidas.length} enlaces`)
  anota('404: no se indexa', /noindex/.test(html), 'robots noindex')
}

// ── 14 · el estado de las integraciones, tras Access ────────────────────────
//
// Responde a la pregunta que hasta ahora solo se podía contestar rompiendo algo:
// «¿el token que acabo de rotar funciona?». Aquí se comprueba lo que importa del
// endpoint: que esté DETRÁS de Access —el detalle de un fallo dice qué le falta a
// cada credencial, y eso no es público— y que no reviente sin credenciales.
{
  const sinAcceso = await fetch(`http://127.0.0.1:${PUERTO_WORKER}/panel/api/salud`)
  anota('salud: no es pública', sinAcceso.status !== 200, `HTTP ${sinAcceso.status} sin Access`)
}

// ── 15 · el tipo elegido llega TAL CUAL a la base ──────────────────────────
//
// Había dos listas de tipos que no coincidían: el `<select>` manda `web`, `auto` y
// `perf`, y el endpoint aceptaba `sitio`, `automatizacion` y `rendimiento`. Tres de
// las seis opciones caían en «otro» sin que nada fallara, en la base y en el aviso.
// Se comprueba EN LA BASE porque ahí es donde el dato se perdía.
{
  await fetch(`http://127.0.0.1:${PUERTO_WORKER}/api/contacto`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      nombre: 'Cableado',
      correo: 'c@example.com',
      tipo: 'web',
      mensaje: 'Comprobacion de que el tipo elegido llega tal cual a la base.',
      turnstile: 'lo-que-sea',
    }),
  })
  const consulta = spawnSync(
    'pnpm',
    [
      'exec',
      'wrangler',
      'd1',
      'execute',
      'enerby-contacto',
      '--local',
      '--json',
      '--command',
      'SELECT tipo FROM mensajes ORDER BY id DESC LIMIT 1',
    ],
    { encoding: 'utf8' },
  )
  const guardado = (consulta.stdout.match(/"tipo":\s*"([^"]+)"/) ?? [])[1] ?? '?'
  anota(
    'el tipo elegido no se pierde',
    guardado === 'web',
    `se guardó «${guardado}» (se eligió «web»)`,
  )
}

// ── N · EL CENTINELA DE BASE: un preview NO escribe en la de producción ──────
//
// Este es el gate del hallazgo más serio de todos, y el único que no se puede
// arreglar con configuración. El entorno preview de Pages compartía `database_id`
// con producción; se separó por API y en `wrangler.toml`, y SE DESHIZO SOLO
// dieciséis minutos después, al empujar otra rama. Pages deriva la configuración
// del `wrangler.toml` de la rama que construye, así que cualquier rama que no
// declare `[env.preview]` devuelve preview a la base real.
//
// Lo único que ningún push puede deshacer es que la BASE diga quién es. Aquí se
// comprueba en workerd de verdad, con el host `127.0.0.1` —que no es producción—
// y cambiando la marca de la base debajo del worker.
const marcar = (valor) =>
  spawnSync(
    'pnpm',
    [
      'exec',
      'wrangler',
      'd1',
      'execute',
      'enerby-contacto',
      '--local',
      '--command',
      `INSERT INTO meta (clave,valor) VALUES ('entorno','${valor}') ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor`,
    ],
    { encoding: 'utf8' },
  ).status === 0

// La base marcada como la de PRODUCCIÓN, atendiendo en un host que no lo es.
anota('se pudo marcar la base', marcar('produccion'), 'meta.entorno = produccion')
salida = ''
const contraProduccion = await mandar('Un preview intentando escribir en la base real.')
// ═══ SE ESPERA A QUE APAREZCA, NO UN RATO FIJO ═══
//
// `wrangler pages dev` vuelca el log del worker con retraso, así que sin esperar
// la comprobación de abajo mide el buffer vacío y no el silencio del código.
//
// Pero esperar 2 s FIJOS convertía este gate en una moneda al aire: pasaba en
// local siempre y falló en un runner de GitHub —«y el log DICE cuál de los dos
// casos es MAL calló»— con el código exactamente igual y correcto. Un gate que
// falla por la velocidad de la máquina se acaba re-lanzando por costumbre, y a
// partir de ahí ya no informa de nada.
//
// Se sondea hasta 15 s y se sale en cuanto la línea está: en local termina en el
// primer sondeo, y en un runner lento espera lo que haga falta en vez de mentir.
for (let i = 0; i < 150 && !/NO se escribió/.test(salida); i++) await esperar(100)
anota(
  'un preview NO escribe en producción',
  contraProduccion.estado === 503,
  `HTTP ${contraProduccion.estado} (503 esperado, NUNCA 200)`,
)
anota(
  'y el log DICE cuál de los dos casos es',
  /NO se escribió: un despliegue de preview/.test(salida),
  /NO se escribió/.test(salida) ? 'motivo presente' : 'calló',
)

// Y con la marca correcta vuelve a escribir: un centinela que bloquea siempre
// pasaría la prueba de arriba sin servir para nada.
marcar('preview')
const contraPreview = await mandar('El mismo preview contra su propia base.')
anota(
  'y con su propia base sí escribe',
  contraPreview.estado === 200,
  `HTTP ${contraPreview.estado}`,
)

// ── LA RAMA DE PRODUCCIÓN, QUE ES LA QUE MÁS DAÑO PUEDE HACER ────────────────
//
// Todo lo de arriba manda a `127.0.0.1`, que nunca es producción: ninguna
// comprobación ejercitaba `esProduccion === true`. Y esa es justo la propiedad que
// el diseño declara más importante — «tumbar el formulario real por un centinela
// sería peor que el problema que evita». Se midió: cambiando la detección de host
// a `false`, o sea con producción sin reconocerse a sí misma y TODO visitante
// recibiendo 503, `just cableado` decía «TODO OK» y `just probar` 103/103.
//
// Hace falta `node:http` porque `fetch` no deja fijar la cabecera `Host`.
const comoProduccion = (mensaje) =>
  new Promise((listo) => {
    const cuerpo = JSON.stringify({
      nombre: 'Cableado',
      correo: 'cableado@example.com',
      mensaje,
      turnstile: 'lo-que-sea-el-secreto-de-prueba-acepta',
    })
    const p = peticionHttp(
      {
        host: '127.0.0.1',
        port: PUERTO_WORKER,
        path: '/api/contacto',
        method: 'POST',
        // Conexión nueva por petición: ver el comentario de cabecerasDeProduccion.
        agent: false,
        headers: {
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(cuerpo),
          // Lo único que cambia respecto a `mandar`: el worker se cree producción.
          host: 'enerby.dev',
        },
      },
      (r) => {
        r.resume()
        r.on('end', () => listo(r.statusCode))
      },
    )
    p.on('error', () => listo(0))
    p.end(cuerpo)
  })

marcar('produccion')
const prodConSuBase = await comoProduccion('Producción escribiendo en su propia base.')
anota(
  'producción NO se tumba por el centinela',
  prodConSuBase === 200,
  `HTTP ${prodConSuBase} con Host: enerby.dev y meta=produccion (200 esperado)`,
)

// Y el caso inequívoco al revés: producción apuntada a la base de preview. Ahí sí
// se planta, porque significa mensajes de clientes cayendo en una base de usar y
// tirar — y callar sería peor que fallar.
marcar('preview')
const prodConBaseAjena = await comoProduccion('Producción apuntada a la base de preview.')
anota(
  'pero SÍ se planta con la base equivocada',
  prodConBaseAjena === 503,
  `HTTP ${prodConBaseAjena} con Host: enerby.dev y meta=preview (503 esperado)`,
)

// ── Y EL OTRO ESCRITOR: el panel se olvidaba de la puerta ────────────────────
//
// `/panel/api/leido` hace un UPDATE sobre la MISMA base y no pasaba por el
// centinela. Medido: con el binding en la base real y sirviendo desde un host que
// no es producción, `/api/contacto` daba 503 y el panel devolvía 200 marcando como
// leída la fila de un cliente. Era la mitad de las escrituras por fuera.
marcar('produccion')
const marcarLeido = () =>
  fetch(`http://127.0.0.1:${PUERTO_WORKER}/panel/api/leido`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${TOKEN_DE_PANEL}`,
    },
    body: JSON.stringify({ id: 1, leido: true }),
  })

const panelContraAjena = await marcarLeido()
anota(
  'el panel tampoco escribe en la base ajena',
  // Tiene que ser 503 y NO un 401: un 401 significaría que lo paró Access antes de
  // llegar a la puerta, y entonces este gate pasaría igual con la puerta quitada.
  panelContraAjena.status === 503,
  `HTTP ${panelContraAjena.status} (503 esperado; un 401 querría decir que lo paró Access)`,
)

// Y con la base correcta el panel sigue funcionando: una puerta que bloquea siempre
// pasaría la comprobación de arriba sin servir para nada.
marcar('preview')
const panelContraLaSuya = await marcarLeido()
anota(
  'y con su propia base el panel sí escribe',
  panelContraLaSuya.status === 200,
  `HTTP ${panelContraLaSuya.status}`,
)

// ── EL PANEL CARGA TODO LO QUE HAY, NO SOLO LO QUE ENTIENDE ─────────────────
//
// `/panel/api/contenido` servía la lista ya filtrada por el contrato, y el panel
// republica lo que carga: una ficha que no validara desaparecía del repositorio en
// el siguiente «Publicar», en silencio.
//
// Se comprueba POR COMPORTAMIENTO y no leyendo el fuente. Había una prueba que
// afirmaba sobre el texto del archivo, y una revisión la rodeó cambiando UNA
// palabra: `import { proyectos as proyectosCrudos }` seguía casando el patrón y
// devolvía la lista filtrada otra vez. Un gate que se esquiva con un alias no es
// un gate, es un comentario que se ejecuta.
const contenido = await fetch(`http://127.0.0.1:${PUERTO_WORKER}/panel/api/contenido`, {
  headers: { authorization: `Bearer ${TOKEN_DE_PANEL}` },
})
const servido = contenido.ok ? await contenido.json() : null
const enDisco = JSON.parse(readFileSync('content/proyectos.json', 'utf8'))
anota(
  'el panel carga TODAS las fichas del archivo',
  Boolean(servido) &&
    Array.isArray(servido.proyectos) &&
    servido.proyectos.length === enDisco.length,
  `sirve ${servido?.proyectos?.length ?? '?'} de ${enDisco.length} que hay en el archivo`,
)
// Y el CV POR ARCHIVO, crudo: publicar borraría las claves que el formulario no
// conozca. Se compara cada documento con su archivo; si el endpoint reconstruyera
// o filtrara, la primera clave perdida saldría aquí.
const esCvDisco = JSON.parse(readFileSync('content/cv/es.json', 'utf8'))
const enCvDisco = JSON.parse(readFileSync('content/cv/en.json', 'utf8'))
const mismoJson = (a, b) => JSON.stringify(a) === JSON.stringify(b)
anota(
  'el panel publica en develop, no en main',
  servido?.rama === 'develop',
  `rama de publicación: ${servido?.rama ?? '?'}`,
)
anota(
  'y el CV crudo de cada idioma',
  Boolean(servido?.cv) &&
    mismoJson(servido.cv.es, esCvDisco) &&
    mismoJson(servido.cv.en, enCvDisco),
  `sirve es:[${Object.keys(servido?.cv?.es ?? {}).join(', ')}] · en:[${Object.keys(servido?.cv?.en ?? {}).join(', ')}]`,
)

// ── PUBLICAR NO PUEDE BORRAR UN BLOQUE DEL CV EN SILENCIO ───────────────────
//
// El CV declara qué destaca POR SLUG, y la hoja resuelve cada uno contra los
// proyectos con un `.filter((d) => d.p !== undefined)`: el destacado cuyo proyecto
// ya no existe desaparece SIN RUIDO. Publicar salía verde, el CI salía verde, y el
// CV publicado perdía una sección entera hasta que alguien abría el PDF.
//
// El camino no es hipotético: el commit 1e54214 («se elimino Pikando y
// VideoGeniusAI») es esa operación hecha desde el panel. Se salvó por suerte,
// porque ninguno de esos dos slugs estaba en `destacados`.
const publicarCrudo = (cuerpo) =>
  fetch(`http://127.0.0.1:${PUERTO_WORKER}/panel/api/publicar`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${TOKEN_DE_PANEL}`,
    },
    body: JSON.stringify(cuerpo),
  })

// La punta y las huellas que manda el panel. Aquí no hay GitHub detrás (ni token),
// así que la rama no se consulta: sin token, el endpoint responde 503 después de
// validar el cuerpo. Las huellas son las REALES que sirve el panel (incluida la
// del EN, que desde CV-16 es una dependencia de lo que se publica); una huella
// inventada ya no representa lo que el panel manda.
const BASE_SHA = 'a'.repeat(40)
const HUELLAS = servido?.huellas ?? {
  'content/proyectos.json': '0'.repeat(64),
  'content/cv/es.json': '0'.repeat(64),
  'content/cv/en.json': '0'.repeat(64),
}
const publicar = (cuerpo) => publicarCrudo({ baseSha: BASE_SHA, huellas: HUELLAS, ...cuerpo })

// Los documentos REALES, para armar casos completos. Desde CV-04 el panel valida
// con el contrato de la app (`cargarCV`), no con una copia más floja: un fixture
// a medias ya no representa lo que el panel carga de verdad.
const cvArchivo = {
  es: JSON.parse(readFileSync('content/cv/es.json', 'utf8')),
  en: JSON.parse(readFileSync('content/cv/en.json', 'utf8')),
}
const clonar = (valor) => JSON.parse(JSON.stringify(valor))
/** El par real con los cambios que pida cada caso, por idioma. */
const cvBase = (cambios = {}) => {
  const par = clonar(cvArchivo)
  for (const idioma of ['es', 'en']) Object.assign(par[idioma], cambios[idioma] ?? {})
  return par
}

// ── UN SOLO CONTRATO: lo que publica es lo que se pinta ─────────────────────
//
// `validarProyectos` daba mensajes por campo pero era MÁS FLOJO que `esProyecto`,
// que es quien decide si un proyecto existe para el resto del sitio. Una revisión
// midió seis formas de colarse —`stack: []`, `aporte: []`, `aporte: ['']`,
// `aporte: [123]`, `repo: 123`, `demo: null`— que pasaban la validación, llegaban
// al commit, y luego DESAPARECÍAN del sitio y del CV con el build en verde. Y todas
// alcanzables desde la UI: el «×» de una lista la deja vacía.
const fichaBase = {
  slug: 'prueba-de-contrato',
  nombre: 'Prueba',
  resumen: 'r',
  problema: 'p',
  aporte: ['algo'],
  stack: ['algo'],
  estado: 'activo',
  categoria: 'software',
  anio: '2026',
  clave: 'x/y',
}
// Los proyectos REALES van delante y no se manda CV: desde CV-16 el EN no se
// edita desde el panel, y un EN cambiado da 400 ANTES de mirar la ficha. Con la
// lista completa, `validarDestacados` encuentra todos los slugs del CV real y el
// único motivo posible de un 400 es el contrato de la ficha que se añade.
for (const [comoRompe, parche] of [
  ['stack vacío', { stack: [] }],
  ['aporte vacío', { aporte: [] }],
  ['aporte con línea en blanco', { aporte: [''] }],
  ['aporte no textual', { aporte: [123] }],
  ['repo no textual', { repo: 123 }],
  ['demo nulo', { demo: null }],
  // La categoría decide en qué mitad del portafolio sale la pieza. Sin ella no
  // aparecería en ninguna de las dos secciones: invisible, sin que nada falle.
  ['sin categoría', { categoria: undefined }],
  ['categoría inventada', { categoria: 'movil' }],
]) {
  const r = await publicar({ proyectos: [...enDisco, { ...fichaBase, ...parche }] })
  const texto = await r.text()
  anota(
    `contrato: ${comoRompe}`,
    r.status === 400,
    `HTTP ${r.status} (400 esperado; un 503 significa que llegó al commit)`,
  )
  // Y que el mensaje señale el CAMPO. Los de la categoría caían en el genérico, que
  // enumera tres causas —«qué hice», «stack», un enlace— y ninguna era la real:
  // mandaba a mirar donde no estaba el problema.
  if (comoRompe.includes('categor')) {
    anota(
      `contrato: ${comoRompe} lo DICE`,
      /categoria/.test(texto),
      texto.replace(/\s+/g, ' ').slice(0, 90),
    )
  }
}
// El control: la misma ficha SIN romper pasa la validación y falla después, en el
// commit, por no haber token de GitHub. Sin esto, un validador que rechazara todo
// pasaría las seis comprobaciones de arriba.
const fichaSana = await publicar({ proyectos: [...enDisco, fichaBase] })
anota(
  'contrato: una ficha sana SÍ pasa',
  fichaSana.status !== 400,
  `HTTP ${fichaSana.status} (cualquier cosa menos 400)`,
)

// Ni una ficha que no es una ficha: `[null]` entraba al bucle de validación y
// reventaba con un 500, en el mismo endpoint que acaba de recibir el tratamiento
// «400 esperado, NUNCA 500» para los destacados.
for (const [comoEs, lista] of [
  ['nulo', [null]],
  ['número', [7]],
  ['cadena', ['x']],
  ['lista anidada', [[]]],
]) {
  const r = await publicar({ proyectos: lista })
  anota(`ficha basura: ${comoEs}`, r.status === 400, `HTTP ${r.status} (400 esperado, NUNCA 500)`)
}

// Y el cuerpo basura no puede costar un 500, igual que en el formulario público.
//
// La basura va SOLO en el ES: el EN es el vigente y no se toca. Así el 400 solo
// puede venir de la forma del ES (`cargarCV`), no de un EN cambiado ni de la
// pareja de idiomas, y el caso mide lo que dice medir.
for (const [comoEs, destacados] of [
  ['objeto', {}],
  ['número', 7],
  ['lista con nulos', [null]],
  ['cadena', 'abc'],
]) {
  const r = await publicar({
    cv: cvBase({ es: { destacados } }),
  })
  anota(
    `destacados basura: ${comoEs}`,
    r.status === 400,
    `HTTP ${r.status} (400 esperado, NUNCA 500)`,
  )
}

// ── SIN PUNTA DE RAMA NO SE PUBLICA ─────────────────────────────────────────
//
// `baseSha` es obligatorio a propósito: un valor por defecto («la punta actual»)
// haría que la comprobación de concurrencia siempre coincidiera, o sea, decoración.
// Estas dos puertas se miden sin token porque son validación del cuerpo.
const sinBase = await publicarCrudo({
  cv: clonar(cvArchivo),
  huellas: HUELLAS,
})
const textoSinBase = await sinBase.text()
anota(
  'publicar sin baseSha se RECHAZA',
  sinBase.status === 400 && /baseSha/.test(textoSinBase),
  `HTTP ${sinBase.status} (400 esperado; sin punta no se comprueba la rama)`,
)

const sinHuellas = await publicarCrudo({
  cv: clonar(cvArchivo),
  baseSha: BASE_SHA,
})
const textoSinHuellas = await sinHuellas.text()
anota(
  'publicar sin huellas se RECHAZA',
  sinHuellas.status === 400 && /huellas/.test(textoSinHuellas),
  `HTTP ${sinHuellas.status} (400 esperado)`,
)

// ── EL CV QUE SE PUBLICA TIENE QUE ESTAR ENTERO Y EMPAREJADO ────────────────
//
// El ES es la única fuente editable del panel; el EN lo escribe el pipeline y
// publicar exige que sea exactamente el vigente. Aun así el endpoint comprueba
// que los dos idiomas cuenten lo mismo: un ES con un destacado de más y un EN
// viejo desplegaría un CV incoherente (Pages ejecuta `pnpm run build`, no
// `just ci`, así que la prueba que compara los dos idiomas se pondría roja
// DESPUÉS del despliegue).
//
// Cada caso parte del par REAL y cambia solo el ES: si se cambiara el EN, el 400
// vendría del guardia del EN de solo lectura y el gate dejaría de medir lo que
// dice medir.
const cvSoloEs = (cambios) => cvBase({ es: cambios })

// ── UN SOLO IDIOMA NO PUEDE BORRAR EL OTRO ──────────────────────────────────
//
// El editor cuelga de `cv[idioma]`, así que un cuerpo con solo ES no significa
// «lo demás no cambió»: si se escribiera tal cual, EN desaparecería del
// repositorio. Se rechaza, y con el mismo criterio una clave de primer nivel que
// no sea un idioma (se perdería al regenerar el agregado exacto).
for (const [nombre, cuerpo] of [
  ['solo ES', { cv: { es: clonar(cvArchivo.es) } }],
  ['solo EN', { cv: { en: clonar(cvArchivo.en) } }],
  ['un tercer idioma', { cv: { ...clonar(cvArchivo), fr: clonar(cvArchivo.en) } }],
]) {
  const r = await publicar(cuerpo)
  anota(
    `CV: ${nombre} se RECHAZA`,
    r.status === 400,
    `HTTP ${r.status} (400 esperado; un commit borraría el otro idioma)`,
  )
}

for (const [comoRompe, cuerpo] of [
  [
    'destacado sin prosa',
    cvSoloEs({
      destacados: cvArchivo.es.destacados.map((d, i) => (i === 0 ? { ...d, lineas: [''] } : d)),
    }),
  ],
  [
    'destacado sin la clave lineas',
    cvSoloEs({
      destacados: cvArchivo.es.destacados.map((d, i) => (i === 0 ? { slug: d.slug } : d)),
    }),
  ],
  [
    'destacado repetido',
    cvSoloEs({
      destacados: [
        cvArchivo.es.destacados[0],
        { ...cvArchivo.es.destacados[1], slug: cvArchivo.es.destacados[0].slug },
        ...cvArchivo.es.destacados.slice(2),
      ],
    }),
  ],
  ['idiomas desparejados', cvSoloEs({ destacados: cvArchivo.es.destacados.slice(1) })],
  [
    'cursos desparejados',
    cvSoloEs({
      cursos: [...(cvArchivo.es.cursos ?? []), { titulo: 'X', emisor: 'Y', periodo: '2026' }],
    }),
  ],
]) {
  const r = await publicar({ cv: cuerpo })
  anota(
    `CV: ${comoRompe}`,
    r.status === 400,
    `HTTP ${r.status} (400 esperado; un 503 significa que llegó al commit)`,
  )
}

// El control: un CV entero y emparejado pasa la validación y falla después, en el
// commit, por no haber token de GitHub.
const cvSano = await publicar({ cv: clonar(cvArchivo) })
anota(
  'CV: uno entero SÍ pasa',
  cvSano.status !== 400,
  `HTTP ${cvSano.status} (cualquier cosa menos 400)`,
)

// El destacado real que se queda sin su ficha en la lista publicada: es el
// camino de verdad (un proyecto borrado), y el EN no se toca.
const slugFantasma = cvArchivo.en.destacados[0]?.slug
const conSlugFantasma = await publicar({
  proyectos: enDisco.filter((p) => p.slug !== slugFantasma),
})
const textoFantasma = await conSlugFantasma.text()
anota(
  'un destacado sin proyecto se RECHAZA',
  conSlugFantasma.status === 400,
  `HTTP ${conSlugFantasma.status} (400 esperado, NUNCA un commit)`,
)
anota(
  'y el error dice cuál y qué hay',
  // Debe decir CUÁL falla, QUÉ pasaría si se publicara, y qué hacer al respecto.
  // Un «no válido» a secas obliga a adivinar cuál de los destacados es.
  new RegExp(slugFantasma).test(textoFantasma) &&
    /isponibles/.test(textoFantasma) &&
    /desaparecer/.test(textoFantasma),
  textoFantasma.slice(0, 110),
)

// El control que le da dientes: con un slug que SÍ existe, la validación pasa y el
// fallo llega más tarde y por otro motivo (no hay token de GitHub en el cableado).
// Sin este caso, una validación que rechazara todo pasaría la prueba de arriba.
const conSlugReal = await publicar({ proyectos: enDisco, cv: clonar(cvArchivo) })
anota(
  'y un destacado real SÍ pasa la validación',
  conSlugReal.status !== 400,
  `HTTP ${conSlugReal.status} (cualquier cosa menos 400: llegó hasta el commit)`,
)

// ── CONCURRENCIA: SE CLASIFICA, NO SE DECLARA VERDE ─────────────────────────
//
// Dos publicaciones con el mismo baseSha: la primera debe ganar y la segunda
// recibir 409 sin pisar el commit de la primera. Aquí NO se puede medir: el
// cableado no tiene token de GitHub, así que el endpoint contesta 503 antes de
// mirar la rama. Se deja escrito y clasificado para que la ausencia se lea como
// BLOQUEADO y no se confunda con un verde. La lógica sí se prueba, con un GitHub
// falso en memoria, en pruebas/publicacion.test.ts.
anotaBloqueado(
  'concurrencia: la segunda es 409',
  'sin token de GitHub en el cableado; cubierta en pruebas/publicacion.test.ts',
)

limpiar()
const resumen =
  fallos > 0
    ? `\nCABLEADO: ${fallos} PROBLEMAS`
    : bloqueados > 0
      ? `\nCABLEADO: sin fallos, ${bloqueados} BLOQUEADO(S) por infraestructura (NO verdes)`
      : '\nCABLEADO: TODO OK'
console.log(resumen)
process.exit(fallos === 0 ? 0 : 1)
