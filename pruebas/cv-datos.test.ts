/**
 * `cv-datos verificar` no puede declarar válido un lock viejo.
 *
 * ═══ EL DEFECTO ═══
 *
 * La validación era estructural: versión, forma del hash, estado conocido. Un
 * lock perfectamente formado con los hashes de hace tres ediciones pasaba como
 * «válido», y eso es peor que no tener lock: declara cubierto un texto que ya
 * cambió.
 *
 * ═══ POR QUÉ SE EJECUTA EL COMANDO DE VERDAD, EN UNA COPIA ═══
 *
 * Porque lo que se afirma es del CLI, no de una función: que `verificar` salga
 * con 1 y lo DIGA. Se copia el árbol mínimo a un directorio temporal y se muta la
 * copia — nunca los archivos reales. Si mañana alguien quita la recomputación,
 * estas pruebas se ponen rojas aunque `validarLockCV` siga intacto.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const raiz = fileURLToPath(new URL('../', import.meta.url))
const ARCHIVOS_CV = ['es.json', 'en.json', 'lock.json', 'traduccion.lock.json']

/** Una copia mínima del repo, suficiente para que el script corra igual. */
function copia(): string {
  const dir = mkdtempSync(join(tmpdir(), 'cv-datos-'))
  for (const rel of ['verificacion/cv-datos.ts', 'app/data/cv-esquema.ts']) {
    cpSync(join(raiz, rel), join(dir, rel))
  }
  cpSync(join(raiz, 'content/cv.json'), join(dir, 'content/cv.json'))
  for (const nombre of ARCHIVOS_CV) {
    cpSync(join(raiz, 'content/cv', nombre), join(dir, 'content/cv', nombre))
  }
  return dir
}

function ejecutar(dir: string, comando = 'verificar') {
  return spawnSync(
    process.execPath,
    ['--experimental-strip-types', join(dir, 'verificacion/cv-datos.ts'), comando],
    { cwd: dir, encoding: 'utf8' },
  )
}

function conCopia(fn: (dir: string) => void) {
  const dir = copia()
  try {
    fn(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const leerJson = (ruta: string): Record<string, unknown> =>
  JSON.parse(readFileSync(ruta, 'utf8')) as Record<string, unknown>
const escribirJson = (ruta: string, valor: unknown): void => {
  writeFileSync(ruta, `${JSON.stringify(valor, null, 2)}\n`)
}

describe('cv-datos verificar', () => {
  it('la copia sana sale 0 y dice que los locks están vigentes', () => {
    conCopia((dir) => {
      const r = ejecutar(dir)
      assert.equal(r.status, 0, r.stderr)
      assert.match(r.stdout, /locks: vigentes/)
    })
  })

  it('un hash del lock cambiado sale 1 y dice «lock obsoleto»', () => {
    conCopia((dir) => {
      const ruta = join(dir, 'content/cv/lock.json')
      const lock = leerJson(ruta) as {
        entradas: Record<string, { hashEn: string }>
      }
      const entrada = Object.values(lock.entradas)[0]
      assert.ok(entrada)
      entrada.hashEn = 'f'.repeat(64)
      escribirJson(ruta, lock)

      const r = ejecutar(dir)
      assert.equal(r.status, 1, 'un lock con hashes viejos no puede salir 0')
      assert.match(r.stderr, /lock obsoleto/)
      assert.match(r.stderr, /lock\.json/)
    })
  })

  it('un documento editado deja el lock obsoleto aunque el agregado se regenere', () => {
    conCopia((dir) => {
      const ruta = join(dir, 'content/cv/es.json')
      const es = leerJson(ruta) as { titular: string }
      es.titular = `${es.titular} (editado)`
      escribirJson(ruta, es)
      // Se resincroniza el agregado a propósito: así el único rojo posible es el
      // lock, y no la comprobación del agregado que corre antes.
      assert.equal(ejecutar(dir, 'agregar').status, 0)

      const r = ejecutar(dir)
      assert.equal(r.status, 1)
      assert.match(r.stderr, /lock obsoleto/)
      assert.match(r.stderr, /es\.titular/)
    })
  })

  it('un agregado reconstruido mal pone rojo antes de mirar los locks', () => {
    conCopia((dir) => {
      const ruta = join(dir, 'content/cv.json')
      const agregado = leerJson(ruta) as { es: { titular: string } }
      agregado.es.titular = 'otra cosa'
      escribirJson(ruta, agregado)

      const r = ejecutar(dir)
      assert.equal(r.status, 1)
      assert.match(r.stderr, /NO coincide con \{es,en\}/)
    })
  })
})
