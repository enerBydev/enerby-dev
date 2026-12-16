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
 *   MUTAR=404                   payload ausente de verdad: el recorrido TIENE
 *                               que ponerse rojo y decir qué payload faltó.
 *   MUTAR=reset                 el servidor corta la conexión a media respuesta:
 *                               también tiene que ponerse rojo.
 *
 * La mutación es la mitad que importa: una espera que se traga los fallos reales
 * deja el gate verde para siempre, y eso es peor que el flake.
 *
 *   nix develop -c node verificacion/payload-reps.mjs
 *   REPS=10 nix develop -c node verificacion/payload-reps.mjs
 *   MUTAR=404 nix develop -c node verificacion/payload-reps.mjs
 *
 * Necesita `dist/` construido y el mismo entorno que `just recorrido`
 * (PLAYWRIGHT_BROWSERS_PATH, PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS).
 */
import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join, normalize } from 'node:path'

const DIST = process.env.DIST || './dist'
const PUERTO = Number(process.env.PUERTO || 8098)
const BASE = `http://127.0.0.1:${PUERTO}`
const REPS = Number(process.env.REPS || 5)
const MOTOR = process.env.MOTOR || 'firefox'
// El payload que se retrasa en el modo carrera. /servicios se precarga al abrir
// el menú móvil y no se navega en este tramo, así que la petición queda en vuelo
// justo antes de las navegaciones que la abortaban, y el retraso no altera
// ninguna comprobación que dependa de llegar a esa ruta.
const DELAY = Number(process.env.DELAY || 1500)
const DELAY_RUTA = process.env.DELAY_RUTA || '/servicios/_payload.json'
const MUTAR = process.env.MUTAR || ''
const MUTAR_RUTA = process.env.MUTAR_RUTA || '/cv/en/_payload.json'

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

  if (esPayload && MUTAR && url.pathname === MUTAR_RUTA) {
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
console.log(
  `payload-reps: ${BASE} · modo ${MUTAR ? `mutación ${MUTAR} en ${MUTAR_RUTA}` : `carrera (retraso ${DELAY} ms en ${DELAY_RUTA})`} · ${REPS} repetición(es) · ${MOTOR}`,
)

let rojos = 0
try {
  for (let i = 1; i <= REPS; i++) {
    // Asíncrono, no spawnSync: el servidor de este mismo proceso tiene que seguir
    // atendiendo mientras el recorrido corre. Con spawnSync se bloquea el bucle de
    // eventos y la primera navegación muere de TimeoutError.
    const r = await new Promise((resolver) => {
      const hijo = spawn('node', ['verificacion/recorrido.mjs'], {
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

    if (MUTAR) {
      // La mutación está bien cazada si el recorrido se pone rojo Y lo atribuye
      // a un payload: un rojo genérico no prueba que el gate vea el payload.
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
      // Lo que se exige es el VEREDICTO AFECTADO, no el exit completo: con un
      // payload retrasado a propósito, comprobaciones ajenas (las que miden a
      // 600 ms de una navegación) fallan por el retraso artificial y no por el
      // defecto. El recorrido entero, sin retraso, es otro gate (just recorrido).
      const bien = e7002 === 0 && rotos.length === 0 && movilOk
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
}

if (rojos) {
  console.error(`\nPAYLOAD-REPS: ${rojos} de ${REPS} en rojo`)
  process.exit(1)
}
console.log(`\nPAYLOAD-REPS: TODO OK (${REPS}/${REPS})`)
