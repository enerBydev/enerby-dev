/**
 * Gobierno de la campana CV LaTeX: CI, propiedad y documentos.
 *
 * Estas pruebas no miden el producto: vigilan que el ANDAMIAJE que decide quien
 * puede escribir y que se puede integrar siga existiendo. Un BACKLOG que pierde
 * un issue o un CI que deja de correr en la rama de integracion no da error en
 * ningun otro sitio; simplemente deja de proteger.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { ramasDe } from './apoyo/gobierno.ts'

const raiz = new URL('../', import.meta.url)
const leer = (ruta: string) => readFileSync(new URL(ruta, raiz), 'utf8')

describe('CI del gobierno', () => {
  const ci = leer('.github/workflows/ci.yml')

  it('corre en main, develop y feature/cv-latex, en push y en PR', () => {
    for (const disparador of ['push', 'pull_request']) {
      const ramas = ramasDe(ci, disparador)
      assert.deepEqual(
        [...(ramas ?? [])].sort(),
        ['develop', 'feature/cv-latex', 'main'],
        `el disparador ${disparador} no cubre las tres ramas de la campana`,
      )
    }
  })

  it('conserva los jobs del gate', () => {
    for (const job of ['gate', 'cableado', 'veredicto', 'recorrido']) {
      assert.match(ci, new RegExp(`^ {2}${job}:$`, 'm'), `falta el job «${job}»`)
    }
  })

  it('no usa pull_request_target', () => {
    assert.doesNotMatch(ci, /pull_request_target/)
  })
})

describe('navegadores de Playwright', () => {
  /** Cuerpo de una receta: sus líneas indentadas, hasta la siguiente receta. */
  const bloqueDeReceta = (justfile: string, receta: string): string => {
    const lineas = justfile.split('\n')
    const inicio = lineas.findIndex((linea) => new RegExp(`^${receta}(?:\\s|:)`).test(linea))
    assert.ok(inicio >= 0, `no hay receta ${receta} en el justfile`)
    const bloque: string[] = []
    for (const linea of lineas.slice(inicio + 1)) {
      if (linea.trim() && !/^\s/.test(linea)) break
      bloque.push(linea)
    }
    return bloque.join('\n')
  }

  it('se obtienen del flake.lock, no del canal global', () => {
    // El paquete npm fija la revisión exacta (firefox-1532 con playwright
    // 1.61.1). Sin --inputs-from ., nix resuelve el nixpkgs global y entrega
    // otra revisión (firefox-1555): el navegador no existe y el recorrido
    // muere en browserType.launch.
    //
    // CV-17 retiró el pipeline Playwright del CV, así que ya no hay una tercera
    // obtención. Se exige por RECETA que abre navegador y no un número suelto:
    // un `>= 2` también pasaría con una receta borrada y otra duplicada.
    const justfile = leer('justfile')
    for (const receta of ['recorrido', 'miniaturas']) {
      const obtenciones = bloqueDeReceta(justfile, receta)
        .split('\n')
        .filter((linea) => linea.includes('playwright-driver.browsers'))
      assert.ok(obtenciones.length >= 1, `la receta ${receta} no obtiene navegadores`)
      for (const linea of obtenciones) {
        assert.match(
          linea,
          /nix build --inputs-from \. --no-link --print-out-paths nixpkgs#playwright-driver\.browsers/,
          `navegador sin --inputs-from .: ${linea.trim()}`,
        )
      }
    }
    // Y el CV ya no obtiene navegador: su PDF lo compila LaTeX.
    assert.ok(
      !bloqueDeReceta(justfile, 'cv').includes('playwright'),
      'la receta cv volvió a depender de un navegador',
    )
  })
})

describe('CODEOWNERS', () => {
  const owners = leer('.github/CODEOWNERS')

  it('declara a @enerBydev como propietario por defecto', () => {
    assert.match(owners, /^\* @enerBydev$/m)
  })

  it('cubre las rutas criticas', () => {
    for (const ruta of ['/.github/', '/docs/trabajo/cv-latex/', '/content/cv/', '/pruebas/']) {
      assert.ok(owners.includes(ruta), `CODEOWNERS no cubre ${ruta}`)
    }
  })
})

describe('documentos de gobierno', () => {
  const backlog = leer('docs/trabajo/cv-latex/BACKLOG.md')
  const seguimiento = leer('docs/trabajo/cv-latex/SEGUIMIENTO.md')
  const g0 = leer('docs/trabajo/cv-latex/G0-GOBIERNO.md')

  it('el BACKLOG tiene una seccion por cada uno de los 22 issues', () => {
    for (let n = 1; n <= 22; n++) {
      const id = `CV-${String(n).padStart(2, '0')}`
      assert.match(backlog, new RegExp(`^### ${id} ·`, 'm'), `falta la seccion de ${id}`)
    }
    assert.equal([...backlog.matchAll(/^### CV-\d\d ·/gm)].length, 22)
  })

  it('el BACKLOG exige aprobacion antes del release a main', () => {
    assert.match(backlog, /Sin esa aprobaci[oó]n no se abre el PR a `main`/i)
    assert.match(backlog, /CV-21[\s\S]{0,4000}QA funcional/i)
  })

  it('el SEGUIMIENTO tiene fila forense para los 22 issues', () => {
    for (let n = 1; n <= 22; n++) {
      const id = `CV-${String(n).padStart(2, '0')}`
      assert.match(seguimiento, new RegExp(`^\\| ${id} \\|`, 'm'), `falta la fila de ${id}`)
    }
  })

  it('el SEGUIMIENTO marca CV-01 integrado y deja 21 pendientes', () => {
    assert.match(seguimiento, /^\| CV-01 \|[^\n]*INTEGRADO/m)
    // La tercera celda es el Estado: CV-01 también lleva PENDIENTE en eval HEAD.
    const pendientes = [...seguimiento.matchAll(/^\| CV-\d\d \| [^|\n]*\| PENDIENTE \|/gm)].length
    assert.equal(pendientes, 21)
  })

  it('G0 conserva la evidencia que no se puede perder', () => {
    for (const evidencia of [
      '072f8440e51b0b3e995a4a3fe479d13228ec9dca',
      '343502054',
      '348551917',
      'Upgrade to GitHub Pro or make this repository public',
      'feature/cv-latex',
      'cv/CV-XX',
      'docs/contenido-antiguo/',
      'docs/notas.md',
      'subq/subq-savant-1.4',
    ]) {
      assert.ok(g0.includes(evidencia), `G0-GOBIERNO.md no registra «${evidencia}»`)
    }
  })
})
