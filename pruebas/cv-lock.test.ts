/**
 * La frescura del CV: el lock muerde cuando debe y calla cuando no cambió nada.
 *
 * ═══ QUÉ SE AFIRMA ═══
 *
 *   · un árbol intacto verifica;
 *   · cambiar una palabra del ES, una fuente, el stack de un destacado, el
 *     teléfono proyectado, el generador o el bundle de Tectonic pone rojo y el
 *     mensaje NOMBRA la unidad;
 *   · reformatear o tocar un JSON (mismo valor) NO pone rojo;
 *   · un byte del PDF, un PDF ausente o un epoch distinto ponen rojo;
 *   · quitar una entrada del lock pone rojo;
 *   · la segunda escritura del lock no produce diff;
 *   · el módulo de Nuxt tumba el build si el lock no corresponde, y NO se puede
 *     saltar en producción ni en CI (solo en desarrollo, con la variable).
 *
 * ═══ POR QUÉ CON UN ÁRBOL TEMPORAL ═══
 *
 * Copiar el subconjunto real y mutar la COPIA es lo único que demuestra que la
 * guarda mira el archivo de verdad. Ninguna prueba escribe en el repositorio.
 */
import assert from 'node:assert/strict'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { perfil } from '../app/data/perfil.ts'
import {
  crearLockPDF,
  DIR_FUENTES,
  ENTRADAS_GENERADOR,
  EPOCH_CV,
  escribirLockPDF,
  hashesDeEntorno,
  hashesDeEntradas,
  jsonCanonico,
  normalizarStext,
  normalizarTexto,
  PDF_PUBLICO,
  problemasDeLockPDF,
  proyectarPerfil,
  proyectarProyectos,
  salidaSemantica,
  sha256Archivo,
  verificarLockEnBuild,
} from '../modules/cv-lock/frescura.ts'
import modulo, { VARIABLE_SALTAR } from '../modules/cv-lock.ts'

const RAIZ = fileURLToPath(new URL('../', import.meta.url))

const ENTORNO = {
  tectonic: '0.17.0',
  bundle: 'https://data1.fullyjustified.net/tlextras-2022.0r0.tar',
  bundleDigest: '6ffe055852f8faf66c0acbe1a7fb27f87b869a90bad1204f3bf4d9683f597c7c',
  herramientas: { qpdf: '12.3.2', mupdf: '1.27.2', poppler: '26.06.0' },
}

interface ProyectoPrueba {
  slug: string
  nombre: string
  anio: string
  categoria: string
  stack: string[]
  repo?: string
  demo?: string
}

interface CVPrueba {
  destacados: { slug: string }[]
}

const leerJSON = (ruta: string): unknown => JSON.parse(readFileSync(ruta, 'utf8'))

const escribirJSON = (ruta: string, valor: unknown): void => {
  writeFileSync(ruta, `${JSON.stringify(valor, null, 2)}\n`)
}

/** Un repositorio mínimo con el subconjunto real que el lock vigila. */
function arbol(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cv-lock-'))
  const archivos = [
    'content/cv/es.json',
    'content/cv/en.json',
    'content/cv/traduccion.lock.json',
    'content/cv/lock.json',
    'content/proyectos.json',
    ...ENTRADAS_GENERADOR,
  ]
  for (const ruta of archivos) {
    mkdirSync(dirname(join(dir, ruta)), { recursive: true })
    cpSync(join(RAIZ, ruta), join(dir, ruta))
  }
  mkdirSync(join(dir, DIR_FUENTES), { recursive: true })
  for (const fuente of readdirSync(join(RAIZ, DIR_FUENTES)).filter((f) => f.endsWith('.ttf'))) {
    cpSync(join(RAIZ, DIR_FUENTES, fuente), join(dir, DIR_FUENTES, fuente))
  }
  mkdirSync(join(dir, 'public/cv'), { recursive: true })
  writeFileSync(join(dir, PDF_PUBLICO.es), '%PDF-1.4\nfalso es\n')
  writeFileSync(join(dir, PDF_PUBLICO.en), '%PDF-1.4\nfalso en\n')
  return dir
}

