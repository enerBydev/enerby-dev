/**
 * El contrato CV v2: la migración no perdió nada y el validador muerde.
 *
 * ═══ QUÉ SE AFIRMA ═══
 *
 *   · los dos archivos por idioma son DEEP-EQUAL con el agregado anterior;
 *   · el agregado de compatibilidad es EXACTAMENTE {es,en}, byte a byte;
 *   · el validador compartido acepta el CV real y nombra cada defecto:
 *     archivo ausente, clave que falta, tipo cambiado, `codigo` incoherente y
 *     slug repetido;
 *   · una clave desconocida NO se pierde: se conserva y se avisa;
 *   · el lock siembra el EN actual como humano y sus hashes son los observados.
 *
 * ═══ POR QUÉ SE MUTAN COPIAS ═══
 *
 * Una guarda que nunca se ha visto roja no se sabe si vigila algo. Cada caso
 * muta una COPIA en memoria (nunca los archivos reales) y exige el código de
 * error concreto. Si mañana alguien «simplifica» el validador hasta hacerlo
 * tautológico, estas pruebas se ponen rojas.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  cargarCV,
  hashUnidad,
  leerParDeIdiomasCV,
  problemasDeLocksCV,
  problemasDeParejaCV,
  serializarAgregadoCV,
  unidadesDeIdioma,
  validarLockCV,
  validarTraduccionLockCV,
} from '../app/data/cv-esquema.ts'

const raiz = new URL('../', import.meta.url)
const leer = (ruta: string): unknown => JSON.parse(readFileSync(new URL(ruta, raiz), 'utf8'))
const clonar = <T>(valor: T): T => JSON.parse(JSON.stringify(valor)) as T

const agregado = leer('content/cv.json') as { es: unknown; en: unknown }
const es = leer('content/cv/es.json')
const en = leer('content/cv/en.json')
const lock = leer('content/cv/lock.json')
const traduccion = leer('content/cv/traduccion.lock.json')

const codigos = (errores: { codigo: string }[]): string[] => errores.map((e) => e.codigo)
const rutas = (errores: { ruta: string }[]): string[] => errores.map((e) => e.ruta)

describe('la migración conserva el contenido', () => {
  it('es.json es deep-equal con el ES anterior', () => {
    assert.deepEqual(es, agregado.es)
  })

  it('en.json es deep-equal con el EN anterior', () => {
    assert.deepEqual(en, agregado.en)
  })

  it('el agregado de compatibilidad es exactamente {es,en}, sin claves de más', () => {
    assert.deepEqual(Object.keys(agregado).sort(), ['en', 'es'])
    assert.deepEqual(agregado, { es, en })
    // También el texto, y con la MISMA función que usan el script y el panel
    // al publicar: si cada uno serializara a su manera, un espacio de diferencia
    // separaría el agregado del que regenera el panel. El agregado es un
    // artefacto derivado, y esta es la definición única de su forma.
    assert.equal(
      serializarAgregadoCV(es, en),
      readFileSync(new URL('content/cv.json', raiz), 'utf8'),
    )
  })
})

describe('el validador compartido acepta el CV real', () => {
  it('los dos idiomas cargan sin errores ni avisos', () => {
    const resultado = cargarCV({ es, en })
    assert.ok(resultado.ok, resultado.ok ? '' : JSON.stringify(resultado.errores, null, 2))
    assert.deepEqual(resultado.avisos, [])
  })
})

describe('y nombra cada defecto', () => {
  it('falta en.json → CV_EN_AUSENTE', () => {
    const resultado = cargarCV({ es })
    assert.equal(resultado.ok, false)
    if (resultado.ok) return
    assert.ok(codigos(resultado.errores).includes('CV_EN_AUSENTE'))
  })

  it('falta es.json → CV_ES_AUSENTE', () => {
    const resultado = cargarCV({ en })
    assert.equal(resultado.ok, false)
    if (resultado.ok) return
    assert.ok(codigos(resultado.errores).includes('CV_ES_AUSENTE'))
  })

  it('falta una clave obligatoria → CV_CLAVE_FALTANTE en su ruta', () => {
    const mutado = clonar(es) as Record<string, unknown>
    delete mutado.idiomas
    const resultado = cargarCV({ es: mutado, en })
    assert.equal(resultado.ok, false)
    if (resultado.ok) return
    assert.ok(rutas(resultado.errores).includes('es.idiomas'))
    assert.ok(codigos(resultado.errores).includes('CV_CLAVE_FALTANTE'))
  })

  it('un tipo cambiado → CV_TIPO_INVALIDO', () => {
    const mutado = clonar(es) as Record<string, unknown>
    mutado.titular = 7
    const resultado = cargarCV({ es: mutado, en })
    assert.equal(resultado.ok, false)
    if (resultado.ok) return
    assert.deepEqual(rutas(resultado.errores), ['es.titular'])
    assert.deepEqual(codigos(resultado.errores), ['CV_TIPO_INVALIDO'])
  })

  it('codigo incoherente con el archivo → CV_CODIGO_INCOHERENTE', () => {
    const mutado = clonar(en) as Record<string, unknown>
    mutado.codigo = 'es'
    const resultado = cargarCV({ es, en: mutado })
    assert.equal(resultado.ok, false)
    if (resultado.ok) return
    assert.ok(codigos(resultado.errores).includes('CV_CODIGO_INCOHERENTE'))
    assert.ok(rutas(resultado.errores).includes('en.codigo'))
  })

  it('slug duplicado → CV_SLUG_DUPLICADO en el segundo', () => {
    const mutado = clonar(es) as { destacados: { slug: string }[] }
    const repetido = mutado.destacados[0]?.slug
    assert.ok(repetido)
    mutado.destacados[1] = { ...mutado.destacados[1], slug: repetido }
    const resultado = cargarCV({ es: mutado, en })
    assert.equal(resultado.ok, false)
    if (resultado.ok) return
    assert.ok(codigos(resultado.errores).includes('CV_SLUG_DUPLICADO'))
    assert.ok(rutas(resultado.errores).some((r) => r.startsWith('es.destacados[1]')))
  })
})

describe('una clave desconocida no se pierde', () => {
  it('se conserva en el resultado y se avisa', () => {
    const mutado = clonar(es) as Record<string, unknown>
    mutado.metadatosFuturos = { autor: 'alguien' }
    const resultado = cargarCV({ es: mutado, en })
    assert.ok(resultado.ok)
    assert.deepEqual(
      (resultado.es as unknown as Record<string, unknown>).metadatosFuturos,
      { autor: 'alguien' },
      'el validador recortó una clave que no entendía',
    )
    assert.ok(
      resultado.avisos.some(
        (a) => a.codigo === 'CV_CLAVE_DESCONOCIDA' && a.ruta === 'es.metadatosFuturos',
      ),
      'no se avisó de la clave desconocida',
    )
  })

  it('también anidada', () => {
    const mutado = clonar(es) as { destacados: Record<string, unknown>[] }
    mutado.destacados[0] = { ...mutado.destacados[0], notaFutura: 'x' }
    const resultado = cargarCV({ es: mutado, en })
    assert.ok(resultado.ok)
    assert.ok(
      resultado.avisos.some((a) => a.ruta === 'es.destacados[0].notaFutura'),
      'no se avisó de la clave anidada',
    )
  })
})

describe('los locks', () => {
  it('el lock siembra el EN actual como humano', () => {
    assert.ok(lock && typeof lock === 'object')
    const entradas = (lock as { entradas: Record<string, { estado: string }> }).entradas
    const estados = Object.values(entradas).map((e) => e.estado)
    assert.equal(estados.length, 11)
    assert.ok(estados.every((e) => e === 'humano'))
  })

  it('lock y traduccion cubren las MISMAS entradas, con los mismos hashes', () => {
    const a = (lock as { entradas: Record<string, { hashEs: string; hashEn: string }> }).entradas
    const b = (traduccion as { entradas: Record<string, { hashEs: string; hashEn: string }> })
      .entradas
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort())
    for (const clave of Object.keys(a)) {
      assert.equal(a[clave]?.hashEs, b[clave]?.hashEs)
      assert.equal(a[clave]?.hashEn, b[clave]?.hashEn)
    }
  })

  it('los hashes del lock son los OBSERVADOS en los archivos', async () => {
    const cargado = cargarCV({ es, en })
    assert.ok(cargado.ok)
    const entradas = (
      lock as { entradas: Record<string, { unidad: string; hashEs: string; hashEn: string }> }
    ).entradas
    const porUnidad = new Map(Object.values(entradas).map((e) => [e.unidad, e]))
    for (const unidad of unidadesDeIdioma(cargado.es, 'es')) {
      const entrada = porUnidad.get(unidad.ruta)
      assert.ok(entrada, `el lock no tiene ${unidad.ruta}`)
      assert.equal(await hashUnidad(unidad.valor), entrada.hashEs, `hashEs de ${unidad.ruta}`)
    }
    for (const unidad of unidadesDeIdioma(cargado.en, 'en')) {
      const clave = unidad.ruta.slice('en.'.length)
      const entrada = porUnidad.get(`es.${clave}`)
      assert.ok(entrada, `el lock no tiene es.${clave}`)
      assert.equal(await hashUnidad(unidad.valor), entrada.hashEn, `hashEn de ${unidad.ruta}`)
    }
  })

  it('el lock real es válido', () => {
    assert.deepEqual(validarLockCV(lock).errores, [])
    assert.deepEqual(validarTraduccionLockCV(traduccion).errores, [])
  })

  it('una versión distinta → CV_LOCK_VERSION', () => {
    const mutado = { ...(clonar(lock) as Record<string, unknown>), version: 2 }
    assert.ok(codigos(validarLockCV(mutado).errores).includes('CV_LOCK_VERSION'))
  })

  it('una clave que no es su hashEs → CV_LOCK_CLAVE_INCOHERENTE', () => {
    const mutado = clonar(lock) as { entradas: Record<string, { hashEs: string }> }
    const [clave, entrada] = Object.entries(mutado.entradas)[0] ?? []
    assert.ok(clave && entrada)
    mutado.entradas['0'.repeat(64)] = { ...entrada, hashEs: '1'.repeat(64) }
    delete mutado.entradas[clave]
    const errores = validarLockCV(mutado).errores
    assert.ok(codigos(errores).includes('CV_LOCK_CLAVE_INCOHERENTE'))
  })

  it('un hash mal formado → CV_LOCK_HASH', () => {
    const mutado = clonar(lock) as { entradas: Record<string, { hashEn: string }> }
    const entrada = Object.values(mutado.entradas)[0]
    assert.ok(entrada)
    entrada.hashEn = 'no-es-un-hash'
    assert.ok(codigos(validarLockCV(mutado).errores).includes('CV_LOCK_HASH'))
  })

  it('un estado inventado → CV_LOCK_ESTADO', () => {
    const mutado = clonar(lock) as { entradas: Record<string, { estado: string }> }
    const entrada = Object.values(mutado.entradas)[0]
    assert.ok(entrada)
    entrada.estado = 'inventado'
    assert.ok(codigos(validarLockCV(mutado).errores).includes('CV_LOCK_ESTADO'))
  })

  it('un proveedor que no es texto ni nulo → CV_TIPO_INVALIDO', () => {
    const mutado = clonar(traduccion) as {
      entradas: Record<string, { proveedor: unknown }>
    }
    const entrada = Object.values(mutado.entradas)[0]
    assert.ok(entrada)
    entrada.proveedor = 7
    assert.ok(codigos(validarTraduccionLockCV(mutado).errores).includes('CV_TIPO_INVALIDO'))
  })
})

describe('un lock desfasado NO se declara válido', () => {
  // La estructura puede estar perfecta y los hashes ser de hace tres ediciones.
  // `verificar` decía «válido» igual: eso es peor que no tener lock, porque
  // declara cubierto un texto que ya cambió. Se mutan COPIAS, nunca el archivo.
  const par = () => {
    const resultado = cargarCV({ es, en })
    assert.ok(resultado.ok)
    return { cvEs: resultado.es, cvEn: resultado.en }
  }

  it('el lock real coincide con los hashes observados', async () => {
    const { cvEs, cvEn } = par()
    assert.deepEqual(await problemasDeLocksCV(cvEs, cvEn, lock, traduccion), [])
  })

  it('un hash cambiado en el lock se detecta', async () => {
    const { cvEs, cvEn } = par()
    const mutado = clonar(lock) as { entradas: Record<string, { hashEn: string }> }
    const entrada = Object.values(mutado.entradas)[0]
    assert.ok(entrada)
    entrada.hashEn = 'f'.repeat(64)
    const problemas = await problemasDeLocksCV(cvEs, cvEn, mutado, traduccion)
    assert.ok(
      problemas.some((p) => p.includes('lock.json') && p.includes('EN')),
      `no se detectó el hash viejo: ${problemas.join(' · ')}`,
    )
  })

  it('un documento editado deja el lock obsoleto', async () => {
    const { cvEs, cvEn } = par()
    const mutado = clonar(cvEs) as { titular: string }
    mutado.titular = `${mutado.titular} (editado)`
    const problemas = await problemasDeLocksCV(mutado as never, cvEn, lock, traduccion)
    assert.ok(
      problemas.some((p) => p.includes('es.titular') && p.includes('ES')),
      `no se detectó la edición: ${problemas.join(' · ')}`,
    )
  })

  it('una unidad que falta y otra que sobra se nombran', async () => {
    const { cvEs, cvEn } = par()
    const sinUna = clonar(lock) as { entradas: Record<string, { unidad: string }> }
    const clave = Object.entries(sinUna.entradas).find(([, e]) => e.unidad === 'es.idiomas')?.[0]
    assert.ok(clave)
    delete sinUna.entradas[clave]
    const problemas = await problemasDeLocksCV(cvEs, cvEn, sinUna, traduccion)
    assert.ok(
      problemas.some((p) => p.includes('falta «es.idiomas»')),
      problemas.join(' · '),
    )

    const deMas = clonar(lock) as {
      entradas: Record<string, { unidad: string; hashEs: string; hashEn: string }>
    }
    deMas.entradas['0'.repeat(64)] = {
      unidad: 'es.inventada',
      hashEs: '0'.repeat(64),
      hashEn: '0'.repeat(64),
    }
    const otros = await problemasDeLocksCV(cvEs, cvEn, deMas, traduccion)
    assert.ok(
      otros.some((p) => p.includes('sobra «es.inventada»')),
      otros.join(' · '),
    )
  })

  it('los dos locks tienen que decir lo mismo', async () => {
    const { cvEs, cvEn } = par()
    const mutado = clonar(traduccion) as { entradas: Record<string, { hashEn: string }> }
    const entrada = Object.values(mutado.entradas)[0]
    assert.ok(entrada)
    entrada.hashEn = 'e'.repeat(64)
    const problemas = await problemasDeLocksCV(cvEs, cvEn, lock, mutado)
    assert.ok(
      problemas.some((p) => p.includes('los dos locks no coinciden')),
      problemas.join(' · '),
    )
  })
})

describe('los dos idiomas tienen que contar lo mismo', () => {
  // Es el cruce que el esquema de UN idioma no puede ver: cada documento puede
  // ser perfecto y contar historias distintas. El panel lo rechaza con 400 antes
  // de commitear, en vez de desplegar un CV español con un proyecto y uno inglés
  // sin él.
  it('emparejados: sin problemas', () => {
    const resultado = cargarCV({ es, en })
    assert.ok(resultado.ok)
    assert.deepEqual(problemasDeParejaCV({ es: resultado.es, en: resultado.en }), [])
  })

  it('un destacado que está en ES y no en EN se nombra', () => {
    const esMutado = clonar(es) as { destacados: { slug: string; lineas: string[] }[] }
    esMutado.destacados.push({ slug: 'otro-proyecto', lineas: ['x'] })
    const resultado = cargarCV({ es: esMutado, en })
    assert.ok(resultado.ok)
    const problemas = problemasDeParejaCV({ es: resultado.es, en: resultado.en })
    assert.ok(
      problemas.some((p) => p.includes('destacan proyectos distintos')),
      problemas.join(' · '),
    )
  })

  it('distinto número de cursos se nombra', () => {
    const esMutado = clonar(es) as {
      cursos?: { titulo: string; emisor: string; periodo: string }[]
    }
    esMutado.cursos = [...(esMutado.cursos ?? []), { titulo: 'X', emisor: 'Y', periodo: '2026' }]
    const resultado = cargarCV({ es: esMutado, en })
    assert.ok(resultado.ok)
    const problemas = problemasDeParejaCV({ es: resultado.es, en: resultado.en })
    assert.ok(
      problemas.some((p) => p.includes('distinto número de cursos')),
      problemas.join(' · '),
    )
  })
})

describe('un cuerpo del panel no puede perder un idioma', () => {
  // El editor cuelga de cv[idioma]; si el endpoint aceptara un cuerpo parcial y lo
  // escribiera, el otro idioma desaparecería del repositorio. Se prueba la regla
  // sola, sin worker: es la que decide si se escribe algo.
  it('solo ES se rechaza, y lo dice', () => {
    const r = leerParDeIdiomasCV({ es })
    assert.equal(r.ok, false)
    if (!r.ok) assert.match(r.mensaje, /borraría el otro/)
  })

  it('solo EN se rechaza', () => {
    assert.equal(leerParDeIdiomasCV({ en }).ok, false)
  })

  it('un tercer idioma se rechaza: se perdería al regenerar el agregado', () => {
    assert.equal(leerParDeIdiomasCV({ es, en, fr: en }).ok, false)
  })

  it('los dos completos pasan', () => {
    const r = leerParDeIdiomasCV({ es, en })
    assert.ok(r.ok)
    assert.equal(r.es, es)
    assert.equal(r.en, en)
  })
})
