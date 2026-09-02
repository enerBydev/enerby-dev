/**
 * La captura del home de cada proyecto que tiene demo.
 *
 * ═══ POR QUÉ EN UN SCRIPT Y NO AL PUBLICAR DESDE EL PANEL ═══
 *
 * Porque el panel corre en un Worker, y un Worker no puede lanzar un navegador. La
 * captura necesita pintar una página de verdad, así que vive donde ya vive la del
 * CV: un script con Playwright que se ejecuta en CI y commitea el resultado.
 *
 * El efecto para quien usa el panel es el mismo que pidió —añade un proyecto con su
 * demo, y la miniatura aparece sola—, solo que llega con el despliegue siguiente en
 * vez de al instante. A cambio no hay servicio externo, ni clave, ni cuota.
 *
 * ═══ QUÉ PASA CUANDO UN DEMO ESTÁ CAÍDO ═══
 *
 * Se salta y se dice, y la tarjeta se queda con su bloque generado. Publicar la
 * captura de un error 522 en el portafolio es peor que no tener captura — y no es
 * hipotético: el demo de Pickando estuvo caído y por eso se le quitó el enlace.
 *
 * Por eso este script NO falla cuando un demo no responde: falla cuando no puede
 * escribir lo que sí capturó. Un demo caído es del mundo; un fichero que no se
 * escribe es del repositorio.
 *
 * ═══ POR QUÉ NO TODAS LAS TARJETAS LLEVAN FOTO ═══
 *
 * Tres de las cinco piezas no tienen demo, y una es una herramienta de línea de
 * comandos. La tarjeta lleva SIEMPRE la misma caja: con captura si la hay, y si no
 * con el bloque generado que ya pinta `TarjetaProyecto`. Así una captura que falla
 * degrada a algo digno en vez de dejar un hueco.
 *
 *   just miniaturas                      contra los demos reales
 *   SOLO=oc-diagdoc just miniaturas      una sola pieza
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

/**
 * PNG a WebP sin instalar nada.
 *
 * Playwright NO sabe escribir WebP: `page.screenshot` acepta `png` y `jpeg`, y
 * nada más. Pero el navegador que ya está abierto sí sabe codificarlo —
 * `canvas.toBlob(…, 'image/webp')` es Chromium—, así que la conversión se hace
 * ahí dentro en vez de añadir `sharp` (que trae binarios por plataforma) o
 * depender de `cwebp` en el PATH del runner.
 *
 * Va en una pestaña `about:blank` propia, no en la del proyecto capturado: la
 * página de un tercero puede traer una CSP que prohíba `data:` en imágenes, y
 * entonces la conversión fallaría por culpa de la web ajena.
 *
 * Medido sobre estas dos capturas: PNG 1068×668 → 96 kB y 71 kB; WebP al 82 →
 * 30 kB y 15 kB. Entre tres y cinco veces menos por el mismo píxel.
 */
async function aWebp(navegador, png) {
  const lienzo = await navegador.newPage()
  try {
    const bytes = await lienzo.evaluate(async (b64) => {
      const img = new Image()
      img.src = `data:image/png;base64,${b64}`
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      c.getContext('2d').drawImage(img, 0, 0)
      const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.82))
      if (!blob) throw new Error('canvas.toBlob devolvió null: este navegador no codifica WebP')
      return [...new Uint8Array(await blob.arrayBuffer())]
    }, png.toString('base64'))
    const salida = Buffer.from(bytes)
    // Los cuatro primeros bytes de un WebP son «RIFF». Sin esta comprobación, un
    // navegador que devolviera PNG por no saber WebP escribiría un fichero con
    // extensión mentirosa, y el gate lo daría por bueno porque pesa más de cero.
    if (salida.subarray(0, 4).toString('ascii') !== 'RIFF') {
      throw new Error('lo codificado no es WebP: no empieza por RIFF')
    }
    return salida
  } finally {
    await lienzo.close().catch(() => undefined)
  }
}

const SALIDA = process.env.SALIDA || './public/miniaturas'
const SOLO = process.env.SOLO || ''

/**
 * El tamaño de captura y el de la miniatura.
 *
 * Se captura a 1068×668 y se sirve a la mitad: en una pantalla de densidad doble
 * —que es cualquier portátil o móvil de la última década— una imagen servida a su
 * tamaño exacto se ve borrosa. Medido: 7,4–8,9 kB por miniatura a 534 de ancho.
 */
const ANCHO = 1068
const ALTO = 668

const proyectos = JSON.parse(readFileSync('./content/proyectos.json', 'utf8'))
const conDemo = proyectos.filter((p) => p.demo && (!SOLO || p.slug === SOLO))

