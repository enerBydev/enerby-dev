/**
 * La prueba de fiabilidad del recorrido: N repeticiones del payload, y una mutación.
 *
 * ═══ QUÉ PROBLEMA CIERRA ═══
 *
 * El recorrido fallaba de vez en cuando con `NUXT_E7002` («Cannot load payload»)
 * en la parte móvil, sin un solo 404 en el servidor. La causa está documentada en
 * `verificacion/recorrido.mjs`: una navegación nueva cancela los `fetch` de
 * `_payload.json` que siguen en vuelo, y Nuxt lo reporta como error de consola.
 *
 * ═══ POR QUÉ HACE FALTA UN RETRASO CONTROLADO ═══
 *
 * La carrera dura milisegundos en una máquina ociosa: repetir el recorrido normal
 * diez veces puede no cazar nada y daría un falso «está arreglado». Aquí el
 * servidor retrasa UN payload concreto (`DELAY_RUTA`) lo justo para que la
 * siguiente navegación lo pille en vuelo. No cambia lo que se mide, solo ensancha
 * la ventana donde el defecto vive.
 *
 * ═══ QUÉ EXIGE ═══
 *
 *   modo carrera (por defecto)  las N repeticiones verdes: sin NUXT_E7002, sin
 *                               payloads rotos y la línea «móvil» en OK.
 *   DELAY=0 (modo natural)      lo mismo, sin retraso artificial: mide la tasa
 *                               real del flake, no la sensibilidad del banco.
 *   MUTAR=404                   payload ausente de verdad: el recorrido TIENE
 *                               que ponerse rojo y decir qué payload faltó.
 *   MUTAR=reset                 el servidor corta la conexión a media respuesta:
 *                               también tiene que ponerse rojo.
 *   MUTAR=sin-espera            MUTACIÓN DEL ARNÉS: se copia recorrido.mjs a un
 *                               temporal con la espera neutralizada y el banco
 *                               TIENE que cazarla (rojo de móvil, E7002 o
 *                               payload roto). Si la copia mutada sale verde, el
 *                               banco no prueba nada y sale en rojo.
 *
 * La mutación es la mitad que importa: una espera que se traga los fallos reales
 * deja el gate verde para siempre, y eso es peor que el flake.
 *
 *   nix develop -c node verificacion/payload-reps.mjs
 *   DELAY=0 nix develop -c node verificacion/payload-reps.mjs
 *   MUTAR=404 nix develop -c node verificacion/payload-reps.mjs
 *   MUTAR=sin-espera nix develop -c node verificacion/payload-reps.mjs
 *
 * Necesita `dist/` construido y el mismo entorno que `just recorrido`
 * (PLAYWRIGHT_BROWSERS_PATH, PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS).
 */
import { spawn } from 'node:child_process'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join, normalize } from 'node:path'

const DIST = process.env.DIST || './dist'
const PUERTO = Number(process.env.PUERTO || 8098)
const BASE = `http://127.0.0.1:${PUERTO}`
const MOTOR = process.env.MOTOR || 'firefox'
const MUTAR = process.env.MUTAR || ''
const MUTAR_RUTA = process.env.MUTAR_RUTA || '/cv/en/_payload.json'
// En la mutación del arnés se repite hasta cazarla: un no-op rojo es determinista,
// pero la carrera que destapa depende de la carga, así que una sola vuelta podría
// dar un falso «no se cazó».
const REPS = Number(process.env.REPS || (MUTAR === 'sin-espera' ? 3 : MUTAR ? 1 : 10))
// El payload que se retrasa en el modo carrera. /servicios se precarga al abrir
// el menú móvil y no se navega en este tramo, así que la petición queda en vuelo
// justo antes de las navegaciones que la abortaban, y el retraso no altera
// ninguna comprobación que dependa de llegar a esa ruta.
// `??` y no `||`: DELAY=0 es el modo natural (sin retraso), y con `||` el cero
// se convertiría en 1500 sin avisar.
const DELAY = Number(process.env.DELAY ?? 1500)
const DELAY_RUTA = process.env.DELAY_RUTA || '/servicios/_payload.json'

