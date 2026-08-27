/**
 * El recorrido: verificación visual del sitio entero con motores reales.
 *
 * ═══ POR QUÉ EXISTE ═══
 *
 * `just ci` prueba que el sitio COMPILA. No prueba que se VEA. En una sola tarde
 * este recorrido cazó tres defectos que ningún compilador, linter ni chequeo de
 * tipos podía ver, porque los tres producían HTML y CSS perfectamente válidos:
 *
 *   1. Tailwind v4 retiró el atajo `border-[--color-x]` de la v3. El borde caía a
 *      `currentColor` (blanco) y el fondo a transparente. 42 ocurrencias.
 *   2. Los estilos `scoped` de Vue no viven en una @layer y las utilidades de
 *      Tailwind sí, así que un `width: 100%` en un componente ganaba al `w-4` del
 *      sitio de llamada. Una flecha de 16 px salía de 144.
 *   3. Un `Revelar` con `display: contents` no tiene caja, y un
 *      IntersectionObserver sobre un elemento sin caja no dispara nunca.
 *
 * Los tres se ven preguntándole al navegador por valores computados y tamaños
 * reales. Ninguno se ve leyendo el código.
 *
 * ═══ QUÉ CAZA CADA CAPA (medido, no supuesto) ═══
 *
 *   `just estilos`     el ORIGEN: cualquier `-[--color-x]` en el árbol, sea borde,
 *                      fondo o texto. Es estático y va DENTRO del gate.
 *   `just recorrido`   el SÍNTOMA visible: bordes que salieron blancos, iconos
 *                      fuera de tamaño, contenido que sigue invisible, desborde
 *                      horizontal y errores de consola.
 *
 * La división importa. Se probó rompiendo `bg-filete-suave` en un separador de
 * 1 px: el guardia estático lo cazó y el recorrido NO, porque un fondo que cae a
 * transparente en una línea de un píxel no se ve por ninguna medida razonable.
 * Con un borde, al revés: los dos lo cazan. Ninguna de las dos capas sustituye a
 * la otra, y decir que sí sería exactamente el falso verde que ambas evitan.
 *
 * ═══ POR QUÉ NO ESTÁ EN `just ci` ═══
 *
 * Levanta dos navegadores y tarda ~25 s. El gate tiene que ser barato para que se
 * ejecute antes de cada commit; esto se ejecuta antes de cada despliegue. Son dos
 * ritmos distintos y mezclarlos hace que se salte el barato.
 *
 *   just recorrido                        (contra el build local)
 *   BASE=https://enerby.dev just recorrido  (contra producción)
 *
 * ═══ LA VERSIÓN DE PLAYWRIGHT ESTÁ CLAVADA, Y NO ES CAPRICHO ═══
 *
 * Los navegadores salen de `nixpkgs#playwright-driver.browsers`, y playwright los
 * busca por número de REVISIÓN (`firefox-1532`), no por versión de Firefox. Esa
 * revisión va atada a la versión exacta del paquete: con playwright 1.62.1 pedía
 * `firefox-1538`, que en el store no existe, y fallaba pidiendo un
 * `npx playwright install` que en esta máquina no debe ejecutarse nunca. Por eso
 * el package.json lo fija sin rango (`1.61.1`, no `^1.61.1`): un `^` deja que un
 * `pnpm update` rompa el recorrido sin tocar una línea de código.
 */
import { chromium, firefox, request } from 'playwright'

const BASE = (process.env.BASE || 'http://127.0.0.1:8099').replace(/\/$/, '')
const DIR = process.env.DIR || './verificacion/capturas'
const MOTORES = (process.env.MOTORES || 'firefox,chromium').split(',')

// El selector es la prueba de que la página montó, y no es el mismo en todas: el
// CV usa un armazón propio sin la cabecera del sitio, así que no tiene #contenido.
/**
 * Qué error NO es de este sitio.
 *
 * El beacon de Cloudflare Web Analytics solo acepta el host REGISTRADO: en cualquier
 * dominio de preview su POST a /cdn-cgi/rum se rechaza sin CORS. En producción el
 * mismo beacon responde 204, así que no es un fallo del sitio — pero sin este filtro
 * toda verificación de un preview saldría roja para siempre, y un gate que siempre
 * falla deja de leerse. Lo mismo con el iframe de Turnstile y con los avisos de
 * fuentes que ese iframe provoca.
 *
 * Vive aquí, en un solo sitio, porque el bucle de páginas y el de móvil lo usan los
 * dos: dos listas de «esto no es nuestro» se desincronizan, y la que se olvide dará
 * rojos falsos.
 */
