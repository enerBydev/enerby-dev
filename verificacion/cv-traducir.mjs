#!/usr/bin/env node
/**
 * Traduce el CV ES al EN y mantiene su lock, o genera un borrador completo.
 *
 * ═══ DOS MODOS, CON CONTRATOS DISTINTOS ═══
 *
 *   --salida <ruta>   BORRADOR (CV-13): traduce todo el CV con el mock y escribe
 *                     el documento en <ruta>. Nunca bajo content/cv/.
 *   sin --salida      PIPELINE (CV-15): incremental sobre content/cv/en.json y
 *                     su lock. --dry-run, --check, --presupuesto y --revisar.
 *
 * ═══ EL FLUJO AUTORIZADO DE EN.JSON ═══
 *
 * En modo pipeline, el CLI sí escribe content/cv/en.json: es el flujo que valida
 * cada unidad, conserva lo humano y escribe en atómico. es.json NO se escribe
 * nunca, y el modo borrador sigue sin poder tocar content/cv/.
 *
 * ═══ MOCK PROHIBIDO DONDE ENGAÑA ═══
 *
 * Con NODE_ENV=production (o su alias defensivo prod) el mock no se construye
 * (lo decide app/cv/traduccion/mock.ts). NODE_ENV lo controla quien lanza el
 * proceso, así que es un aviso, no una frontera de seguridad.
 *
 * ═══ --CHECK DEL BORRADOR ═══
 *
 * No escribe: regenera en memoria y compara byte a byte con la salida que ya
 * existe. Es el modo del gate: demuestra que el archivo es el que produce el
 * código de hoy, no el de ayer.
 */
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, isAbsolute, relative, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { variablesDeEntorno } from '../app/cv/traduccion/entorno.ts'
import { leerGlosario } from '../app/cv/traduccion/glosario.ts'
import { crearTraductorMock, MODELO_MOCK, PROVEEDOR_MOCK } from '../app/cv/traduccion/mock.ts'
import {
  crearTraductorOpenAICompatible,
  leerModelo,
  PROVEEDOR_OPENAI_COMPATIBLE,
} from '../app/cv/traduccion/openai-compatible.ts'
import {
  avisosDeValorHumano,
  conGlosario,
  diffUnidad,
  ejecutarPlan,
  escribirArchivosAtomicos,
  PRESUPUESTO_POR_DEFECTO,
  planificar,
  revisarPlan,
  sembrarLock,
  unidadesRevisables,
  validarLockPipeline,
} from '../app/cv/traduccion/pipeline.ts'
import { ErrorTraduccion } from '../app/cv/traduccion/tipos.ts'
import { traducirCV } from '../app/cv/traduccion/unidades.ts'
import { hashUnidad, unidadesDeIdioma, validarIdiomaCV } from '../app/data/cv-esquema.ts'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const REL = (ruta) => relative(RAIZ, ruta) || '.'

const USO = `uso: cv-traducir.mjs --proveedor <mock|openai-compatible> [opciones]

Pipeline incremental (sin --salida; opera sobre content/cv/):

  --proveedor    mock | openai-compatible (el real lee su configuración del entorno)
  --dry-run      decide y cuenta, pero no llama al proveedor ni escribe
  --check        no escribe: falla si el lock o el EN no están vigentes y revisados
  --presupuesto  llamadas máximas (por defecto ${PRESUPUESTO_POR_DEFECTO}); si el plan
                 necesita más, aborta sin traducir ni escribir
  --revisar      marca como «revisado» lo pendiente, con el diff de cada unidad
  --si           con --revisar: acepta todo sin preguntar
  --raiz <dir>   opera sobre otra copia del CV (pruebas, staging); por defecto, este repo

Borrador (con --salida):

  --salida       archivo de destino DENTRO del repositorio; nunca bajo content/cv/
  --entrada      CV de origen (por defecto: content/cv/es.json)
  --check        no escribe: compara con --salida y falla si difiere
  --publicar     pide publicar; el mock se niega

Entorno: NODE_ENV=production (o prod) prohíbe el mock; --publicar también.
`

