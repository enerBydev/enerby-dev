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
 *                               payload roto). Se exige un MÍNIMO de cazas
 *                               (`MIN_CAZAS`, por defecto 2); una sola no
 *                               demuestra sensibilidad. El retraso se amplifica
 *                               a 4 s para que la carrera sea determinista.
 *   MUTAR=plazo-corto           CONTROL NEGATIVO del banco: se ejecuta con un
 *                               plazo de payloads (500 ms) menor que el retraso.
 *                               La espera TIENE que vencer y el banco TIENE que
 *                               dar la repetición por mala. Si la da por buena,
 *                               el banco es ciego a los timeouts y sale en rojo.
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
// El payload que se retrasa en el modo carrera. /servicios se precarga al abrir
// el menú móvil y no se navega en este tramo, así que la petición queda en vuelo
// justo antes de las navegaciones que la abortaban, y el retraso no altera
// ninguna comprobación que dependa de llegar a esa ruta.
//
// En la MUTACIÓN del arnés se retrasa OTRA ruta: /cv/ se navega y se abandona
// enseguida (goto a /cv/?imprimir=1, luego /cv/, luego /portafolio/), así que su
// payload está en vuelo justo cuando llega la navegación siguiente. Medido: con
// /servicios y 4 s la copia sin espera salía VERDE 3 de 3 veces (el aborto se
// difería al cierre final, después del veredicto); con /cv y 3 s sale ROJA 3 de 3.
// La amplificación se elige midiendo, no suponiendo.
//
// `??` y no `||`: DELAY=0 es el modo natural (sin retraso), y con `||` el cero
// se convertiría en 1500 sin avisar.
const DELAY = Number(process.env.DELAY ?? (MUTAR === 'sin-espera' ? 3000 : 1500))
const DELAY_RUTA =
  process.env.DELAY_RUTA ||
  (MUTAR === 'sin-espera' ? '/cv/_payload.json' : '/servicios/_payload.json')