function conArbol(prueba: (dir: string) => void | Promise<void>): () => Promise<void> {
  return async () => {
    const dir = arbol()
    try {
      await prueba(dir)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
}

/** Siembra en el árbol un lock coherente con sus archivos (sin compilar). */
function sembrarLock(dir: string): void {
  escribirLockPDF(
    dir,
    crearLockPDF({
      epoch: EPOCH_CV,
      entorno: ENTORNO,
      entradas: hashesDeEntradas({ raiz: dir, entorno: ENTORNO }),
      salidas: {
        es: {
          pdf: sha256Archivo(join(dir, PDF_PUBLICO.es)),
          semantico: 'a'.repeat(64),
          paginas: 3,
          fecha: EPOCH_CV,
        },
        en: {
          pdf: sha256Archivo(join(dir, PDF_PUBLICO.en)),
          semantico: 'b'.repeat(64),
          paginas: 3,
          fecha: EPOCH_CV,
        },
      },
    }),
  )
}

const enBuild = (dir: string, extra: Record<string, unknown> = {}) =>
  verificarLockEnBuild({
    raiz: dir,
    dev: false,
    saltar: false,
    ci: true,
    epochEntorno: null,
    ...extra,
  })

const problemas = (dir: string, extra: Record<string, unknown> = {}): string[] =>
  enBuild(dir, extra).problemas

function mutarLock(dir: string, mutacion: (lock: Record<string, unknown>) => void): void {
  const ruta = join(dir, 'content/cv/lock.json')
  const lock = leerJSON(ruta) as Record<string, unknown>
  mutacion(lock)
  escribirJSON(ruta, lock)
}

describe('el lock de frescura del CV', () => {
  it(
    'un árbol intacto verifica',
    conArbol((dir) => {
      sembrarLock(dir)
      assert.deepEqual(problemas(dir), [])
    }),
  )

  it(
    'cambiar una palabra del ES pone rojo nombrando content/cv/es.json',
    conArbol((dir) => {
      sembrarLock(dir)
      const ruta = join(dir, 'content/cv/es.json')
      const es = leerJSON(ruta) as { titular: string }
      es.titular = `${es.titular} (una palabra más)`
      escribirJSON(ruta, es)
      assert.ok(problemas(dir).some((p) => p.includes('content/cv/es.json')))
    }),
  )

  it(
    'reformatear y tocar el JSON (mismo valor) NO pone rojo',
    conArbol((dir) => {
      sembrarLock(dir)
      const ruta = join(dir, 'content/cv/es.json')
      const es = leerJSON(ruta) as Record<string, unknown>
      // Otro espaciado y claves en otro orden: el mismo valor.
      const invertido = Object.fromEntries(Object.entries(es).reverse())
      writeFileSync(ruta, `${JSON.stringify(invertido, null, 4)}\n`)
      const futuro = new Date('2030-01-01T00:00:00Z')
      utimesSync(ruta, futuro, futuro)
      assert.deepEqual(problemas(dir), [])
    }),
  )

  it(
    'reformatear el lock entero (una línea) NO pone rojo',
    conArbol((dir) => {
      sembrarLock(dir)
      const ruta = join(dir, 'content/cv/lock.json')
      writeFileSync(ruta, jsonCanonico(leerJSON(ruta)))
      assert.deepEqual(problemas(dir), [])
    }),
  )

  it(
    'un byte distinto en el PDF pone rojo',
    conArbol((dir) => {
      sembrarLock(dir)
      const ruta = join(dir, PDF_PUBLICO.es)
      writeFileSync(ruta, `${readFileSync(ruta, 'latin1')}%\n`, 'latin1')
      assert.ok(problemas(dir).some((p) => p.includes('«es»') && p.includes(PDF_PUBLICO.es)))
    }),
  )

  it(
    'un PDF ausente pone rojo',
    conArbol((dir) => {
      sembrarLock(dir)
      rmSync(join(dir, PDF_PUBLICO.en))
      assert.ok(problemas(dir).some((p) => p.includes('falta el PDF de «en»')))
    }),
  )

  it(
    'un byte distinto en una fuente pone rojo nombrando la fuente',
    conArbol((dir) => {
      sembrarLock(dir)
      const ruta = join(dir, DIR_FUENTES, 'Jost-400-Book.ttf')
      const bytes = readFileSync(ruta)
      const i = Math.floor(bytes.length / 2)
      bytes[i] = (bytes[i] ?? 0) ^ 0xff
      writeFileSync(ruta, bytes)
      assert.ok(problemas(dir).some((p) => p.includes(`${DIR_FUENTES}/Jost-400-Book.ttf`)))
    }),
  )

  it(
    'cambiar el generador pone rojo nombrando el archivo',
    conArbol((dir) => {
      sembrarLock(dir)
      const ruta = join(dir, 'app/cv/plantilla.ts')
      writeFileSync(ruta, `${readFileSync(ruta, 'utf8')}\n// cambio\n`)
      assert.ok(problemas(dir).some((p) => p.includes('app/cv/plantilla.ts')))
    }),
  )

  it(
    'quitar una entrada del lock pone rojo nombrando la unidad',
    conArbol((dir) => {
      sembrarLock(dir)
      mutarLock(dir, (lock) => {
        const pdf = lock.pdf as { entradas: Record<string, string> }
        delete pdf.entradas['content/cv/en.json']
      })
      assert.ok(problemas(dir).some((p) => p.includes('falta la entrada «content/cv/en.json»')))
    }),
  )

  it(
    'el bundle declarado no puede separarse de su hash',
    conArbol((dir) => {
      sembrarLock(dir)
      mutarLock(dir, (lock) => {
        const pdf = lock.pdf as { entorno: Record<string, unknown> }
        pdf.entorno.bundleDigest = '0'.repeat(64)
      })
      assert.ok(problemas(dir).some((p) => p.includes('tectonic:bundle')))
    }),
  )

  it(
    'un epoch del lock distinto de la fecha del PDF pone rojo',
    conArbol((dir) => {
      sembrarLock(dir)
      mutarLock(dir, (lock) => {
        const pdf = lock.pdf as { epoch: number }
        pdf.epoch = EPOCH_CV + 86400
      })
      assert.ok(problemas(dir).some((p) => p.includes('epoch')))
    }),
  )

  it(
    'un SOURCE_DATE_EPOCH distinto del lock pone rojo',
    conArbol((dir) => {
      sembrarLock(dir)
      assert.ok(
        problemas(dir, { epochEntorno: EPOCH_CV + 1 }).some((p) => p.includes('SOURCE_DATE_EPOCH')),
      )
    }),
  )

  it(
    'un lock sin sección pdf pone rojo con instrucción',
    conArbol((dir) => {
      const ruta = join(dir, 'content/cv/lock.json')
      const lock = leerJSON(ruta) as Record<string, unknown>
      delete lock.pdf
      escribirJSON(ruta, lock)
      assert.ok(problemas(dir).some((p) => p.includes('no tiene una sección «pdf»')))
    }),
  )

  it(
    'la segunda escritura del lock no produce diff',
    conArbol((dir) => {
      sembrarLock(dir)
      const ruta = join(dir, 'content/cv/lock.json')
      const primera = readFileSync(ruta)
      sembrarLock(dir)
      assert.deepEqual(readFileSync(ruta), primera)
    }),
  )

  it(
    'en producción o CI NO se salta aunque se pida',
    conArbol((dir) => {
      sembrarLock(dir)
      assert.equal(enBuild(dir, { dev: false, saltar: true }).saltado, false)
      assert.equal(enBuild(dir, { dev: true, saltar: true, ci: true }).saltado, false)
    }),
  )

  it(
    'en desarrollo se salta solo con la variable explícita',
    conArbol((dir) => {
      assert.equal(enBuild(dir, { dev: true, saltar: false, ci: false }).saltado, false)
      assert.equal(enBuild(dir, { dev: true, saltar: true, ci: false }).saltado, true)
    }),
  )
})

describe('las proyecciones: solo lo que el CV consume', () => {
  it('el teléfono del perfil cambia el hash; el alias no', () => {
    const base = jsonCanonico(proyectarPerfil(perfil))
    const conTelefono = jsonCanonico(proyectarPerfil({ ...perfil, telefono: '+52 000 000 0000' }))
    const conAlias = jsonCanonico(proyectarPerfil({ ...perfil, alias: 'otro' }))
    assert.notEqual(conTelefono, base)
    assert.equal(conAlias, base)
  })

  it('el stack de un destacado referenciado cambia la proyección; el de uno no referenciado no', () => {
    const cvEs = leerJSON(join(RAIZ, 'content/cv/es.json')) as CVPrueba
    const cvEn = leerJSON(join(RAIZ, 'content/cv/en.json')) as CVPrueba
    const catalogo = leerJSON(join(RAIZ, 'content/proyectos.json')) as ProyectoPrueba[]
    const referenciado = cvEs.destacados[0]?.slug
    const noReferenciado = catalogo.find(
      (p) =>
        !cvEs.destacados.some((d) => d.slug === p.slug) &&
        !cvEn.destacados.some((d) => d.slug === p.slug),
    )
    assert.ok(referenciado, 'el ES tiene que destacar algo')
    assert.ok(noReferenciado, 'el catálogo debería tener algún proyecto que el CV no destaque')

    const base = jsonCanonico(proyectarProyectos(cvEs, cvEn, catalogo))
    const conStack = catalogo.map((p) =>
      p.slug === referenciado ? { ...p, stack: [...p.stack, 'Mutado'] } : p,
    )
    assert.notEqual(jsonCanonico(proyectarProyectos(cvEs, cvEn, conStack)), base)

    const conOtro = catalogo.map((p) =>
      p.slug === noReferenciado.slug ? { ...p, stack: [...p.stack, 'Mutado'] } : p,
    )
    assert.equal(jsonCanonico(proyectarProyectos(cvEs, cvEn, conOtro)), base)
  })

  it('un slug destacado que no existe se registra como ausente', () => {
    const proyeccion = proyectarProyectos({ destacados: [{ slug: 'no-existe' }] }, {}, [])
    assert.deepEqual(proyeccion, [{ slug: 'no-existe', ausente: true }])
  })
})

describe('la salida semántica', () => {
  const XML_A = `<?xml version="1.0"?>
<document filename="build/a/es.pdf">
<page id="page1" width="595.28" height="841.89">
<line bbox="10 20 30 40" wmode="0" dir="1 0" text="Hola &amp; adiós">
<char quad="10 20 12 20 10 30 12 30" x="10" y="30" c="H"/>
</line>
</page>
</document>`

  it('ignora el nombre del archivo y normaliza las cajas a un decimal', () => {
    const conOtraRuta = XML_A.replace('build/a/es.pdf', 'build/b/es.pdf')
    assert.deepEqual(normalizarStext(conOtraRuta), normalizarStext(XML_A))
    assert.deepEqual(normalizarStext(XML_A)[0]?.lineas[0]?.caja, [10, 20, 30, 40])
  })

  it('mover una caja cambia la normalización', () => {
    const movido = XML_A.replace('bbox="10 20 30 40"', 'bbox="10 20 30 41"')
    assert.notDeepEqual(normalizarStext(movido), normalizarStext(XML_A))
  })

  it('colapsa espacios y páginas en el texto', () => {
    assert.equal(normalizarTexto('  hola   mundo \n\n\n\n adiós\f '), 'hola mundo\n\nadiós')
  })

  it('el mismo documento en otro directorio da el MISMO hash semántico', () => {
    const a = salidaSemantica('es', 'hola', XML_A)
    const b = salidaSemantica('es', 'hola', XML_A.replace('build/a/es.pdf', 'build/b/es.pdf'))
    assert.equal(a.semantico, b.semantico)
    assert.equal(a.paginas, 1)
  })

  it('un texto distinto o una caja movida cambian el hash semántico', () => {
    const base = salidaSemantica('es', 'hola', XML_A).semantico
    assert.notEqual(salidaSemantica('es', 'hola!', XML_A).semantico, base)
    assert.notEqual(
      salidaSemantica('es', 'hola', XML_A.replace('bbox="10 20 30 40"', 'bbox="10 20 30 41"'))
        .semantico,
      base,
    )
  })
})

describe('problemasDeLockPDF: lo que el build no puede ver', () => {
  it('una salida semántica distinta pone rojo cuando sí se comprueba', () => {
    const lock = {
      version: 1,
      algoritmo: 'sha256',
      epoch: EPOCH_CV,
      entorno: ENTORNO,
      entradas: hashesDeEntorno(ENTORNO),
      salidas: {
        es: { pdf: 'a'.repeat(64), semantico: 'b'.repeat(64), paginas: 3, fecha: EPOCH_CV },
        en: { pdf: 'c'.repeat(64), semantico: 'd'.repeat(64), paginas: 3, fecha: EPOCH_CV },
      },
    }
    const esperado = {
      entradas: hashesDeEntorno(ENTORNO),
      entorno: null,
      epochEntorno: null,
      salidas: {
        es: { pdf: 'a'.repeat(64), semantico: 'e'.repeat(64), paginas: 3, fecha: EPOCH_CV },
        en: { pdf: 'c'.repeat(64), semantico: 'd'.repeat(64), paginas: 3, fecha: EPOCH_CV },
      },
    }
    assert.ok(
      problemasDeLockPDF(lock, esperado).some((p) => p.includes('salida semántica de «es»')),
    )
    assert.deepEqual(problemasDeLockPDF(lock, { ...esperado, semanticoComprobado: false }), [])
  })
})

describe('el módulo de Nuxt: el build no publica un PDF desfasado', () => {
  type NuxtDeMentira = Parameters<typeof modulo>[1]
  interface HookRegistrado {
    nombre: string
    fn: () => void
  }

  function montar(rootDir: string, dev: boolean): { nuxt: NuxtDeMentira; hooks: HookRegistrado[] } {
    const hooks: HookRegistrado[] = []
    const nuxt = {
      options: { rootDir, dev },
      hook: (nombre: string, fn: () => void) => {
        hooks.push({ nombre, fn })
      },
    } as unknown as NuxtDeMentira
    return { nuxt, hooks }
  }

  async function hookDeBuild(rootDir: string, dev: boolean): Promise<() => void> {
    const { nuxt, hooks } = montar(rootDir, dev)
    await modulo({}, nuxt)
    const hook = hooks.find((h) => h.nombre === 'build:before')
    assert.ok(hook, 'el módulo tiene que registrar build:before')
    return hook.fn
  }

  function conVariable(
    valor: string | undefined,
    prueba: () => Promise<void>,
  ): () => Promise<void> {
    return async () => {
      const previo = process.env[VARIABLE_SALTAR]
      const previoCi = process.env.CI
      if (valor === undefined) delete process.env[VARIABLE_SALTAR]
      else process.env[VARIABLE_SALTAR] = valor
      try {
        await prueba()
      } finally {
        if (previo === undefined) delete process.env[VARIABLE_SALTAR]
        else process.env[VARIABLE_SALTAR] = previo
        if (previoCi === undefined) delete process.env.CI
        else process.env.CI = previoCi
      }
    }
  }

  it(
    'un lock sano no tumba el build',
    conArbol(async (dir) => {
      sembrarLock(dir)
      const hook = await hookDeBuild(dir, false)
      assert.doesNotThrow(() => hook())
    }),
  )

  it(
    'un lock roto TUMBA el build con un mensaje que lo explica',
    conArbol(async (dir) => {
      sembrarLock(dir)
      const ruta = join(dir, 'content/cv/es.json')
      const es = leerJSON(ruta) as { titular: string }
      es.titular = `${es.titular} (otra palabra)`
      escribirJSON(ruta, es)
      const hook = await hookDeBuild(dir, false)
      assert.throws(() => hook(), /\[cv-lock\] el lock del CV no corresponde/)
    }),
  )

  it(
    'en desarrollo se salta con la variable',
    conVariable(
      '1',
      conArbol(async (dir) => {
        delete process.env.CI
        const ruta = join(dir, 'content/cv/lock.json')
        const lock = leerJSON(ruta) as Record<string, unknown>
        delete lock.pdf
        escribirJSON(ruta, lock)
        const hook = await hookDeBuild(dir, true)
        assert.doesNotThrow(() => hook())
      }),
    ),
  )

  it(
    'en build NO se salta con la variable',
    conVariable(
      '1',
      conArbol(async (dir) => {
        const ruta = join(dir, 'content/cv/lock.json')
        const lock = leerJSON(ruta) as Record<string, unknown>
        delete lock.pdf
        escribirJSON(ruta, lock)
        const hook = await hookDeBuild(dir, false)
        assert.throws(() => hook(), /\[cv-lock\]/)
      }),
    ),
  )

  it(
    'en CI no se salta ni en desarrollo',
    conVariable(
      '1',
      conArbol(async (dir) => {
        process.env.CI = '1'
        const ruta = join(dir, 'content/cv/lock.json')
        const lock = leerJSON(ruta) as Record<string, unknown>
        delete lock.pdf
        escribirJSON(ruta, lock)
        const hook = await hookDeBuild(dir, true)
        assert.throws(() => hook(), /\[cv-lock\]/)
      }),
    ),
  )
})