function salirConUso(mensaje) {
  console.error(`cv-traducir: ${mensaje}\n\n${USO}`)
  process.exit(2)
}

// ══════════════════════════════════════════════════════════════════════════════
// Modo borrador (CV-13): traduce el CV entero con el mock a un destino seguro.
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Rechaza un enlace ROTO en la parte del camino que todavía no existe.
 *
 * \`realpath\` solo resuelve lo que existe: un enlace roto no aparece con
 * \`existsSync\` y se colaría como un componente literal. Escribir a través de él
 * hoy falla con ENOENT, pero si su destino se crea entre la comprobación y la
 * escritura, redirige la escritura. Se rechaza con nombre en vez de confiar.
 */
function sinEnlacesRotos(ruta) {
  let actual = ruta
  while (!existsSync(actual)) {
    let info = null
    try {
      info = lstatSync(actual)
    } catch {
      info = null
    }
    if (info?.isSymbolicLink()) {
      throw new ErrorTraduccion(
        'CV_TRAD_RUTA_PROHIBIDA',
        `«${REL(actual)}» es un enlace roto: no se escribe a través de él`,
      )
    }
    const padre = dirname(actual)
    if (padre === actual) return
    actual = padre
  }
}

/**
 * La ruta REAL de un destino que puede no existir todavía: se resuelve con
 * realpath el ancestro existente más profundo y se le añade el resto literal.
 * Así un enlace en cualquier componente del camino se resuelve también.
 */
function rutaReal(ruta) {
  let actual = ruta
  const resto = []
  while (!existsSync(actual)) {
    const padre = dirname(actual)
    if (padre === actual) break
    resto.unshift(basename(actual))
    actual = padre
  }
  return resolve(realpathSync(actual), ...resto)
}

/** ¿\`ruta\` está DENTRO de \`baseReal\`? (La igualdad no cuenta: base es un directorio.) */
function dentroDe(baseReal, ruta) {
  const rel = relative(baseReal, ruta)
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

/**
 * La ruta de salida del borrador, comprobada por su camino REAL contra las que
 * no se pueden pisar. El texto tecleado no decide nada: \`build/en.json\` con
 * \`build\` apuntando a content/cv es el EN real con otro nombre.
 */
function destinoSeguro(rutaEntrada, rutaSalida) {
  const raizReal = realpathSync(RAIZ)
  const cvReal = resolve(raizReal, 'content/cv')
  const entrada = rutaReal(resolve(RAIZ, rutaEntrada))
  sinEnlacesRotos(resolve(RAIZ, rutaSalida))
  const salida = rutaReal(resolve(RAIZ, rutaSalida))
  if (salida === entrada) {
    throw new ErrorTraduccion(
      'CV_TRAD_RUTA_PROHIBIDA',
      `la salida no puede ser la entrada (${REL(salida)})`,
    )
  }
  if (salida === cvReal || dentroDe(cvReal, salida)) {
    throw new ErrorTraduccion(
      'CV_TRAD_RUTA_PROHIBIDA',
      `«${REL(salida)}» resuelve a content/cv/: el EN real es de una persona, no del mock; ` +
        'usa build/',
    )
  }
  if (!dentroDe(raizReal, salida)) {
    throw new ErrorTraduccion(
      'CV_TRAD_RUTA_PROHIBIDA',
      `«${REL(salida)}» resuelve fuera del repositorio (${REL(raizReal)}); ` +
        'la salida vive dentro del workspace del proyecto',
    )
  }
  return salida
}

function leerCV(ruta) {
  let datos
  try {
    datos = JSON.parse(readFileSync(ruta, 'utf8'))
  } catch (error) {
    throw new ErrorTraduccion(
      'CV_TRAD_ENTRADA_INVALIDA',
      `no se pudo leer «${REL(ruta)}»: ${error.message}`,
    )
  }
  const resultado = validarIdiomaCV(datos, 'es', 'es')
  for (const aviso of resultado.avisos) {
    console.warn(`cv-traducir: aviso ${aviso.codigo} en ${aviso.ruta}: ${aviso.mensaje}`)
  }
  if (resultado.errores.length > 0) {
    throw new ErrorTraduccion(
      'CV_TRAD_ENTRADA_INVALIDA',
      `«${REL(ruta)}» no cumple el contrato:\n` +
        resultado.errores.map((e) => `  ${e.codigo} en ${e.ruta}: ${e.mensaje}`).join('\n'),
    )
  }
  return datos
}

function comprobarContratoSalida(documento) {
  const resultado = validarIdiomaCV(documento, 'en', 'en')
  if (resultado.errores.length > 0) {
    throw new ErrorTraduccion(
      'CV_TRAD_SALIDA_INVALIDA',
      'el borrador EN no cumple el contrato (esto es un defecto del pipeline):\n' +
        resultado.errores.map((e) => `  ${e.codigo} en ${e.ruta}: ${e.mensaje}`).join('\n'),
    )
  }
}

function resumen(unidades, traducciones) {
  const cuenta = { traducible: 0, intacta: 0, estructura: 0 }
  for (const unidad of unidades) cuenta[unidad.clase] += 1
  return (
    `${unidades.length} hojas de texto · ` +
    `${cuenta.traducible} traducibles (${traducciones.length} únicas) · ` +
    `${cuenta.intacta} intactas · ${cuenta.estructura} estructura`
  )
}

async function ejecutarBorrador(valores) {
  if (!valores.proveedor) salirConUso('falta --proveedor')
  if (valores.proveedor !== PROVEEDOR_MOCK) {
    throw new ErrorTraduccion(
      'CV_TRAD_PROVEEDOR_DESCONOCIDO',
      `«${valores.proveedor}» no existe en el modo borrador. Usa «mock»; el proveedor ` +
        'OpenAI-compatible real se usa en el pipeline (sin --salida), ver CV-14',
    )
  }

  const entrada = resolve(RAIZ, valores.entrada ?? 'content/cv/es.json')
  const salida = destinoSeguro(valores.entrada ?? 'content/cv/es.json', valores.salida)
  const cv = leerCV(entrada)

  const traductor = crearTraductorMock({ publicar: valores.publicar })
  const { documento, unidades, traducciones } = await traducirCV(cv, traductor)
  comprobarContratoSalida(documento)
  const texto = `${JSON.stringify(documento, null, 2)}\n`

  if (valores.check) {
    let actual
    try {
      actual = readFileSync(salida, 'utf8')
    } catch {
      throw new ErrorTraduccion(
        'CV_TRAD_SALIDA_AUSENTE',
        `no existe «${REL(salida)}» que comparar; genera primero sin --check`,
      )
    }
    if (actual !== texto) {
      const a = actual.split('\n')
      const b = texto.split('\n')
      const i = a.findIndex((linea, n) => linea !== b[n])
      throw new ErrorTraduccion(
        'CV_TRAD_SALIDA_DIFIERE',
        `«${REL(salida)}» no coincide con lo que genera el código de hoy ` +
          `(primera diferencia en la línea ${i + 1}).\n` +
          `  archivo:  ${JSON.stringify(a[i] ?? '<fin>')}\n` +
          `  generado: ${JSON.stringify(b[i] ?? '<fin>')}`,
      )
    }
  } else {
    mkdirSync(dirname(salida), { recursive: true })
    writeFileSync(salida, texto)
  }

  console.log(
    `cv-traducir: ${resumen(unidades, traducciones)} · ${valores.proveedor} · ${REL(salida)}` +
      (valores.check ? ' · check OK' : ''),
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// Modo pipeline (CV-15): incremental sobre content/cv/en.json y su lock.
// ══════════════════════════════════════════════════════════════════════════════

const RUTAS_CV = {
  es: 'content/cv/es.json',
  en: 'content/cv/en.json',
  lock: 'content/cv/traduccion.lock.json',
  glosario: 'content/cv/glosario.json',
}

const fsAtomico = { writeFileSync, renameSync, rmSync }

function leerJson(ruta) {
  try {
    return JSON.parse(readFileSync(ruta, 'utf8'))
  } catch (error) {
    throw new ErrorTraduccion(
      'CV_TRAD_ENTRADA_INVALIDA',
      `no se pudo leer «${ruta}»: ${error.message}`,
    )
  }
}

function leerIdioma(ruta, idioma) {
  const datos = leerJson(ruta)
  const resultado = validarIdiomaCV(datos, idioma, idioma)
  for (const aviso of resultado.avisos) {
    console.warn(`cv-traducir: aviso ${aviso.codigo} en ${aviso.ruta}: ${aviso.mensaje}`)
  }
  if (resultado.errores.length > 0) {
    throw new ErrorTraduccion(
      'CV_TRAD_ENTRADA_INVALIDA',
      `«${ruta}» no cumple el contrato:\n` +
        resultado.errores.map((e) => `  ${e.codigo} en ${e.ruta}: ${e.mensaje}`).join('\n'),
    )
  }
  return datos
}

/**
 * La sección \`pipeline\` del lock, si existe. El resto del documento (la vista
 * heredada por secciones de CV-03) se conserva y se recalcula al escribir para
 * que el archivo no mienta sobre los hashes observados.
 */
function leerLock(ruta) {
  if (!existsSync(ruta)) return null
  const documento = leerJson(ruta)
  if (documento === null || typeof documento !== 'object' || Array.isArray(documento)) {
    throw new ErrorTraduccion('CV_TRAD_LOCK_INVALIDO', `«${ruta}» no es un objeto`)
  }
  if (documento.pipeline === undefined) return null
  return { pipeline: validarLockPipeline(documento.pipeline), documento }
}

/**
 * La vista heredada que se va a escribir.
 *
 * Si el EN NO cambió, se conserva la que ya había: recomputarla desde un ES
 * reordenado cambiaría hashes de sección y reescribiría el lock sin que el
 * contenido EN haya cambiado. Si el EN cambió (o no hay lock), se recalcula
 * para que el archivo no mienta sobre los hashes observados.
 */
async function entradasCompat(es, en, lockLeido, enCambio) {
  if (!enCambio && lockLeido?.documento?.entradas) return lockLeido.documento.entradas
  return vistaCompat(es, en)
}

/**
 * La vista heredada del lock, por SECCIONES de primer nivel, igual que la genera
 * verificacion/cv-datos.ts. No es la que usa el pipeline: se mantiene viva para
 * que el contrato de CV-03 (y sus consumidores) sigan leyendo el mismo archivo.
 */
async function vistaCompat(es, en) {
  const entradas = {}
  const unidadesEn = new Map(unidadesDeIdioma(en, 'en').map((u) => [u.ruta.slice(3), u]))
  for (const unidad of unidadesDeIdioma(es, 'es')) {
    const clave = unidad.ruta.slice(3)
    const par = unidadesEn.get(clave)
    const hashEs = await hashUnidad(unidad.valor)
    const hashEn = await hashUnidad(par ? par.valor : null)
    if (entradas[hashEs]) {
      throw new ErrorTraduccion(
        'CV_TRAD_CONFLICTO',
        `colisión de hash en «${unidad.ruta}» con «${entradas[hashEs].unidad}»`,
      )
    }
    entradas[hashEs] = {
      unidad: unidad.ruta,
      hashEs,
      hashEn,
      proveedor: null,
      modelo: null,
      prompt: null,
    }
    unidadesEn.delete(clave)
  }
  if (unidadesEn.size > 0) {
    throw new ErrorTraduccion(
      'CV_TRAD_ESTRUCTURA',
      `hay secciones en EN que no existen en ES: ${[...unidadesEn.keys()].join(', ')}`,
    )
  }
  return entradas
}

/** El lock serializado: vista heredada + sección del pipeline con claves ordenadas. */
function serializarLock(entradas, pipeline) {
  const unidades = {}
  for (const clave of Object.keys(pipeline.unidades).sort()) {
    unidades[clave] = pipeline.unidades[clave]
  }
  return `${JSON.stringify({ version: 1, entradas, pipeline: { version: pipeline.version, unidades } }, null, 2)}\n`
}

function leerPresupuesto(valor) {
  if (valor === undefined) return PRESUPUESTO_POR_DEFECTO
  const numero = Number(valor)
  if (!Number.isInteger(numero) || numero < 0) {
    throw new ErrorTraduccion(
      'CV_TRAD_PRESUPUESTO',
      `--presupuesto debe ser un entero ≥ 0; llegó «${valor}»`,
    )
  }
  return numero
}

/**
 * La identidad sin construir el proveedor: en los modos que no llaman no se
 * exige configuración. Si el modelo no está en el entorno, no se comprueba la
 * invalidación por modelo (se avisa) en vez de fallar.
 */
function identidadSinLlamadas(proveedor) {
  if (proveedor === undefined) return null
  if (proveedor === PROVEEDOR_MOCK) return { proveedor: PROVEEDOR_MOCK, modelo: MODELO_MOCK }
  if (proveedor === PROVEEDOR_OPENAI_COMPATIBLE) {
    try {
      return { proveedor: PROVEEDOR_OPENAI_COMPATIBLE, modelo: leerModelo(variablesDeEntorno()) }
    } catch {
      console.warn(
        'cv-traducir: sin CV_TRADUCCION_MODELO no se comprueba la invalidación por proveedor/modelo',
      )
      return null
    }
  }
  throw new ErrorTraduccion(
    'CV_TRAD_PROVEEDOR_DESCONOCIDO',
    `«${proveedor}» no existe; usa «${PROVEEDOR_MOCK}» o «${PROVEEDOR_OPENAI_COMPATIBLE}»`,
  )
}

function crearTraductor(proveedor, glosario) {
  if (proveedor === PROVEEDOR_MOCK) return crearTraductorMock({})
  if (proveedor === PROVEEDOR_OPENAI_COMPATIBLE) {
    // El glosario viaja como contexto: el adaptador no cambia y el hash de la
    // unidad no lo incluye (lo calcula el pipeline con el contexto base).
    return conGlosario(crearTraductorOpenAICompatible(), glosario)
  }
  throw new ErrorTraduccion(
    'CV_TRAD_PROVEEDOR_DESCONOCIDO',
    `«${proveedor}» no existe; usa «${PROVEEDOR_MOCK}» o «${PROVEEDOR_OPENAI_COMPATIBLE}»`,
  )
}

function imprimirPlan(plan, presupuesto) {
  const r = plan.resumen
  console.log(
    `cv-traducir: ${plan.decisiones.length} unidades · reutiliza ${r.reutiliza} · ` +
      `intacta ${r.intacta} · humano ${r.humano} · pendiente ${r.pendiente} · ` +
      `traducir ${r.traducir} · estructura ${r.estructura}`,
  )
  if (plan.llamadas > 0) {
    console.log(`  llamadas al proveedor: ${plan.llamadas} (presupuesto ${presupuesto})`)
    for (const decision of plan.decisiones) {
      if (decision.accion === 'traducir')
        console.log(`    · ${decision.rutaIndice}: ${decision.motivo}`)
    }
  }
  for (const bloqueo of plan.bloqueos) console.log(`  bloqueo: ${bloqueo}`)
}

function imprimirAvisos(decisiones, glosario) {
  for (const decision of decisiones) {
    if (decision.textoEn === undefined) continue
    if (decision.accion === 'intacta' || decision.accion === 'estructura') continue
    if (decision.estado !== 'pendiente' && decision.accion === 'reutiliza') continue
    for (const aviso of avisosDeValorHumano(
      decision.rutaIndice,
      decision.textoEs,
      decision.textoEn,
      glosario,
    )) {
      console.warn(`cv-traducir: aviso ${aviso}`)
    }
  }
}

function escribirSiCambia(archivos) {
  escribirArchivosAtomicos(
    archivos.filter((archivo) => archivo !== null),
    fsAtomico,
  )
}

async function ejecutarPipeline(valores) {
  if (valores.check && valores.revisar) {
    salirConUso('--check y --revisar son dos flujos distintos: elige uno')
  }
  if (valores.publicar) {
    salirConUso('--publicar solo aplica al modo borrador (--salida)')
  }
  if (valores.entrada !== undefined) {
    salirConUso('--entrada solo aplica al modo borrador (--salida)')
  }
  if (valores.si && !valores.revisar) {
    salirConUso('--si solo aplica con --revisar')
  }

  const raiz = valores.raiz === undefined ? RAIZ : resolve(valores.raiz)
  if (!existsSync(raiz)) {
    throw new ErrorTraduccion('CV_TRAD_ENTRADA_INVALIDA', `no existe «${raiz}»`)
  }
  const raizReal = realpathSync(raiz)
  const rutas = {}
  for (const [clave, rel] of Object.entries(RUTAS_CV)) rutas[clave] = resolve(raizReal, rel)
  if (rutas.es === rutas.en) {
    throw new ErrorTraduccion('CV_TRAD_RUTA_PROHIBIDA', 'ES y EN no pueden ser el mismo archivo')
  }

  const es = leerIdioma(rutas.es, 'es')
  const en = leerIdioma(rutas.en, 'en')
  const glosario = leerGlosario(leerJson(rutas.glosario))
  const lockLeido = leerLock(rutas.lock)
  const lockGuardado = lockLeido?.pipeline ?? null
  const presupuesto = leerPresupuesto(valores.presupuesto)

  // --check y --revisar no hacen llamadas: no se construye el proveedor ni se
  // exige su configuración (URL/clave). La identidad, si se puede saber sin
  // red, solo sirve para detectar invalidación por proveedor/modelo.
  const sinLlamadas = valores.check || valores.revisar
  if (valores.revisar && valores.proveedor === undefined) {
    salirConUso(
      '--revisar necesita --proveedor: se aprueba una configuración concreta (el mock no requiere configuración)',
    )
  }
  let traductor = null
  if (valores.proveedor !== undefined && !sinLlamadas) {
    traductor = crearTraductor(valores.proveedor, glosario)
  }
  const identidad = sinLlamadas
    ? identidadSinLlamadas(valores.proveedor)
    : traductor === null
      ? null
      : { proveedor: traductor.proveedor, modelo: traductor.modelo }

  if (valores.revisar) {
    await ejecutarRevision({ es, en, glosario, lockLeido, rutas, valores, identidad })
    return
  }

  if (!traductor && !valores.check) salirConUso('falta --proveedor (mock | openai-compatible)')

  let lock = lockGuardado
  let sembrado = false
  if (lock === null) {
    if (valores.check) {
      throw new ErrorTraduccion(
        'CV_TRAD_LOCK_INVALIDO',
        `«${REL(rutas.lock)}» no tiene sección «pipeline»: corre el pipeline (o --revisar) para sembrarla desde el EN actual`,
      )
    }
    lock = await sembrarLock(es, en, glosario)
    sembrado = true
  }

  const plan = await planificar({ es, en, lock, glosario, identidad })
  imprimirPlan(plan, presupuesto)
  imprimirAvisos(plan.decisiones, glosario)

  if (valores.check) {
    if (plan.bloqueos.length > 0) {
      throw new ErrorTraduccion(
        'CV_TRAD_LOCK_INVALIDO',
        `el lock o el EN no están vigentes y revisados:\n` +
          plan.bloqueos.map((b) => `  - ${b}`).join('\n') +
          '\nCorre el pipeline para actualizar y --revisar para aprobar.',
      )
    }
    console.log(
      'cv-traducir: check OK (lock y EN vigentes, sin traducciones de máquina pendientes)',
    )
    return
  }
  if (valores['dry-run']) {
    console.log('cv-traducir: dry-run, no se llamó al proveedor ni se escribió nada')
    return
  }

  const resultado = await ejecutarPlan({ plan, es, en, traductor, presupuesto, glosario, lock })
  const recorte = (texto) =>
    texto === undefined ? '(ausente)' : texto.length <= 80 ? texto : `${texto.slice(0, 80)}…`
  for (const cambio of resultado.cambios) {
    console.log(`  «${cambio.ruta}»: ${recorte(cambio.antes)} → ${recorte(cambio.despues)}`)
  }

  const textoEn = `${JSON.stringify(resultado.en, null, 2)}\n`
  const enCambio = readFileSync(rutas.en, 'utf8') !== textoEn
  const textoLock = serializarLock(
    await entradasCompat(es, resultado.en, lockLeido, enCambio),
    resultado.lock,
  )
  const archivos = []
  if (enCambio) archivos.push({ ruta: rutas.en, texto: textoEn })
  if (!existsSync(rutas.lock) || readFileSync(rutas.lock, 'utf8') !== textoLock) {
    archivos.push({ ruta: rutas.lock, texto: textoLock })
  }
  escribirSiCambia(archivos)
  console.log(
    `cv-traducir: ${resultado.llamadas} llamadas · ${resultado.cambios.length} cambios · ` +
      `${archivos.map((a) => REL(a.ruta)).join(', ') || 'sin escrituras'}` +
      (sembrado ? ' · lock sembrado desde el EN actual' : ''),
  )
}

async function ejecutarRevision({ es, en, glosario, lockLeido, rutas, valores, identidad }) {
  const lock = lockLeido?.pipeline ?? (await sembrarLock(es, en, glosario))
  const plan = await planificar({ es, en, lock, glosario, identidad })
  const revisables = unidadesRevisables(plan)
  for (const decision of revisables) console.log(diffUnidad(decision))
  if (revisables.length === 0) {
    console.log('cv-traducir: nada pendiente de revisión')
    return
  }

  let terminal = null
  let preguntar
  if (!valores.si && process.stdin.isTTY) {
    terminal = createInterface({ input: process.stdin, output: process.stdout })
    preguntar = async (decision) => {
      const respuesta = (
        await terminal.question(`  ¿marcar «${decision.rutaIndice}» como revisado? [s/N] `)
      )
        .trim()
        .toLowerCase()
      return respuesta === 's' || respuesta === 'sí' || respuesta === 'si'
    }
  }
  try {
    const resultado = await revisarPlan({
      plan,
      lock,
      glosario,
      aceptarTodo: valores.si === true,
      preguntar,
    })
    if (resultado.rechazadas.length > 0) {
      console.log(`  ${resultado.rechazadas.length} sin aceptar (siguen pendientes)`)
    }
    if (resultado.sinEn.length > 0) {
      console.log(`  ${resultado.sinEn.length} sin EN: no hay nada que revisar todavía`)
    }
    if (valores['dry-run']) {
      console.log('cv-traducir: dry-run, el lock no se escribió')
      return
    }
    const textoLock = serializarLock(await entradasCompat(es, en, lockLeido, false), resultado.lock)
    const archivos = []
    if (!existsSync(rutas.lock) || readFileSync(rutas.lock, 'utf8') !== textoLock) {
      archivos.push({ ruta: rutas.lock, texto: textoLock })
    }
    escribirSiCambia(archivos)
    console.log(
      `cv-traducir: ${resultado.revisadas.length} unidades marcadas como revisado` +
        (archivos.length > 0 ? ` · ${REL(rutas.lock)} actualizado` : ' · sin cambios'),
    )
  } finally {
    terminal?.close()
  }
}

// ── Entrada ────────────────────────────────────────────────────────────────

let valores
try {
  ;({ values: valores } = parseArgs({
    options: {
      proveedor: { type: 'string' },
      entrada: { type: 'string' },
      salida: { type: 'string' },
      check: { type: 'boolean', default: false },
      publicar: { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      presupuesto: { type: 'string' },
      revisar: { type: 'boolean', default: false },
      si: { type: 'boolean', default: false },
      raiz: { type: 'string' },
    },
  }))
} catch (error) {
  salirConUso(error.message)
}

try {
  if (valores.salida !== undefined) await ejecutarBorrador(valores)
  else await ejecutarPipeline(valores)
} catch (error) {
  if (error instanceof ErrorTraduccion) {
    console.error(`cv-traducir: ${error.message}`)
    process.exit(1)
  }
  throw error
}