// En la mutación del arnés se repite: la carrera se amplifica, pero se exige un
// MÍNIMO de cazas (MIN_CAZAS) en vez de suponer que una basta.
const REPS = Number(process.env.REPS || (MUTAR === 'sin-espera' ? 3 : MUTAR ? 1 : 10))
const MIN_CAZAS = Number(process.env.MIN_CAZAS || 2)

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
    ? `mutación del arnés (espera quitada en una copia, retraso ${DELAY} ms)`
    : MUTAR === 'plazo-corto'
      ? 'control negativo (plazo de payloads 500 ms con retraso)'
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
let cazas = 0
try {
  for (let i = 1; i <= REPS; i++) {
    // Asíncrono, no spawnSync: el servidor de este mismo proceso tiene que seguir
    // atendiendo mientras el recorrido corre. Con spawnSync se bloquea el bucle de
    // eventos y la primera navegación muere de TimeoutError.
    // El control negativo fuerza un plazo más corto que el retraso del payload:
    // la espera TIENE que vencer, y el banco TIENE que marcarlo rojo.
    const envHijo = { ...process.env, BASE, MOTORES: MOTOR, SOLO_MOVIL: '1' }
    if (MUTAR === 'plazo-corto') envHijo.PLAZO_PAYLOADS = '500'
    const r = await new Promise((resolver) => {
      const hijo = spawn('node', [RECORRIDO], { env: envHijo })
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
    // La marca de esperas vencidas. Si falta (versión vieja o proceso que murió
    // antes de imprimirla), NO se da por buena: `vencidas` queda NaN y el
    // veredicto es rojo. Es el falso verde que el evaluador demostró: con
    // PLAZO_PAYLOADS=500 la espera imprimía MAL y el hijo salía 1, pero E7002=0 y
    // «móvil OK» dejaban la repetición en verde.
    const lineaEsperas = salida.split('\n').find((l) => /\bmóvil: esperas\b/.test(l)) ?? ''
    const vencidas = Number(lineaEsperas.match(/vencidas=(\d+)/)?.[1] ?? NaN)
    const esperasOk = vencidas === 0
    // El veredicto del tramo afectado: sin E7002, sin payloads rotos, la línea
    // «móvil» en OK y NINGUNA espera vencida. Es lo que exige el modo carrera y lo
    // que las mutaciones tienen que romper. No se exige el exit completo a
    // propósito: con un payload retrasado, comprobaciones ajenas (las que miden a
    // 600 ms de una navegación) fallan por el retraso artificial y no por el
    // defecto. El recorrido entero, sin retraso, es otro gate (just recorrido).
    const bien = e7002 === 0 && rotos.length === 0 && movilOk && esperasOk
    const resumen = `exit ${r.status} · E7002=${e7002} · payloads rotos=${rotos.length} · esperas vencidas=${Number.isFinite(vencidas) ? vencidas : 'SIN MARCA'} · ${movil.trim() || 'sin línea móvil'}`

    if (MUTAR === 'sin-espera') {
      // La copia sin espera TIENE que ponerse roja en el tramo afectado. Se
      // cuentan las cazas: una sola no basta como demostración.
      if (!bien) cazas++
      console.log(
        `  ${!bien ? 'OK ' : 'MAL'} mutación sin-espera ${!bien ? 'cazada' : 'NO cazada'} · repetición ${i}/${REPS} · ${resumen}`,
      )
      if (!bien) {
        for (const linea of salida.split('\n').filter((l) => /MAL|payload:/.test(l)))
          console.log(`      ${linea.trim()}`)
      }
    } else if (MUTAR === 'plazo-corto') {
      // Control negativo: con el plazo por debajo del retraso, la espera vence.
      // El banco TIENE que dar la repetición por mala. Si la da por buena, el
      // banco es ciego a los timeouts y su verde no significa nada.
      const control = vencidas > 0
      if (!control) rojos++
      console.log(
        `  ${control ? 'OK ' : 'MAL'} control plazo-corto ${control ? 'en rojo' : 'NO CONCLUYENTE (la espera no venció)'} · ${resumen}`,
      )
      if (!control) {
        for (const linea of salida.split('\n').filter((l) => /MAL|payload:/.test(l)))
          console.log(`      ${linea.trim()}`)
      }
    } else if (MUTAR) {
      // La mutación del servidor solo está cazada si el TRAMO MÓVIL lo dice: la
      // línea «móvil» presente y en MAL, con evidencia de payload (roto o E7002).
      // Antes bastaba `status !== 0`: un crash sin línea móvil contaba como caza.
      const movilMalo = movil !== '' && !movilOk
      const cazada = movilMalo && (rotos.length > 0 || e7002 > 0)
      if (!cazada) rojos++
      console.log(`  ${cazada ? 'OK ' : 'MAL'} mutación ${MUTAR} · ${resumen}`)
      if (!cazada) {
        for (const linea of salida.split('\n').filter((l) => /MAL|payload:/.test(l)))
          console.log(`      ${linea.trim()}`)
      }
    } else {
      if (!bien) rojos++
      console.log(`  ${bien ? 'OK ' : 'MAL'} repetición ${i}/${REPS} · ${resumen}`)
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

if (MUTAR === 'sin-espera') {
  if (cazas < MIN_CAZAS) {
    console.error(
      `\nPAYLOAD-REPS: mutación «sin-espera» NO demostrada: ${cazas}/${REPS} cazas, mínimo ${MIN_CAZAS}`,
    )
    process.exit(1)
  }
  console.log(
    `\nPAYLOAD-REPS: mutación «sin-espera» cazada (${cazas}/${REPS}, mínimo ${MIN_CAZAS})`,
  )
} else if (rojos) {
  console.error(
    MUTAR
      ? `\nPAYLOAD-REPS: la mutación «${MUTAR}» NO se cazó`
      : `\nPAYLOAD-REPS: ${rojos} de ${REPS} en rojo`,
  )
  process.exit(1)
} else {
  console.log(
    MUTAR === 'plazo-corto'
      ? '\nPAYLOAD-REPS: la espera vencida se marcó en rojo, como debe'
      : MUTAR
        ? `\nPAYLOAD-REPS: mutación «${MUTAR}» cazada`
        : `\nPAYLOAD-REPS: TODO OK (${REPS}/${REPS})`,
  )
}