if (!process.env.PLAYWRIGHT_BROWSERS_PATH) {
  console.error('payload-reps: falta PLAYWRIGHT_BROWSERS_PATH; ejecútalo como `just recorrido`')
  process.exit(2)
}

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

const servidor = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  let ruta = decodeURIComponent(url.pathname)
  if (ruta.endsWith('/')) ruta += 'index.html'
  const esPayload = ruta.endsWith('_payload.json')

  // 'sin-espera' no toca el servidor: muta el ARNÉS (una copia del recorrido).
  if (esPayload && (MUTAR === '404' || MUTAR === 'reset') && url.pathname === MUTAR_RUTA) {
    await dormir(DELAY)
    if (MUTAR === '404') {
      res.writeHead(404, { 'content-type': 'text/plain' })
      res.end('payload ausente (mutación)')
      return
    }
    if (MUTAR === 'reset') {
      req.socket.destroy()
      return
    }
    throw new Error(`mutación desconocida: ${MUTAR}`)
  }

  try {
    const archivo = join(DIST, normalize(ruta))
    let datos
    try {
      datos = await readFile(archivo)
    } catch (e) {
      if (e.code === 'EISDIR' || e.code === 'ENOENT') {
        try {
          await readFile(join(archivo, 'index.html'))
          res.writeHead(301, { location: `${url.pathname}/${url.search}` })
          res.end()
          return
        } catch {}
      }
      res.writeHead(404, { 'content-type': 'text/plain' })
      res.end('no está')
      return
    }
    if (esPayload && url.pathname === DELAY_RUTA) await dormir(DELAY)
    const ext = archivo.slice(archivo.lastIndexOf('.'))
    res.writeHead(200, { 'content-type': TIPOS[ext] ?? 'application/octet-stream' })
    res.end(datos)
  } catch (e) {
    res.writeHead(500)
    res.end(String(e))
  }
})

await new Promise((r) => servidor.listen(PUERTO, '127.0.0.1', r))
const modo =
  MUTAR === 'sin-espera'
    ? 'mutación del arnés (espera quitada en una copia)'
    : MUTAR
      ? `mutación ${MUTAR} en ${MUTAR_RUTA}`
      : DELAY > 0
        ? `carrera (retraso ${DELAY} ms en ${DELAY_RUTA})`
        : 'natural (sin retraso)'
console.log(`payload-reps: ${BASE} · ${modo} · ${REPS} repetición(es) · ${MOTOR}`)

// La mutación del arnés se hace sobre una COPIA, nunca sobre el original: el banco
// tiene que demostrar que detecta la espera quitada sin dejar el árbol modificado
// si algo revienta a medias. La copia vive junto al original para que sus rutas
// relativas (`../content/...`) sigan resolviendo igual.
let copiaMutada = ''
if (MUTAR === 'sin-espera') {
  const fuente = await readFile('verificacion/recorrido.mjs', 'utf8')
  const ancla = 'const esperarPayloads = async (etiqueta) => {'
  if (!fuente.includes(ancla)) {
    console.error(
      `payload-reps: no encuentro «${ancla}» en recorrido.mjs; la mutación no se puede aplicar`,
    )
    process.exit(2)
  }
  copiaMutada = 'verificacion/.recorrido-sin-espera.mjs'
  await writeFile(
    copiaMutada,
    fuente.replace(ancla, `${ancla}\n    return true // MUTACIÓN: la espera quitada`),
  )
}
const RECORRIDO = copiaMutada || 'verificacion/recorrido.mjs'