const esAjeno = (url, texto) =>
  url.includes('challenges.cloudflare.com') ||
  /downloadable font:/i.test(texto) ||
  /cloudflareinsights\.com/i.test(texto)

const paginas = [
  ['portada', '/', '#contenido'],
  ['portafolio', '/portafolio/', '#contenido'],
  ['contratame', '/contratame/', '#contenido'],
  ['servicios', '/servicios/', '#contenido'],
  ['ficha', '/proyectos/nexus-ai-gateway/', '#contenido'],
  ['cv-es', '/cv/', '#hoja'],
  ['cv-en', '/cv/en/', '#hoja'],
]

let fallos = 0

for (const nombreMotor of MOTORES) {
  const motor = nombreMotor === 'chromium' ? chromium : firefox
  const browser = await motor.launch({
    args: nombreMotor === 'chromium' ? ['--no-sandbox', '--disable-dev-shm-usage'] : [],
  })

  for (const [nombre, ruta, selector] of paginas) {
    const errores = []
    const ajenos = []
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    // Un error que nace en el iframe de Turnstile no es un fallo de este sitio: no
    // podemos arreglarlo y no informa de nada. Pero se cuenta y se imprime aparte,
    // porque filtrar en silencio es como no medir.
    // El beacon de Cloudflare Web Analytics solo acepta el host REGISTRADO del
    // sitio: en cualquier dominio de preview su POST a /cdn-cgi/rum se rechaza sin
    // CORS. Medido: en producción ese mismo beacon responde 204, así que no es un
    // fallo del sitio — pero sin este filtro toda verificación de un preview saldría
    // roja para siempre, y un gate que siempre falla deja de leerse.
    page.on('console', (m) => {
      if (m.type() !== 'error') return
      const texto = m.text()
      ;(esAjeno(m.location()?.url ?? '', texto) ? ajenos : errores).push(texto)
    })
    page.on('pageerror', (e) => errores.push(String(e)))

    await page.goto(BASE + ruta, { waitUntil: 'load' })
    // El selector es la prueba de que montó. Un `load` llega antes de la hidratación.
    await page.waitForSelector(selector, { timeout: 20000 })
    // Las entradas duran 520 ms con escalonado: sin esperar, la captura fotografía
    // el fotograma cero y la página parece vacía aunque esté perfecta.
    await page.waitForTimeout(1400)

    const m = await page.evaluate(() => {
      const visible = (e) => e.getBoundingClientRect().width > 0
      const iconos = [...document.querySelectorAll('.icono')].filter(visible)
      const raiz = getComputedStyle(document.documentElement)
      return {
        desborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        // Si Tailwind poda las variables del tema, esto sale vacío y el sitio es negro.
        aqua: raiz.getPropertyValue('--color-aqua').trim(),
        azul: raiz.getPropertyValue('--color-azul').trim(),
        // Un icono fuera de 8..96 px significa que el `width` del componente venció
        // a la utilidad del sitio de llamada. Es el defecto nº 2 de la cabecera: con
        // el `width: 100%` del componente ganando, la flecha salía de 144 px. El
        // techo son 96 porque el icono más grande del sitio mide 80 (recursos); no
        // está para vetar un icono grande a propósito, sino uno que se desbocó.
        iconosRaros: iconos.filter((e) => {
          const w = e.getBoundingClientRect().width
          return w < 8 || w > 96
        }).length,
        // Un Revelar que sigue pendiente dentro del viewport es contenido invisible.
        // El 0.86 sale del rootMargin del observador, que recorta el 12 % inferior.
        pendientes: [...document.querySelectorAll('.revelar-listo')].filter((e) => {
          const b = e.getBoundingClientRect()
          return (
            !e.classList.contains('revelar-dentro') && b.top < innerHeight * 0.86 && b.bottom > 0
          )
        }).length,
        // Un borde que cae a currentColor es blanco. Es el defecto nº 1.
        // La hoja del CV queda fuera: es clara A PROPÓSITO —un CV se imprime— y
        // sus bordes claros no son un token podado. Excluirla es lo correcto;
        // contarla haría que este control diera rojo siempre y dejara de leerse.
        bordesBlancos: [...document.querySelectorAll('*')].filter((e) => {
          if (e.closest('#hoja')) return false
          const c = getComputedStyle(e)
          return (
            c.borderTopWidth !== '0px' && c.borderTopColor === 'rgb(233, 255, 255)' && visible(e)
          )
        }).length,
      }
    })

    const ok =
      errores.length === 0 &&
      m.desborde === 0 &&
      m.aqua !== '' &&
      m.azul !== '' &&
      m.iconosRaros === 0 &&
      m.pendientes === 0 &&
      m.bordesBlancos === 0
    if (!ok) fallos++

    const sufijo = ajenos.length ? ` (+${ajenos.length} de terceros)` : ''
    console.log(
      `${nombreMotor.padEnd(8)} ${nombre.padEnd(11)} ${ok ? 'OK ' : 'MAL'}${sufijo} ${JSON.stringify(m)}`,
    )
    errores.slice(0, 4).forEach((e) => {
      console.log(`         console.error: ${e.slice(0, 170)}`)
    })
    ajenos.slice(0, 2).forEach((e) => {
      console.log(`         (de terceros) ${e.slice(0, 120)}`)
    })

    await page.screenshot({ path: `${DIR}/${nombreMotor}-${nombre}.png` })
    await page.close()
  }

  // Móvil: sin desbordamiento horizontal y con el menú abierto y opaco.
  const mov = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  const errMov = []
  const ajenosMov = []
  mov.on('console', (c) => {
    if (c.type() !== 'error') return
    const t = c.text()
    ;(esAjeno(c.location()?.url ?? '', t) ? ajenosMov : errMov).push(t)
  })
  mov.on('pageerror', (e) => errMov.push(String(e)))
  await mov.goto(`${BASE}/`, { waitUntil: 'load' })
  await mov.waitForSelector('#contenido')
  await mov.waitForTimeout(1400)
  const mm = await mov.evaluate(() => ({
    desborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }))
  await mov.screenshot({ path: `${DIR}/${nombreMotor}-movil.png` })

  await mov.click('button[aria-controls="menu-movil"]')
  await mov.waitForTimeout(400)
  const panel = await mov.evaluate(() => {
    const p = document.getElementById('menu-movil')
    const c = getComputedStyle(p)
    // Un panel de navegación translúcido deja competir dos textos y no se lee ninguno.
    const alfa = c.backgroundColor.match(/[\d.]+\)$/)
    return {
      opaco: !c.backgroundColor.startsWith('rgba') || Number(alfa?.[0].slice(0, -1)) >= 0.99,
    }
  })
  await mov.screenshot({ path: `${DIR}/${nombreMotor}-movil-menu.png` })

  const okMov = mm.desborde === 0 && errMov.length === 0 && panel.opaco
  if (!okMov) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'móvil'.padEnd(11)} ${okMov ? 'OK ' : 'MAL'}${ajenosMov.length ? ` (+${ajenosMov.length} de terceros)` : ''} ${JSON.stringify({ ...mm, ...panel })} errores=${errMov.length}`,
  )
  errMov.slice(0, 3).forEach((e) => {
    console.log(`         console.error: ${e.slice(0, 170)}`)
  })

  await browser.close()
}

// ── el panel no debe existir fuera del dominio canónico ─────────────────────
//
// Access protege enerby.dev/panel y solo ese host. El mismo worker responde en
// www y en pages.dev, así que sin este guardia la pantalla de acceso se servía
// ahí a cualquiera. Se comprueba SIEMPRE, aunque el recorrido apunte a local:
// es una regla del servidor, no de una página.
if (BASE.includes('enerby.dev') || BASE.includes('pages.dev')) {
  // Un contexto de peticiones, no un navegador: esto son códigos HTTP, no páginas.
  const api = await request.newContext()

  // ── los tres dominios, y lo que debe hacer cada uno ────────────────────────
  //
  // Se comprueba SIN sesión de Access: es lo que ve cualquiera que llegue.
  //
  //   apex        el sitio, y el panel detrás de Access (302 al login)
  //   www         redirige TODO al apex (301) — un sitio, un dominio
  //   pages.dev   sirve el sitio, y el panel detrás de Access (302)
  //
  // Un 200 en cualquier /panel significaría que la puerta se sirve a quien pase.
  const casos = [
    ['https://enerby.dev/', [200], 'el apex sirve el sitio'],
    ['https://enerby.dev/panel', [302], 'el panel del apex, tras Access'],
    ['https://enerby.dev/panel/api/contenido', [302], 'la api del apex, tras Access'],
    ['https://enerby.dev/api/panel/contenido', [404], 'la ruta vieja ya no existe'],
    ['https://www.enerby.dev/', [301], 'www redirige al apex'],
    ['https://www.enerby.dev/servicios/', [301], 'www redirige en cualquier ruta'],
    ['https://www.enerby.dev/panel', [301, 302], 'www no sirve el panel'],
    ['https://enerbydev.pages.dev/', [200], 'pages.dev sirve el sitio'],
    ['https://enerbydev.pages.dev/panel', [302, 404], 'pages.dev no sirve el panel a nadie'],
    ['https://enerbydev.pages.dev/panel/api/contenido', [302], 'ni su api'],
  ]

  for (const [url, esperados, que] of casos) {
    const r = await api.get(url, { maxRedirects: 0 }).catch(() => null)
    const codigo = r?.status() ?? 0
    const bien = esperados.includes(codigo)
    if (!bien) fallos++
    console.log(
      `${'dominios'.padEnd(8)} ${que.padEnd(38)} ${bien ? 'OK ' : 'MAL'} HTTP ${codigo}` +
        (bien ? '' : ` (esperaba ${esperados.join(' o ')})`),
    )
  }

  // Que la redirección de www conserve la ruta y la consulta: un 301 que tira
  // todo el mundo a la portada pierde el enlace que alguien acaba de pulsar.
  const r = await api
    .get('https://www.enerby.dev/proyectos/oc-diagdoc/?x=1', { maxRedirects: 0 })
    .catch(() => null)
  const destino = r?.headers()?.location ?? ''
  const conserva = destino === 'https://enerby.dev/proyectos/oc-diagdoc/?x=1'
  if (!conserva) fallos++
  console.log(
    `${'dominios'.padEnd(8)} ${'www conserva ruta y consulta'.padEnd(38)} ${conserva ? 'OK ' : 'MAL'} ${destino}`,
  )

  await api.dispose()
}

// ── el campo de dinero, tecleado ANTES DE QUE HIDRATE ───────────────────────
//
// Ésta es la prueba que de verdad reproduce el fallo reportado, y la anterior no.
// La anterior tecleaba «deprisa» con `type({delay:0})`, pero Playwright espera la
// respuesta de cada tecla, y entre tecla y tecla el planificador de Vue ya vació su
// cola: no había carrera que provocar. Se comprobó — pasaba en VERDE contra el
// código roto, que es exactamente el gate que no puede ponerse rojo.
//
// Lo que sí lo reproduce: `/servicios/` se prerrenderiza, así que el <input> existe
// antes de que Vue arranque, y al hidratar Vue repinta la propiedad `value` de los
// <input> con el estado inicial. Tecleando en esa ventana, el campo se vaciaba.
// Solo se ve con latencia real: en local hidrata demasiado rápido.
if (!BASE.includes('127.0.0.1') && !BASE.includes('localhost')) {
  const nav = await firefox.launch()
  for (const intento of [1, 2, 3]) {
    const p = await nav.newPage({ viewport: { width: 1440, height: 900 } })
    // `commit` devuelve en cuanto llega la respuesta: el HTML está, el JS todavía no.
    await p.goto(`${BASE}/servicios/`, { waitUntil: 'commit' })
    const campo = await p.waitForSelector('.dinero-cifra', { state: 'attached', timeout: 15000 })
    await campo.focus().catch(() => {})
    await p.keyboard.type('4654351', { delay: 0 })
    await p.waitForTimeout(2500)
    const valor = await campo.inputValue()
    // Conservado NO basta: si el estado no adopta lo tecleado, la cifra se ve en la
    // caja y no se envía — una pérdida silenciosa, peor que el borrado visible.
    // Que esté FORMATEADA es la prueba de que el componente la adoptó.
    const bien = valor === '4,654,351'
    if (!bien) fallos++
    console.log(
      `${'dinero'.padEnd(8)} ${`antes de hidratar ${intento}/3`.padEnd(24)} ${bien ? 'OK ' : 'MAL'} "${valor}"`,
    )
    await p.close()
  }
  await nav.close()
}

// ── el formulario NO puede enviarse sin verificación ────────────────────────
//
// ═══ EL DEFECTO QUE ESTO CAZA (medido en producción el 2026-08-27) ═══
//
// El widget de Turnstile está en modo *managed*: pinta una casilla que hay que
// marcar. Quien no la marcaba y pulsaba Enviar veía el botón en «Enviando…»
// durante DIEZ SEGUNDOS —sin estar enviando nada— y luego recibía «No se pudo
// verificar que no eres un bot. Recarga la página». Recargar no arregla nada.
//
// Ninguna de las capas que ya existían podía verlo: el gate compila, las pruebas
// de unidad no tienen navegador, y el resto del recorrido nunca pulsaba Enviar.
// La comprobación que lo caza es de comportamiento: PULSAR y mirar si sale una
// petición. Aquí la casilla nunca se marca —Turnstile rechaza a los automatizados
// a propósito— y eso es exactamente el escenario que hay que probar.
{
  const nav = await chromium.launch()
  const p = await nav.newPage({ viewport: { width: 1440, height: 1000 } })
  const peticiones = []
  p.on('request', (r) => {
    if (/\/api\/contacto/.test(r.url())) peticiones.push(r.method())
  })

  await p.goto(`${BASE}/servicios/`, { waitUntil: 'domcontentloaded' })
  await p.waitForTimeout(3000)
  await p.locator('form input[type="text"]').first().fill('Recorrido automatico')
  await p.locator('form input[type="email"]').first().fill('recorrido@example.com')
  await p
    .locator('form textarea')
    .first()
    .fill('Comprobacion automatica de que el formulario no se envia sin verificacion.')
  await p.waitForTimeout(6000)

  const comienzo = Date.now()
  await p.locator('form button[type="submit"]').click()

  // Se espera al AVISO DE ERROR, localizado por `data-aviso` y no por el texto de
  // estado del widget. La primera versión de esta comprobación buscaba «casilla» en
  // todo el formulario, y ese texto YA ESTABA antes de pulsar —es la etiqueta bajo el
  // widget—, así que el reloj marcaba 0,1 s y las tres comprobaciones daban verde con
  // el defecto reintroducido. Un gate que no puede ponerse rojo es lo que este
  // archivo existe para no tener, y estuvo a punto de entrar uno.
  const salioAviso = await p
    .waitForSelector('[data-aviso="error"]', { timeout: 20000 })
    .then(() => true)
    .catch(() => false)
  const transcurrido = Date.now() - comienzo
  const aviso = salioAviso
    ? await p.evaluate(() => document.querySelector('[data-aviso="error"]')?.textContent ?? '')
    : ''

  // Y NO se juzga «no hubo petición» antes de que el defecto tuviera tiempo de
  // producirla: con el fallo original salía a los ~10 s, después de fingir que
  // enviaba. Medir a los 0,7 s habría dado un verde falso.
  const margen = 13000 - (Date.now() - comienzo)
  if (margen > 0) await p.waitForTimeout(margen)

  // 1. No sale ninguna petición: sin token no hay nada que enviar.
  const mudo = peticiones.length === 0
  if (!mudo) fallos++
  console.log(
    `${'form'.padEnd(8)} ${'no envia sin token'.padEnd(24)} ${mudo ? 'OK ' : 'MAL'} ${peticiones.length} peticion(es)`,
  )

  // 2. Y se dice QUÉ falta, sin acusar de nada y sin mandar a recargar.
  const util = /marcar la casilla/i.test(aviso) || /no se ha podido cargar/i.test(aviso)
  const acusa = /no eres un bot/i.test(aviso) || /Recarga la p/i.test(aviso)
  if (!util || acusa) fallos++
  console.log(
    `${'form'.padEnd(8)} ${'dice que falta marcar'.padEnd(24)} ${util && !acusa ? 'OK ' : 'MAL'} ${JSON.stringify(aviso.slice(0, 70))}`,
  )

  // 3. Y se dice DEPRISA. Diez segundos de «Enviando…» que no envían nada es la
  //    parte del defecto que hacía que pareciera un fallo del servidor.
  const rapido = salioAviso && transcurrido < 4000
  if (!rapido) fallos++
  console.log(
    `${'form'.padEnd(8)} ${'responde sin fingir'.padEnd(24)} ${rapido ? 'OK ' : 'MAL'} ${(transcurrido / 1000).toFixed(1)}s`,
  )

  await nav.close()
}

console.log(fallos === 0 ? '\nRECORRIDO: TODO OK' : `\nRECORRIDO: ${fallos} PROBLEMAS`)
process.exit(fallos === 0 ? 0 : 1)
