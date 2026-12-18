/**
 * El pipeline incremental de traducción: qué se manda al proveedor y qué no.
 *
 * ═══ QUÉ SE MIDE ═══
 *
 * Lo que el pipeline promete y se puede comprobar sin red ni modelo:
 *
 * - una viñeta cambiada manda EXACTAMENTE una unidad al proveedor;
 * - reordenar listas no manda ninguna;
 * - cambiar proveedor/modelo/prompt/glosario invalida solo lo de máquina;
 * - una corrección humana sobrevive a la corrida;
 * - el presupuesto se comprueba antes de llamar y de escribir;
 * - la salida de máquina se valida (invariantes, glosario, bidi, longitud);
 * - la política cubre el 100% de las hojas del ES;
 * - un fallo a mitad no deja archivos parciales.
 *
 * El proveedor es un DOBLE que cuenta llamadas y devuelve un EN válido: la
 * prueba mide la decisión del pipeline, no la calidad de una traducción.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { leerGlosario } from '../app/cv/traduccion/glosario.ts'
import { hashUnidad } from '../app/cv/traduccion/hash.ts'
import {
  avisosDeValorHumano,
  claveUnidadPipeline,
  conGlosario,
  ejecutarPlan,
  escribirArchivosAtomicos,
  type FsAtomico,
  hashGlosario,
  hashTextoEn,
  hojasDeEs,
  type LockPipeline,
  planificar,
  revisarPlan,
  sembrarLock,
  VERSION_PROMPT,
  validarLockPipeline,
  validarTraduccionMaquina,
} from '../app/cv/traduccion/pipeline.ts'
import { clasificarHoja, POLITICA_PIPELINE } from '../app/cv/traduccion/politica.ts'
import { ErrorTraduccion, type Traductor } from '../app/cv/traduccion/tipos.ts'
import type { CV } from '../app/data/cv-esquema.ts'

const raiz = new URL('../', import.meta.url)
const raizRuta = fileURLToPath(raiz)
const leer = (ruta: string): unknown => JSON.parse(readFileSync(new URL(ruta, raiz), 'utf8'))
const clonar = <T>(valor: T): T => JSON.parse(JSON.stringify(valor)) as T
const cvEs = leer('content/cv/es.json') as CV
const cvEn = leer('content/cv/en.json') as CV
const glosario = leerGlosario(leer('content/cv/glosario.json'))
const IDENTIDAD = { proveedor: 'falso', modelo: 'falso-1' }

const esError =
  (codigo: string) =>
  (error: unknown): boolean =>
    error instanceof ErrorTraduccion && error.codigo === codigo

/** Un valor que la prueba sabe que existe; falla con nombre si no. */
function presente<T>(valor: T | undefined | null, mensaje = 'valor esperado'): T {
  if (valor === undefined || valor === null) throw new Error(mensaje)
  return valor
}

interface Llamada {
  ruta: string
  texto: string
}

/** Un proveedor doble: cuenta lo que le llega y devuelve un EN que pasa la validación. */
function traductorFalso(): { traductor: Traductor; llamadas: Llamada[] } {
  const llamadas: Llamada[] = []
  return {
    llamadas,
    traductor: {
      proveedor: IDENTIDAD.proveedor,
      modelo: IDENTIDAD.modelo,
      async traducir(unidad) {
        llamadas.push({ ruta: unidad.ruta, texto: unidad.texto })
        return {
          unidad,
          hash: await hashUnidad(unidad),
          texto: `EN · ${unidad.texto}`,
          proveedor: IDENTIDAD.proveedor,
          modelo: IDENTIDAD.modelo,
        }
      },
    },
  }
}

const plan = (
  es: CV,
  en: CV,
  lock: LockPipeline | null,
  extra: {
    identidad?: { proveedor: string; modelo: string } | null
    versionPrompt?: number
    glosario?: typeof glosario
  } = {},
) =>
  planificar({
    es,
    en,
    lock,
    glosario: extra.glosario ?? glosario,
    identidad: extra.identidad ?? IDENTIDAD,
    ...(extra.versionPrompt === undefined ? {} : { versionPrompt: extra.versionPrompt }),
  })

/** Todas las hojas de texto por ruta con índices, para comparar documentos. */
function hojasPorRuta(documento: unknown): Map<string, string> {
  const mapa = new Map<string, string>()
  const recorrer = (valor: unknown, ruta: string): void => {
    if (typeof valor === 'string') {
      mapa.set(ruta, valor)
      return
    }
    if (Array.isArray(valor)) {
      for (const [i, item] of valor.entries()) recorrer(item, `${ruta}[${i}]`)
      return
    }
    if (valor !== null && typeof valor === 'object') {
      for (const [clave, hijo] of Object.entries(valor)) {
        recorrer(hijo, ruta === '' ? clave : `${ruta}.${clave}`)
      }
    }
  }
  recorrer(documento, '')
  return mapa
}

/** Las rutas cuyas hojas difieren entre dos documentos. */
function diferencias(a: unknown, b: unknown): string[] {
  const ha = hojasPorRuta(a)
  const hb = hojasPorRuta(b)
  const rutas = new Set([...ha.keys(), ...hb.keys()])
  return [...rutas].filter((ruta) => ha.get(ruta) !== hb.get(ruta)).sort()
}

const md5 = (ruta: string): string => createHash('md5').update(readFileSync(ruta)).digest('hex')

// Las pruebas escriben solo bajo build/ (ignorado por git), como el CLI.
mkdirSync(join(raizRuta, 'build'), { recursive: true })
const temporales: string[] = []
function temporal(prefijo: string): string {
  const dir = mkdtempSync(join(raizRuta, 'build', `${prefijo}-`))
  temporales.push(dir)
  return dir
}
after(() => {
  for (const dir of temporales) rmSync(dir, { recursive: true, force: true })
})

// ── La siembra ──────────────────────────────────────────────────────────────