if (conDemo.length === 0) {
  console.log('miniaturas: ningún proyecto con demo. Nada que capturar.')
  process.exit(0)
}

mkdirSync(SALIDA, { recursive: true })

const navegador = await chromium.launch()
let capturadas = 0
/** El demo no respondió. Culpa del mundo: se dice y se sigue. */
let caidas = 0
/**
 * El demo respondió y aun así no hay fichero. Culpa NUESTRA: se sale con 1.
 *
 * La distinción no es cosmética, y este script la aprendió cayendo en ella: al
 * pedir un formato que Playwright no soporta, las dos capturas fallaron y el
 * resumen dijo «2 saltadas por no responder». Los dos demos estaban de pie. El
 * script se echó su propio defecto a la cuenta de terceros y salió con 0.
 */
let rotas = 0

for (const p of conDemo) {
  const pagina = await navegador.newPage({
    viewport: { width: ANCHO, height: ALTO },
    // Doble densidad: la miniatura se sirve a la mitad de este ancho.
    deviceScaleFactor: 1,
  })
  // La navegación va en su propio `try`: TODO lo que falle aquí es del mundo.
  let cargo = false
  try {
    const respuesta = await pagina.goto(p.demo, { waitUntil: 'load', timeout: 20000 })
    const estado = respuesta ? respuesta.status() : 0
    if (!respuesta || estado >= 400) {
      console.log(`  ${p.slug.padEnd(26)} SALTADO  HTTP ${estado || 'sin respuesta'} · ${p.demo}`)
      caidas++
    } else {
      cargo = true
    }
  } catch (e) {
    // El MENSAJE, no solo el nombre. `e.name` es «Error» para casi todo, así que
    // un log con el nombre pelado dice «falló» y nada más — que es como este
    // script tardó dos intentos en confesar que el formato no existía.
    console.log(`  ${p.slug.padEnd(26)} SALTADO  ${e.message.split('\n')[0]} · ${p.demo}`)
    caidas++
  }

  // Y la captura en el suyo: aquí ya cargó, así que lo que falle es NUESTRO.
  if (cargo) {
    try {
      // Lo mismo que el CV: sin esperar a las fuentes, la captura sale compuesta
      // con la de reserva. Y sin la pausa, con las entradas a medio animar.
      await pagina.evaluate(() => document.fonts.ready).catch(() => undefined)
      await pagina.waitForTimeout(1200)

      const png = await pagina.screenshot({
        type: 'png',
        clip: { x: 0, y: 0, width: ANCHO, height: ALTO },
      })
      writeFileSync(`${SALIDA}/${p.slug}.webp`, await aWebp(navegador, png))
      capturadas++
      console.log(`  ${p.slug.padEnd(26)} OK       ${p.demo}`)
    } catch (e) {
      console.error(`  ${p.slug.padEnd(26)} ROTO     ${e.message.split('\n')[0]} · ${p.demo}`)
      rotas++
    }
  }

  await pagina.close().catch(() => undefined)
}

await navegador.close()

/**
 * El índice de lo que hay.
 *
 * La página no puede preguntar al sistema de ficheros si existe un `.webp`: se
 * prerrenderiza. Este índice es lo que le dice qué tarjetas llevan foto, y por eso
 * se versiona junto a las imágenes — si se desincronizan, la tarjeta pediría una
 * imagen que no está y saldría un hueco.
 */
const indice = proyectos
  // TODOS los proyectos, no solo los de ESTA corrida: si se recorre con SOLO, o
  // si un demo estaba caído hoy, la captura de la vez anterior sigue en disco y
  // debe seguir en el índice. Reconstruirlo desde `conDemo` lo habría vaciado al
  // pasar `SOLO=`, borrando del portafolio fotos perfectamente buenas.
  .filter((p) => {
    try {
      return readFileSync(`${SALIDA}/${p.slug}.webp`).length > 0
    } catch {
      return false
    }
  })
  .map((p) => p.slug)
  .sort()

writeFileSync('./content/miniaturas.json', `${JSON.stringify(indice, null, 2)}\n`)

console.log(
  `\nMINIATURAS: ${capturadas} capturada(s)` +
    (caidas ? `, ${caidas} saltada(s) por no responder` : '') +
    (rotas ? `, ${rotas} ROTA(S)` : '') +
    ` · índice con ${indice.length}`,
)

// Un demo caído NO tumba el despliegue del portafolio; una captura que se rompió
// después de cargar la página SÍ, porque eso es un defecto de este script.
process.exit(rotas > 0 ? 1 : 0)
