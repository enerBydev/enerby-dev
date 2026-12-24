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
import { readFileSync } from 'node:fs'
import { chromium, firefox, request } from 'playwright'

const BASE = (process.env.BASE || 'http://127.0.0.1:8099').replace(/\/$/, '')
const DIR = process.env.DIR || './verificacion/capturas'
const MOTORES = (process.env.MOTORES || 'firefox,chromium').split(',')
// SOLO_MOVIL=1 salta lo que no es la parte móvil. Lo usa la prueba de
// repeticiones del payload (verificacion/payload-reps.mjs): repetir el recorrido
// entero diez veces tarda media hora y lo único que se quiere cansar es la parte
// donde vive la carrera.
const SOLO_MOVIL = process.env.SOLO_MOVIL === '1'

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

/**
 * Las fichas se leen del CONTENIDO, no de una lista escrita a mano.
 *
 * Antes había una sola ficha clavada en esta lista. Añadir un proyecto —que es una
 * operación normal, y encima la que el panel interno hace— dejaba la ficha nueva sin
 * recorrer: si rompía un borde, un icono o el ancla, el gate seguía verde. El
 * recorrido acabaría certificando un sitio del que ya no mira una parte.
 *
 * Leyéndolas del JSON, el gate crece solo con el contenido. Y si el JSON se rompe,
 * esto revienta aquí y no en producción.
 */
const proyectos = JSON.parse(
  readFileSync(new URL('../content/proyectos.json', import.meta.url), 'utf8'),
)
const listaProyectos = Array.isArray(proyectos) ? proyectos : proyectos.proyectos
// Cero fichas es el falso-verde-por-vacío que `just probar` ya caza y que aquí se
// coló: con `proyectos: []` el recorrido decía TODO OK sin haber mirado ninguna.
// La lección estaba escrita en el `justfile` y no se aplicó al copiarla.
if (!Array.isArray(listaProyectos) || listaProyectos.length === 0) {
  console.error(
    'recorrido: cero fichas en content/proyectos.json — el gate no puede estar verde por vacío',
  )
  process.exit(1)
}
const fichas = listaProyectos.map((p) => [
  `ficha-${p.slug.slice(0, 16)}`,
  `/proyectos/${p.slug}/`,
  '#contenido',
])

const paginas = [
  ['portada', '/', '#contenido'],
  ['portafolio', '/portafolio/', '#contenido'],
  ['contratame', '/contratame/', '#contenido'],
  ['servicios', '/servicios/', '#contenido'],
  ...fichas,
  ['cv-es', '/cv/', '#hoja'],
  ['cv-en', '/cv/en/', '#hoja'],
]

let fallos = 0