describe('la siembra del lock', () => {
  it('el EN actual entra como humano, con clave estable y sin huecos', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const entradas = Object.values(lock.unidades)
    assert.ok(entradas.length > 100, `solo ${entradas.length} entradas`)
    assert.ok(entradas.every((e) => e.estado === 'humano'))
    assert.ok(!('codigo' in Object.fromEntries(entradas.map((e) => [e.ruta, e]))))
    for (const [clave, entrada] of Object.entries(lock.unidades)) {
      assert.equal(clave, claveUnidadPipeline(entrada.ruta, entrada.hashEs))
      // Ruta lógica: sin índices de array.
      assert.ok(!/\[\d+\]/.test(entrada.ruta), `${entrada.ruta} lleva índice`)
      assert.equal(entrada.proveedor, null)
      assert.equal(entrada.modelo, null)
    }
  })

  it('una hoja del EN que no existe en el ES es un error, no se descarta', async () => {
    const en = clonar(cvEn) as CV & { etiquetas: { extra: string } }
    en.etiquetas.extra = 'sobra'
    await assert.rejects(sembrarLock(cvEs, en, glosario), esError('CV_TRAD_ESTRUCTURA'))
  })

  it('una lista EN más corta no se siembra en silencio', async () => {
    const en = clonar(cvEn)
    en.blandas.pop()
    await assert.rejects(sembrarLock(cvEs, en, glosario), esError('CV_TRAD_ESTRUCTURA'))
  })

  it('una lista EN más larga tampoco', async () => {
    const en = clonar(cvEn)
    en.blandas.push('Una más')
    await assert.rejects(sembrarLock(cvEs, en, glosario), esError('CV_TRAD_ESTRUCTURA'))
  })

  it('el mismo ES con dos EN distintos no se puede sembrar', async () => {
    const en = clonar(cvEn)
    presente(en.experiencia[1]).lugar = 'Otro lugar'
    const es = clonar(cvEs)
    presente(es.experiencia[1]).lugar = presente(es.experiencia[0]).lugar
    await assert.rejects(sembrarLock(es, en, glosario), esError('CV_TRAD_CONFLICTO'))
  })
})

// ── Sin cambios ────────────────────────────────────────────────────────────

describe('una corrida sin cambios no gasta', () => {
  it('el lock sembrado deja el plan en cero llamadas y cero escrituras', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const p = await plan(cvEs, cvEn, lock)
    assert.equal(p.llamadas, 0)
    assert.deepEqual(p.bloqueos, [])
    assert.equal(p.requiereEscritura, false)
    assert.equal(p.resumen.traducir, 0)
  })

  it('reordenar listas no retraduce', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const antes = new Set(Object.keys(lock.unidades))
    const es = clonar(cvEs)
    es.experiencia.reverse()
    for (const puesto of es.experiencia) puesto.puntos.reverse()
    es.destacados.reverse()
    for (const destacado of es.destacados) destacado.lineas.reverse()
    es.blandas.reverse()
    es.idiomas.reverse()
    es.habilidades.reverse()
    for (const grupo of es.habilidades) grupo.lineas.reverse()
    const p = await plan(es, cvEn, lock)
    assert.equal(p.llamadas, 0)
    assert.equal(p.requiereEscritura, false)
    assert.deepEqual(p.bloqueos, [])
    assert.deepEqual(new Set(Object.keys(lock.unidades)), antes)

    // Y el plan no miente: ejecutarlo no reescribe el EN ni el lock. El
    // contenido final es idéntico (solo cambió el orden), así que se conserva
    // el documento tal cual.
    const { traductor, llamadas } = traductorFalso()
    const resultado = await ejecutarPlan({
      plan: p,
      es,
      en: cvEn,
      traductor,
      presupuesto: 0,
      glosario,
      lock,
    })
    assert.equal(llamadas.length, 0)
    assert.deepEqual(resultado.cambios, [])
    assert.deepEqual(resultado.en, cvEn)
    assert.deepEqual(resultado.lock, lock)
  })

  it('la clave usa la ruta lógica, no el índice', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const claves = Object.keys(lock.unidades)
    const conPuntos = claves.filter((clave) => clave.startsWith('experiencia[].puntos[]::'))
    assert.ok(conPuntos.length > 0)
    for (const clave of claves) assert.ok(!/\[\d+\]/.test(clave), clave)
  })
})

// ── Una sola unidad ────────────────────────────────────────────────────────

describe('cambiar una viñeta', () => {
  it('manda exactamente una unidad al proveedor y solo cambia esa viñeta', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const es = clonar(cvEs)
    const puesto = presente(es.experiencia[0])
    puesto.puntos[1] = `${presente(puesto.puntos[1])} (corregida)`
    const p = await plan(es, cvEn, lock)
    assert.equal(p.llamadas, 1)
    assert.equal(p.resumen.traducir, 1)

    const { traductor, llamadas } = traductorFalso()
    const resultado = await ejecutarPlan({
      plan: p,
      es,
      en: cvEn,
      traductor,
      presupuesto: 10,
      glosario,
      lock,
    })
    assert.equal(llamadas.length, 1)
    assert.match(presente(llamadas[0]).texto, /corregida/)
    assert.deepEqual(diferencias(cvEn, resultado.en), ['experiencia[0].puntos[1]'])
    const entrada =
      resultado.lock.unidades[
        claveUnidadPipeline(
          'experiencia[].puntos[]',
          await hashUnidad({
            ruta: 'experiencia[].puntos[]',
            texto: presente(presente(es.experiencia[0]).puntos[1]),
            contexto: 'CV · experiencia · viñeta',
          }),
        )
      ]
    assert.equal(entrada?.estado, 'maquina')
    assert.equal(entrada?.proveedor, IDENTIDAD.proveedor)

    // Y el resultado ya no necesita nada más.
    const otra = await plan(es, resultado.en, resultado.lock)
    assert.equal(otra.llamadas, 0)
  })
})

// ── Configuración ─────────────────────────────────────────────────────────