let rojos = 0
let cazadaMutacion = false
try {
  for (let i = 1; i <= REPS; i++) {
    // Asíncrono, no spawnSync: el servidor de este mismo proceso tiene que seguir
    // atendiendo mientras el recorrido corre. Con spawnSync se bloquea el bucle de
    // eventos y la primera navegación muere de TimeoutError.
    const r = await new Promise((resolver) => {
      const hijo = spawn('node', [RECORRIDO], {
        env: { ...process.env, BASE, MOTORES: MOTOR, SOLO_MOVIL: '1' },
      })
      let salida = ''
      hijo.stdout.on('data', (d) => {
        salida += d
      })
      hijo.stderr.on('data', (d) => {
        salida += d
      })
      const plazo = setTimeout(() => hijo.kill('SIGKILL'), 300000)
      hijo.on('close', (status) => {
        clearTimeout(plazo)
        resolver({ status, salida })
      })
    })
    const salida = r.salida
    const e7002 = (salida.match(/NUXT_E7002/g) ?? []).length
    const rotos = salida.split('\n').filter((l) => l.trim().startsWith('payload:'))
    // La línea RESUMEN del móvil (firefox  móvil ... OK/MAL), no la del menú
    // («menú móvil: salida»), que también lleva la palabra y saldría OK siempre.
    const movil =
      salida
        .split('\n')
        .find((l) => new RegExp(`^${MOTOR}\\s+móvil\\s+(OK|MAL)\\b`).test(l.trim())) ?? ''
    const movilOk = /\bOK\b/.test(movil)
    // El veredicto del tramo afectado: sin E7002, sin payloads rotos y la línea
    // «móvil» en OK. Es lo que exige el modo carrera y lo que la mutación tiene
    // que romper. No se exige el exit completo a propósito: con un payload
    // retrasado, comprobaciones ajenas (las que miden a 600 ms de una navegación)
    // fallan por el retraso artificial y no por el defecto. El recorrido entero,
    // sin retraso, es otro gate (just recorrido).
    const bien = e7002 === 0 && rotos.length === 0 && movilOk

    if (MUTAR === 'sin-espera') {
      // La copia sin espera TIENE que ponerse roja en el tramo afectado. Si sale
      // verde, el banco no está midiendo la espera y no sirve de nada.
      if (bien) {
        console.log(
          `  MAL mutación sin-espera NO cazada · repetición ${i}/${REPS} · exit ${r.status} · E7002=${e7002} · payloads rotos=${rotos.length} · ${movil.trim() || 'sin línea móvil'}`,
        )
        for (const linea of salida.split('\n').filter((l) => /MAL|payload:/.test(l)))
          console.log(`      ${linea.trim()}`)
      } else {
        cazadaMutacion = true
        console.log(
          `  OK  mutación sin-espera cazada · repetición ${i}/${REPS} · exit ${r.status} · E7002=${e7002} · payloads rotos=${rotos.length} · ${movil.trim() || 'sin línea móvil'}`,
        )
        break
      }
    } else if (MUTAR) {
      // La mutación del servidor está bien cazada si el recorrido se pone rojo Y
      // lo atribuye a un payload: un rojo genérico no prueba que el gate lo vea.
      const cazada = r.status !== 0 && (rotos.length > 0 || !movilOk)
      if (!cazada) rojos++
      console.log(
        `  ${cazada ? 'OK ' : 'MAL'} mutación ${MUTAR} · exit ${r.status} · E7002=${e7002} · payloads rotos=${rotos.length} · ${movil.trim() || 'sin línea móvil'}`,
      )
      if (!cazada) {
        for (const linea of salida.split('\n').filter((l) => /MAL|payload:/.test(l)))
          console.log(`      ${linea.trim()}`)
      }
    } else {
      if (!bien) rojos++
      console.log(
        `  ${bien ? 'OK ' : 'MAL'} repetición ${i}/${REPS} · exit ${r.status} · E7002=${e7002} · payloads rotos=${rotos.length} · ${movil.trim() || 'sin línea móvil'}`,
      )
      if (!bien) {
        for (const linea of salida.split('\n').filter((l) => /MAL|payload:/.test(l)))
          console.log(`      ${linea.trim()}`)
      }
    }
  }
} finally {
  servidor.close()
  // Las conexiones keep-alive del navegador no deben dejar el proceso colgado.
  servidor.closeAllConnections?.()
  if (copiaMutada) await rm(copiaMutada, { force: true })
}

if (MUTAR === 'sin-espera' && !cazadaMutacion) rojos++
if (rojos) {
  console.error(
    MUTAR
      ? `\nPAYLOAD-REPS: la mutación «${MUTAR}» NO se cazó`
      : `\nPAYLOAD-REPS: ${rojos} de ${REPS} en rojo`,
  )
  process.exit(1)
}
console.log(
  MUTAR
    ? `\nPAYLOAD-REPS: mutación «${MUTAR}» cazada`
    : `\nPAYLOAD-REPS: TODO OK (${REPS}/${REPS})`,
)
