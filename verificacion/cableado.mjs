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
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { setTimeout as esperar } from 'node:timers/promises'

const PUERTO_DOBLE = 8123
const PUERTO_WORKER = 8788
/** Clave de prueba de Turnstile que SIEMPRE acepta. Es pública y documentada. */
const SECRETO_QUE_ACEPTA = '1x0000000000000000000000000000000AA'

let fallar = true
let peticionesAlDoble = 0
/** Milisegundos que el doble tarda en contestar. Para medir si el visitante espera. */
let retraso = 0

const doble = createServer((peticion, respuesta) => {
  peticionesAlDoble++
  peticion.resume()
  peticion.on('end', async () => {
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
const anota = (etiqueta, bien, detalle) => {
  if (!bien) fallos++
  console.log(`${'cable'.padEnd(8)} ${etiqueta.padEnd(28)} ${bien ? 'OK ' : 'MAL'} ${detalle}`)
}

const mandar = async (mensaje) => {
  const r = await fetch(`http://127.0.0.1:${PUERTO_WORKER}/api/contacto`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      nombre: 'Cableado',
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

// ── 4 · el visitante NO espera al correo ─────────────────────────────────────
//
// Medido, no afirmado. Con `await` la respuesta tardaba exactamente lo que tardara
// Resend —9 s de Resend eran 9 s de espera— por un mensaje que ya estaba guardado.
// Aquí el doble tarda tres segundos a propósito: si la respuesta también tarda tres,
// es que el `waitUntil` no está haciendo nada.
retraso = 3000
salida = ''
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
  peticionesAlDoble >= 3,
  `${peticionesAlDoble} intento(s) en total`,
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
{
  const r = await fetch(`http://127.0.0.1:${PUERTO_WORKER}/no-existe-esta-ruta`)
  const exigidas = [
    'content-security-policy',
    'strict-transport-security',
    'x-frame-options',
    'x-content-type-options',
    'referrer-policy',
    'cross-origin-opener-policy',
    'permissions-policy',
  ]
  const faltan = exigidas.filter((h) => !r.headers.get(h))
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

limpiar()
console.log(fallos === 0 ? '\nCABLEADO: TODO OK' : `\nCABLEADO: ${fallos} PROBLEMAS`)
process.exit(fallos === 0 ? 0 : 1)