describe('cambiar la configuración invalida lo que corresponde', () => {
  /** Un lock con UNA entrada de máquina y el resto humano. */
  async function conUnaMaquina(): Promise<{
    es: CV
    en: CV
    lock: LockPipeline
    ruta: string
  }> {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const es = clonar(cvEs)
    const puesto = presente(es.experiencia[0])
    puesto.puntos[1] = `${presente(puesto.puntos[1])} (nueva)`
    const p = await plan(es, cvEn, lock)
    const { traductor } = traductorFalso()
    const resultado = await ejecutarPlan({
      plan: p,
      es,
      en: cvEn,
      traductor,
      presupuesto: 10,
      glosario,
      lock,
    })
    const maquinas = Object.values(resultado.lock.unidades).filter((e) => e.estado === 'maquina')
    assert.equal(maquinas.length, 1)
    return { es, en: resultado.en, lock: resultado.lock, ruta: presente(maquinas[0]).ruta }
  }

  it('otro modelo retraduce solo la unidad de máquina', async () => {
    const { es, en, lock } = await conUnaMaquina()
    const p = await plan(es, en, lock, { identidad: { proveedor: 'falso', modelo: 'otro' } })
    assert.equal(p.llamadas, 1)
    assert.match(
      presente(p.decisiones.find((d) => d.accion === 'traducir')).motivo,
      /configuración/,
    )
  })

  it('otro prompt retraduce solo la unidad de máquina', async () => {
    const { es, en, lock } = await conUnaMaquina()
    const p = await plan(es, en, lock, { versionPrompt: VERSION_PROMPT + 1 })
    assert.equal(p.llamadas, 1)
  })

  it('otro glosario retraduce solo la unidad de máquina', async () => {
    const { es, en, lock } = await conUnaMaquina()
    const otro = leerGlosario({ ...glosario, conservar: [...glosario.conservar, 'Kotlin'] })
    const p = await plan(es, en, lock, { glosario: otro })
    assert.equal(p.llamadas, 1)
    assert.match(presente(p.decisiones.find((d) => d.accion === 'traducir')).motivo, /glosario/)
  })

  it('una unidad humana no se invalida por configuración', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const p = await plan(cvEs, cvEn, lock, { identidad: { proveedor: 'otro', modelo: 'otro' } })
    assert.equal(p.llamadas, 0)
  })

  it('una unidad revisada sobrevive a la configuración', async () => {
    const { es, en, lock } = await conUnaMaquina()
    const p = await plan(es, en, lock)
    const revision = await revisarPlan({ plan: p, lock, glosario, aceptarTodo: true })
    const revisadas = Object.values(revision.lock.unidades).filter((e) => e.estado === 'revisado')
    assert.equal(revisadas.length, 1)
    const despues = await plan(es, en, revision.lock, {
      identidad: { proveedor: 'otro', modelo: 'otro' },
    })
    assert.equal(despues.llamadas, 0)
  })

  it('una corrección humana del EN sobrevive', async () => {
    const { es, en, lock } = await conUnaMaquina()
    const corregido = clonar(en)
    presente(corregido.experiencia[0]).puntos[1] = 'A human wrote this sentence.'
    const p = await plan(es, corregido, lock)
    const decision = p.decisiones.find(
      (d) => d.ruta === 'experiencia[].puntos[]' && d.accion === 'humano',
    )
    assert.ok(decision, 'no se detectó la corrección humana')
    assert.equal(decision.textoFinal, 'A human wrote this sentence.')
    assert.equal(p.llamadas, 0)
    const { traductor, llamadas } = traductorFalso()
    const resultado = await ejecutarPlan({
      plan: p,
      es,
      en: corregido,
      traductor,
      presupuesto: 10,
      glosario,
      lock,
    })
    assert.equal(llamadas.length, 0)
    assert.equal(presente(resultado.en.experiencia[0]).puntos[1], 'A human wrote this sentence.')
    const hashCorregido = await hashTextoEn('A human wrote this sentence.')
    const entrada = Object.values(resultado.lock.unidades).find(
      (e) => e.ruta === 'experiencia[].puntos[]' && e.hashEn === hashCorregido,
    )
    assert.ok(entrada, 'la corrección no quedó registrada en el lock')
    assert.equal(entrada.estado, 'humano')
  })

  it('dos hojas con el mismo ES comparten traducción en vez de duplicarla', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const es = clonar(cvEs)
    // La segunda viñeta del primer puesto pasa a ser el texto de la primera.
    const primero = presente(es.experiencia[0])
    primero.puntos[1] = presente(primero.puntos[0])
    const p = await plan(es, cvEn, lock)
    // No hay conflicto: la clave compartida reutiliza la primera traducción y
    // el EN viejo de la segunda queda tolerado por su ruta lógica.
    assert.equal(p.llamadas, 0)
  })
})

// ── Presupuesto ────────────────────────────────────────────────────────────

describe('el presupuesto', () => {
  const preparar = async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const es = clonar(cvEs)
    const puesto = presente(es.experiencia[0])
    puesto.puntos[1] = `${presente(puesto.puntos[1])} (nueva)`
    const p = await plan(es, cvEn, lock)
    assert.equal(p.llamadas, 1)
    return { lock, es, p }
  }

  it('si el plan no cabe, aborta ANTES de llamar', async () => {
    const { lock, es, p } = await preparar()
    const { traductor, llamadas } = traductorFalso()
    await assert.rejects(
      ejecutarPlan({ plan: p, es, en: cvEn, traductor, presupuesto: 0, glosario, lock }),
      esError('CV_TRAD_PRESUPUESTO'),
    )
    assert.equal(llamadas.length, 0)
  })

  it('un presupuesto negativo es un error de uso', async () => {
    const { lock, es, p } = await preparar()
    const { traductor } = traductorFalso()
    await assert.rejects(
      ejecutarPlan({ plan: p, es, en: cvEn, traductor, presupuesto: -1, glosario, lock }),
      esError('CV_TRAD_PRESUPUESTO'),
    )
  })

  it('el cableado valida la salida del proveedor (no solo la función suelta)', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const es = clonar(cvEs)
    presente(es.destacados[2]).lineas[0] =
      `${presente(presente(es.destacados[2]).lineas[0])} (nueva)`
    const p = await plan(es, cvEn, lock)
    assert.equal(p.llamadas, 1)
    const traductorMalo: Traductor = {
      proveedor: IDENTIDAD.proveedor,
      modelo: IDENTIDAD.modelo,
      async traducir(unidad) {
        return {
          unidad,
          hash: await hashUnidad(unidad),
          // Pierde la cifra «4» y los términos del glosario del original.
          texto: 'Portfolio without numbers or brands.',
          proveedor: IDENTIDAD.proveedor,
          modelo: IDENTIDAD.modelo,
        }
      },
    }
    await assert.rejects(
      ejecutarPlan({
        plan: p,
        es,
        en: cvEn,
        traductor: traductorMalo,
        presupuesto: 10,
        glosario,
        lock,
      }),
      esError('CV_TRAD_PROVEEDOR_TEXTO'),
    )
  })

  it('con presupuesto suficiente traduce', async () => {
    const { lock, es, p } = await preparar()
    const { traductor, llamadas } = traductorFalso()
    const resultado = await ejecutarPlan({
      plan: p,
      es,
      en: cvEn,
      traductor,
      presupuesto: 1,
      glosario,
      lock,
    })
    assert.equal(llamadas.length, 1)
    assert.equal(resultado.llamadas, 1)
  })
})

