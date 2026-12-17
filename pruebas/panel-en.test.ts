/**
 * La pestaña EN del panel: solo lectura, con estado y procedencia.
 *
 * ═══ QUÉ SE AFIRMA AQUÍ ═══
 *
 * Que el EN no se puede editar desde el panel (ni un `v-model` dentro del bloque
 * de solo lectura), que el estado por unidad sale del MISMO plan que usa el CLI
 * de CV-15 y no de una copia, y que publicar el ES escribe el ES y el agregado
 * exacto pero NUNCA el EN.
 *
 * La parte de UI se comprueba sobre el FUENTE, como el resto de pruebas del
 * panel: montarlo exige navegador y sesión de Access. Lo que se afirma es que las
 * piezas están y que no hay controles de escritura, no que se vea bonito.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { leerGlosario } from '../app/cv/traduccion/glosario.ts'
import { planificar, validarLockPipeline } from '../app/cv/traduccion/pipeline.ts'
import type { CV } from '../app/data/cv-esquema.ts'
import { serializarAgregadoCV } from '../app/data/cv-esquema.ts'
import { archivosDelCv, mismoCV, proyectarTraduccion } from '../server/utils/publicacion.ts'

const raiz = new URL('../', import.meta.url)
const fuente = (rel: string) => readFileSync(new URL(rel, raiz), 'utf8')
const leerJSON = (rel: string): unknown => JSON.parse(fuente(rel))

/** El trozo entre dos marcadores, para no confundir el bloque EN con el editor ES. */
function entre(texto: string, inicio: string, fin: string): string {
  const i = texto.indexOf(inicio)
  const j = texto.indexOf(fin, i + inicio.length)
  assert.ok(i >= 0 && j > i, `faltan los marcadores ${inicio} / ${fin}`)
  return texto.slice(i, j)
}

/** Código sin comentarios: las cabeceras citan las formas antiguas a propósito. */
function codigo(texto: string): string {
  return texto
    .split('\n')
    .filter((l) => {
      const t = l.trim()
      return !(t.startsWith('//') || t.startsWith('*') || t.startsWith('/*'))
    })
    .join('\n')
}

describe('la pestaña EN no se edita', () => {
  const panel = fuente('app/pages/panel.vue')
  const enSoloLectura = entre(
    panel,
    '<!-- panel-en:solo-lectura:inicio -->',
    '<!-- panel-en:solo-lectura:fin -->',
  )

  it('el bloque se declara de solo lectura y lo dice con palabras', () => {
    assert.match(enSoloLectura, /data-solo-lectura/, 'no hay marca de solo lectura')
    assert.match(enSoloLectura, /no se edita a mano/, 'la vista no avisa de que el EN es generado')
    assert.match(enSoloLectura, /generado por el pipeline/i)
  })

  it('sin un solo control de escritura dentro del bloque', () => {
    // La lista blanca de lo que NO puede haber. Un `v-model` es la forma corta
    // de volver a hacer editable el EN; un input/textarea/select, la larga.
    for (const prohibido of [
      /v-model/,
      /<input\b/,
      /<textarea\b/,
      /<select\b/,
      /PanelCampo/,
      /PanelListaTexto/,
      /@click=/,
      /@change=/,
      /@submit=/,
    ]) {
      assert.doesNotMatch(enSoloLectura, prohibido, `la pestaña EN tiene ${prohibido}`)
    }
  })

  it('enseña estado, procedencia y qué queda pendiente antes de un release', () => {
    assert.match(enSoloLectura, /u\.estado/, 'no se enseña el estado por unidad')
    assert.match(enSoloLectura, /u\.proveedor/, 'no se enseña el proveedor')
    assert.match(enSoloLectura, /u\.modelo/, 'no se enseña el modelo')
    assert.match(enSoloLectura, /u\.fecha/, 'no se dice qué pasa con la fecha')
    assert.match(enSoloLectura, /u\.diff/, 'no se enseña el diff de la unidad revisable')
    assert.match(enSoloLectura, /traduccion\.bloqueos/, 'no se enseña lo que bloquea el release')
    assert.match(enSoloLectura, /traduccion\.resumen/, 'no se resume por estado')
    assert.match(enSoloLectura, /comandoRevision/, 'no se ofrece el comando de revisión')
  })

  it('el editor ES y el bloque EN son excluyentes', () => {
    assert.match(panel, /v-if="idioma === 'en'"/)
    assert.match(panel, /v-if="idioma === 'es' && cvEs"/)
  })
})

