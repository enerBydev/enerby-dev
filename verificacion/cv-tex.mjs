#!/usr/bin/env node
/**
 * Genera el .tex del CV y comprueba la cobertura del esquema y el golden.
 *
 *   node --experimental-strip-types verificacion/cv-tex.mjs \
 *     --idioma es --salida build/cv/es.tex [--check | --actualizar-golden]
 *
 * `--check` compara el .tex generado con `pruebas/fixtures/cv/<idioma>.tex` y
 * sale 1 si difieren. `--actualizar-golden` reescribe el golden: es una decisión
 * explícita, nunca un efecto colateral de generar.
 *
 * La cobertura se comprueba SIEMPRE: cada hoja del JSON tiene que estar
 * clasificada en app/cv/modelo.ts. Un campo nuevo sin clasificar sale 1.
 *
 * El catálogo de proyectos se carga aquí desde content/proyectos.json porque
 * `app/data/proyectos.ts` importa el JSON sin atributo de importación y Node lo
 * rechaza (Vite sí lo resuelve). Se filtra con el MISMO contrato que usa la app.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { construirModelo, ErrorCVTex, revisarCobertura, revisarParidad } from '../app/cv/modelo.ts'
import { generarTeX } from '../app/cv/tex.ts'
import { esProyecto } from '../app/data/contrato-proyecto.ts'
import { cargarCV } from '../app/data/cv-esquema.ts'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const leerJson = (ruta) => JSON.parse(readFileSync(join(RAIZ, ruta), 'utf8'))

const USO = `uso: cv-tex.mjs --idioma <es|en> --salida <ruta.tex> [--check | --actualizar-golden]

  --idioma             idioma del CV a generar: «es» o «en»
  --salida             ruta del .tex generado, relativa a la raíz del repo
  --check              compara con pruebas/fixtures/cv/<idioma>.tex
  --actualizar-golden  reescribe el golden con la salida actual
`

function salirConUso(mensaje) {
  console.error(`cv-tex: ${mensaje}\n\n${USO}`)
  process.exit(2)
}

function ejecutar(valores) {
  if (!valores.idioma) salirConUso('falta --idioma')
  if (!valores.salida) salirConUso('falta --salida')
  if (valores.check && valores['actualizar-golden']) {
    salirConUso('--check y --actualizar-golden no pueden ir juntos')
  }

  const idioma = valores.idioma
  if (idioma !== 'es' && idioma !== 'en') {
    throw new ErrorCVTex(
      'CV_TEX_IDIOMA_INVALIDO',
      `«${idioma}» no es un idioma del CV; usa «es» o «en»`,
    )
  }

  // El CV se valida con el contrato compartido, no con un `as`.
  const carga = cargarCV({ es: leerJson('content/cv/es.json'), en: leerJson('content/cv/en.json') })
  if (!carga.ok) {
    for (const error of carga.errores) {
      console.error(`cv-tex: ${error.codigo} en ${error.ruta}: ${error.mensaje}`)
    }
    process.exit(1)
  }
  for (const aviso of carga.avisos) {
    console.warn(`cv-tex: aviso ${aviso.codigo} en ${aviso.ruta}: ${aviso.mensaje}`)
  }
  const cv = idioma === 'es' ? carga.es : carga.en

  // El catálogo, con el mismo contrato que app/data/proyectos.ts.
  const crudos = leerJson('content/proyectos.json')
  const proyectos = crudos.filter(esProyecto)
  if (proyectos.length !== crudos.length) {
    console.error(
      `cv-tex: ${crudos.length - proyectos.length} ficha(s) de content/proyectos.json no ` +
        'cumplen el contrato; ejecuta «just probar» para ver cuál y por qué',
    )
    process.exit(1)
  }

  // La cobertura va ANTES de escribir: un campo sin clasificar no produce salida.
  const cobertura = revisarCobertura(cv)
  if (cobertura.errores.length > 0) {
    for (const error of cobertura.errores) {
      console.error(`cv-tex: ${error.codigo} en ${error.ruta}: ${error.mensaje}`)
    }
    process.exit(1)
  }

  // La paridad también: un documento que no cuenta lo mismo que el otro idioma
  // no se escribe, aunque el que se haya pedido esté bien formado.
  const paridad = revisarParidad(carga.es, carga.en, proyectos)
  if (paridad.length > 0) {
    for (const problema of paridad) {
      console.error(`cv-tex: ${problema.codigo} · ${problema.aspecto}: ${problema.mensaje}`)
    }
    process.exit(1)
  }

  const modelo = construirModelo(cv, proyectos)
  const tex = generarTeX(modelo)

  const salida = resolve(RAIZ, valores.salida)
  mkdirSync(dirname(salida), { recursive: true })
  writeFileSync(salida, tex)

  const resumen = Object.entries(cobertura.resumen)
    .map(([clase, n]) => `${clase}=${n}`)
    .join(' ')
  console.log(
    `cv-tex: ${valores.salida} · ${tex.split('\n').length - 1} líneas · cobertura ${resumen} · paridad ES/EN OK`,
  )

  if (!valores.check && !valores['actualizar-golden']) return

  const golden = join(RAIZ, 'pruebas/fixtures/cv', `${idioma}.tex`)
  if (valores['actualizar-golden']) {
    mkdirSync(dirname(golden), { recursive: true })
    writeFileSync(golden, tex)
    console.log(`cv-tex: golden actualizado · pruebas/fixtures/cv/${idioma}.tex`)
    return
  }

  const esperado = readFileSync(golden, 'utf8')
  if (esperado === tex) {
    console.log(`cv-tex: golden OK · pruebas/fixtures/cv/${idioma}.tex`)
    return
  }
  const a = esperado.split('\n')
  const b = tex.split('\n')
  const i = a.findIndex((linea, n) => linea !== b[n])
  console.error(
    `cv-tex: el .tex generado NO coincide con el golden (primera diferencia en la línea ${i + 1}).\n` +
      `  golden:   ${JSON.stringify(a[i] ?? '<fin>')}\n` +
      `  generado: ${JSON.stringify(b[i] ?? '<fin>')}\n` +
      'Si el cambio es intencionado: --actualizar-golden',
  )
  throw new ErrorCVTex('CV_TEX_GOLDEN_DIFIERE', 'el .tex generado no coincide con el golden')
}

let valores
try {
  ;({ values: valores } = parseArgs({
    options: {
      idioma: { type: 'string' },
      salida: { type: 'string' },
      check: { type: 'boolean', default: false },
      'actualizar-golden': { type: 'boolean', default: false },
    },
  }))
} catch (error) {
  salirConUso(error.message)
}

try {
  ejecutar(valores)
} catch (error) {
  if (error instanceof ErrorCVTex) {
    console.error(`cv-tex: ${error.message}`)
    process.exit(1)
  }
  throw error
}