// ── Validación de la salida ────────────────────────────────────────────────

describe('la validación de la salida de máquina', () => {
  const unidad = (texto: string) => ({ ruta: 'x', texto, contexto: 'c' })

  it('conserva placeholders, cifras, URLs y términos del glosario', () => {
    assert.doesNotThrow(() =>
      validarTraduccionMaquina(
        unidad('Ver {nombre} en https://ejemplo.dev con Rust y 3 pasos'),
        'See {nombre} at https://ejemplo.dev with Rust and 3 steps',
        glosario,
      ),
    )
  })

  it('rechaza una cifra cambiada', () => {
    assert.throws(
      () => validarTraduccionMaquina(unidad('3 pasos'), 'three steps', glosario),
      esError('CV_TRAD_PROVEEDOR_TEXTO'),
    )
  })

  it('rechaza un placeholder perdido', () => {
    assert.throws(
      () => validarTraduccionMaquina(unidad('Hola {nombre}'), 'Hello', glosario),
      esError('CV_TRAD_PROVEEDOR_TEXTO'),
    )
  })

  it('rechaza una URL cambiada', () => {
    assert.throws(
      () =>
        validarTraduccionMaquina(
          unidad('En https://enerby.dev/cv'),
          'At https://enerby.dev/otra',
          glosario,
        ),
      esError('CV_TRAD_PROVEEDOR_TEXTO'),
    )
  })

  it('rechaza un término del glosario perdido', () => {
    assert.throws(
      () => validarTraduccionMaquina(unidad('Hecho con Rust'), 'Made with Oxido', glosario),
      esError('CV_TRAD_GLOSARIO_PERDIDO'),
    )
  })

  it('rechaza un texto vacío', () => {
    assert.throws(
      () => validarTraduccionMaquina(unidad('Hola'), '   ', glosario),
      esError('CV_TRAD_TRADUCCION_VACIA'),
    )
  })

  it('rechaza el ES idéntico, aunque cambie espacios y mayúsculas', () => {
    assert.throws(
      () => validarTraduccionMaquina(unidad('Hola mundo.'), '  HOLA   MUNDO ', glosario),
      esError('CV_TRAD_TRADUCCION_ES'),
    )
  })

  it('rechaza caracteres de control y bidi', () => {
    assert.throws(
      () => validarTraduccionMaquina(unidad('Hola'), 'Hola\u0007', glosario),
      esError('CV_TRAD_PROVEEDOR_TEXTO'),
    )
    assert.throws(
      () => validarTraduccionMaquina(unidad('Hola'), 'Hola \u202Etxet', glosario),
      esError('CV_TRAD_SALIDA_CARACTERES'),
    )
  })

  it('rechaza marcadores del prompt', () => {
    assert.throws(
      () => validarTraduccionMaquina(unidad('Hola'), 'Hello <<<FIN_DATOS>>>', glosario),
      esError('CV_TRAD_SALIDA_CARACTERES'),
    )
  })

  it('rechaza controles C1, DEL, ZWSP, word joiner, guion blando y BOM', () => {
    for (const raro of ['\u0085', '\u007f', '\u200b', '\u2060', '\u00ad', '\ufeff']) {
      assert.throws(
        () => validarTraduccionMaquina(unidad('Hola mundo'), `Hello${raro} world`, glosario),
        esError('CV_TRAD_SALIDA_CARACTERES'),
        JSON.stringify(raro),
      )
    }
  })

  it('los avisos humanos también nombran C1, DEL, ZWSP, word joiner, guion blando y BOM', () => {
    for (const raro of ['\u0085', '\u007f', '\u200b', '\u2060', '\u00ad', '\ufeff']) {
      const avisos = avisosDeValorHumano('x', 'Hola', `Hello${raro}`, glosario)
      assert.ok(
        avisos.some((aviso) => aviso.includes('C1/DEL, ZWSP o BOM')),
        `${JSON.stringify(raro)}: ${avisos.join(' · ')}`,
      )
    }
  })

  it('rechaza una salida desbocada', () => {
    assert.throws(
      () => validarTraduccionMaquina(unidad('Hola'), 'x'.repeat(3000), glosario),
      esError('CV_TRAD_SALIDA_LARGA'),
    )
  })

  it('un valor humano solo avisa, no lanza', () => {
    const avisos = avisosDeValorHumano('x', '19 JUL 2022', 'Jul 19, 2022', glosario)
    assert.ok(Array.isArray(avisos))
    const conBidi = avisosDeValorHumano('x', 'Hola', 'Hola \u202E', glosario)
    assert.ok(conBidi.some((aviso) => aviso.includes('bidi')))
  })
})

// ── Política ──────────────────────────────────────────────────────────────

describe('la política', () => {
  it('cubre el 100% de las hojas del ES', () => {
    const hojas = hojasDeEs(cvEs)
    assert.ok(hojas.length > 0)
    const cuenta = { traducible: 0, intacta: 0, estructura: 0, revisar: 0 }
    for (const hoja of hojas) cuenta[clasificarHoja(hoja.rutaLogica).clase] += 1
    assert.ok(cuenta.traducible > 0)
    assert.ok(cuenta.revisar > 0)
    assert.ok(cuenta.intacta > 0)
    assert.equal(cuenta.estructura, 1)
    assert.equal(
      cuenta.traducible + cuenta.intacta + cuenta.estructura + cuenta.revisar,
      hojas.length,
    )
  })

  it('una hoja nueva sin clasificar rompe con nombre', () => {
    assert.throws(
      () => clasificarHoja('campoQueNoExiste'),
      esError('CV_TRAD_POLITICA_SIN_CLASIFICAR'),
    )
  })

  it('los patrones son únicos y cada clase se justifica', () => {
    const patrones = new Set<string>()
    for (const entrada of POLITICA_PIPELINE) {
      assert.ok(!patrones.has(entrada.patron), `repetido: ${entrada.patron}`)
      patrones.add(entrada.patron)
      assert.ok(['traducible', 'intacta', 'estructura', 'revisar'].includes(entrada.clase))
      assert.ok(entrada.justificacion.trim().length >= 10)
    }
  })

  it('las hojas opcionales también están clasificadas', () => {
    for (const ruta of ['cursos[].credencial', 'cursos[].emisor', 'cursos[].periodo']) {
      assert.ok(clasificarHoja(ruta).clase)
    }
  })
})