describe('el estado del EN sale del pipeline de CV-15, no de una copia', () => {
  const endpoint = fuente('server/routes/panel/api/contenido.get.ts')

  it('contenido.get calcula el plan real y sirve el EN crudo aparte', () => {
    assert.match(endpoint, /planificar\(/, 'no se usa el plan de CV-15')
    assert.match(endpoint, /validarLockPipeline\(/, 'el lock se lee sin validar')
    assert.match(endpoint, /proyectarTraduccion\(plan, lock\)/, 'no se proyecta el plan')
    assert.match(endpoint, /traduccion: await estadoDelCvIngles\(\)/, 'no se manda el estado')
    // El documento sigue siendo el archivo, no una reconstrucción.
    assert.match(endpoint, /cv: cvCrudo/, 'se reconstruye el CV en vez de servirlo crudo')
    assert.doesNotMatch(
      codigo(endpoint),
      /cv:\s*\{/,
      'el CV vuelve a armarse como objeto en el endpoint',
    )
  })

  it('un error del pipeline se enseña sin tumbar el panel', () => {
    assert.match(endpoint, /traduccionNoLeida\(/, 'un EN en conflicto tumbaría la carga entera')
  })

  it('la revisión es el CLI existente, sin otro implementación', () => {
    const cli = fuente('verificacion/cv-traducir.mjs')
    assert.match(cli, /--revisar/, 'el CLI perdió el modo de revisión')
    assert.match(cli, /revisarPlan\(/, 'el CLI dejó de usar la revisión del pipeline')
    const publicacion = fuente('server/utils/publicacion.ts')
    assert.match(publicacion, /--revisar/, 'el panel no apunta al comando de revisión')
  })
})

describe('publicar el CV: ES y agregado exacto, nunca EN', () => {
  const ES = { codigo: 'es', titular: 'Hola', lista: ['a'] }
  const EN = { codigo: 'en', titular: 'Hello', lista: ['a'] }

  it('los archivos son el ES y el agregado, y el agregado es exacto', () => {
    const archivos = archivosDelCv(ES, EN)
    assert.deepEqual(
      archivos.map((a) => a.ruta),
      ['content/cv/es.json', 'content/cv.json'],
    )
    assert.equal(archivos[0]?.texto, `${JSON.stringify(ES, null, 2)}\n`)
    assert.equal(archivos[1]?.texto, serializarAgregadoCV(ES, EN))
    assert.deepEqual(JSON.parse(archivos[1]?.texto ?? ''), { es: ES, en: EN })
  })

  it('el endpoint rechaza el EN cambiado con 400 y ANTES de commitear', () => {
    // La guarda vive en el handler porque necesita `createError`; lo que se
    // afirma aquí es su presencia, su código y su orden. El «no borra nada» se
    // mide en `publicacion.test.ts` (dependencia EN cambiada → 409 sin commit).
    const publicar = codigo(fuente('server/routes/panel/api/publicar.post.ts'))
    const guarda = publicar.indexOf('exigirEnSinCambios(cuerpo.cv.en)')
    const commit = publicar.indexOf('commitear(')
    assert.ok(guarda >= 0, 'no se rechaza el EN editado')
    assert.ok(commit > guarda, 'la guarda del EN corre después de commitear')
    assert.match(publicar, /statusCode: 400/, 'el rechazo del EN no es un 400')
  })

  it('un EN distinto del vigente NO es el mismo CV; el orden de claves da igual', async () => {
    assert.ok(await mismoCV(EN, EN))
    assert.ok(await mismoCV({ lista: ['a'], titular: 'Hello', codigo: 'en' }, EN))
    assert.ok(!(await mismoCV({ ...EN, titular: 'editado a mano' }, EN)))
    assert.ok(!(await mismoCV({ codigo: 'en', titular: 'Hello' }, EN)), 'perder una clave pasó')
  })
})

describe('el arnés de cableado mide el contrato de hoy', () => {
  // El incidente del PR #78: el arnés mandaba un EN modificado (para probar
  // guardias de CV sin que interfiriera otro) y huellas inventadas. Con el EN de
  // solo lectura eso es un 400 del guardia del EN, y seis casos dejaron de medir
  // lo que decían medir. Esta prueba fija las piezas que los casos válidos usan.
  const arnes = fuente('verificacion/cableado.mjs')

  it('las peticiones válidas parten del EN vigente y de las huellas servidas', () => {
    assert.match(arnes, /const HUELLAS = servido\?\.huellas/, 'huellas inventadas')
    assert.match(
      arnes,
      /const cvSoloEs = \(cambios\) => cvBase\(\{ es: cambios \}\)/,
      'los casos de CV vuelven a tocar el EN',
    )
    assert.match(arnes, /cv: clonar\(cvArchivo\)/, 'el control válido no manda el par real')
    assert.doesNotMatch(arnes, /cvSinDestacados/, 'vuelve el CV con el EN modificado')
  })

  it('el caso de destacado sin proyecto quita una ficha real, no inventa el EN', () => {
    assert.match(arnes, /enDisco\.filter\(\(p\) => p\.slug !== slugFantasma\)/)
    assert.match(arnes, /new RegExp\(slugFantasma\)/)
  })
})

describe('la proyección del estado: unidad, estado y procedencia', () => {
  const es = leerJSON('content/cv/es.json') as CV
  const en = leerJSON('content/cv/en.json') as CV
  const lock = validarLockPipeline(
    (leerJSON('content/cv/traduccion.lock.json') as { pipeline?: unknown }).pipeline,
  )
  const glosario = leerGlosario(leerJSON('content/cv/glosario.json'))

  it('una unidad por hoja de texto, sin la estructura, y con resumen coherente', async () => {
    const plan = await planificar({ es, en, lock, glosario, identidad: null })
    const estado = proyectarTraduccion(plan, lock)
    assert.ok(estado.unidades.length > 0)
    assert.equal(
      estado.unidades.length,
      plan.decisiones.filter((d) => d.clase !== 'estructura').length,
    )
    assert.ok(
      estado.unidades.every((u) => u.ruta !== 'codigo'),
      'la estructura (codigo) no es una unidad de texto',
    )
    const suma = Object.values(estado.resumen).reduce((a, b) => a + b, 0)
    assert.equal(suma, estado.unidades.filter((u) => u.estado).length)
    assert.match(estado.comandoRevision, /cv-traducir\.mjs.*--revisar/)
  })

  it('la procedencia sale del lock y lo de máquina queda por revisar', async () => {
    const plan = await planificar({ es, en, lock, glosario, identidad: null })
    const unidad = plan.decisiones.find((d) => d.accion === 'reutiliza' && d.textoEn !== undefined)
    assert.ok(unidad && unidad.textoEn !== undefined)
    const entrada = lock.unidades[unidad.clave]
    assert.ok(entrada)

    const lockMutado = {
      version: lock.version,
      unidades: {
        ...lock.unidades,
        [unidad.clave]: {
          ...entrada,
          estado: 'maquina' as const,
          proveedor: 'mock',
          modelo: 'modelo-de-prueba',
        },
      },
    }
    const plan2 = await planificar({ es, en, lock: lockMutado, glosario, identidad: null })
    const estado = proyectarTraduccion(plan2, lockMutado)
    const suya = estado.unidades.find((u) => u.clave === unidad.clave)
    assert.equal(suya?.estado, 'maquina')
    assert.equal(suya?.proveedor, 'mock')
    assert.equal(suya?.modelo, 'modelo-de-prueba')
    assert.equal(suya?.revisable, true, 'una traducción de máquina no se marca para revisar')
    assert.match(suya?.diff ?? '', /- ES:/)
    assert.match(suya?.diff ?? '', /\+ EN:/)
    assert.equal(suya?.fecha, null, 'el lock no guarda fecha: se dice, no se inventa')
  })
})
