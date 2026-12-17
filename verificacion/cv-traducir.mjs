#!/usr/bin/env node
/**
 * Traduce el CV ES al borrador EN y comprueba el resultado.
 *
 *   node --experimental-strip-types verificacion/cv-traducir.mjs \
 *     --proveedor mock --salida build/cv/en.mock.json [--check] [--publicar]
 *
 * ═══ NUNCA ESCRIBE EL EN REAL (POR SU RUTA REAL) ═══
 *
 * La salida vive dentro del repositorio, jamás bajo content/cv/. El guard no es
 * cosmético: content/cv/en.json es la traducción HUMANA que se publica, y un mock
 * que la pisara cambiaría el CV del sitio por texto de juguete.
 *
 * La comprobación es sobre la ruta REAL, no sobre el texto tecleado: con
 * `ln -s content/cv build`, `--salida build/en.json` es léxicamente build/ pero
 * escribe en content/cv/en.json. Por eso se resuelve el ancestro existente más
 * profundo con realpath y solo entonces se compara. Queda el TOCTOU entre la
 * comprobación y la escritura (ver el documento de CV-13).
 *
 * ═══ MOCK PROHIBIDO DONDE ENGAÑA ═══
 *
 * Con NODE_ENV=production (o su alias defensivo prod) o con --publicar, el mock
 * no se construye (lo decide app/cv/traduccion/mock.ts). NODE_ENV lo controla
 * quien lanza el proceso, así que es un aviso, no una frontera de seguridad:
 * --publicar es la segunda barrera. El proveedor real es CV-14.
 *
 * ═══ --CHECK ═══
 *
 * No escribe: regenera en memoria y compara byte a byte con la salida que ya
 * existe. Es el modo del gate: demuestra que el archivo versionado/construido es
 * el que produce el código de hoy, no el de ayer.
 */
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, isAbsolute, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { crearTraductorMock, PROVEEDOR_MOCK } from '../app/cv/traduccion/mock.ts'
import { ErrorTraduccion } from '../app/cv/traduccion/tipos.ts'
import { traducirCV } from '../app/cv/traduccion/unidades.ts'
import { validarIdiomaCV } from '../app/data/cv-esquema.ts'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const REL = (ruta) => relative(RAIZ, ruta) || '.'

const USO = `uso: cv-traducir.mjs --proveedor <mock> --salida <ruta.json> [opciones]

  --proveedor  traductor a usar. Hoy solo «mock» (el real es CV-14)
  --entrada    CV de origen (por defecto: content/cv/es.json)
  --salida     archivo de destino DENTRO del repositorio; nunca bajo content/cv/
  --check      no escribe: compara con --salida y falla si difiere
  --publicar   pide publicar; el mock se niega

Entorno: NODE_ENV=production (o prod) prohíbe el mock; --publicar también.
`

function salirConUso(mensaje) {
  console.error(`cv-traducir: ${mensaje}\n\n${USO}`)
  process.exit(2)
}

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

/** ¿`ruta` está DENTRO de `baseReal`? (La igualdad no cuenta: base es un directorio.) */
function dentroDe(baseReal, ruta) {
  const rel = relative(baseReal, ruta)
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

/**
 * La ruta de salida, comprobada por su camino REAL contra las que no se pueden
 * pisar. El texto tecleado no decide nada: `build/en.json` con `build` apuntando
 * a content/cv es el EN real con otro nombre.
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

async function ejecutar(valores) {
  if (!valores.proveedor) salirConUso('falta --proveedor')
  if (!valores.salida) salirConUso('falta --salida')
  if (valores.proveedor !== PROVEEDOR_MOCK) {
    throw new ErrorTraduccion(
      'CV_TRAD_PROVEEDOR_DESCONOCIDO',
      `«${valores.proveedor}» no existe. Hoy solo «mock»; el proveedor ` +
        'OpenAI-compatible real es CV-14',
    )
  }

  const entrada = resolve(RAIZ, valores.entrada)
  const salida = destinoSeguro(valores.entrada, valores.salida)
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

let valores
try {
  ;({ values: valores } = parseArgs({
    options: {
      proveedor: { type: 'string' },
      entrada: { type: 'string', default: 'content/cv/es.json' },
      salida: { type: 'string' },
      check: { type: 'boolean', default: false },
      publicar: { type: 'boolean', default: false },
    },
  }))
} catch (error) {
  salirConUso(error.message)
}

try {
  await ejecutar(valores)
} catch (error) {
  if (error instanceof ErrorTraduccion) {
    console.error(`cv-traducir: ${error.message}`)
    process.exit(1)
  }
  throw error
}
