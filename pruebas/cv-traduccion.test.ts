/**
 * La capa de traducción del CV: determinismo, cobertura, errores y guardas.
 *
 * ═══ QUÉ SE MIDE Y QUÉ NO ═══
 *
 * Se mide lo puro y barato: que dos corridas dan los mismos bytes, que TODA
 * unidad traducible tiene fixture y ningún fixture sobra, que una unidad
 * desconocida falla en vez de devolver el ES, que el hash cambia con el contexto
 * y no con el orden de una lista, y que el mock se niega a existir en producción.
 *
 * No se mide la calidad del EN: es un mock y CV-15 hará la traducción real con
 * revisión humana. Lo que sí se exige es que NUNCA sea el ES disfrazado.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { FIXTURES_MOCK } from '../app/cv/traduccion/fixtures/mock.ts'
import { claveUnidad, hashUnidad } from '../app/cv/traduccion/hash.ts'
import { crearTraductorMock } from '../app/cv/traduccion/mock.ts'
import { ErrorTraduccion, type Unidad } from '../app/cv/traduccion/tipos.ts'
import {
  clasificarRuta,
  POLITICA_UNIDADES,
  traducirCV,
  unidadesDeCV,
  unidadesTraducibles,
} from '../app/cv/traduccion/unidades.ts'
import type { CV } from '../app/data/cv-esquema.ts'
import { validarIdiomaCV } from '../app/data/cv-esquema.ts'

const raiz = new URL('../', import.meta.url)
const raizRuta = fileURLToPath(raiz)
const leer = (ruta: string): unknown => JSON.parse(readFileSync(new URL(ruta, raiz), 'utf8'))
const clonar = <T>(valor: T): T => JSON.parse(JSON.stringify(valor)) as T
const cvEs = leer('content/cv/es.json') as CV
const mock = () => crearTraductorMock({ entorno: 'test' })

const esError =
  (codigo: string) =>
  (error: unknown): boolean =>
    error instanceof ErrorTraduccion && error.codigo === codigo

const clavesDe = (cv: unknown): string[] =>
  unidadesTraducibles(cv)
    .map((u) => claveUnidad(u.contexto, u.texto))
    .sort()

// Dentro del repositorio (build/ está ignorado) porque el CLI solo escribe en su
// workspace; fuera de él la salida se rechaza a propósito.
mkdirSync(join(raizRuta, 'build'), { recursive: true })
const directorio = mkdtempSync(join(raizRuta, 'build', 'cv-traduccion-'))
after(() => rmSync(directorio, { recursive: true, force: true }))

interface RespuestaCLI {
  estado: number
  salida: string
  error: string
}

/** Ejecuta el CLI de verdad, con el entorno controlado. */
function cli(args: string[], entorno: Record<string, string | undefined> = {}): RespuestaCLI {
  try {
    const salida = execFileSync(
      process.execPath,
      ['--experimental-strip-types', 'verificacion/cv-traducir.mjs', ...args],
      {
        cwd: raizRuta,
        encoding: 'utf8',
        env: { ...process.env, NODE_ENV: 'test', ...entorno },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )
    return { estado: 0, salida, error: '' }
  } catch (error) {
    const fallo = error as { status?: number; stdout?: string; stderr?: string }
    return { estado: fallo.status ?? -1, salida: fallo.stdout ?? '', error: fallo.stderr ?? '' }
  }
}

describe('identidad de una unidad', () => {
  const unidad: Unidad = {
    ruta: 'experiencia[].puntos[]',
    texto: 'Hola mundo',
    contexto: 'CV · experiencia · viñeta',
  }

  it('la misma unidad da el mismo hash', async () => {
    assert.equal(await hashUnidad(unidad), await hashUnidad({ ...unidad, ruta: 'otra.ruta' }))
  })

  it('cambiar el contexto cambia el hash', async () => {
    assert.notEqual(
      await hashUnidad(unidad),
      await hashUnidad({ ...unidad, contexto: 'otro contexto' }),
    )
  })

  it('cambiar el texto cambia el hash', async () => {
    assert.notEqual(await hashUnidad(unidad), await hashUnidad({ ...unidad, texto: 'Hola mundo.' }))
  })

  it('cambiar la versión cambia el hash', async () => {
    assert.notEqual(await hashUnidad(unidad, 1), await hashUnidad(unidad, 2))
  })

  it('reordenar arrays no cambia la unidad', () => {
    const mutado = clonar(cvEs) as CV
    mutado.experiencia.reverse()
    mutado.destacados.reverse()
    for (const puesto of mutado.experiencia) puesto.puntos.reverse()
    assert.deepEqual(clavesDe(mutado), clavesDe(cvEs))
  })
})

describe('política y cobertura', () => {
  it('cada hoja de texto del CV está clasificada exactamente una vez', () => {
    const unidades = unidadesDeCV(cvEs)
    assert.ok(unidades.length > 0)
    for (const unidad of unidades) assert.equal(unidad.clase, clasificarRuta(unidad.ruta).clase)
    const cuenta = { traducible: 0, intacta: 0, estructura: 0 }
    for (const unidad of unidades) cuenta[unidad.clase] += 1
    assert.ok(cuenta.traducible > 0)
    assert.ok(cuenta.intacta > 0)
    assert.equal(cuenta.estructura, 1)
  })

  it('la tabla no repite patrones y cada clase se justifica', () => {
    const patrones = new Set<string>()
    for (const entrada of POLITICA_UNIDADES) {
      assert.ok(!patrones.has(entrada.patron), `patrón repetido: ${entrada.patron}`)
      patrones.add(entrada.patron)
      assert.ok(entrada.justificacion.trim().length >= 10, `${entrada.patron}: sin justificación`)
      assert.ok(['traducible', 'intacta', 'estructura'].includes(entrada.clase))
    }
  })

  it('una hoja nueva rompe la política con error nombrado', () => {
    const mutado = { ...clonar(cvEs), campoNuevo: 'x' }
    assert.throws(() => unidadesDeCV(mutado), esError('CV_TRAD_POLITICA_SIN_CLASIFICAR'))
  })

  it('TODA unidad traducible tiene fixture', async () => {
    for (const unidad of unidadesTraducibles(cvEs)) {
      const hash = await hashUnidad(unidad)
      assert.ok(FIXTURES_MOCK[hash], `sin fixture: ${unidad.ruta} · ${unidad.texto}`)
    }
  })

  it('no sobran fixtures: cada uno corresponde a una unidad vigente', async () => {
    const hashes = new Set(await Promise.all(unidadesTraducibles(cvEs).map((u) => hashUnidad(u))))
    for (const hash of Object.keys(FIXTURES_MOCK)) {
      assert.ok(hashes.has(hash), `fixture huérfano: ${hash}`)
    }
  })

  it('ningún fixture devuelve el ES ni está vacío', () => {
    for (const [hash, fixture] of Object.entries(FIXTURES_MOCK)) {
      assert.notEqual(fixture.en, fixture.es, `el fixture ${hash} devuelve el ES`)
      assert.ok(fixture.en.trim().length > 0, `el fixture ${hash} está vacío`)
    }
  })
})

describe('el mock', () => {
  it('dos corridas producen exactamente el mismo documento', async () => {
    const uno = await traducirCV(cvEs, mock())
    const dos = await traducirCV(cvEs, mock())
    assert.equal(JSON.stringify(uno.documento), JSON.stringify(dos.documento))
    assert.deepEqual(uno.traducciones, dos.traducciones)
  })

  it('el borrador EN cumple el contrato de EN y marca el idioma destino', async () => {
    const { documento } = await traducirCV(cvEs, mock())
    assert.equal((documento as CV).codigo, 'en')
    assert.deepEqual(validarIdiomaCV(documento, 'en', 'en').errores, [])
  })

  it('lo intacto se copia tal cual y lo traducible cambia', async () => {
    const { documento } = await traducirCV(cvEs, mock())
    const en = documento as CV
    assert.equal(en.experiencia[0]?.org, cvEs.experiencia[0]?.org)
    assert.equal(en.experiencia[0]?.periodo, cvEs.experiencia[0]?.periodo)
    assert.equal(en.experiencia[0]?.tecnologias, cvEs.experiencia[0]?.tecnologias)
    assert.notEqual(en.titular, cvEs.titular)
    assert.notEqual(en.blandas[0], cvEs.blandas[0])
  })

  it('una unidad desconocida falla y no devuelve el ES', async () => {
    const desconocida: Unidad = {
      ruta: 'inventada',
      texto: 'Texto que no está',
      contexto: 'CV · cabecera · titular',
    }
    await assert.rejects(mock().traducir(desconocida), esError('CV_TRAD_UNIDAD_DESCONOCIDA'))
  })

  it('quitar una unidad del fixture hace fallar esa unidad', async () => {
    const unidad = unidadesTraducibles(cvEs)[0] as Unidad
    const copia = { ...FIXTURES_MOCK }
    delete copia[await hashUnidad(unidad)]
    const traductor = crearTraductorMock({ entorno: 'test', fixtures: copia })
    await assert.rejects(traductor.traducir(unidad), esError('CV_TRAD_UNIDAD_DESCONOCIDA'))
  })

  it('un fixture que devuelve el ES es un error, no una traducción', async () => {
    const unidad: Unidad = { ruta: 'x', texto: 'Hola', contexto: 'c' }
    const hash = await hashUnidad(unidad)
    const traductor = crearTraductorMock({
      entorno: 'test',
      fixtures: { [hash]: { es: 'Hola', contexto: 'c', en: 'Hola' } },
    })
    await assert.rejects(traductor.traducir(unidad), esError('CV_TRAD_TRADUCCION_ES'))
  })

  it('un fixture vacío es un error', async () => {
    const unidad: Unidad = { ruta: 'x', texto: 'Hola', contexto: 'c' }
    const hash = await hashUnidad(unidad)
    const traductor = crearTraductorMock({
      entorno: 'test',
      fixtures: { [hash]: { es: 'Hola', contexto: 'c', en: '   ' } },
    })
    await assert.rejects(traductor.traducir(unidad), esError('CV_TRAD_TRADUCCION_VACIA'))
  })

  it('un fixture incoherente con la unidad es un error', async () => {
    const unidad: Unidad = { ruta: 'x', texto: 'Hola', contexto: 'c' }
    const hash = await hashUnidad(unidad)
    const traductor = crearTraductorMock({
      entorno: 'test',
      fixtures: { [hash]: { es: 'Adiós', contexto: 'c', en: 'Bye' } },
    })
    await assert.rejects(traductor.traducir(unidad), esError('CV_TRAD_FIXTURE_INCOHERENTE'))
  })

  it('el mock no se construye en producción, con cualquier grafía', () => {
    for (const entorno of ['production', 'PRODUCTION', ' Production ', 'prod', 'PROD']) {
      assert.throws(
        () => crearTraductorMock({ entorno }),
        esError('CV_TRAD_MOCK_EN_PRODUCCION'),
        entorno,
      )
    }
    for (const entorno of ['test', 'development', '']) {
      assert.doesNotThrow(() => crearTraductorMock({ entorno }), entorno)
    }
  })

  it('el mock no publica', () => {
    assert.throws(
      () => crearTraductorMock({ entorno: 'test', publicar: true }),
      esError('CV_TRAD_MOCK_NO_PUBLICA'),
    )
  })
})

describe('sin red', () => {
  // ESCANEO ESTÁTICO de las fuentes, no aislamiento en ejecución: demuestra que
  // el código no nombra APIs de red, no que el proceso no pueda abrir un socket.
  // La prueba de ejecución sería `unshare -n`, que este sandbox no permite.
  it('escaneo estático: la capa de traducción no nombra APIs de red', () => {
    const fuentes = [
      'app/cv/traduccion/tipos.ts',
      'app/cv/traduccion/hash.ts',
      'app/cv/traduccion/unidades.ts',
      'app/cv/traduccion/mock.ts',
      'app/cv/traduccion/fixtures/mock.ts',
    ]
    const prohibido = [/node:https?/, /\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /undici/]
    for (const fuente of fuentes) {
      const texto = readFileSync(new URL(fuente, raiz), 'utf8')
      for (const patron of prohibido) {
        assert.ok(!patron.test(texto), `${fuente} contiene ${patron}`)
      }
    }
  })
})

describe('el CLI', () => {
  it('genera, conta unidades y --check coincide', () => {
    const salida = join(directorio, 'en.mock.json')
    const uno = cli(['--proveedor', 'mock', '--salida', salida])
    assert.equal(uno.estado, 0, uno.error)
    assert.match(uno.salida, /traducibles/)
    const dos = cli(['--proveedor', 'mock', '--salida', salida, '--check'])
    assert.equal(dos.estado, 0, dos.error)
    assert.match(dos.salida, /check OK/)
  })

  it('dos corridas producen archivos byte a byte idénticos', () => {
    const a = join(directorio, 'a.json')
    const b = join(directorio, 'b.json')
    assert.equal(cli(['--proveedor', 'mock', '--salida', a]).estado, 0)
    assert.equal(cli(['--proveedor', 'mock', '--salida', b]).estado, 0)
    assert.deepEqual(readFileSync(a), readFileSync(b))
  })

  it('--check con el archivo manipulado falla', () => {
    const salida = join(directorio, 'manipulado.json')
    assert.equal(cli(['--proveedor', 'mock', '--salida', salida]).estado, 0)
    const texto = readFileSync(salida, 'utf8').replace('Full-Stack', 'Full Stack')
    writeFileSync(salida, texto)
    const r = cli(['--proveedor', 'mock', '--salida', salida, '--check'])
    assert.equal(r.estado, 1)
    assert.match(r.error, /CV_TRAD_SALIDA_DIFIERE/)
  })

  it('--check sin archivo falla de forma nombrada', () => {
    const r = cli([
      '--proveedor',
      'mock',
      '--salida',
      join(directorio, 'no-existe.json'),
      '--check',
    ])
    assert.equal(r.estado, 1)
    assert.match(r.error, /CV_TRAD_SALIDA_AUSENTE/)
  })

  it('se niega a escribir content/cv/en.json y no lo toca', () => {
    const enReal = new URL('content/cv/en.json', raiz)
    const antes = readFileSync(enReal)
    const r = cli(['--proveedor', 'mock', '--salida', 'content/cv/en.json'])
    assert.equal(r.estado, 1)
    assert.match(r.error, /CV_TRAD_RUTA_PROHIBIDA/)
    assert.deepEqual(readFileSync(enReal), antes)
  })

  it('un symlink que apunta a content/cv se rechaza y no cambia el EN real', () => {
    const enReal = new URL('content/cv/en.json', raiz)
    const antes = readFileSync(enReal)
    const dir = mkdtempSync(join(raizRuta, 'build', 'cv-symlink-'))
    try {
      const enlace = join(dir, 'cv')
      symlinkSync(new URL('content/cv', raiz), enlace)
      const r = cli(['--proveedor', 'mock', '--salida', join(enlace, 'en.json')])
      assert.equal(r.estado, 1, r.error)
      assert.match(r.error, /CV_TRAD_RUTA_PROHIBIDA/)
      assert.deepEqual(readFileSync(enReal), antes)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('un symlink roto en el camino se rechaza con nombre, no con ENOENT', () => {
    const dir = mkdtempSync(join(raizRuta, 'build', 'cv-roto-'))
    try {
      const enlace = join(dir, 'roto')
      symlinkSync(join(dir, 'no-existe'), enlace)
      const r = cli(['--proveedor', 'mock', '--salida', join(enlace, 'en.json')])
      assert.equal(r.estado, 1)
      assert.match(r.error, /CV_TRAD_RUTA_PROHIBIDA/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
  it('un .. que sale del repositorio se rechaza', () => {
    const r = cli(['--proveedor', 'mock', '--salida', 'build/cv/../../../fuera.json'])
    assert.equal(r.estado, 1)
    assert.match(r.error, /CV_TRAD_RUTA_PROHIBIDA/)
  })

  it('una salida absoluta fuera del repositorio se rechaza', () => {
    const fuera = join(tmpdir(), 'cv-traduccion-fuera.json')
    const r = cli(['--proveedor', 'mock', '--salida', fuera])
    assert.equal(r.estado, 1)
    assert.match(r.error, /CV_TRAD_RUTA_PROHIBIDA/)
    assert.ok(!existsSync(fuera))
  })

  it('una salida absoluta a content/cv se rechaza y no toca el EN', () => {
    const enReal = new URL('content/cv/en.json', raiz)
    const antes = readFileSync(enReal)
    const r = cli(['--proveedor', 'mock', '--salida', join(raizRuta, 'content/cv/en.json')])
    assert.equal(r.estado, 1)
    assert.match(r.error, /CV_TRAD_RUTA_PROHIBIDA/)
    assert.deepEqual(readFileSync(enReal), antes)
  })

  it('un proveedor desconocido falla y menciona CV-14', () => {
    const r = cli(['--proveedor', 'openai-compatible', '--salida', join(directorio, 'x.json')])
    assert.equal(r.estado, 1)
    assert.match(r.error, /CV_TRAD_PROVEEDOR_DESCONOCIDO/)
    assert.match(r.error, /CV-14/)
  })

  it('en producción el mock se niega, con cualquier grafía', () => {
    for (const valor of ['production', 'PRODUCTION', 'prod']) {
      const r = cli(['--proveedor', 'mock', '--salida', join(directorio, 'prod.json')], {
        NODE_ENV: valor,
      })
      assert.equal(r.estado, 1, valor)
      assert.match(r.error, /CV_TRAD_MOCK_EN_PRODUCCION/)
    }
  })

  it('pedir publicar con el mock se niega', () => {
    const r = cli(['--proveedor', 'mock', '--salida', join(directorio, 'pub.json'), '--publicar'])
    assert.equal(r.estado, 1)
    assert.match(r.error, /CV_TRAD_MOCK_NO_PUBLICA/)
  })
})
