/**
 * Genera los PDF del CV a partir de las páginas /cv y /cv/en.
 *
 * ═══ POR QUÉ ASÍ Y NO CON UNA LIBRERÍA DE PDF ═══
 *
 * Una librería de PDF obliga a mantener DOS maquetaciones —la web y la del
 * documento— y a que coincidan a mano. Aquí no hay dos: el PDF es lo que un
 * navegador imprime de la propia página, con su CSS `@media print`. Lo que se ve
 * en /cv es lo que sale en el papel, porque es la misma cosa —salvo el teléfono.
 *
 * CON UNA EXCEPCIÓN, y es nueva: el teléfono solo se pinta con `?imprimir=1`. Un
 * Ctrl+P a mano sobre /cv produce un PDF SIN teléfono, distinto del canónico. El
 * bueno es el que genera este script, que es el que enlaza «Descargar PDF».
 *
 * Este script produce un archivo en una URL estable, para los portales de empleo
 * que exigen subir un .pdf en vez de aceptar un enlace.
 *
 *   just cv                 contra el build local (arranca el servidor solo)
 *   BASE=https://enerby.dev just cv
 */
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const BASE = (process.env.BASE || 'http://127.0.0.1:8099').replace(/\/$/, '')
const DIR = process.env.DIR || './public/cv'

// Chromium y no Firefox: `page.pdf()` solo existe en Chromium. Es la única parte
// del proyecto que depende de un motor concreto, y es una limitación de Playwright.
const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] })

for (const [ruta, salida] of [
  ['/cv/', 'enerby-cv-es.pdf'],
  ['/cv/en/', 'enerby-cv-en.pdf'],
]) {
  const page = await browser.newPage()
  const errores = []
  page.on('pageerror', (e) => errores.push(String(e)))
  // `?imprimir=1` es lo que hace aparecer el teléfono: la página indexable NO lo
  // lleva, porque un número en texto plano dentro de algo que Google rastrea es el
  // dato que recogen los bots de robocalls. Ver el comentario de HojaCV.vue.
  await page.goto(`${BASE}${ruta}?imprimir=1`, { waitUntil: 'load' })
  // `#hoja` solo existe si la página montó. Sin esta espera se imprimiría el
  // esqueleto vacío y el PDF saldría en blanco sin que nada fallara.
  await page.waitForSelector('#hoja', { timeout: 20000 })
  // Las fuentes autoalojadas cargan con `font-display: swap`: si se imprime antes
  // de que estén listas, el PDF sale compuesto con la fuente de reserva.
  await page.evaluate(() => document.fonts.ready)
  await page.emulateMedia({ media: 'print' })
  await page.waitForTimeout(300)

  // ── EL TELÉFONO TIENE QUE ESTAR, Y SE COMPRUEBA AQUÍ ─────────────────────────
  //
  // Es el único sitio donde el fallo es inequívoco: si la página que se va a
  // imprimir no lo lleva, el PDF sale sin él. Y ese fallo es SILENCIOSO por partida
  // doble — el PDF se genera igual, `cv.mjs` lo declara «ok», las pruebas siguen
  // verdes porque comparan fechas de commit, y `.github/workflows/cv.yml`
  // AUTO-COMMITEA el resultado en `main` con el bot. Medido: revirtiendo el
  // `?imprimir=1`, los dos PDF salieron sin teléfono, con 173/173 en verde.
  //
  // Un CV sin teléfono es un CV peor, y el fallo llegaría a una candidatura sin que
  // nadie lo viera hasta que alguien intentara llamar.
  const conTelefono = await page.evaluate(() => /8017/.test(document.body.innerText))
  if (!conTelefono) {
    console.error(
      `CV: ${salida} se iba a imprimir SIN teléfono. La página tiene que cargarse con ` +
        `«?imprimir=1» — ver el comentario de app/components/HojaCV.vue.`,
    )
    await navegador.close()
    process.exit(1)
  }

  await page.pdf({
    path: `${DIR}/${salida}`,
    format: 'A4',
    printBackground: true,
    // Los márgenes los pone `@page` en el CSS de la hoja. Declararlos también
    // aquí los sumaría a los del CSS y dejaría el texto flotando en el folio.
    preferCSSPageSize: true,
  })

  // Las páginas se cuentan EN EL PDF, no en el DOM.
  //
  // Esto decía `document.querySelectorAll('#hoja').length`, que es un `id`: por
  // definición vale 1 SIEMPRE, en cualquier documento y con cualquier contenido. Se
  // imprimía como «hojas=1» y se leía como «cabe en una hoja», cuando los PDF llevan
  // tres desde el principio. Un número que no puede cambiar no informa de nada, y
  // encima afirmaba algo falso — el defecto que este repo persigue, en su propio
  // verificador.
  const bytes = readFileSync(`${DIR}/${salida}`)
  const paginas = (bytes.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length
  console.log(
    `${salida}  ${errores.length === 0 ? 'ok' : 'CON ERRORES'}  paginas=${paginas}  ${Math.round(bytes.length / 1024)} kB`,
  )
  if (paginas < 1) {
    console.log('    AVISO: no se pudo contar ninguna página en el PDF')
  }
  errores.slice(0, 3).forEach((e) => {
    console.log('   ', e.slice(0, 160))
  })
  await page.close()
}

await browser.close()
