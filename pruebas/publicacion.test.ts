/**
 * La publicación concurrente del panel, contra un GitHub falso.
 *
 * ═══ POR QUÉ UN DOBLE Y NO EL CABLEADO ═══
 *
 * La carrera que esto protege —dos publicaciones que leen la misma punta y una
 * intenta commitear encima de la otra— no se puede provocar a voluntad contra
 * GitHub de verdad, y en el cableado no hay token siquiera. La lógica que decide
 * (comprobar la punta, comprobar las huellas, mover sin force) vive en
 * `server/utils/publicacion.ts` con la API inyectada justamente para poder
 * ejercitarla aquí: el doble guarda la punta, los archivos y los commits, y
 * responde como GitHub.
 *
 * Lo que este archivo NO prueba: que el `$fetch` real mande las cabeceras bien.
 * Eso es el cableado, y se clasifica allí (no se declara verde sin ejecutarlo).
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { hashUnidad } from '../app/data/cv-esquema.ts'
import {
  ErrorDePublicacion,
  type LlamarGitHub,
  type PeticionGitHub,
  publicarEnRama,
  type RespuestaGitHub,
} from '../server/utils/publicacion.ts'

const raiz = new URL('../', import.meta.url)
// Distinta en los PRIMEROS caracteres, que es lo que el mensaje enseña (7).
const SHA = (n: number) => `${n.toString(16).padStart(2, '0')}${'a'.repeat(38)}`

const ES = { codigo: 'es', titular: 'hola', destacados: [{ slug: 'a', lineas: ['x'] }] }
const EN = { codigo: 'en', titular: 'hello', destacados: [{ slug: 'a', lineas: ['x'] }] }
const texto = (valor: unknown) => `${JSON.stringify(valor, null, 2)}\n`

interface Movimiento {
  ruta: string
  cuerpo: { sha?: string; force?: boolean }
  aceptado: boolean
}

interface Arbol {
  base_tree?: string
  tree?: { path: string }[]
}

/**
 * Un GitHub de mentira con la misma forma de estado que importa: una punta de
 * rama, archivos, y commits con sus padres. Mover la rama solo funciona si el
 * commit se apoya en la punta ACTUAL, igual que el fast-forward de verdad.
 */
function githubFalso({
  rama = 'develop',
  punta = SHA(1),
  archivos = { 'content/cv/es.json': texto(ES), 'content/cv/en.json': texto(EN) },
}: {
  rama?: string
  punta?: string
  archivos?: Record<string, string>
} = {}) {
  const estado = {
    rama,
    punta,
    archivos: new Map(Object.entries(archivos)),
    movimientos: [] as Movimiento[],
    arboles: [] as Arbol[],
    commits: [] as { sha: string; padres: string[] }[],
  }

  const llamar: LlamarGitHub = async (peticion: PeticionGitHub): Promise<RespuestaGitHub> => {
    const { metodo, ruta, cuerpo } = peticion

    if (metodo === 'GET' && ruta === `/git/ref/heads/${estado.rama}`) {
      return { estado: 200, datos: { object: { sha: estado.punta } } }
    }
    if (metodo === 'GET' && ruta.startsWith('/git/commits/')) {
      return { estado: 200, datos: { tree: { sha: 'arbol-base' } } }
    }
    if (metodo === 'GET' && ruta.startsWith('/contents/')) {
      const [camino] = ruta.slice('/contents/'.length).split('?')
      const suyo = estado.archivos.get(camino ?? '')
      return suyo === undefined
        ? { estado: 404, datos: null }
        : {
            estado: 200,
            datos: {
              encoding: 'base64',
              content: Buffer.from(suyo, 'utf8').toString('base64'),
            },
          }
    }
    if (metodo === 'POST' && ruta === '/git/trees') {
      estado.arboles.push(cuerpo as Arbol)
      return { estado: 200, datos: { sha: `arbol-${estado.arboles.length}` } }
    }
    if (metodo === 'POST' && ruta === '/git/commits') {
      const datos = cuerpo as { parents: string[] }
      const sha = SHA(100 + estado.commits.length)
      estado.commits.push({ sha, padres: datos.parents })
      return {
        estado: 200,
        datos: { sha, html_url: `https://github.com/ejemplo/enerby-dev/commit/${sha}` },
      }
    }
    if (metodo === 'PATCH' && ruta === `/git/refs/heads/${estado.rama}`) {
      const datos = cuerpo as { sha: string; force?: boolean }
      const ultimo = estado.commits.at(-1)
      // Como GitHub: sin force y solo fast-forward.
      const aceptado = datos.force === false && ultimo?.padres[0] === estado.punta
      estado.movimientos.push({ ruta, cuerpo: datos, aceptado })
      if (!aceptado) return { estado: 422, datos: { message: 'Update is not a fast forward' } }
      estado.punta = datos.sha
      return { estado: 200, datos: { object: { sha: datos.sha } } }
    }
    throw new Error(`ruta no esperada en el GitHub falso: ${metodo} ${ruta}`)
  }
  return { estado, llamar }
}

