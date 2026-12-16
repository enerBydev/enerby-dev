/**
 * Mantenimiento de content/cv: agregado de compatibilidad y locks.
 *
 *   node --experimental-strip-types verificacion/cv-datos.ts dividir [--forzar]
 *   node --experimental-strip-types verificacion/cv-datos.ts agregar [--check]
 *   node --experimental-strip-types verificacion/cv-datos.ts verificar
 *   node --experimental-strip-types verificacion/cv-datos.ts locks
 *
 * `dividir` es la migración inicial (de un content/cv.json de dos idiomas a dos
 * archivos); se niega a pisar trabajo existente sin --forzar.
 *
 * `agregar` genera content/cv.json desde los dos idiomas, y --check comprueba que
 * el agregado del disco sea EXACTAMENTE eso. La ventana de compatibilidad dura
 * mientras CV-04 migra a los consumidores; el agregado no se edita a mano.
 *
 * `locks` siembra el estado inicial del pipeline de traducción (CV-15 lo hará
 * incremental). Cada sección de primer nivel es una unidad, con su hash ES/EN
 * observado. El EN actual se registra como HUMANO: lo escribió una persona.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { EntradaLock, EntradaTraduccion } from '../app/data/cv-esquema.ts'
import {
  cargarCV,
  hashUnidad,
  problemasDeLocksCV,
  serializarAgregadoCV,
  unidadesDeIdioma,
  validarLockCV,
  validarTraduccionLockCV,
} from '../app/data/cv-esquema.ts'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const RUTA = {
  agregado: join(RAIZ, 'content/cv.json'),
  es: join(RAIZ, 'content/cv/es.json'),
  en: join(RAIZ, 'content/cv/en.json'),
  lock: join(RAIZ, 'content/cv/lock.json'),
  traduccion: join(RAIZ, 'content/cv/traduccion.lock.json'),
}

const leerJson = (ruta: string): unknown => JSON.parse(readFileSync(ruta, 'utf8'))
const escribirJson = (ruta: string, valor: unknown): void => {
  writeFileSync(ruta, `${JSON.stringify(valor, null, 2)}\n`)
}

function salir(mensaje: string, codigo = 1): never {
  console.error(mensaje)
  process.exit(codigo)
}

function cargar() {
  const resultado = cargarCV({ es: leerJson(RUTA.es), en: leerJson(RUTA.en) })
  if (!resultado.ok) {
    salir(
      `El CV no cumple el contrato:\n${resultado.errores
        .map((e) => `  ${e.codigo} en ${e.ruta}: ${e.mensaje}`)
        .join('\n')}`,
    )
  }
  for (const aviso of resultado.avisos) {
    console.warn(`aviso: ${aviso.codigo} en ${aviso.ruta} — ${aviso.mensaje}`)
  }
  return resultado
}

function dividir(forzar: boolean): void {
  if (!existsSync(RUTA.agregado)) salir('no existe content/cv.json que dividir')
  if ((existsSync(RUTA.es) || existsSync(RUTA.en)) && !forzar) {
    salir('ya existen content/cv/es.json o en.json; usa --forzar para pisarlos')
  }
  const agregado = leerJson(RUTA.agregado)
  if (typeof agregado !== 'object' || agregado === null || Array.isArray(agregado)) {
    salir('content/cv.json no es un objeto')
  }
  const claves = Object.keys(agregado)
  if (claves.length !== 2 || !claves.includes('es') || !claves.includes('en')) {
    salir(`content/cv.json no es exactamente {es,en}: [${claves.join(', ')}]`)
  }
  const { es, en } = agregado as { es: unknown; en: unknown }
  const resultado = cargarCV({ es, en })
  if (!resultado.ok) {
    salir(
      `content/cv.json no cumple el contrato:\n${resultado.errores
        .map((e) => `  ${e.codigo} en ${e.ruta}: ${e.mensaje}`)
        .join('\n')}`,
    )
  }
  escribirJson(RUTA.es, es)
  escribirJson(RUTA.en, en)
  console.log('dividido: content/cv/es.json, content/cv/en.json')
}

function agregar(check: boolean): void {
  const { es, en } = cargar()
  const texto = serializarAgregadoCV(es, en)
  if (!check) {
    writeFileSync(RUTA.agregado, texto)
    console.log('agregado: content/cv.json = {es,en}')
    return
  }
  if (!existsSync(RUTA.agregado)) salir('falta content/cv.json; ejecuta «agregar»')
  const actual = readFileSync(RUTA.agregado, 'utf8')
  if (actual !== texto) {
    salir(
      'content/cv.json NO coincide con {es,en} de los archivos por idioma.\n' +
        'Ejecuta: node --experimental-strip-types verificacion/cv-datos.ts agregar',
    )
  }
  console.log('agregado: content/cv.json == {es,en}')
}

async function locks(): Promise<void> {
  const { es, en } = cargar()
  const unidadesEs = unidadesDeIdioma(es, 'es')
  const unidadesEn = new Map(unidadesDeIdioma(en, 'en').map((u) => [u.ruta.slice('en.'.length), u]))
  const entradas: Record<string, EntradaLock> = {}
  const traducciones: Record<string, EntradaTraduccion> = {}

  for (const unidad of unidadesEs) {
    const clave = unidad.ruta.slice('es.'.length)
    const enPar = unidadesEn.get(clave)
    const hashEs = await hashUnidad(unidad.valor)
    const hashEn = await hashUnidad(enPar ? enPar.valor : null)
    if (entradas[hashEs]) {
      salir(
        `colisión de hash en «${unidad.ruta}» con «${entradas[hashEs]?.unidad}»; ` +
          'la granularidad por sección ya no basta y hay que resolverlo en CV-15',
      )
    }
    entradas[hashEs] = {
      unidad: unidad.ruta,
      hashEs,
      hashEn,
      estado: enPar ? 'humano' : 'pendiente',
    }
    traducciones[hashEs] = {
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
    salir(`hay unidades en EN que no existen en ES: ${[...unidadesEn.keys()].join(', ')}`)
  }

  const lock = { version: 1, algoritmo: 'sha256', idiomaOrigen: 'es', entradas } as const
  const traduccion = { version: 1, entradas: traducciones } as const

  for (const [nombre, valor, validar] of [
    ['lock.json', lock, validarLockCV],
    ['traduccion.lock.json', traduccion, validarTraduccionLockCV],
  ] as const) {
    const resultado = validar(valor)
    if (resultado.errores.length > 0) {
      salir(
        `${nombre} generado no válido:\n${resultado.errores
          .map((e) => `  ${e.codigo} en ${e.ruta}: ${e.mensaje}`)
          .join('\n')}`,
      )
    }
  }

  escribirJson(RUTA.lock, lock)
  escribirJson(RUTA.traduccion, traduccion)
  console.log(`locks: ${Object.keys(entradas).length} unidades, EN como humano`)
}

async function verificar(): Promise<void> {
  agregar(true)
  const locks: Record<string, unknown> = {}
  for (const [nombre, ruta, validar] of [
    ['lock.json', RUTA.lock, validarLockCV],
    ['traduccion.lock.json', RUTA.traduccion, validarTraduccionLockCV],
  ] as const) {
    if (!existsSync(ruta)) salir(`falta ${nombre}`)
    const valor = leerJson(ruta)
    locks[nombre] = valor
    const resultado = validar(valor)
    if (resultado.errores.length > 0) {
      salir(
        `${nombre} no válido:\n${resultado.errores
          .map((e) => `  ${e.codigo} en ${e.ruta}: ${e.mensaje}`)
          .join('\n')}`,
      )
    }
    console.log(`${nombre}: válido`)
  }

  // Un lock puede ser válido y estar VIEJO: la estructura correcta con los
  // hashes de hace tres ediciones. Decir «válido» y parar sería declarar al día
  // algo que ya no cubre el texto actual, así que se recomputa contra los
  // archivos y se nombra cada unidad desfasada.
  const { es, en } = cargar()
  const problemas = await problemasDeLocksCV(
    es,
    en,
    locks['lock.json'],
    locks['traduccion.lock.json'],
  )
  if (problemas.length > 0) {
    salir(
      `lock obsoleto:\n${problemas.map((p) => `  ${p}`).join('\n')}\n` +
        'Ejecuta: node --experimental-strip-types verificacion/cv-datos.ts locks',
    )
  }
  console.log('locks: vigentes (los hashes coinciden con los archivos)')
}

const comando = process.argv[2]
const opciones = process.argv.slice(3)

switch (comando) {
  case 'dividir':
    dividir(opciones.includes('--forzar'))
    break
  case 'agregar':
    agregar(opciones.includes('--check'))
    break
  case 'locks':
    await locks()
    break
  case 'verificar':
    await verificar()
    break
  default:
    salir('uso: verificacion/cv-datos.ts <dividir|agregar|verificar|locks> [--check|--forzar]')
}