for (const nombreMotor of MOTORES) {
  const motor = nombreMotor === 'chromium' ? chromium : firefox
  const browser = await motor.launch({
    args: nombreMotor === 'chromium' ? ['--no-sandbox', '--disable-dev-shm-usage'] : [],
  })

  for (const [nombre, ruta, selector] of SOLO_MOVIL ? [] : paginas) {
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

    // ═══ UNA PÁGINA QUE FALTA NO PUEDE TUMBAR EL RECORRIDO ═══
    //
    // Antes, si una página no cargaba —un 404 porque el contenido local va por
    // delante del desplegado, un despliegue a medias, una ruta que se borró— el
    // `waitForSelector` lanzaba y la EXCEPCIÓN SE LLEVABA TODO EL RECORRIDO por
    // delante: las páginas siguientes no llegaban a comprobarse y la salida era un
    // volcado de pila en vez de un informe.
    //
    // Medido el 2026-08-27 contra producción: la ficha de un proyecto todavía sin
    // desplegar reventó el recorrido en la sexta página de catorce, dejando ocho sin
    // mirar. Un gate que se rinde a la primera cubre menos de lo que dice cubrir.
    const respuesta = await page.goto(BASE + ruta, { waitUntil: 'load' }).catch(() => null)
    // El selector es la prueba de que montó. Un `load` llega antes de la hidratación.
    const monto = await page
      .waitForSelector(selector, { timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    if (!monto) {
      fallos++
      const estado = respuesta ? respuesta.status() : 'sin respuesta'
      console.log(
        `${nombreMotor.padEnd(8)} ${nombre.padEnd(22)} MAL no montó ${selector} · HTTP ${estado} · ${ruta}`,
      )
      await page.close()
      continue
    }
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
      `${nombreMotor.padEnd(8)} ${nombre.padEnd(22)} ${ok ? 'OK ' : 'MAL'}${sufijo} ${JSON.stringify(m)}`,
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

  // ── LOS PAYLOADS DE NUXT, ESPERADOS EN VEZ DE ABORTADOS ─────────────────────
  //
  // Nuxt pide `_payload.json` al navegar a una ruta prerrenderizada y también al
  // precargar los enlaces que entran en pantalla. Si una navegación nueva empieza
  // antes de que esa petición acabe, el navegador la cancela y Nuxt lo reporta
  // como NUXT_E7002 en consola, que este recorrido cuenta como error.
  //
  // Medido el 2026-12-16 sirviendo dist en 8099: 10 recorridos completos dieron
  // dos rojos por NUXT_E7002 sin un solo 404 en el servidor. Con los payloads
  // retrasados 1,5 s, TODA navegación que empezaba con uno en vuelo lo abortaba
  // (NS_BINDING_ABORTED), y abrir el menú móvil dispara la precarga de todos sus
  // enlaces: la ventana no es exótica, es cada apertura seguida de la siguiente
  // acción.
  //
  // La espera es por una condición REAL y dentro de la página: cuántos fetch de
  // payload hay sin resolver. No vale `networkidle`: los payloads servidos de
  // caché no aparecen como peticiones para Playwright y seguían abortándose
  // (medido: TypeError: NetworkError en /portafolio/_payload.json justo al
  // desmontar el documento). Este contador los ve a todos.
  await mov.addInitScript(() => {
    const original = window.fetch.bind(window)
    let enVuelo = 0
    Object.defineProperty(window, '__payloadsEnVuelo', { get: () => enVuelo })
    // Los dos datos que Nuxt pide por fetch y cuyo aborto reporta como error de
    // consola: el payload de la ruta y los manifiestos de la app (meta y latest).
    const esDato = (u) => u.includes('/_payload.json') || u.includes('/_nuxt/builds/')
    // Los fallos se acumulan para que el recorrido los pueda imprimir con su URL:
    // un NUXT_E7002 mudo no dice QUÉ se abortó. Se guardan en la ventana y no en
    // una clausura para que la espera los recoja y los vacíe entre navegación y
    // navegación, que es lo que hace que sobrevivan al cambio de documento.
    window.__payloadsFallidos = []
    window.fetch = (...args) => {
      const url = typeof args[0] === 'string' ? args[0] : (args[0]?.url ?? '')
      if (!esDato(url)) return original(...args)
      enVuelo++
      return original(...args)
        .then(
          (respuesta) => {
            if (respuesta.status >= 400)
              window.__payloadsFallidos.push(`HTTP ${respuesta.status}: ${url}`)
            return respuesta
          },
          (error) => {
            window.__payloadsFallidos.push(`rechazado (${error?.name ?? '?'}): ${url}`)
            throw error
          },
        )
        .finally(() => {
          enVuelo--
        })
    }
  })

  /**
   * Las peticiones de datos de Nuxt vistas desde PLAYWRIGHT, no desde la página.
   *
   * El contador de dentro de la página solo ve lo que pasa por `window.fetch`:
   * una petición que nace después de la comprobación, una que no pasa por ahí o
   * una que el navegador cancela al navegar pueden quedar fuera. Estos eventos
   * las ven todas, incluidas las abortadas y las que se cortan al cerrar, que
   * son justo la clase que produce el NUXT_E7002.
   *
   * `iniciadas` es la generación: si una petición nueva nace durante la ventana
   * de quiescencia, la espera vuelve a empezar en vez de dar por bueno el hueco.
   */
  const crearRastreadorPayloads = (page) => {
    const enVuelo = new Set()
    const problemas = []
    let iniciadas = 0
    const esDato = (u) =>
      /\/_payload\.json(\?|$)/.test(u) || /\/_nuxt\/builds\/[^?]*\.json(\?|$)/.test(u)
    page.on('request', (r) => {
      if (!esDato(r.url())) return
      enVuelo.add(r)
      iniciadas++
    })
    page.on('requestfinished', (r) => {
      enVuelo.delete(r)
    })
    // Un aborto de navegación no es un defecto del sitio, pero tampoco se ignora:
    // con la espera de abajo no debe ocurrir, y si ocurre se apunta para que el
    // informe diga qué payload fue en vez de dejar solo un NUXT_E7002 mudo.
    page.on('requestfailed', (r) => {
      if (!esDato(r.url())) return
      enVuelo.delete(r)
      problemas.push(`abortada (${r.failure()?.errorText ?? '?'}): ${r.url()}`)
    })
    page.on('response', (r) => {
      if (esDato(r.url()) && r.status() >= 400) problemas.push(`HTTP ${r.status()}: ${r.url()}`)
    })
    return {
      enVuelo,
      problemas,
      get iniciadas() {
        return iniciadas
      },
    }
  }
  const rastreo = crearRastreadorPayloads(mov)
  const problemasPayload = rastreo.problemas

  /**
   * Espera a que los datos de Nuxt estén QUIETOS, no solo a que un contador diga
   * cero.
   *
   * Tres condiciones, y ninguna sobra:
   *
   *   1. DOS vueltas por el bucle de inactividad. NuxtLink encola sus prefetch en
   *      `requestIdleCallback`; con una sola vuelta no se garantiza ir DESPUÉS de
   *      la suya, porque puede encolarse detrás de la nuestra.
   *   2. Los dos contadores a cero: el de la página (ve los fetch servidos de
   *      caché, que Playwright no ve) y el de Playwright (ve lo que no pasa por
   *      `window.fetch` y lo que se aborta).
   *   3. Una ventana de quiescencia sin NINGUNA petición nueva. Si nace una, se
   *      vuelve a empezar: el contador puede quedarse corto si la petición nace
   *      justo después de la comprobación, y ésa es exactamente la carrera que
   *      quedaba.
   *
   * El plazo no es un reintento: si vence, se apunta el fallo con lo que quedó en
   * vuelo y se sigue, para que el recorrido informe en vez de colgarse.
   */
  const QUIESCENCIA = Number(process.env.QUIESCENCIA ?? 600)
  const PLAZO_PAYLOADS = Number(process.env.PLAZO_PAYLOADS ?? 20000)
  // Un fallo de ESPERA no siempre deja E7002 ni un payload roto: el fetch puede
  // seguir en vuelo y la navegación ni llegar a abortarlo. Se cuenta aparte y se
  // imprime en una línea propia para que el banco de fiabilidad no confunda
  // «el arnés se desbordó» con «todo bien» solo porque no hubo error de consola.
  let esperasFallidas = 0
  const esperarPayloads = async (etiqueta) => {
    const limite = Date.now() + PLAZO_PAYLOADS
    try {
      for (;;) {
        await mov.evaluate(
          () =>
            new Promise((listo) => {
              if (typeof requestIdleCallback !== 'function') return setTimeout(listo, 300)
              requestIdleCallback(() => requestIdleCallback(() => listo(), { timeout: 500 }), {
                timeout: 500,
              })
            }),
        )
        // Tres fotogramas. El IntersectionObserver de NuxtLink entrega sus avisos
        // en el paso de renderizado, DESPUÉS de los rAF de ese mismo fotograma:
        // tres fotogramas garantizan que un enlace recién hecho visible ya avisó
        // (y su prefetch, si toca, ya nació o está a punto).
        await mov.evaluate(
          () =>
            new Promise((listo) => {
              let n = 0
              const paso = () => (++n >= 3 ? listo() : requestAnimationFrame(paso))
              requestAnimationFrame(paso)
            }),
        )
        await mov.waitForFunction(() => (window.__payloadsEnVuelo ?? 0) === 0, null, {
          timeout: Math.max(500, limite - Date.now()),
        })
        const generacion = rastreo.iniciadas
        await mov.waitForTimeout(QUIESCENCIA)
        // Lo que la página vio fallar se recoge SIEMPRE, también cuando la espera
        // sale bien: un fetch rechazado no se resuelve por esperar.
        const fallidos = await mov.evaluate(() => {
          const f = window.__payloadsFallidos ?? []
          window.__payloadsFallidos = []
          return f
        })
        problemasPayload.push(...fallidos)
        const enPagina = await mov.evaluate(() => window.__payloadsEnVuelo ?? 0)
        if (enPagina === 0 && rastreo.enVuelo.size === 0 && rastreo.iniciadas === generacion)
          return true
        if (Date.now() > limite) throw new Error('plazo')
      }
    } catch (e) {
      fallos++
      esperasFallidas++
      const enVuelo = [...rastreo.enVuelo]
        .map((r) => r.url())
        .slice(0, 3)
        .join(', ')
      console.log(
        `${nombreMotor.padEnd(8)} ${etiqueta.padEnd(22)} MAL los payloads no quedaron quietos en ${PLAZO_PAYLOADS / 1000} s (${e.message})${enVuelo ? ` · en vuelo: ${enVuelo}` : ''}`,
      )
      return false
    }
  }

  /**
   * Ir a una página y esperar su ancla, SIN llevarse el recorrido por delante.
   *
   * Medido: borrando `dist/cv/index.html` —el escenario de «falta una página» que
   * este archivo documenta más arriba— el recorrido pasaba de 74 comprobaciones a
   * 15. La excepción mataba el proceso: el CI se ponía rojo, sí, pero por UNA cosa,
   * y todo lo demás quedaba sin mirar. Un gate que se rinde a la primera cubre
   * menos de lo que dice cubrir.
   *
   * Devuelve `false` si no se pudo llegar, para que quien llama se salte lo que
   * dependía de esa página en vez de encadenar fallos sin sentido.
   */
  /**
   * Pulsar algo y esperar lo que produce, sin llevarse el recorrido por delante.
   *
   * Hermano de `irA`, y hace falta por lo mismo: proteger solo las navegaciones
   * dejaba el recorrido muriendo por los CLICS. Medido: con `irA` puesto pero los
   * clics crudos, borrar `dist/portafolio/index.html` seguía matando el proceso a
   * las 20 comprobaciones de 80, y chromium no llegaba a arrancar.
   *
   * Proteger a medias no protege.
   */
  const pulsar = async (selector, espera, etiqueta) => {
    await esperarPayloads(etiqueta)
    try {
      await mov.locator(selector).first().click({ timeout: 6000 })
      if (espera) await mov.waitForSelector(espera, { timeout: 8000 })
      return true
    } catch (e) {
      fallos++
      console.log(
        `${nombreMotor.padEnd(8)} ${etiqueta.padEnd(22)} MAL no se pudo pulsar «${selector}» (${e.name})`,
      )
      return false
    }
  }

  const irA = async (ruta, ancla, etiqueta) => {
    await esperarPayloads(etiqueta)
    try {
      await mov.goto(`${BASE}${ruta}`, { waitUntil: 'load' })
      await mov.waitForSelector(ancla, { timeout: 8000 })
      return true
    } catch (e) {
      fallos++
      console.log(
        `${nombreMotor.padEnd(8)} ${etiqueta.padEnd(22)} MAL no se pudo llegar a ${ruta} (${e.name})`,
      )
      return false
    }
  }
  const errMov = []
  const ajenosMov = []
  mov.on('console', (c) => {
    if (c.type() !== 'error') return
    const t = c.text()
    ;(esAjeno(c.location()?.url ?? '', t) ? ajenosMov : errMov).push(t)
  })
  mov.on('pageerror', (e) => errMov.push(String(e)))
  if (!(await irA('/', '#contenido', 'móvil'))) {
    await browser.close()
    continue
  }
  await mov.waitForTimeout(1400)
  const mm = await mov.evaluate(() => ({
    desborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }))
  await mov.screenshot({ path: `${DIR}/${nombreMotor}-movil.png` })

  // Este era el único clic de apertura sin proteger, pese a que el comentario de
  // más abajo afirmaba que «los clics que ABREN el menú también van protegidos».
  const menuAbierto = await pulsar('button[aria-controls="menu-movil"]', null, 'móvil')
  await mov.waitForTimeout(400)
  const panel = !menuAbierto
    ? { opaco: false, cubre: false, alto: '—' }
    : await mov.evaluate(() => {
        const p = document.getElementById('menu-movil')
        const c = getComputedStyle(p)
        // Un panel de navegación translúcido deja competir dos textos y no se lee ninguno.
        const alfa = c.backgroundColor.match(/[\d.]+\)$/)
        const caja = p.getBoundingClientRect()
        return {
          opaco: !c.backgroundColor.startsWith('rgba') || Number(alfa?.[0].slice(0, -1)) >= 0.99,
          // Que sea opaco NO basta: lo que tapa es la CAJA, y la caja puede encogerse
          // sin que el color cambie. Un `backdrop-filter` en el header —hoy inerte
          // porque el build tira la declaración sin prefijo, mañana quizá no— lo
          // convierte en containing block de sus descendientes `fixed`, y el panel
          // colapsa de 844 px a 136 en los dos motores. Los enlaces se dibujan
          // entonces FUERA de su propio fondo, encima del contenido de la página:
          // exactamente lo que el fondo opaco existe para impedir.
          cubre:
            Math.round(caja.height) >= innerHeight - 4 && Math.round(caja.width) >= innerWidth - 4,
          alto: `${Math.round(caja.height)}/${innerHeight}`,
        }
      })
  await mov.screenshot({ path: `${DIR}/${nombreMotor}-movil-menu.png` })

  // ── ¿SE PUEDE CERRAR TOCÁNDOLO? ────────────────────────────────────────────
  //
  // El defecto que esto caza, medido en producción el 2026-09-01 en los dos
  // motores: la barra superior tenía z-index `auto` y el panel `z-30`, así que
  // el panel opaco se pintaba ENCIMA de su propio botón de cerrar.
  // `elementFromPoint` sobre el centro del botón devolvía `div#menu-movil`.
  //
  // En un móvil no hay tecla Escape. La única salida era navegar a otra página.
  //
  // Se comprueba en DOS niveles a propósito, porque cada uno falla donde el otro
  // no llega: quién recibe el toque (responde POR QUÉ) y si el menú se cierra de
  // verdad (responde QUÉ le pasa a la persona). Un `z-index` correcto con el
  // manejador roto pasaría el primero y no el segundo.
  const quienRecibeElToque = () =>
    mov.evaluate(() => {
      const b = document.querySelector('button[aria-controls="menu-movil"]')
      if (!b) return 'no hay botón de menú'
      const c = b.getBoundingClientRect()
      const encima = document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2)
      if (!encima) return 'nada recibe el toque'
      return b === encima || b.contains(encima)
        ? ''
        : `lo tapa ${encima.tagName.toLowerCase()}${encima.id ? `#${encima.id}` : ''}`
    })

  // Se mide si el PANEL desaparece, no `aria-expanded`. Los dos salen del mismo
  // `abierto`, así que leer el atributo es leer dos veces la misma variable y no
  // una observación del producto: con el panel clavado en pantalla por CSS, el
  // atributo dice `false` y el gate pasaba verde con 844 px de negro encima.
  const menuCerrado = () => mov.locator('#menu-movil').isHidden()

  // La caja del panel, no solo su color. Se mide DENTRO de probarSalida porque el
  // colapso que esto vigila —un `backdrop-filter` en el header, que lo convierte en
  // containing block de sus descendientes `fixed`— solo puede ocurrir con `.cristal`
  // puesta, o sea con la cabecera CONDENSADA. La medición de más arriba se toma en
  // scroll 0, que es el único estado donde el defecto NO puede darse: se reintrodujo
  // ese futuro a mano y el recorrido salió TODO OK con el panel en 390x136.
  const panelCubre = () =>
    mov.evaluate(() => {
      const c = document.getElementById('menu-movil').getBoundingClientRect()
      return {
        cubre: Math.round(c.height) >= innerHeight - 4 && Math.round(c.width) >= innerWidth - 4,
        alto: `${Math.round(c.height)}/${innerHeight}`,
      }
    })

  // Los clics que ABREN el menú también van protegidos. Con el defecto real dentro,
  // el clic no llega, se lanza un TimeoutError sin capturar y el proceso muere: el
  // primer gate reporta MAL y el resto del recorrido no llega a correr. Es la lección
  // que este mismo archivo documenta más arriba —«un gate que se rinde a la primera
  // cubre menos de lo que dice cubrir»— y este PR la había reintroducido.
  const abrirMenu = async (etiqueta) => {
    await esperarPayloads(etiqueta)
    try {
      await mov.click('button[aria-controls="menu-movil"]', { timeout: 4000 })
      await mov.waitForTimeout(400)
    } catch (e) {
      fallos++
      console.log(
        `${nombreMotor.padEnd(8)} ${etiqueta.padEnd(22)} MAL no se pudo abrir (${e.name})`,
      )
      return false
    }
    if (await mov.locator('#menu-movil').isHidden()) {
      fallos++
      console.log(`${nombreMotor.padEnd(8)} ${etiqueta.padEnd(22)} MAL el menú no llegó a abrirse`)
      return false
    }
    // Abrir el menú hace visibles TODOS sus enlaces y dispara sus prefetch. Se
    // esperan antes de devolver porque quien llama suele pulsar un enlace justo
    // después, y esa pulsación abortaría cualquier payload que siguiera en vuelo.
    await esperarPayloads(etiqueta)
    return true
  }

  const probarSalida = async (etiqueta) => {
    await esperarPayloads(etiqueta)
    const caja = await panelCubre()
    const tapado = await quienRecibeElToque()
    // El `try` envuelve SOLO el clic. Con la aserción dentro, un cambio de API de
    // Playwright dejaría el gate en rojo permanente acusando al producto de un
    // defecto que no tiene, y señalando el sitio equivocado.
    let noLlego = ''
    try {
      await mov.click('button[aria-controls="menu-movil"]', { timeout: 4000 })
    } catch (e) {
      noLlego = e.name
    }
    await mov.waitForTimeout(400)
    const cierra = !noLlego && (await menuCerrado())
    const ok = tapado === '' && cierra && caja.cubre
    if (!ok) fallos++
    console.log(
      `${nombreMotor.padEnd(8)} ${etiqueta.padEnd(22)} ${ok ? 'OK ' : 'MAL'} ${tapado || 'el botón recibe el toque'}${cierra ? ' y cierra' : ` y NO cierra${noLlego ? ` (${noLlego})` : ''}`}${caja.cubre ? '' : ` · el panel NO cubre: ${caja.alto}`}`,
    )
  }

  await probarSalida('menú móvil: salida')

  // Y con la cabecera condensada, que es como se abre casi siempre en uso real:
  // ahí es `.cristal` y `py-3`, 61 px de alto en vez de 85, y el botón cae en otro
  // sitio. El caso de arriba solo mide el menú abierto desde lo alto de la página.
  await mov.evaluate(() => window.scrollTo(0, 600))
  await mov.waitForTimeout(300)
  if (await abrirMenu('menú móvil: ya bajado')) await probarSalida('menú móvil: ya bajado')

  // ── GIRAR EL MÓVIL NO PUEDE CONGELAR LA PÁGINA ─────────────────────────────
  //
  // El panel y su botón son `md:hidden`, y el bloqueo de scroll no. Al cruzar las
  // 48rem desaparecen los dos y el `overflow: hidden` se queda: la página se queda
  // muerta, sin panel, sin botón y sin nada que lo explique. Medido a 844 px, que
  // es el ancho horizontal de un iPhone 14; un Pixel 7 son 915 y un 14 Pro Max 932.
  await abrirMenu('girar no congela')
  await mov.setViewportSize({ width: 844, height: 390 })
  await mov.waitForTimeout(400)
  const trasGirar = await mov.evaluate(() => document.documentElement.style.overflow || '')
  const okGiro = trasGirar !== 'hidden'
  if (!okGiro) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'girar no congela'.padEnd(22)} ${okGiro ? 'OK ' : 'MAL'} html.overflow=${JSON.stringify(trasGirar)}`,
  )
  await mov.setViewportSize({ width: 390, height: 844 })
  await mov.evaluate(() => window.scrollTo(0, 0))
  await mov.waitForTimeout(300)

  // ── EL PORTAFOLIO AGRUPA DE VERDAD ─────────────────────────────────────────
  //
  // Sin esto no hay gate: la página seguiría compilando, desplegándose y sirviendo
  // las mismas tarjetas sin una sola cabecera de grupo, y el recorrido —que solo
  // comprueba `#contenido`— saldría verde. Un cambio de producto sin nada que
  // pueda ponerse rojo es un cambio que se deshace solo en el siguiente refactor.
  //
  // Se afirma también que NO hay grupos vacíos: una cabecera sobre una lista sin
  // piezas anuncia algo que no está, y es peor que no dividir.
  await mov.setViewportSize({ width: 1280, height: 900 })
  const hayPortafolio = await irA('/portafolio/', '#contenido', 'portafolio agrupado')
  await mov.waitForTimeout(500)
  // Se compara contra los DATOS, no contra la página consigo misma.
  //
  // La primera versión afirmaba «la suma de los grupos es el total» y era una
  // tautología: el total se contaba de la página, y en /portafolio todos esos
  // enlaces están dentro de una sección, así que una pieza que se cae de los grupos
  // desaparece de LOS DOS LADOS de la ecuación. Una revisión lo demostró añadiendo
  // una categoría al tipo sin tocar la página: la pieza se caía del portafolio, del
  // build y seguía anunciada en el sitemap, con las 145 pruebas y el recorrido en
  // verde. Los duplicados pasaban igual.
  //
  // Comparar contra `content/proyectos.json` caza pérdida, duplicación y un `id`
  // renombrado en una sola expresión, y quita la lista de categorías clavada aquí
  // —que además estaba al revés: olvidar un grupo dejaba verde, y añadir uno bien
  // ponía rojo hasta que alguien editara este archivo.
  const esperados = new Set(listaProyectos.map((p) => `/proyectos/${p.slug}`))
  const grupos = !hayPortafolio
    ? []
    : await mov.evaluate(() =>
        [...document.querySelectorAll('section[id]')]
          .map((s) => ({
            id: s.id,
            titulo: (s.querySelector('h2')?.textContent ?? '').trim(),
            // Solo los enlaces: cada tarjeta es un <article> QUE CONTIENE un enlace.
            piezas: [...s.querySelectorAll('a[href^="/proyectos/"]')].map((a) =>
              (a.getAttribute('href') ?? '').replace(/\/$/, ''),
            ),
          }))
          .filter((s) => s.piezas.length > 0),
      )
  const pintados = grupos.flatMap((g) => g.piezas)
  const sobran = pintados.filter((h) => !esperados.has(h))
  const faltan = [...esperados].filter((h) => !pintados.includes(h))
  const duplicadas = new Set(pintados).size !== pintados.length
  const okGrupos =
    grupos.length >= 1 &&
    grupos.every((g) => g.titulo.length > 0) &&
    sobran.length === 0 &&
    faltan.length === 0 &&
    !duplicadas
  if (!okGrupos) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'portafolio agrupado'.padEnd(22)} ${okGrupos ? 'OK ' : 'MAL'} ${grupos.map((g) => `${g.id}:${g.piezas.length}`).join(' ') || 'sin grupos'} de ${esperados.size} en los datos${faltan.length ? ` · FALTAN ${faltan.join(',')}` : ''}${sobran.length ? ` · SOBRAN ${sobran.join(',')}` : ''}${duplicadas ? ' · DUPLICADAS' : ''}`,
  )

  // ── LAS MINIATURAS: QUE SE SIRVAN, Y QUE NINGUNA TARJETA SE QUEDE CORTA ────
  //
  // `pruebas/miniaturas.test.ts` mide que el índice y `public/` digan lo mismo. Eso
  // NO alcanza a lo único que ve el visitante: si el navegador consigue la imagen.
  // Un `.webp` que existe en el repositorio pero no llega a `dist/` —por un
  // `.gitignore`, por `nitro.publicAssets`, por un despliegue a medias— da un 404
  // que el sistema de ficheros no puede detectar. Aquí se mide contra el sitio ya
  // construido, que es donde vive el defecto.
  //
  // `naturalWidth` es el detector: una imagen que devolvió 404 se queda en 0 y no
  // dispara ningún error visible. Comprobar `complete` no vale — una imagen rota
  // también «completa».
  //
  // Y se afirma la CAJA en todas las tarjetas, no solo en las que tienen foto: el
  // bloque generado es el estado normal de tres de las cinco piezas, así que una
  // tarjeta sin caja no es «una que no tiene captura», es una que se rompió.
  const cajas = !hayPortafolio
    ? { tarjetas: 0, conCaja: 0, imagenes: [] }
    : await mov.evaluate(async () => {
        // ═══ HAY QUE BAJAR ANTES DE MIRAR, Y NO POR LO QUE PARECE ═══
        //
        // Las miniaturas son `loading="lazy"`. La sospecha razonable era que sin
        // bajar, la tercera tarjeta daría `naturalWidth = 0` y el gate acusaría a
        // una imagen sana. Se midió quitando este `scrollTo`, y NO es eso:
        // Chromium tiene un umbral generoso, las cargó igual y salió verde.
        //
        // Lo que pasa de verdad es peor, y solo lo enseñó Firefox, que sí respeta
        // el pliegue: la imagen no se pide, `complete` se queda en `false` PARA
        // SIEMPRE, y ni `onload` ni `onerror` llegan nunca. La espera de abajo no
        // se resolvía y el recorrido se COLGABA — medido: más de veinte minutos sin
        // imprimir una línea, hubo que matarlo. No rojo: colgado, que es la única
        // forma de fallo que un CI no sabe leer, y la que se come el presupuesto de
        // minutos entero antes de que nadie se entere.
        //
        // De ahí las dos medidas, y ninguna sobra: se baja —que es además lo que
        // hace un visitante— y la espera lleva plazo. Quitar el `lazy` para que el
        // gate lo tuviera más fácil sería empeorar el producto para simplificar su
        // medición, que es el trato al revés.
        window.scrollTo(0, document.body.scrollHeight)
        const imgs = [...document.querySelectorAll('img[src^="/miniaturas/"]')]
        await Promise.all(
          imgs.map((i) =>
            i.complete
              ? null
              : Promise.race([
                  new Promise((r) => {
                    // `onerror` también resuelve: una imagen rota tiene que llegar
                    // a la aserción, no morir en el plazo.
                    i.onload = r
                    i.onerror = r
                  }),
                  // El plazo NO tapa nada: al vencer, la imagen sigue con
                  // `naturalWidth = 0` y la aserción la marca igual. Lo único que
                  // cambia es colgarse por fallar, que es lo mínimo exigible.
                  new Promise((r) => setTimeout(r, 5000)),
                ]),
          ),
        )
        const tarjetas = [...document.querySelectorAll('article')].filter((a) =>
          a.querySelector('a[href^="/proyectos/"]'),
        )
        return {
          tarjetas: tarjetas.length,
          // La caja es el primer hijo del artículo, y tiene que ocupar alto real:
          // sin `aspect-ratio` mediría 0 hasta que descargue la imagen y empujaría
          // el texto al llegar. Un alto de 0 aquí ES el desplazamiento de layout.
          conCaja: tarjetas.filter((a) => (a.firstElementChild?.clientHeight ?? 0) > 40).length,
          imagenes: imgs.map((i) => ({ src: i.getAttribute('src'), ancho: i.naturalWidth })),
        }
      })
  const rotas = cajas.imagenes.filter((i) => i.ancho === 0)
  // Contra los DATOS, no contra la página: si la página pinta cero imágenes y se
  // comparara consigo misma, «cero rotas de cero» saldría verde.
  const esperadas = JSON.parse(
    readFileSync(new URL('../content/miniaturas.json', import.meta.url), 'utf8'),
  ).length
  const okMiniaturas =
    hayPortafolio &&
    cajas.tarjetas > 0 &&
    cajas.conCaja === cajas.tarjetas &&
    cajas.imagenes.length === esperadas &&
    rotas.length === 0
  if (!okMiniaturas) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'miniaturas'.padEnd(22)} ${okMiniaturas ? 'OK ' : 'MAL'} ${cajas.conCaja}/${cajas.tarjetas} tarjetas con caja · ${cajas.imagenes.length} imagen(es) de ${esperadas} en el índice${rotas.length ? ` · NO CARGAN ${rotas.map((r) => r.src).join(',')}` : ''}`,
  )

  // ── LA TRADUCCIÓN DE CORTESÍA NO SE COBRA EN QUIEN NO LA USA ───────────────
  //
  // Lo que se afirma es lo contrario de lo habitual: que el control NO esté.
  //
  // Firefox no tiene la API `Translator`, así que este motor mide exactamente el
  // caso que importa —la inmensa mayoría de las visitas—: si en Firefox apareciera
  // el selector de idioma, sería un botón que promete y no cumple, que es peor que
  // no tenerlo. Y como el componente se monta en cliente, tampoco puede haber ni
  // un byte suyo en el HTML que descarga un rastreador.
  //
  // Chromium hace la otra mitad: ahí el control SÍ puede existir, y lo que se mide
  // es que su presencia coincida con la de la API en vez de con nada.
  const tieneApi = await mov.evaluate(() => 'Translator' in self)
  const hayControl = (await mov.locator('[data-cortesia]').count()) > 0
  // Del HTML SERVIDO, no del DOM ya hidratado: es lo único que ve un buscador.
  const servido = await (await request.newContext()).get(`${BASE}/portafolio/`)
  const enElHtml = /data-cortesia/.test(await servido.text())
  const okCortesia = hayControl === tieneApi && !enElHtml
  if (!okCortesia) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'traducción de cortesía'.padEnd(22)} ${okCortesia ? 'OK ' : 'MAL'} API=${tieneApi ? 'sí' : 'no'} control=${hayControl ? 'sí' : 'no'} · en el HTML servido=${enElHtml ? 'SÍ (mal)' : 'no'}`,
  )

  // La regla que separa esto de un widget de traducción cualquiera: pedir inglés
  // en `/cv/` lleva al documento que Rene ESCRIBIÓ en inglés, no al traductor.
  //
  // `queOfrecer` ya está probado en frío, y aun así esto hace falta: lo que falla
  // en este repo una y otra vez no es la función, es el CABLE. Una `ruta.path` con
  // barra final, un `navigateTo` que no se espera, un botón que no llama a lo que
  // dice — nada de eso lo ve una prueba unitaria, y todo deja al visitante leyendo
  // una traducción automática de un texto que existe escrito a mano.
  //
  // Solo donde hay control, que es donde la afirmación tiene sentido.
  if (hayControl) {
    let destino = '(no se intentó)'
    let okEscrita = false
    try {
      await irA('/cv/', '#hoja', 'CV: inglés va al escrito')
      await mov.locator('[data-cortesia] button').last().click()
      // El segundo clic NAVEGA a /cv/en: esperar antes, como en cualquier goto.
      await esperarPayloads('CV: inglés va al escrito')
      await mov.locator('[data-cortesia] button', { hasText: 'English' }).click()
      await mov.waitForURL(/\/cv\/en\/?$/, { timeout: 8000 })
      destino = new URL(mov.url()).pathname
      okEscrita = /\/cv\/en\/?$/.test(destino)
    } catch {
      destino = new URL(mov.url()).pathname
    }
    if (!okEscrita) fallos++
    console.log(
      `${nombreMotor.padEnd(8)} ${'CV: inglés → escrito'.padEnd(22)} ${okEscrita ? 'OK ' : 'MAL'} pedir English en /cv/ → ${destino} (se esperaba /cv/en)`,
    )
  }

  // ── EL CV: ENLACES PULSABLES Y UNA SALIDA DE VERDAD ────────────────────────
  //
  // Dos defectos medidos en producción el 2026-09-01, los dos en la misma hoja.
  //
  // 1) UN SOLO `<a>` en todo el CV, el del correo. GitHub, LinkedIn, el sitio y el
  //    repo de cada proyecto destacado se pintaban como texto muerto, y el `demo`
  //    no se pintaba en absoluto. Un CV cuyos enlaces no se pueden pulsar obliga a
  //    copiar la URL a mano; en un PDF enviado a una candidatura, es casi como no
  //    ponerlos.
  //
  // 2) Un BUCLE. /cv → English → Volver aterrizaba en /cv, y desde ahí Volver
  //    apuntaba a /cv/en: una vez cambiado el idioma, el botón ya no salía del CV.
  //    Y la etiqueta decía «volver a el CV» estando en el CV.
  await mov.setViewportSize({ width: 1280, height: 900 })
  const hayCV = await irA('/cv/', '#hoja', 'CV: enlaces pulsables')
  await mov.waitForTimeout(500)

  const enlacesCV = !hayCV
    ? { total: 0, github: false, repo: false, correo: false, enFilas: 0, sinEsquema: [] }
    : await mov.evaluate(() => {
        const hoja = document.getElementById('hoja')
        const anclas = [...hoja.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'))
        return {
          total: anclas.length,
          github: anclas.some((h) => h.includes('github.com')),
          // El repo de un destacado: el defecto exacto era que salía como <p> de texto.
          repo: anclas.some((h) => /github\.com\/enerBydev\/[a-z]/i.test(h)),
          // Las anclas de la FILA de cada destacado, que es donde van `repo` y `demo`.
          //
          // Contar por `href` no vale: el `demo` del destacado `enerby-dev` es
          // `https://enerby.dev`, idéntico al enlace del sitio de la cabecera, así que
          // el gate daba verde con el demo devuelto a <span>. Y un umbral de «al menos
          // N anclas» tampoco: quedaban 6 y ya pasaba. Se cuenta dónde tienen que
          // estar.
          enFilas: [...hoja.querySelectorAll('.entrada-sub a[href]')].length,
          correo: anclas.some((h) => h.startsWith('mailto:')),
          // Ninguno puede haber perdido el esquema: sin él, el href es inservible.
          sinEsquema: anclas.filter((h) => !/^(https?:|mailto:|\/)/.test(h)),
        }
      })
  const okEnlaces =
    enlacesCV.total >= 4 &&
    enlacesCV.github &&
    enlacesCV.repo &&
    // Tres destacados: dos con repo, y `enerby-dev` que solo tiene demo.
    enlacesCV.enFilas >= 3 &&
    enlacesCV.correo &&
    enlacesCV.sinEsquema.length === 0
  if (!okEnlaces) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'CV: enlaces pulsables'.padEnd(22)} ${okEnlaces ? 'OK ' : 'MAL'} ${enlacesCV.total} anclas${enlacesCV.repo ? '' : ' · el repo NO es enlace'} · ${enlacesCV.enFilas} en filas de destacado${enlacesCV.sinEsquema.length ? ` · sin esquema: ${enlacesCV.sinEsquema.join(',')}` : ''}`,
  )

  // ── LA VERSIÓN WORD: ENLACE Y ARCHIVO ─────────────────────────────────────
  //
  // El DOCX es un artefacto de public/cv como el PDF. Un enlace que apunte a un
  // archivo que no se publicó (o al nombre del otro idioma) no da error de
  // consola: se descubre al pulsarlo. Se comprueba el href esperado Y que el
  // archivo responda.
  const docxCV = !hayCV
    ? null
    : await mov.evaluate(() => {
        const a = document.querySelector('.sin-impresion a[href$=".docx"]')
        return a ? { href: a.getAttribute('href'), descarga: a.hasAttribute('download') } : null
      })
  const respuestaDocx = docxCV ? await mov.request.get(BASE + docxCV.href) : null
  const tipoDocx = respuestaDocx?.headers()['content-type'] ?? ''
  const okDocx =
    !hayCV ||
    (docxCV !== null &&
      docxCV.href === '/cv/enerby-cv-es.docx' &&
      docxCV.descarga &&
      respuestaDocx?.status() === 200 &&
      tipoDocx.includes('wordprocessingml'))
  if (hayCV && !okDocx) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'CV: versión Word'.padEnd(22)} ${!hayCV ? '— omitido' : okDocx ? 'OK ' : 'MAL'} ${docxCV?.href ?? 'sin enlace'} · HTTP ${respuestaDocx?.status() ?? '--'} · ${tipoDocx || 'sin tipo'}`,
  )

  // ── EL MISMO DISEÑO QUE EL PDF ─────────────────────────────────────────────
  //
  // CV-24: la vista web de /cv/ se pintaba con HojaCV.vue y su CSS antiguo
  // (azul #0f7fb5, glifo [X], viñetas de guion azul) mientras el PDF ya era el
  // documento LaTeX monocromático. El contenido era el nuevo y el PDF descargado
  // también, así que la web mostraba OTRO CV sin que ningún gate se pusiera rojo:
  // la paridad web/PDF compara texto, no estilos. Esto mide los estilos
  // COMPUTADOS en un motor real contra los tokens de app/cv/diseno.ts.
  const disenoCV = !hayCV
    ? null
    : await mov.evaluate(() => {
        const hoja = document.getElementById('hoja')
        if (!hoja) return null
        const h1 = hoja.querySelector('h1')
        const h2 = hoja.querySelector('h2')
        const li = hoja.querySelector('ul li')
        const contacto = hoja.querySelector('.hoja-contacto a')
        const meta = hoja.querySelector('.entrada-meta')
        const css = (el) => (el ? getComputedStyle(el) : null)
        const antes = li ? getComputedStyle(li, '::before') : null
        const c = (s) => (s ? s.replace(/\s+/g, '') : '')
        const propio = css(hoja)
        return {
          glifo: hoja.querySelector('.hoja-glifo') !== null || hoja.querySelector('svg') !== null,
          variables: {
            acento: propio?.getPropertyValue('--cv-acento').trim(),
            cuerpo: propio?.getPropertyValue('--cv-cuerpo').trim(),
            secundario: propio?.getPropertyValue('--cv-secundario').trim(),
            filete: propio?.getPropertyValue('--cv-filete').trim(),
          },
          hoja: c(propio?.color),
          h1: c(css(h1)?.color),
          h2: c(css(h2)?.color),
          h2Filete: c(css(h2)?.borderBottomColor),
          cuerpoTamano: Number.parseFloat(propio?.fontSize ?? '0'),
          contacto: c(css(contacto)?.color),
          meta: c(css(meta)?.color),
          vineta: { contenido: antes?.content ?? '', color: c(antes?.color) },
          borde: c(propio?.borderTopColor),
        }
      })
  const okDisenoCV =
    !hayCV ||
    (disenoCV !== null &&
      !disenoCV.glifo &&
      disenoCV.variables.acento.toLowerCase() === '#000000' &&
      disenoCV.variables.cuerpo.toLowerCase() === '#14181a' &&
      disenoCV.variables.secundario.toLowerCase() === '#3d4a4d' &&
      disenoCV.variables.filete.toLowerCase() === '#8a9497' &&
      disenoCV.hoja === 'rgb(20,24,26)' &&
      disenoCV.h1 === 'rgb(0,0,0)' &&
      disenoCV.h2 === 'rgb(0,0,0)' &&
      disenoCV.h2Filete === 'rgb(138,148,151)' &&
      Math.abs(disenoCV.cuerpoTamano - 13.6) < 0.05 &&
      disenoCV.contacto === 'rgb(61,74,77)' &&
      disenoCV.meta === 'rgb(61,74,77)' &&
      disenoCV.vineta.contenido.includes('•') &&
      disenoCV.vineta.color === 'rgb(0,0,0)' &&
      disenoCV.borde === 'rgba(20,24,26,0.15)')
  if (hayCV && !okDisenoCV) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'CV: diseño = PDF'.padEnd(22)} ${!hayCV ? '—  omitido' : okDisenoCV ? 'OK ' : 'MAL'} h1=${disenoCV?.h1} h2=${disenoCV?.h2} filete=${disenoCV?.h2Filete} cuerpo=${disenoCV?.cuerpoTamano}px glifo=${disenoCV?.glifo ? 'SÍ' : 'no'} borde=${disenoCV?.borde}`,
  )

  // ── LAS DOS SECCIONES NUEVAS DEL CV ────────────────────────────────────────
  //
  // «Cursos y certificaciones» se oculta SOLA cuando no hay ninguno: una sección
  // vacía dice más de ti que no tenerla. Se comprueba la COHERENCIA con los datos
  // en las dos direcciones —si el archivo tiene cursos la sección está, y si no,
  // no— porque un gate que solo mira la ausencia pasaría verde con la sección rota.
  //
  // Y «Idiomas» e «Información adicional» van EN PARALELO, no apiladas: en una hoja
  // que se imprime a una página, dos bloques de tres líneas uno debajo del otro
  // gastan el doble de alto del necesario.
  const cvJson = JSON.parse(readFileSync('./content/cv.json', 'utf8'))
  const hayCursos = (cvJson.es?.cursos ?? []).length > 0
  // El `?? { … }` no es paranoia: si no se llegó al CV, `#hoja` no existe y el
  // `evaluate` reventaba con «Cannot read properties of null». Es el mismo defecto
  // que `irA` acaba de cerrar un nivel más arriba — protegerlo a medias no protege.
  const secciones = !hayCV
    ? { titulos: [], idiomas: null, adicional: null }
    : await mov.evaluate(() => {
        const hoja = document.getElementById('hoja')
        if (!hoja) return { titulos: [], idiomas: null, adicional: null }
        const titulos = [...hoja.querySelectorAll('h2')].map((h) => (h.textContent ?? '').trim())
        const caja = (texto) => {
          const h = [...hoja.querySelectorAll('h2')].find(
            (x) => (x.textContent ?? '').trim() === texto,
          )
          const s = h?.closest('section')
          if (!s) return null
          const r = s.getBoundingClientRect()
          return { x: Math.round(r.x), y: Math.round(r.y), ancho: Math.round(r.width) }
        }
        return { titulos, idiomas: caja('Idiomas'), adicional: caja('Información adicional') }
      })
  const cursosVisible = secciones.titulos.some((t) => /Cursos y certificaciones/i.test(t))
  const okCursos = cursosVisible === hayCursos
  if (!okCursos) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'CV: cursos coherente'.padEnd(22)} ${okCursos ? 'OK ' : 'MAL'} el archivo tiene ${hayCursos ? 'cursos' : 'ninguno'} y la sección ${cursosVisible ? 'SÍ' : 'no'} está`,
  )

  // Lado a lado = misma línea vertical y columnas distintas. Comparar solo la `y`
  // dejaría pasar dos bloques apilados con margen negativo; comparar solo la `x`,
  // dos que estuvieran en columnas distintas de páginas distintas.
  // ── EL TELÉFONO NO ESTÁ EN LA PÁGINA INDEXADA ──────────────────────────────
  //
  // `/cv/` y `/cv/en/` están en el sitemap y sin `noindex` a propósito: que Google
  // encuentre este CV cuando alguien busque el nombre es una ventaja. Pero un
  // número en texto plano dentro de una página indexada es el dato que recogen los
  // bots que arman listas para robocalls y SMS. Vive en el PDF, donde el paso de
  // descargarlo ya filtra a casi todo el rascado automático.
  //
  // Se comprueba en las DOS direcciones: que no esté sin la query, y que SÍ esté
  // con ella. Sin la segunda mitad, borrar el teléfono del todo pasaría verde y el
  // PDF saldría sin él.
  const TELEFONO = /\+?52[\s.-]?867[\s.-]?272[\s.-]?8017|8672728017/
  const enLaPagina = !hayCV
    ? { sinQuery: false, conQuery: false }
    : await (async () => {
        const sinQuery = TELEFONO.test(await mov.evaluate(() => document.body.innerText))
        await esperarPayloads('CV: teléfono solo al imprimir')
        await mov.goto(`${BASE}/cv/?imprimir=1`, { waitUntil: 'load' }).catch(() => undefined)
        await mov.waitForTimeout(600)
        const conQuery = TELEFONO.test(await mov.evaluate(() => document.body.innerText))
        await esperarPayloads('CV: teléfono solo al imprimir')
        await mov.goto(`${BASE}/cv/`, { waitUntil: 'load' }).catch(() => undefined)
        await mov.waitForTimeout(400)
        return { sinQuery, conQuery }
      })()
  const okTelefono = !hayCV || (!enLaPagina.sinQuery && enLaPagina.conQuery)
  if (hayCV && !okTelefono) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'CV: teléfono solo al imprimir'.padEnd(22)} ${!hayCV ? '—  omitido' : okTelefono ? 'OK ' : 'MAL'} en la página ${enLaPagina.sinQuery ? 'SÍ (mal)' : 'no'} · al imprimir ${enLaPagina.conQuery ? 'sí' : 'NO (mal)'}`,
  )

  // ── LOS DESTACADOS DEL CV VAN AGRUPADOS, COMO EL PORTAFOLIO ────────────────
  //
  // Dos documentos del mismo trabajo contando la misma historia de dos formas
  // distintas se lee como descuido. Y en un CV el orden ES el argumento: agrupado
  // dice «hago las dos cosas», en lista dice «hice cinco cosas».
  //
  // Se cuenta contra los DATOS, no contra un umbral. «Al menos un grupo» no puede
  // ver que falte un grupo ni que falte una pieza: una revisión quitó una categoría
  // del bucle y el CV perdió `enerby-dev` —el destacado que ES este sitio— con el
  // gate en verde. Y con una categoría NUEVA, el portafolio la enseñaba y el CV la
  // perdía en silencio, junto con el PDF que se manda a una candidatura.
  const esperadosCV = (cvJson.es?.destacados ?? []).length
  const cv2 = !hayCV
    ? { rotulos: [], piezas: 0 }
    : await mov.evaluate(() => {
        const hoja = document.getElementById('hoja')
        if (!hoja) return { rotulos: [], piezas: 0 }
        const seccion = [...hoja.querySelectorAll('section')].find((s) =>
          s.querySelector('.grupo-categoria'),
        )
        return {
          rotulos: [...hoja.querySelectorAll('.grupo-categoria')].map((h) =>
            (h.textContent ?? '').trim(),
          ),
          piezas: seccion ? seccion.querySelectorAll('.entrada').length : 0,
        }
      })
  const okGruposCV =
    !hayCV ||
    (cv2.rotulos.length >= 1 &&
      // Ningún rótulo en blanco: `categorias` es un objeto y la prueba de
      // etiquetas vacías solo miraba las de primer nivel, así que dos cadenas
      // vacías pintaban dos encabezados en blanco en el CV y en el PDF.
      cv2.rotulos.every((r) => r.length > 0) &&
      // Y ninguna pieza perdida entre los grupos.
      cv2.piezas === esperadosCV)
  if (hayCV && !okGruposCV) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'CV: destacados agrupados'.padEnd(22)} ${!hayCV ? '—  omitido' : okGruposCV ? 'OK ' : 'MAL'} [${cv2.rotulos.map((r) => r || '(en blanco)').join(' · ') || 'sin grupos'}] ${cv2.piezas}/${esperadosCV} piezas`,
  )

  // ── LO QUE SE PRECARGA ES LO QUE SE PINTA ──────────────────────────────────
  //
  // Medido contra producción: el CV precargaba `jost-300`, que no pinta en ningún
  // elemento de esas páginas —la `@font-face` acababa en estado `unloaded`—, y NO
  // precargaba `jost-500`, la que compone el nombre a 256 px del borde superior.
  // Pedir por adelantado lo que no se usa y dejar para después lo único que se ve
  // es el desajuste exacto que un preload existe para evitar.
  //
  // Nada lo miraba: no había una sola mención de fuentes en este archivo.
  // `document.fonts.ready` antes de leer los estados: con `font-display: swap` se
  // leen en carrera, y hoy pasaba solo porque hay dos `evaluate` por delante. Es un
  // rojo intermitente esperando a ocurrir en una máquina más lenta.
  if (hayCV) await mov.evaluate(() => document.fonts.ready)
  const fuentes = !hayCV
    ? { precargadas: [], usadas: [], sinUsar: [] }
    : await mov.evaluate(() => ({
        precargadas: [...document.querySelectorAll('link[rel="preload"][as="font"]')].map((l) =>
          (l.getAttribute('href') ?? '').split('/').pop(),
        ),
        // Las que el navegador dice haber cargado DE VERDAD para pintar esta página.
        usadas: [...document.fonts]
          .filter((f) => f.status === 'loaded')
          .map((f) => `${f.family}-${f.weight}`),
        // La otra mitad del defecto: lo que se pide por adelantado y NO se pinta.
        // El docstring decía que el fallo era doble y el gate solo miraba una mitad.
        sinUsar: [...document.fonts]
          .filter((f) => f.status === 'unloaded')
          .map((f) => `${f.family}-${f.weight}`),
      }))
  // La 500 es la del nombre: si se precarga y se usa, el desajuste está cerrado.
  const precargaLa500 = fuentes.precargadas.some((f) => f?.includes('jost-500'))
  const usaLa500 = fuentes.usadas.some((f) => f.includes('500'))
  // Y que NINGUNA de las precargadas se quede sin pintar: ése era el defecto
  // completo, y con la mitad medida seguía costando 8,5 KB en la ruta crítica.
  const precargaDeMas = fuentes.precargadas.filter((f) => {
    const peso = (f ?? '').match(/-(\d{3})\./)?.[1]
    return peso && fuentes.sinUsar.some((u) => u.includes(peso))
  })
  const okFuentes = !hayCV || (precargaLa500 && usaLa500 && precargaDeMas.length === 0)
  if (hayCV && !okFuentes) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'CV: precarga lo que pinta'.padEnd(22)} ${!hayCV ? '—  omitido' : okFuentes ? 'OK ' : 'MAL'} precarga [${fuentes.precargadas.join(' ')}]${precargaDeMas.length ? ` · SOBRA ${precargaDeMas.join(' ')}` : ''}${precargaLa500 ? '' : ' · FALTA jost-500'}`,
  )

  // Lado a lado de verdad: misma línea, sin solaparse, y con anchos parecidos. Con
  // solo «misma y» y «x mayor» pasaban verde dos columnas superpuestas 10 mm y una
  // de ancho absurdo — medido por una revisión.
  const izq = secciones.idiomas
  const der = secciones.adicional
  const enParalelo =
    izq &&
    der &&
    Math.abs(izq.y - der.y) < 12 &&
    // sin solape: la derecha empieza DESPUÉS de que acabe la izquierda
    der.x >= izq.x + izq.ancho &&
    // y sin hueco absurdo entre ellas
    der.x - (izq.x + izq.ancho) < 60 &&
    // anchos comparables: una columna de 500 px junto a una de 40 no es una pareja
    Math.min(izq.ancho, der.ancho) / Math.max(izq.ancho, der.ancho) > 0.6
  if (!enParalelo) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'CV: idiomas en paralelo'.padEnd(22)} ${enParalelo ? 'OK ' : 'MAL'} idiomas@${izq?.x},${izq?.y} ${izq?.ancho}px · adicional@${der?.x},${der?.y} ${der?.ancho}px`,
  )

  // La salida. Se llega al CV **pulsando el enlace**, no con `goto`: una carga
  // directa no deja historial de la aplicación, así que `history.state.back` es
  // null y `useVolver` cae a la etiqueta de reserva. Con `goto`, el gate salía
  // verde aunque se quitaran `esLaMisma`, el verbo y los nombres — medido: no
  // ejercitaba ninguno de los tres. Es la diferencia entre visitar la página y
  // recorrerla como una persona.
  const puedeSalida =
    (await irA('/portafolio/', '#contenido', 'CV: salida del idioma')) &&
    (await pulsar('a[href="/cv"], a[href="/cv/"]', '#hoja', 'CV: salida del idioma'))
  await mov.waitForTimeout(600)
  // Cambiar de idioma y volver: el bucle aparecía justo aquí.
  if (puedeSalida) {
    await pulsar('#hoja a[href*="/cv/en"], a[href*="/cv/en"]', null, 'CV: salida del idioma')
  }
  await mov.waitForTimeout(700)
  const enIngles = new URL(mov.url()).pathname
  // El botón es el primer enlace de la barra de herramientas, que no se imprime.
  // Buscarlo por el texto «volver» no vale: en /cv/en debe estar EN INGLÉS, y ése
  // es justamente uno de los defectos que esto vigila.
  const salida = await mov.evaluate(() => {
    const a = document.querySelector('.sin-impresion a')
    return a ? { href: a.getAttribute('href'), texto: (a.textContent ?? '').trim() } : null
  })
  const okSalida =
    enIngles.startsWith('/cv/en') &&
    Boolean(salida) &&
    // No puede volver al propio CV: ése era el bucle.
    !salida.href.startsWith('/cv') &&
    // Tiene que llevar a donde se estaba de verdad, no a la reserva por defecto.
    salida.href.startsWith('/portafolio') &&
    // Ni decir «a el», que es la contracción sin hacer.
    !/\ba el\b/.test(salida.texto) &&
    // Ni una sola palabra en español dentro del CV en inglés. «back a Portafolio»
    // era el resultado real de traducir dos de las tres ramas de `nombreDe`.
    !/\b(volver|al?|el|la|inicio|portafolio|servicios|recursos)\b/i.test(salida.texto) &&
    /^back\b/.test(salida.texto)
  if (!okSalida) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'CV: salida del idioma'.padEnd(22)} ${okSalida ? 'OK ' : 'MAL'} en ${enIngles} → volver=${JSON.stringify(salida?.href)} «${salida?.texto ?? ''}»`,
  )

  // Y el ATRÁS DEL NAVEGADOR, que es lo que justifica el `replace` del conmutador.
  // Sin él, cambiar de idioma empuja una entrada de historial y Atrás devuelve al
  // CV en el otro idioma en vez de salir. La comprobación de arriba NO lo distingue
  // —el arreglo de `useVolver` la deja verde igual—, así que sin este caso el
  // `replace` sería código sin nada que lo respalde.
  await esperarPayloads('CV: atrás no rebota')
  await mov.goBack().catch(() => undefined)
  await mov.waitForTimeout(700)
  const trasAtras = new URL(mov.url()).pathname
  const okAtras = trasAtras.startsWith('/portafolio')
  if (!okAtras) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'CV: atrás no rebota'.padEnd(22)} ${okAtras ? 'OK ' : 'MAL'} atrás desde /cv/en → ${trasAtras} (se esperaba /portafolio/)`,
  )

  await mov.setViewportSize({ width: 390, height: 844 })

  // ── TOCAR EL ENLACE DE LA PÁGINA EN LA QUE YA ESTÁS ────────────────────────
  //
  // El panel se cerraba por un `watch` sobre `ruta.fullPath`, y si la ruta no
  // cambia el watcher no dispara: el menú se quedaba abierto sin que pasara nada.
  // Ya no es una trampa sin salida, pero un elemento de menú que al tocarlo no
  // produce ningún efecto lee como una web rota.
  const puedeActual =
    (await irA('/portafolio/', '#contenido', 'enlace de la actual')) &&
    (await abrirMenu('enlace de la actual')) &&
    (await pulsar('#menu-movil a[aria-current="page"]', null, 'enlace de la actual'))
  await mov.waitForTimeout(500)
  const cerroEnLaMisma = puedeActual && (await mov.locator('#menu-movil').isHidden())
  if (puedeActual && !cerroEnLaMisma) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'enlace de la actual'.padEnd(22)} ${cerroEnLaMisma ? 'OK ' : 'MAL'} ${cerroEnLaMisma ? 'cierra igual' : 'el panel se queda abierto'}`,
  )

  // Y el botón «Hablemos», que es la otra mitad del mismo defecto y se había quedado
  // sin comprobar. Estando en /contratame#escribir —justo donde ese botón te deja—
  // el `fullPath` no cambia, así que sin su `@click` el panel se queda abierto.
  // Sin este caso, la defensa se puede perder en cualquier refactor y nada avisaría.
  // CON el hash, y no es un detalle: desde `/contratame/` a secas, tocar «Hablemos»
  // SÍ cambia el `fullPath` (le añade `#escribir`), así que el watcher dispara y el
  // gate pasaría verde sin el `@click`. El defecto solo aparece estando ya en
  // `/contratame/#escribir`, que es exactamente donde ese botón te deja.
  const hayContratame = await irA('/contratame/#escribir', '#contenido', 'botón Hablemos')
  await mov.waitForTimeout(600)
  if (hayContratame && (await abrirMenu('botón Hablemos'))) {
    // `.last()` y no `.first()`: el panel lleva el enlace de navegación a
    // /contratame Y el botón «Hablemos», y el que se quiere es el segundo.
    const pulso = await mov
      .locator('#menu-movil a[href*="contratame"]')
      .last()
      .click({ timeout: 6000 })
      .then(() => true)
      .catch(() => false)
    await mov.waitForTimeout(500)
    const cerroHablemos = pulso && (await mov.locator('#menu-movil').isHidden())
    if (!cerroHablemos) fallos++
    console.log(
      `${nombreMotor.padEnd(8)} ${'botón Hablemos'.padEnd(22)} ${cerroHablemos ? 'OK ' : 'MAL'} ${cerroHablemos ? 'cierra igual' : 'el panel se queda abierto'}`,
    )
  }

  await esperarPayloads('móvil: cierre')
  const okMov =
    mm.desborde === 0 &&
    errMov.length === 0 &&
    panel.opaco &&
    panel.cubre &&
    problemasPayload.length === 0
  if (!okMov) fallos++
  console.log(
    `${nombreMotor.padEnd(8)} ${'móvil'.padEnd(22)} ${okMov ? 'OK ' : 'MAL'}${ajenosMov.length ? ` (+${ajenosMov.length} de terceros)` : ''} ${JSON.stringify({ ...mm, ...panel })} errores=${errMov.length}`,
  )
  errMov.slice(0, 3).forEach((e) => {
    console.log(`         console.error: ${e.slice(0, 170)}`)
  })
  problemasPayload.slice(0, 4).forEach((p) => {
    console.log(`         payload: ${p.slice(0, 170)}`)
  })
  // La marca que lee el banco de fiabilidad. Si falta, el banco la echa en falta
  // y da la repetición por mala: una espera vencida no puede quedar en verde.
  console.log(
    `${nombreMotor.padEnd(8)} ${'móvil: esperas'.padEnd(22)} ${esperasFallidas === 0 ? 'OK ' : 'MAL'} vencidas=${esperasFallidas}`,
  )

  // La espera de arriba es también la de este cierre: entre ella y aquí no hay
  // ningún `await` que pueda dejar una petición nueva en vuelo desde la página,
  // y cerrar sin esperar aborta lo que quede y puede escribir un E7002 tardío.
  await mov.close()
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