async function huellasDe(valores: Record<string, unknown>): Promise<Record<string, string>> {
  const huellas: Record<string, string> = {}
  for (const [ruta, valor] of Object.entries(valores)) huellas[ruta] = await hashUnidad(valor)
  return huellas
}

const pedido = (
  llamar: LlamarGitHub,
  {
    lectura,
    archivos = [{ ruta: 'content/cv/es.json', texto: texto(ES) }],
    rama = 'develop',
  }: {
    lectura: { baseSha: string; huellas: Record<string, string> }
    archivos?: { ruta: string; texto: string }[]
    rama?: string
  },
) => publicarEnRama(llamar, { rama, lectura, archivos, mensaje: 'prueba', autor: 'prueba' })

const esError =
  (estado: number, patrones: RegExp[] = []) =>
  (e: unknown) => {
    assert.ok(e instanceof ErrorDePublicacion, `se esperaba ErrorDePublicacion, llegó ${e}`)
    assert.equal(e.estado, estado)
    for (const patron of patrones) assert.match(e.message, patron)
    return true
  }

describe('publicación concurrente del panel', () => {
  it('dos publicaciones a la vez: una gana y la otra recibe 409', async () => {
    const repo = githubFalso()
    const lectura = { baseSha: SHA(1), huellas: await huellasDe({ 'content/cv/es.json': ES }) }

    const resultados = await Promise.allSettled([
      pedido(repo.llamar, { lectura }),
      pedido(repo.llamar, { lectura }),
    ])

    assert.equal(resultados.filter((r) => r.status === 'fulfilled').length, 1)
    const perdida = resultados.find((r) => r.status === 'rejected') as PromiseRejectedResult
    assert.equal((perdida.reason as ErrorDePublicacion).estado, 409)
    // Una sola rama movida: la perdedora no dejó su commit encima.
    assert.equal(repo.estado.movimientos.filter((m) => m.aceptado).length, 1)
  })

  it('un baseSha viejo se rechaza con 409 y no escribe nada', async () => {
    const repo = githubFalso({ punta: SHA(2) })
    const lectura = { baseSha: SHA(1), huellas: await huellasDe({ 'content/cv/es.json': ES }) }

    await assert.rejects(
      pedido(repo.llamar, { lectura }),
      esError(409, [/se movió/, /recarga/i, /Nada se ha escrito/]),
    )
    assert.equal(repo.estado.commits.length, 0)
    assert.equal(repo.estado.movimientos.length, 0)
  })

  it('si el archivo cambió en el repositorio, 409 y nombra el archivo', async () => {
    const repo = githubFalso({
      archivos: { 'content/cv/es.json': texto({ ...ES, titular: 'otra cosa' }) },
    })
    const lectura = { baseSha: SHA(1), huellas: await huellasDe({ 'content/cv/es.json': ES }) }

    await assert.rejects(
      pedido(repo.llamar, { lectura }),
      esError(409, [/content\/cv\/es\.json/, /recarga/i]),
    )
    assert.equal(repo.estado.commits.length, 0)
  })

  it('si el archivo ya no está, también 409 (no se resucita a ciegas)', async () => {
    const repo = githubFalso({ archivos: {} })
    const lectura = { baseSha: SHA(1), huellas: await huellasDe({ 'content/cv/es.json': ES }) }

    await assert.rejects(pedido(repo.llamar, { lectura }), esError(409))
  })

  it('si el EN cambió en la rama, publicar el ES se rechaza: el agregado saldría viejo', async () => {
    // El agregado se genera con el EN vigente aunque el EN no se escriba: si la
    // rama tiene otro EN, el agregado del panel pisaría el suyo. Es un 409, no
    // un commit con las tres piezas incoherentes.
    const repo = githubFalso({
      archivos: {
        'content/cv/es.json': texto(ES),
        'content/cv/en.json': texto({ ...EN, titular: 'otra cosa' }),
      },
    })
    const lectura = {
      baseSha: SHA(1),
      huellas: await huellasDe({ 'content/cv/es.json': ES, 'content/cv/en.json': EN }),
    }

    await assert.rejects(
      pedido(repo.llamar, {
        lectura,
        archivos: [
          { ruta: 'content/cv/es.json', texto: texto(ES) },
          { ruta: 'content/cv.json', texto: texto({ es: ES, en: EN }) },
        ],
      }),
      esError(409, [/content\/cv\/en\.json/, /recarga/i]),
    )
    assert.equal(repo.estado.commits.length, 0)
  })

  it('con el EN vigente, publica el ES y el agregado sin tocar el EN', async () => {
    const repo = githubFalso()
    const lectura = {
      baseSha: SHA(1),
      huellas: await huellasDe({ 'content/cv/es.json': ES, 'content/cv/en.json': EN }),
    }

    const resultado = await pedido(repo.llamar, {
      lectura,
      archivos: [
        { ruta: 'content/cv/es.json', texto: texto(ES) },
        { ruta: 'content/cv.json', texto: texto({ es: ES, en: EN }) },
      ],
    })

    assert.deepEqual(
      repo.estado.arboles[0]?.tree?.map((a) => a.path),
      ['content/cv/es.json', 'content/cv.json'],
    )
    assert.equal(repo.estado.archivos.get('content/cv/en.json'), texto(EN), 'el EN se tocó')
    assert.deepEqual(Object.keys(resultado.huellas), ['content/cv/es.json'])
  })

  it('mueve la rama SIN force y conserva el resto con base_tree', async () => {
    const repo = githubFalso()
    const lectura = { baseSha: SHA(1), huellas: await huellasDe({ 'content/cv/es.json': ES }) }

    const resultado = await pedido(repo.llamar, { lectura })

    assert.equal(repo.estado.movimientos.length, 1)
    assert.equal(repo.estado.movimientos[0]?.ruta, '/git/refs/heads/develop')
    assert.equal(repo.estado.movimientos[0]?.cuerpo.force, false)
    // Sin base_tree, el commit borraría todo lo demás del repositorio.
    assert.equal(repo.estado.arboles[0]?.base_tree, 'arbol-base')
    assert.deepEqual(
      repo.estado.arboles[0]?.tree?.map((a) => a.path),
      ['content/cv/es.json'],
    )
    // Y devuelve la huella de lo escrito, para publicar otra vez sin recargar.
    assert.equal(resultado.huellas['content/cv/es.json'], await hashUnidad(ES))
  })

  it('publicar los dos idiomas completos no borra nada: árbol con los tres archivos', async () => {
    const repo = githubFalso()
    const agregado = { es: ES, en: EN }
    const archivos = [
      { ruta: 'content/cv/es.json', texto: texto(ES) },
      { ruta: 'content/cv/en.json', texto: texto(EN) },
      { ruta: 'content/cv.json', texto: texto(agregado) },
    ]
    const lectura = {
      baseSha: SHA(1),
      huellas: await huellasDe({ 'content/cv/es.json': ES, 'content/cv/en.json': EN }),
    }

    const resultado = await pedido(repo.llamar, { lectura, archivos })

    assert.deepEqual(
      repo.estado.arboles[0]?.tree?.map((a) => a.path),
      ['content/cv/es.json', 'content/cv/en.json', 'content/cv.json'],
    )
    assert.equal(repo.estado.arboles[0]?.base_tree, 'arbol-base')
    // Las huellas que vuelven al panel son solo las de las FUENTES: el agregado
    // es derivado y no se sirve, así que no puede entrar en su mapa.
    assert.deepEqual(Object.keys(resultado.huellas).sort(), [
      'content/cv/en.json',
      'content/cv/es.json',
    ])
  })

  it('la rama de publicación es develop, no main', () => {
    const config = readFileSync(new URL('nuxt.config.ts', raiz), 'utf8')
    assert.match(config, /githubRama:\s*'develop'/, 'el panel dejó de publicar en develop')
    assert.doesNotMatch(config, /githubRama:\s*'main'/, 'el panel volvió a publicar en producción')
  })
})