describe('fechas y periodos', () => {
  it('todo periodo es campo de persona y nunca va a máquina', async () => {
    const hojas = hojasDeEs(cvEs).filter((hoja) => /periodo$/.test(hoja.rutaLogica))
    assert.ok(hojas.length > 0)
    for (const hoja of hojas) assert.equal(clasificarHoja(hoja.rutaLogica).clase, 'revisar')

    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const es = clonar(cvEs)
    presente(es.experiencia[0]).periodo = 'ENE 2025 – DIC 2025'
    const { traductor, llamadas } = traductorFalso()
    const p = await plan(es, cvEn, lock)
    assert.equal(p.resumen.traducir, 0)
    const pendiente = p.decisiones.find(
      (d) => d.ruta === 'experiencia[].periodo' && d.accion === 'pendiente',
    )
    assert.ok(pendiente, 'el periodo cambiado no quedó pendiente')
    const resultado = await ejecutarPlan({
      plan: p,
      es,
      en: cvEn,
      traductor,
      presupuesto: 0,
      glosario,
      lock,
    })
    assert.equal(llamadas.length, 0)
    assert.equal(
      presente(resultado.en.experiencia[0]).periodo,
      presente(cvEn.experiencia[0]).periodo,
    )
  })
})

// ── El lock ───────────────────────────────────────────────────────────────

describe('el lock del pipeline', () => {
  it('el lock real del repositorio valida y está sembrado', async () => {
    const documento = leer('content/cv/traduccion.lock.json') as { pipeline?: unknown }
    assert.ok(documento.pipeline, 'falta la sección pipeline')
    const lock = validarLockPipeline(documento.pipeline)
    assert.ok(Object.values(lock.unidades).every((e) => typeof e.estado === 'string'))
  })

  it('una clave que no es ruta + hash es un error', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const [clave, entrada] = presente(Object.entries(lock.unidades)[0])
    const mutado = clonar(lock)
    delete mutado.unidades[clave]
    mutado.unidades[`otra::${entrada.hashEs}`] = entrada
    assert.throws(() => validarLockPipeline(mutado), esError('CV_TRAD_LOCK_INVALIDO'))
  })

  it('una versión distinta es un error', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    assert.throws(
      () => validarLockPipeline({ ...lock, version: 99 }),
      esError('CV_TRAD_LOCK_INVALIDO'),
    )
  })

  it('un estado inventado es un error', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const [clave, entrada] = presente(Object.entries(lock.unidades)[0])
    const mutado = clonar(lock)
    mutado.unidades[clave] = { ...entrada, estado: 'inventado' }
    assert.throws(() => validarLockPipeline(mutado), esError('CV_TRAD_LOCK_INVALIDO'))
  })

  it('un campo desconocido es un error', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const [clave, entrada] = presente(Object.entries(lock.unidades)[0])
    const mutado = clonar(lock)
    mutado.unidades[clave] = { ...entrada, extra: true }
    assert.throws(() => validarLockPipeline(mutado), esError('CV_TRAD_LOCK_INVALIDO'))
  })

  it('un hash mal formado es un error', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const [clave, entrada] = presente(Object.entries(lock.unidades)[0])
    const mutado = clonar(lock)
    mutado.unidades[clave] = { ...entrada, hashEn: 'no-es-un-hash' }
    assert.throws(() => validarLockPipeline(mutado), esError('CV_TRAD_LOCK_INVALIDO'))
  })
})

// ── Reordenar no es mover ────────────────────────────────────────────────

describe('reordenar no es mover contenido', () => {
  const ejecutar = async (es: CV, lock: LockPipeline) => {
    const p = await plan(es, cvEn, lock)
    const { traductor, llamadas } = traductorFalso()
    const resultado = await ejecutarPlan({
      plan: p,
      es,
      en: cvEn,
      traductor,
      presupuesto: 0,
      glosario,
      lock,
    })
    return { p, resultado, llamadas }
  }

  it('intercambiar dos periodos entre puestos SÍ reescribe (cambia el padre)', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const es = clonar(cvEs)
    const uno = presente(es.experiencia[0]).periodo
    const dos = presente(es.experiencia[1]).periodo
    presente(es.experiencia[0]).periodo = dos
    presente(es.experiencia[1]).periodo = uno
    const { p, resultado, llamadas } = await ejecutar(es, lock)
    assert.equal(p.llamadas, 0)
    assert.equal(llamadas.length, 0)
    assert.equal(
      presente(resultado.en.experiencia[0]).periodo,
      presente(cvEn.experiencia[1]).periodo,
    )
    assert.equal(
      presente(resultado.en.experiencia[1]).periodo,
      presente(cvEn.experiencia[0]).periodo,
    )
    assert.equal(resultado.cambios.length, 2)
  })

  it('mover una viñeta de un puesto a otro SÍ reescribe', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const es = clonar(cvEs)
    const puesto0 = presente(es.experiencia[0])
    const puesto1 = presente(es.experiencia[1])
    const movida = presente(puesto0.puntos[3])
    const movidaEn = presente(presente(cvEn.experiencia[0]).puntos[3])
    puesto0.puntos.splice(3, 1)
    puesto1.puntos.push(movida)
    const { p, resultado, llamadas } = await ejecutar(es, lock)
    assert.equal(p.llamadas, 0)
    assert.equal(llamadas.length, 0)
    assert.ok(presente(resultado.en.experiencia[1]).puntos.includes(movidaEn))
    assert.ok(!presente(resultado.en.experiencia[0]).puntos.includes(movidaEn))
    assert.ok(resultado.cambios.length > 0)
  })

  it('intercambiar viñetas DENTRO de la misma lista no reescribe (deriva de orden)', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const es = clonar(cvEs)
    const puntos = presente(es.experiencia[0]).puntos
    const [a, b] = [presente(puntos[0]), presente(puntos[1])]
    puntos[0] = b
    puntos[1] = a
    const { p, resultado } = await ejecutar(es, lock)
    assert.equal(p.llamadas, 0)
    // Un reorder puro dentro de la MISMA lista se conserva: el EN no se toca y
    // su orden deja de seguir al ES dentro de esa lista. Es la deriva aceptada.
    assert.deepEqual(resultado.en, cvEn)
    assert.deepEqual(resultado.cambios, [])
  })

  it('un reorder puro dentro de una lista se conserva', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const es = clonar(cvEs)
    es.blandas.reverse()
    es.idiomas.reverse()
    const { p, resultado } = await ejecutar(es, lock)
    assert.equal(p.llamadas, 0)
    assert.deepEqual(resultado.en, cvEn)
    assert.deepEqual(resultado.cambios, [])
  })
})

