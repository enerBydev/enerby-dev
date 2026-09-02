/**
 * Que las dos copias de la política de seguridad no puedan divergir.
 *
 * ═══ POR QUÉ HAY DOS, Y POR QUÉ ESO ES UN PROBLEMA ═══
 *
 * `server/middleware/00-cabeceras.ts` la pone en las respuestas del worker, y
 * `public/_headers` en las de los archivos estáticos. Las dos rutas existen a
 * propósito —no todo lo que sirve el sitio pasa por el worker—, pero la política
 * tiene que ser la MISMA: una CSP que cambia según qué recurso pidas no es una
 * política, es dos.
 *
 * Hoy son idénticas. Y nada lo comprobaba: se midió divergiéndolas a mano y tanto
 * `just ci` como `just cableado` salían verdes. El fallo que eso permite es
 * silencioso por partida doble — un `script-src` más laxo en `_headers` no rompe
 * nada visible; simplemente deja entrar lo que el worker rechaza.
 *
 * ═══ POR QUÉ NO SE UNIFICAN EN UN SOLO SITIO ═══
 *
 * Porque `_headers` es un formato de texto que Cloudflare Pages lee en el
 * despliegue: no puede importar un módulo de TypeScript. Generarlo en el build sería
 * la otra salida, y añade un paso que puede quedarse a medias sin que nadie lo note.
 * Esta prueba es más barata y falla en el sitio donde está el error.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const raiz = new URL('../', import.meta.url)
const middleware = readFileSync(new URL('server/middleware/00-cabeceras.ts', raiz), 'utf8')
const headers = readFileSync(new URL('public/_headers', raiz), 'utf8')

/** La CSP del middleware, reconstruida de su array de directivas. */
function cspDelMiddleware(fuente: string): string {
  const i = fuente.indexOf('const CSP = [')
  const j = fuente.indexOf("].join('; ')", i)
  if (i === -1 || j === -1) return ''
  // Línea a línea, no con un regex de comillas: las directivas llevan comillas
  // SIMPLES dentro de comillas dobles (`"default-src 'self'"`), y un patrón de
  // pares las parte por la mitad. Se probó y devolvía 22 trozos en vez de 11.
  return fuente
    .slice(i + 'const CSP = ['.length, j)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('//'))
    .map((l) => l.replace(/,$/, '').trim())
    .map((l) => (/^(['"`]).*\1$/.test(l) ? l.slice(1, -1) : l))
    .join('; ')
}

/**
 * Las CSP de `_headers`, con el bloque de rutas al que pertenece cada una.
 *
 * El formato es por bloques: una línea sin sangrar abre uno («/*», «/_nuxt/*»…) y
 * las sangradas son sus cabeceras. La versión anterior buscaba la PRIMERA línea con
 * la cabecera en todo el fichero, sin mirar bajo qué bloque estaba, y eso se rodeaba
 * de dos maneras medidas: moviendo la CSP de `/*` a `/icons/*` (el sitio entero se
 * queda sin política y la prueba en verde), o añadiendo una segunda línea laxa bajo
 * `/_nuxt/*`.
 *
 * Y no es teórico: `dist/_routes.json` excluye del worker casi todo el HTML, así que
 * el bloque `/*` de este fichero ES la política del sitio.
 */
function cspsDeHeaders(fuente: string): { bloque: string; csp: string }[] {
  const salida: { bloque: string; csp: string }[] = []
  let bloque = ''
  for (const linea of fuente.split('\n')) {
    if (!linea.trim() || linea.trim().startsWith('#')) continue
    if (!/^\s/.test(linea)) {
      bloque = linea.trim()
      continue
    }
    const m = linea.match(/^\s*Content-Security-Policy:\s*(.+)$/i)
    if (m) salida.push({ bloque, csp: (m[1] ?? '').trim() })
  }
  return salida
}

const enWorker = cspDelMiddleware(middleware)
const todasLasCsp = cspsDeHeaders(headers)
const enEstaticos = todasLasCsp.find((c) => c.bloque === '/*')?.csp ?? ''

/** Las directivas de una CSP, como conjunto, para comparar sin depender del orden. */
const directivas = (csp: string) =>
  new Set(
    csp
      .split(';')
      .map((d) => d.trim().replace(/\s+/g, ' '))
      .filter(Boolean),
  )

describe('la política de seguridad', () => {
  it('se encuentra en los dos sitios', () => {
    assert.ok(enWorker, 'no se encontró la CSP en el middleware del worker')
    assert.ok(enEstaticos, 'no se encontró la CSP en el bloque «/*» de public/_headers')
  })

  it('y hay EXACTAMENTE una en todo _headers, en el bloque «/*»', () => {
    // Dos rodeos medidos sobre la versión anterior: mover la CSP a `/icons/*`
    // —el sitio entero sin política, prueba en verde— y añadir una segunda línea
    // laxa bajo `/_nuxt/*`. Las dos pasaban.
    assert.deepEqual(
      todasLasCsp.map((c) => c.bloque),
      ['/*'],
      'la CSP no está exactamente una vez en el bloque «/*»',
    )
  })

  it('es LA MISMA en el worker y en los estáticos', () => {
    const a = directivas(enWorker)
    const b = directivas(enEstaticos)
    const soloWorker = [...a].filter((d) => !b.has(d))
    const soloEstaticos = [...b].filter((d) => !a.has(d))
    assert.deepEqual(
      { soloWorker, soloEstaticos },
      { soloWorker: [], soloEstaticos: [] },
      'las dos copias de la CSP divergieron',
    )
  })

  it('y no se ha ablandado por accidente', () => {
    // Las tres que más caro salen si alguien las relaja «para probar algo».
    for (const csp of [enWorker, enEstaticos]) {
      assert.match(csp, /frame-ancestors 'none'/, 'se permite embeber el sitio en un iframe')
      assert.match(csp, /object-src 'none'/, 'se permiten objetos incrustados')
      assert.doesNotMatch(csp, /script-src[^;]*\*/, 'script-src admite un comodín')
    }
  })
})