// ── el formulario y la verificación ─────────────────────────────────────────
//
// ═══ EL DEFECTO QUE ESTO CAZA (medido en producción el 2026-08-27) ═══
//
// El widget de Turnstile está en modo *managed*: pinta una casilla que hay que
// marcar. Quien no la marcaba y pulsaba Enviar veía el botón en «Enviando…»
// durante DIEZ SEGUNDOS —sin estar enviando nada— y luego recibía «No se pudo
// verificar que no eres un bot. Recarga la página». Recargar no arregla nada.
//
// ═══ POR QUÉ HAY UN DOBLE DE TURNSTILE Y NO SOLO «PULSAR Y MIRAR» ═══
//
// Porque la primera versión de este bloque solo comprobaba AUSENCIAS —que no
// saliera petición, que el aviso contuviera una de dos frases, que tardara poco— y
// una revisión adversarial la dejó en verde con cuatro regresiones distintas. La
// peor: cambiar el guardia por `if (true)`, con lo que el formulario NO ENVÍA
// NUNCA, ni con un token válido, y el gate felicitaba.
//
// Un gate hecho solo de ausencias no distingue «funciona» de «está muerto». Hacen
// falta casos POSITIVOS, y para eso hace falta poder resolver la verificación —cosa
// que Turnstile no permite a un navegador automatizado, a propósito—.
//
// El doble entra por la puerta que el propio código deja abierta: `pedirTurnstile()`
// mira `if (window.turnstile)` ANTES de insertar el `<script>`, así que un doble
// instalado con `addInitScript` gana sin tocar la red. Y `route()` intercepta el
// POST, así que nada sale a internet ni escribe en ninguna base.
if (!SOLO_MOVIL) {
  const DOBLE = `
    window.__tsFalso = { renders: 0, resets: 0, removes: 0, opciones: null, lanzar: false }
    window.turnstile = {
      render(el, opciones) {
        window.__tsFalso.renders++
        window.__tsFalso.opciones = opciones
        if (window.__tsFalso.lanzar) throw new Error('render falla, como con una sitekey retirada')
        el.innerHTML = '<span data-falso="casilla">casilla de mentira</span>'
        return 'widget-de-mentira'
      },
      reset() { window.__tsFalso.resets++ },
      remove() { window.__tsFalso.removes++ },
    }
  `

  /** Abre /servicios/ con el formulario relleno y el POST interceptado. */
  const preparar = async (nav, guion) => {
    const p = await nav.newPage({ viewport: { width: 1440, height: 1000 } })
    const enviados = []
    await p.route('**/api/contacto', async (ruta) => {
      enviados.push(JSON.parse(ruta.request().postData() ?? '{}'))
      await ruta.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })
    })
    if (guion) await p.addInitScript(guion)
    await p.goto(`${BASE}/servicios/`, { waitUntil: 'domcontentloaded' })
    await p.waitForTimeout(2500)
    await p.locator('form input[type="text"]').first().fill('Recorrido automatico')
    await p.locator('form input[type="email"]').first().fill('recorrido@example.com')
    await p
      .locator('form textarea')
      .first()
      .fill('Comprobacion automatica del formulario de contacto y su verificacion.')
    return { p, enviados }
  }

  const leerAviso = (p) =>
    p.evaluate(() => document.querySelector('[data-aviso="error"]')?.textContent?.trim() ?? '')
  const leerEstado = (p) =>
    p.evaluate(() => document.querySelector('[data-estado]')?.getAttribute('data-estado') ?? '')

  const anota = (etiqueta, bien, detalle) => {
    if (!bien) fallos++
    console.log(`${'form'.padEnd(8)} ${etiqueta.padEnd(24)} ${bien ? 'OK ' : 'MAL'} ${detalle}`)
  }

  const nav = await chromium.launch()

  // ── 00 · la jerarquía de encabezados no salta niveles ───────────────────────
  //
  // Quien navega con lector de pantalla salta entre encabezados para hacerse un mapa
  // de la página. Un H1 seguido de H3 le dice que esas piezas cuelgan de una sección
  // que no existe. Medido: /servicios daba H1 → H3×6 → H2, y /portafolio H1 → H3×8.
  //
  // Se comprueba en TODAS las páginas y no en una: el arreglo original tocó una de
  // las tres que tenían el problema, y sin este gate eso no se veía.
  {
    const p = await nav.newPage({ viewport: { width: 1440, height: 1000 } })
    for (const [nombre, ruta] of paginas.map((x) => [x[0], x[1]])) {
      await p.goto(BASE + ruta, { waitUntil: 'domcontentloaded' }).catch(() => null)
      await p.waitForTimeout(400)
      const niveles = await p.$$eval('h1,h2,h3,h4,h5,h6', (hs) =>
        hs.map((h) => Number(h.tagName.slice(1))),
      )
      let salto = ''
      for (let i = 1; i < niveles.length; i++) {
        if (niveles[i] - niveles[i - 1] > 1) {
          salto = `H${niveles[i - 1]} → H${niveles[i]} en la posición ${i}`
          break
        }
      }
      const bien = niveles.length > 0 && niveles[0] === 1 && !salto
      if (!bien) fallos++
      console.log(
        `${'jerarquia'.padEnd(8)} ${nombre.padEnd(22)} ${bien ? 'OK ' : 'MAL'} ${salto || `H${niveles.join(' H')}`.slice(0, 60)}`,
      )
    }
    await p.close()
  }

  // ── 0 · el campo de dinero entiende los formatos que la gente escribe ───────
  //
  // Medido en producción: «1.234,56» —como lo escribe cualquiera en México o en
  // España— se convertía en 123.456. Cien veces el presupuesto real, enviado sin que
  // nada avisara. La ambigüedad no se resuelve por el carácter («1.234» es mil
  // doscientos en un sitio y uno coma dos en otro) sino por la distancia: tres
  // dígitos detrás es de millares, uno o dos al final es decimal.
  {
    const { p } = await preparar(nav, DOBLE)
    const campo = p.locator('input.dinero-cifra')
    for (const [tecleado, esperado] of [
      ['1.234,56', '1,234'],
      ['1234,5', '1,234'],
      ['1.234', '1,234'],
      ['1,234', '1,234'],
      ['4654351', '4,654,351'],
      ['25550', '25,550'],
    ]) {
      await campo.fill('')
      await campo.click()
      await p.keyboard.type(tecleado, { delay: 12 })
      await p.locator('form input[type="email"]').first().click() // salir del campo
      await p.waitForTimeout(120)
      const visto = await campo.inputValue()
      anota(`dinero «${tecleado}»`, visto === esperado, `→ «${visto}» (esperado «${esperado}»)`)
    }
    await p.close()
  }

  // ── 0b · con los campos vacíos se nombra EL CAMPO, no la casilla ────────────
  //
  // Existe porque este arreglo se dio por hecho una vez y no estaba: el cuerpo del
  // PR citaba mediciones que el código no producía, y `just ci` salía verde porque
  // nada lo vigilaba. Un arreglo sin gate es una intención.
  //
  // El daño medido: con los tres campos vacíos el único aviso era «Te falta marcar
  // la casilla» — se le señalaba a la persona lo único que no le faltaba.
  {
    const { p, enviados } = await preparar(nav, DOBLE)
    // `preparar` rellena el formulario, y aquí hace falta VACÍO: es el escenario.
    for (const campo of ['input[type="text"]', 'input[type="email"]', 'textarea']) {
      await p.locator(`form ${campo}`).first().fill('')
    }
    await p.locator('form input[type="email"]').first().click()
    await p.waitForTimeout(500)
    await p.locator('form button[type="submit"]').click()
    await p.waitForSelector('[data-aviso="error"]', { timeout: 15000 }).catch(() => {})
    const aviso = await leerAviso(p)
    anota(
      'campos vacíos: nombra el campo',
      /nombre|correo|problema/i.test(aviso) && !/casilla/i.test(aviso),
      JSON.stringify(aviso.slice(0, 52)),
    )
    anota('campos vacíos: no envía', enviados.length === 0, `${enviados.length} envio(s)`)

    // Y el foco va al aviso: sin esto, quien navega con lector pulsa Enviar y no
    // recibe nada. Medido antes: foco antes = BUTTON, después = BODY.
    const donde = await p.evaluate(() => {
      const a = document.activeElement
      return a?.getAttribute('data-aviso') ?? a?.tagName ?? '?'
    })
    anota('el aviso recibe el foco', donde === 'error', `activeElement = ${donde}`)
    await p.close()
  }

  // ── A · casilla sin marcar: no envía, dice qué falta, y lo dice deprisa ──────
  {
    const { p, enviados } = await preparar(nav, DOBLE)
    await p.locator('form input[type="email"]').first().click()
    await p.waitForTimeout(600)

    // La guía tiene que estar ANTES de pulsar: si solo aparece al fallar, la persona
    // ya ha tropezado. Sin esta comprobación, borrar el texto dejaba el gate verde.
    const guia = await p.evaluate(() => document.querySelector('form')?.innerText ?? '')
    anota(
      'guia antes de pulsar',
      /marca la casilla/i.test(guia),
      JSON.stringify(
        (guia.match(/[^\n]*marca la casilla[^\n]*/i) ?? ['(no está)'])[0].slice(0, 46),
      ),
    )

    const t0 = Date.now()
    await p.locator('form button[type="submit"]').click()
    const salio = await p
      .waitForSelector('[data-aviso="error"]', { timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    const ms = Date.now() - t0
    const aviso = await leerAviso(p)
    const estado = await leerEstado(p)
    // Margen: con el defecto original la petición salía a los ~10 s, después de
    // fingir que enviaba. Juzgar a los 0,7 s daba un verde falso.
    const margen = 13000 - (Date.now() - t0)
    if (margen > 0) await p.waitForTimeout(margen)

    anota('no envia sin token', enviados.length === 0, `${enviados.length} envio(s)`)
    // El mensaje tiene que CORRESPONDER al estado, no ser «uno de los dos». Sin
    // esto, decirle a TODO EL MUNDO «es cosa mía, escríbeme» dejaba el gate verde.
    anota(
      'el aviso cuadra con pendiente',
      estado === 'pendiente' &&
        /marcar la casilla/i.test(aviso) &&
        !/no eres un bot|Recarga la p/i.test(aviso),
      `estado=${estado} ${JSON.stringify(aviso.slice(0, 40))}`,
    )
    anota('responde sin fingir', salio && ms < 4000, `${(ms / 1000).toFixed(1)}s`)
    await p.close()
  }

  // ── B · el widget resuelve solo: SÍ envía, una vez, y lo confirma ────────────
  //
  // El caso positivo que faltaba. A mucha gente Turnstile le pasa sin casilla, y
  // sin esta comprobación se podía romper el envío ENTERO sin que nada avisara.
  {
    const { p, enviados } = await preparar(nav, DOBLE)
    await p.locator('form input[type="email"]').first().click()
    await p.waitForTimeout(600)
    await p.evaluate(() => window.__tsFalso.opciones.callback('TOKEN-DE-PRUEBA'))
    await p.waitForTimeout(200)

    // Doble clic deliberado: el guardia de doble envío se quitó una vez sin querer,
    // y tres clics producían tres POST con el mismo token — el primero llegaba y los
    // otros dos devolvían «caducó», así que la persona reenviaba algo ya recibido.
    const boton = p.locator('form button[type="submit"]')
    await boton.click()
    await boton.click({ timeout: 2000 }).catch(() => {})
    await p.waitForTimeout(2500)

    const recibido = await p.evaluate(() => /Recibido/.test(document.body.innerText))
    anota('envia cuando hay token', enviados.length === 1, `${enviados.length} envio(s)`)
    anota(
      'manda el token bueno',
      enviados[0]?.turnstile === 'TOKEN-DE-PRUEBA',
      JSON.stringify(enviados[0]?.turnstile ?? null),
    )
    anota('confirma a la persona', recibido, recibido ? 'pantalla «Recibido.»' : 'sin confirmación')
    await p.close()
  }

  // ── C · el widget se rompe: NO se manda a marcar una casilla que no existe ───
  //
  // `render` lanza con una sitekey retirada. El estado se quedaba en `cargando` y el
  // aviso mandaba a marcar una casilla ausente: el mismo defecto con otra lengua.
  {
    const { p, enviados } = await preparar(nav, `${DOBLE}; window.__tsFalso.lanzar = true`)
    await p.locator('form input[type="email"]').first().click()
    await p.waitForTimeout(600)
    await p.locator('form button[type="submit"]').click()
    await p.waitForSelector('[data-aviso="error"]', { timeout: 20000 }).catch(() => {})
    const aviso = await leerAviso(p)
    const estado = await leerEstado(p)
    const hayCasilla = await p.evaluate(() => !!document.querySelector('[data-falso="casilla"]'))
    anota(
      'widget roto: no culpa a nadie',
      estado === 'roto' &&
        /no se ha podido cargar/i.test(aviso) &&
        !/marcar la casilla/i.test(aviso) &&
        !hayCasilla,
      `estado=${estado} ${JSON.stringify(aviso.slice(0, 40))}`,
    )
    anota('widget roto: no envia', enviados.length === 0, `${enviados.length} envio(s)`)
    await p.close()
  }

  // ── D · el script nunca llega a cargar: el plazo lo destapa ──────────────────
  //
  // Sin doble y con el script de Cloudflare bloqueado. `onerror` NO cubre todos los
  // casos reales —un proxy que responde 200 con una página de bloqueo se parsea y
  // falla por otra vía— así que hay un plazo. Aquí se comprueba que existe.
  {
    const p = await nav.newPage({ viewport: { width: 1440, height: 1000 } })
    await p.route('**/challenges.cloudflare.com/**', (ruta) => ruta.abort())
    await p.goto(`${BASE}/servicios/`, { waitUntil: 'domcontentloaded' })
    await p.waitForTimeout(2500)
    await p.locator('form input[type="email"]').first().click()
    // El plazo del componente es de 8 s; se espera algo más.
    await p.waitForTimeout(10000)
    const estado = await leerEstado(p)
    anota('script bloqueado: se dice', estado === 'roto', `estado=${estado}`)

    // Y al pulsar, el aviso NO manda a marcar una casilla que no está en la página.
    await p.locator('form input[type="text"]').first().fill('Recorrido automatico')
    await p.locator('form input[type="email"]').first().fill('recorrido@example.com')
    await p
      .locator('form textarea')
      .first()
      .fill('Comprobacion del aviso cuando el script de Turnstile no llega a cargar.')
    await p.locator('form button[type="submit"]').click()
    await p.waitForSelector('[data-aviso="error"]', { timeout: 20000 }).catch(() => {})
    const aviso = await leerAviso(p)
    anota(
      'script bloqueado: aviso honesto',
      /no se ha podido cargar/i.test(aviso) && !/marcar la casilla/i.test(aviso),
      JSON.stringify(aviso.slice(0, 44)),
    )
    await p.close()
  }

  // ── E · clics repetidos MIENTRAS el widget carga: un solo envío ─────────────
  //
  // El escenario real del doble envío, y no vale reproducirlo con el token ya
  // puesto: ahí el POST sale al instante y no hay ventana en la que competir. La
  // ventana es la ESPERA. Una versión de este arreglo movió `enviando = true`
  // detrás de la espera y dejó el botón habilitado durante ella: tres clics
  // separados 300 ms producían TRES POST con el mismo token. El primero llegaba a
  // la base y avisaba; los otros dos lo quemaban y devolvían «caducó, vuelve a
  // enviarlo», así que lo último que veía la persona era un error pidiéndole
  // reenviar un mensaje que ya había llegado — y al reenviarlo, duplicado.
  //
  // Se usa `requestSubmit()` y no un clic: así se prueba el guardia del CÓDIGO y no
  // solo el `disabled` del botón, que es cosmética y se puede perder en un retoque.
  {
    const p = await nav.newPage({ viewport: { width: 1440, height: 1000 } })
    const enviados = []
    await p.route('**/api/contacto', async (ruta) => {
      enviados.push(JSON.parse(ruta.request().postData() ?? '{}'))
      await ruta.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })
    })
    // La petición se queda COLGADA, no falla: un fallo pasaría a `roto` y cerraría
    // la ventana que queremos medir.
    await p.route('**/challenges.cloudflare.com/**', () => {})
    await p.goto(`${BASE}/servicios/`, { waitUntil: 'domcontentloaded' })
    await p.waitForTimeout(2500)
    await p.locator('form input[type="text"]').first().fill('Recorrido automatico')
    await p.locator('form input[type="email"]').first().fill('recorrido@example.com')
    await p
      .locator('form textarea')
      .first()
      .fill('Comprobacion de que clics repetidos no producen envios repetidos.')
    await p.locator('form input[type="email"]').first().click()
    await p.waitForTimeout(400)

    for (let i = 0; i < 3; i++) {
      await p.evaluate(() => document.querySelector('form')?.requestSubmit())
      await p.waitForTimeout(300)
    }
    // Ahora aparece Turnstile y entrega el token, con las tres llamadas ya en vuelo.
    await p.evaluate(DOBLE)
    await p.evaluate(() => window.alCargarTurnstile?.())
    await p.waitForTimeout(200)
    await p.evaluate(() => window.__tsFalso?.opciones?.callback('TOKEN-TARDIO'))
    await p.waitForTimeout(3000)

    anota('clics repetidos: un envio', enviados.length === 1, `${enviados.length} envio(s)`)
    await p.close()
  }

  await nav.close()
}

console.log(fallos === 0 ? '\nRECORRIDO: TODO OK' : `\nRECORRIDO: ${fallos} PROBLEMAS`)
process.exit(fallos === 0 ? 0 : 1)