// ── Hojas neutras desfasadas ─────────────────────────────────────────────

describe('una hoja neutra desfasada es un bloqueo, no un verde', () => {
  const claveDeStack = (lock: LockPipeline): string => {
    const clave = Object.keys(lock.unidades).find((k) => k.startsWith('etiquetas.stack::'))
    return presente(clave, 'falta la entrada de etiquetas.stack')
  }

  it('con la entrada borrada del lock', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    delete lock.unidades[claveDeStack(lock)]
    const p = await plan(cvEs, cvEn, lock)
    assert.equal(p.requiereEscritura, true)
    assert.ok(
      p.bloqueos.some((b) => b.includes('hojas neutras desfasadas')),
      p.bloqueos.join(' · '),
    )
  })

  it('con el hash de la entrada desfasado', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const clave = claveDeStack(lock)
    const entrada = presente(lock.unidades[clave])
    lock.unidades[clave] = { ...entrada, hashEn: 'f'.repeat(64) }
    const p = await plan(cvEs, cvEn, lock)
    assert.equal(p.requiereEscritura, true)
    assert.ok(
      p.bloqueos.some((b) => b.includes('hojas neutras desfasadas')),
      p.bloqueos.join(' · '),
    )
  })

  it('con el EN editado (textoFinal ≠ textoEn)', async () => {
    const lock = await sembrarLock(cvEs, cvEn, glosario)
    const en = clonar(cvEn)
    en.etiquetas.stack = 'Tech stack'
    const p = await plan(cvEs, en, lock)
    assert.equal(p.requiereEscritura, true)
    const decision = p.decisiones.find((d) => d.ruta === 'etiquetas.stack')
    assert.equal(decision?.textoFinal, 'Stack')
    assert.equal(decision?.textoEn, 'Tech stack')
    assert.ok(
      p.bloqueos.some((b) => b.includes('hojas neutras desfasadas')),
      p.bloqueos.join(' · '),
    )
  })
})

// ── Escritura atómica ──────────────────────────────────────────────────────

describe('la escritura atómica', () => {
  const reales = {
    writeFileSync: (ruta: string, texto: string) => writeFileSync(ruta, texto),
    renameSync: (desde: string, hasta: string) => renameSync(desde, hasta),
    rmSync: (ruta: string, opciones?: { force?: boolean }) => rmSync(ruta, opciones),
  }

  it('escribe los dos archivos juntos', () => {
    const dir = temporal('cv-atomico')
    const a = join(dir, 'a.json')
    const b = join(dir, 'b.json')
    escribirArchivosAtomicos(
      [
        { ruta: a, texto: 'A' },
        { ruta: b, texto: 'B' },
      ],
      reales,
    )
    assert.equal(readFileSync(a, 'utf8'), 'A')
    assert.equal(readFileSync(b, 'utf8'), 'B')
    assert.deepEqual(readdirSync(dir).sort(), ['a.json', 'b.json'])
  })

  it('un fallo escribiendo el segundo temporal no deja nada a medias', () => {
    const dir = temporal('cv-atomico-fallo')
    const a = join(dir, 'en.json')
    const b = join(dir, 'lock.json')
    writeFileSync(a, 'viejo A')
    writeFileSync(b, 'viejo B')
    let escrituras = 0
    const fsRoto: FsAtomico = {
      ...reales,
      writeFileSync: (ruta, texto) => {
        escrituras += 1
        if (escrituras === 2) throw new Error('disco lleno')
        reales.writeFileSync(ruta, texto)
      },
    }
    assert.throws(
      () =>
        escribirArchivosAtomicos(
          [
            { ruta: a, texto: 'nuevo A' },
            { ruta: b, texto: 'nuevo B' },
          ],
          fsRoto,
        ),
      /disco lleno/,
    )
    assert.equal(readFileSync(a, 'utf8'), 'viejo A')
    assert.equal(readFileSync(b, 'utf8'), 'viejo B')
    assert.deepEqual(readdirSync(dir).sort(), ['en.json', 'lock.json'])
  })
})

// ── El glosario ───────────────────────────────────────────────────────────

describe('el glosario', () => {
  it('el real valida y no repite términos', () => {
    assert.ok(glosario.conservar.length > 0)
    assert.equal(new Set(glosario.conservar).size, glosario.conservar.length)
  })

  it('un término repetido o vacío es un error', () => {
    assert.throws(() => leerGlosario({ version: 1, conservar: ['Rust', 'Rust'] }))
    assert.throws(() => leerGlosario({ version: 1, conservar: ['  '] }))
    assert.throws(() => leerGlosario({ version: 0, conservar: [] }))
    assert.throws(() => leerGlosario({ conservar: [] }))
  })

  it('su hash cambia con el contenido', async () => {
    const otro = leerGlosario({ ...glosario, conservar: [...glosario.conservar, 'Kotlin'] })
    assert.notEqual(await hashGlosario(glosario), await hashGlosario(otro))
  })

  it('conGlosario añade los términos al contexto que ve el modelo', async () => {
    const contextos: string[] = []
    const doble: Traductor = {
      proveedor: 'p',
      modelo: 'm',
      async traducir(unidad) {
        contextos.push(unidad.contexto)
        return { unidad, hash: 'x', texto: 'y', proveedor: 'p', modelo: 'm' }
      },
    }
    const envuelto = conGlosario(doble, glosario)
    assert.equal(envuelto.proveedor, 'p')
    assert.equal(envuelto.modelo, 'm')
    await envuelto.traducir({ ruta: 'x', texto: 'Hola', contexto: 'CV · x' })
    assert.match(presente(contextos[0]), /Glosario \(no traducir\)/)
    assert.ok(presente(contextos[0]).includes(presente(glosario.conservar[0])))
  })
})

// ── El CLI del pipeline ───────────────────────────────────────────────────

describe('el CLI del pipeline', () => {
  /** Una copia completa y aislada de content/cv para que el CLI trabaje ahí. */
  function copia(): string {
    const dir = temporal('cv-cli')
    mkdirSync(join(dir, 'content/cv'), { recursive: true })
    for (const nombre of ['es.json', 'en.json', 'traduccion.lock.json', 'glosario.json']) {
      writeFileSync(
        join(dir, 'content/cv', nombre),
        readFileSync(new URL(`content/cv/${nombre}`, raiz)),
      )
    }
    return dir
  }

  const ruta = (dir: string, nombre: string) => join(dir, 'content/cv', nombre)

  interface Respuesta {
    estado: number
    salida: string
    error: string
  }

  function cli(dir: string, args: string[]): Respuesta {
    try {
      const salida = execFileSync(
        process.execPath,
        ['--experimental-strip-types', 'verificacion/cv-traducir.mjs', '--raiz', dir, ...args],
        { cwd: raizRuta, encoding: 'utf8', env: { ...process.env, NODE_ENV: 'test' } },
      )
      return { estado: 0, salida, error: '' }
    } catch (error) {
      const fallo = error as { status?: number; stdout?: string; stderr?: string }
      return { estado: fallo.status ?? -1, salida: fallo.stdout ?? '', error: fallo.stderr ?? '' }
    }
  }

  const huellas = (dir: string) =>
    Object.fromEntries(
      ['es.json', 'en.json', 'traduccion.lock.json'].map((nombre) => [
        nombre,
        md5(ruta(dir, nombre)),
      ]),
    )

  it('una corrida sin cambios no escribe y --check pasa', () => {
    const dir = copia()
    const antes = huellas(dir)
    const corrida = cli(dir, ['--proveedor', 'mock'])
    assert.equal(corrida.estado, 0, corrida.error)
    assert.match(corrida.salida, /sin escrituras/)
    assert.deepEqual(huellas(dir), antes)
    const check = cli(dir, ['--proveedor', 'mock', '--check'])
    assert.equal(check.estado, 0, check.error)
    assert.match(check.salida, /check OK/)
  })

  it('reordenar solo el ES no reescribe ni el EN ni el lock (y --check pasa)', () => {
    const dir = copia()
    const es = JSON.parse(readFileSync(ruta(dir, 'es.json'), 'utf8'))
    es.experiencia.reverse()
    for (const puesto of es.experiencia) puesto.puntos.reverse()
    es.blandas.reverse()
    writeFileSync(ruta(dir, 'es.json'), JSON.stringify(es, null, 2))
    const antesEn = md5(ruta(dir, 'en.json'))
    const antesLock = md5(ruta(dir, 'traduccion.lock.json'))
    const r = cli(dir, ['--proveedor', 'mock'])
    assert.equal(r.estado, 0, r.error)
    assert.match(r.salida, /sin escrituras/)
    assert.equal(md5(ruta(dir, 'en.json')), antesEn)
    assert.equal(md5(ruta(dir, 'traduccion.lock.json')), antesLock)
    const check = cli(dir, ['--check'])
    assert.equal(check.estado, 0, check.error)
  })

  it('--dry-run no escribe', () => {
    const dir = copia()
    const es = JSON.parse(readFileSync(ruta(dir, 'es.json'), 'utf8'))
    es.experiencia[0].puntos[0] += ' (nueva)'
    writeFileSync(ruta(dir, 'es.json'), JSON.stringify(es, null, 2))
    const antes = huellas(dir)
    const r = cli(dir, ['--proveedor', 'mock', '--dry-run'])
    assert.equal(r.estado, 0, r.error)
    assert.match(r.salida, /dry-run/)
    assert.deepEqual(huellas(dir), antes)
  })

  it('--check detecta el desfase del ES', () => {
    const dir = copia()
    const es = JSON.parse(readFileSync(ruta(dir, 'es.json'), 'utf8'))
    es.experiencia[0].puntos[0] += ' (nueva)'
    writeFileSync(ruta(dir, 'es.json'), JSON.stringify(es, null, 2))
    const r = cli(dir, ['--proveedor', 'mock', '--check'])
    assert.equal(r.estado, 1)
    assert.match(r.error, /CV_TRAD_LOCK_INVALIDO/)
    assert.match(r.error, /necesitan traducción/)
  })

  it('--presupuesto insuficiente aborta sin escribir', () => {
    const dir = copia()
    const es = JSON.parse(readFileSync(ruta(dir, 'es.json'), 'utf8'))
    es.experiencia[0].puntos[0] += ' (nueva)'
    writeFileSync(ruta(dir, 'es.json'), JSON.stringify(es, null, 2))
    const antes = huellas(dir)
    const r = cli(dir, ['--proveedor', 'mock', '--presupuesto', '0'])
    assert.equal(r.estado, 1)
    assert.match(r.error, /CV_TRAD_PRESUPUESTO/)
    assert.deepEqual(huellas(dir), antes)
  })

  it('un cambio en un campo de persona se escribe como pendiente y --revisar lo aprueba', () => {
    const dir = copia()
    const periodoEn = JSON.parse(readFileSync(ruta(dir, 'en.json'), 'utf8')).experiencia[0].periodo
    const es = JSON.parse(readFileSync(ruta(dir, 'es.json'), 'utf8'))
    es.experiencia[0].periodo = 'ENE 2025 – DIC 2025'
    writeFileSync(ruta(dir, 'es.json'), JSON.stringify(es, null, 2))
    const antesEn = md5(ruta(dir, 'en.json'))
    const antesEs = md5(ruta(dir, 'es.json'))

    const corrida = cli(dir, ['--proveedor', 'mock'])
    assert.equal(corrida.estado, 0, corrida.error)
    // El EN no se toca: el periodo es de persona y se conserva el anterior.
    assert.equal(md5(ruta(dir, 'en.json')), antesEn)
    const en = JSON.parse(readFileSync(ruta(dir, 'en.json'), 'utf8'))
    assert.equal(en.experiencia[0].periodo, periodoEn)

    const check = cli(dir, ['--proveedor', 'mock', '--check'])
    assert.equal(check.estado, 1)
    assert.match(check.error, /pendientes de revisión humana/)

    const revision = cli(dir, ['--proveedor', 'mock', '--revisar', '--si'])
    assert.equal(revision.estado, 0, revision.error)
    assert.match(revision.salida, /marcadas como revisado/)
    assert.match(revision.salida, /- ES:/)

    const despues = cli(dir, ['--proveedor', 'mock', '--check'])
    assert.equal(despues.estado, 0, despues.error)
    // es.json no se escribió nunca.
    assert.equal(md5(ruta(dir, 'es.json')), antesEs)
  })

  it('--revisar con una entrada de máquina la pasa a revisado sin tocar el EN', () => {
    const dir = copia()
    const lock = JSON.parse(readFileSync(ruta(dir, 'traduccion.lock.json'), 'utf8'))
    const [clave, entrada] = Object.entries(lock.pipeline.unidades)[0]
    entrada.estado = 'maquina'
    entrada.proveedor = 'mock'
    entrada.modelo = 'mock-sha256'
    lock.pipeline.unidades[clave] = entrada
    writeFileSync(ruta(dir, 'traduccion.lock.json'), JSON.stringify(lock, null, 2))
    const antesEn = md5(ruta(dir, 'en.json'))
    const r = cli(dir, ['--proveedor', 'mock', '--revisar', '--si'])
    assert.equal(r.estado, 0, r.error)
    assert.equal(md5(ruta(dir, 'en.json')), antesEn)
    const despues = JSON.parse(readFileSync(ruta(dir, 'traduccion.lock.json'), 'utf8'))
    assert.equal(despues.pipeline.unidades[clave].estado, 'revisado')
  })

  it('--revisar sin --si y sin terminal no aprueba nada', () => {
    const dir = copia()
    const lock = JSON.parse(readFileSync(ruta(dir, 'traduccion.lock.json'), 'utf8'))
    const [clave, entrada] = Object.entries(lock.pipeline.unidades)[0]
    entrada.estado = 'maquina'
    lock.pipeline.unidades[clave] = entrada
    writeFileSync(ruta(dir, 'traduccion.lock.json'), JSON.stringify(lock, null, 2))
    const r = cli(dir, ['--proveedor', 'mock', '--revisar'])
    assert.equal(r.estado, 0, r.error)
    assert.match(r.salida, /sin aceptar/)
    const despues = JSON.parse(readFileSync(ruta(dir, 'traduccion.lock.json'), 'utf8'))
    assert.equal(despues.pipeline.unidades[clave].estado, 'maquina')
  })

  it('el pipeline sí puede escribir en.json (flujo autorizado), y es atómico', () => {
    const dir = copia()
    const es = JSON.parse(readFileSync(ruta(dir, 'es.json'), 'utf8'))
    es.experiencia[0].tecnologias += ' · Nix'
    writeFileSync(ruta(dir, 'es.json'), JSON.stringify(es, null, 2))
    const r = cli(dir, ['--proveedor', 'mock'])
    assert.equal(r.estado, 0, r.error)
    const en = JSON.parse(readFileSync(ruta(dir, 'en.json'), 'utf8'))
    assert.match(en.experiencia[0].tecnologias, /Nix/)
    // Y una segunda corrida ya no escribe.
    const segunda = cli(dir, ['--proveedor', 'mock'])
    assert.equal(segunda.estado, 0, segunda.error)
    assert.match(segunda.salida, /sin escrituras/)
  })

  it('el pipeline se niega con una URL del proveedor inválida en producción', () => {
    const dir = copia()
    const r = cli(dir, ['--proveedor', 'openai-compatible'])
    assert.equal(r.estado, 1)
    assert.match(r.error, /CV_TRAD_PROVEEDOR_CONFIG/)
  })

  it('--publicar no aplica al pipeline', () => {
    const dir = copia()
    const r = cli(dir, ['--proveedor', 'mock', '--publicar'])
    assert.equal(r.estado, 2)
    assert.match(r.error, /solo aplica al modo borrador/)
  })

  it('--check no exige --proveedor (no hace llamadas)', () => {
    const dir = copia()
    const r = cli(dir, ['--check'])
    assert.equal(r.estado, 0, r.error)
    assert.match(r.salida, /check OK/)
  })

  it('--revisar sin --proveedor se rechaza (se aprueba una configuración concreta)', () => {
    const dir = copia()
    const r = cli(dir, ['--revisar', '--si'])
    assert.equal(r.estado, 2)
    assert.match(r.error, /--revisar necesita --proveedor/)
  })

  it('--check detecta una hoja neutra sin entrada en el lock', () => {
    const dir = copia()
    const lock = JSON.parse(readFileSync(ruta(dir, 'traduccion.lock.json'), 'utf8'))
    const clave = Object.keys(lock.pipeline.unidades).find((k) => k.startsWith('etiquetas.stack::'))
    assert.ok(clave)
    delete lock.pipeline.unidades[clave]
    writeFileSync(ruta(dir, 'traduccion.lock.json'), JSON.stringify(lock, null, 2))
    const antesEn = md5(ruta(dir, 'en.json'))
    const r = cli(dir, ['--check'])
    assert.equal(r.estado, 1)
    assert.match(r.error, /hojas neutras desfasadas/)
    assert.equal(md5(ruta(dir, 'en.json')), antesEn)
  })

  it('--check sin sección pipeline falla con nombre', () => {
    const dir = copia()
    const lock = JSON.parse(readFileSync(ruta(dir, 'traduccion.lock.json'), 'utf8'))
    delete lock.pipeline
    writeFileSync(ruta(dir, 'traduccion.lock.json'), JSON.stringify(lock, null, 2))
    const r = cli(dir, ['--proveedor', 'mock', '--check'])
    assert.equal(r.estado, 1)
    assert.match(r.error, /no tiene sección «pipeline»/)
  })
})
