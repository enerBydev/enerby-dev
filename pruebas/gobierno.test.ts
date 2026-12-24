/**
 * Gobierno de la campana CV LaTeX: CI, propiedad y documentos.
 *
 * Estas pruebas no miden el producto: vigilan que el ANDAMIAJE que decide quien
 * puede escribir y que se puede integrar siga existiendo. Un BACKLOG que pierde
 * un issue o un CI que deja de correr en la rama de integracion no da error en
 * ningun otro sitio; simplemente deja de proteger.
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { ramasDe } from './apoyo/gobierno.ts'

const raiz = new URL('../', import.meta.url)
const leer = (ruta: string) => readFileSync(new URL(ruta, raiz), 'utf8')

/** Las líneas útiles de una receta del justfile: sin comentarios ni vacías. */
function lineasDeReceta(justfile: string, receta: string): string[] {
  const lineas = justfile.split('\n')
  const inicio = lineas.findIndex((linea) => new RegExp(`^${receta}(?:\\s|:)`).test(linea))
  assert.ok(inicio >= 0, `no hay receta ${receta} en el justfile`)
  const bloque: string[] = []
  for (const linea of lineas.slice(inicio + 1)) {
    if (linea.trim() && !/^\s/.test(linea)) break
    if (linea.trim() && !/^\s*#/.test(linea)) bloque.push(linea)
  }
  return bloque
}

/**
 * La estructura de `cv-prefetch`, en sus cuatro partes:
 *
 *   0 · bootstrap del índice: con la caché vacía no hay .tar y
 *       `cv-pdf --prefetch` no puede ni arrancar (entornoReal).
 *   1 · prefetch CON red de cada documento real (no cv-hola).
 *   2 · verificación SIN red (`--only-cached`) de esos mismos documentos.
 *   3 · marca de caché COMPLETA, escrita solo después de verificar.
 *
 * Devuelve los problemas; una lista vacía es la única prueba de que está entera.
 */
function problemasDePrefetch(justfile: string): string[] {
  const problemas: string[] = []
  const lineas = lineasDeReceta(justfile, 'cv-prefetch')
  const texto = lineas.join('\n')

  if (!/bundles\/hashes\/\*\.tar/.test(texto) || !/cv-hola --prefetch/.test(texto)) {
    problemas.push('sin bootstrap del índice (cv-hola --prefetch si no hay .tar)')
  }
  for (const exigido of [
    'just cv-pdf --prefetch',
    'just cv-tex-pdf --prefetch',
    'CV_TEX_SEGURIDAD_PREFETCH=1',
  ]) {
    if (!texto.includes(exigido)) problemas.push(`falta el prefetch real: ${exigido}`)
  }

  const verificaciones = lineas.filter((linea) => /verificar "/.test(linea))
  if (verificaciones.length < 3) problemas.push('faltan verificaciones --only-cached')
  for (const linea of verificaciones) {
    if (/--prefetch|PREFETCH=1/.test(linea))
      problemas.push(`la verificación usa red: ${linea.trim()}`)
  }
  for (const exigido of ['just cv-pdf', 'just cv-tex-pdf', 'CV_TEX_SEGURIDAD=1 node']) {
    if (!verificaciones.some((linea) => linea.includes(exigido))) {
      problemas.push(`falta verificar ${exigido}`)
    }
  }

  let ultimaVerificacion = -1
  lineas.forEach((linea, i) => {
    if (/verificar "/.test(linea)) ultimaVerificacion = i
  })
  const marca = lineas.findIndex((linea) => linea.includes('.cache/tectonic/COMPLETO'))
  if (marca < 0) problemas.push('no se escribe la marca COMPLETO')
  else if (marca < ultimaVerificacion) problemas.push('la marca se escribe antes de verificar')
  return problemas
}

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
    for (const job of ['gate', 'cableado', 'recorrido']) {
      assert.match(ci, new RegExp(`^ {2}${job}:$`, 'm'), `falta el job «${job}»`)
    }
    assert.doesNotMatch(ci, /^ {2}veredicto:$/m, 'veredicto dependía de una acción privada')
  })

  it('no usa pull_request_target', () => {
    assert.doesNotMatch(ci, /pull_request_target/)
  })

  it('ningún workflow depende de acciones privadas de methodOS ni de sus secretos', () => {
    // Un repositorio público no puede resolver acciones de un repositorio privado.
    // methodOS está sin mantenimiento y se retiró del CI (INFRA-03).
    const dir = new URL('.github/workflows/', raiz)
    for (const archivo of readdirSync(dir)) {
      const texto = leer(`.github/workflows/${archivo}`)
      // Por línea de uso, no por mención: el comentario de historia sí nombra methodOS.
      assert.doesNotMatch(texto, /^\s*-?\s*uses:\s*enerBydev\/methodOS/m, `${archivo} usa methodOS`)
      assert.doesNotMatch(
        texto,
        /secrets\.(?:METHODOS_|CLICKUP_)/,
        `${archivo} usa secretos de methodOS/ClickUp`,
      )
    }
  })

  it('el gate corre just ci en local, con el historial completo para gitleaks', () => {
    assert.match(ci, /run: nix develop -c just ci/)
    assert.match(ci, /fetch-depth: 0/)
    // El gate ya no usa el permiso de escritura que necesitaba el veredicto.
    assert.doesNotMatch(ci, /pull-requests: write/)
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

describe('cv-prefetch: dos fases y marca de caché', () => {
  const justfile = leer('justfile')

  it('está entera: bootstrap, prefetch real, verificación sin red y marca', () => {
    assert.deepEqual(problemasDePrefetch(justfile), [])
  })

  it('quitar las verificaciones --only-cached se pone rojo', () => {
    const mutado = justfile
      .split('\n')
      .filter((linea) => !/^\s+verificar "/.test(linea))
      .join('\n')
    assert.notEqual(mutado, justfile, 'la mutación no cambió nada')
    assert.ok(
      problemasDePrefetch(mutado).some((problema) => problema.includes('faltan verificaciones')),
      problemasDePrefetch(mutado).join('; '),
    )
  })

  it('verificar con --prefetch (red) se pone rojo', () => {
    const mutado = justfile.replace(
      'verificar "CV ES/EN (cv-pdf)" just cv-pdf',
      'verificar "CV ES/EN (cv-pdf)" just cv-pdf --prefetch',
    )
    assert.notEqual(mutado, justfile)
    assert.ok(problemasDePrefetch(mutado).some((problema) => problema.includes('usa red')))
  })

  it('quitar el bootstrap del índice se pone rojo', () => {
    const mutado = justfile.replace(/^\s+just cv-hola --prefetch$/m, '')
    assert.notEqual(mutado, justfile)
    assert.ok(problemasDePrefetch(mutado).some((problema) => problema.includes('bootstrap')))
  })

  it('recorrido-servido se basta solo: instala, construye, sirve y recorre', () => {
    // El job `recorrido` de ci.yml ya no pasa por `ci`: sin `instalar` no hay
    // node_modules para el build.
    const justfile = leer('justfile')
    assert.match(justfile, /^recorrido-servido: instalar build$/m)
    assert.match(justfile, /^ {4}just recorrido$/m)
  })

  it('quitar la marca COMPLETO se pone rojo', () => {
    const mutado = justfile.replaceAll('COMPLETO', 'PARCIAL')
    assert.notEqual(mutado, justfile)
    assert.ok(problemasDePrefetch(mutado).some((problema) => problema.includes('marca')))
  })
})

/**
 * La reparación de caché (`cv-cache-reparar`): si la marca no coincide, PURGA
 * la caché entera antes de prefetchear (reutilizar una corrupta es el bucle del
 * PR #80) y vuelve a exigir la marca al final. Sin `|| true`.
 */
function problemasDeReparacion(justfile: string): string[] {
  const problemas: string[] = []
  const lineas = lineasDeReceta(justfile, 'cv-cache-reparar')
  const texto = lineas.join('\n')
  const purga = lineas.findIndex((linea) => linea.includes('rm -rf .cache/tectonic'))
  const prefetch = lineas.findIndex((linea) => /just\s+cv-prefetch\b/.test(linea))
  // La CONDICIÓN es lo que evita purgar una caché buena: sin ella cada job
  // borraría la caché restaurada y la volvería a descargar (minutos y red)
  // aunque estuviera completa. Se exige ANTES de la purga.
  const condicion = lineas.findIndex((linea) => /if\s+just\s+cv-cache\b/.test(linea))
  if (condicion < 0) {
    problemas.push('no consulta cv-cache antes de reparar')
  } else {
    if (purga >= 0 && condicion > purga) problemas.push('purga sin consultar cv-cache antes')
    // Consultar NO basta: sin el `exit 0` de dentro del `if`, la receta imprime
    // «no se toca» y sigue hasta purgar. Se exige el cortocircuito ANTES de la purga.
    const corta = lineas.findIndex(
      (linea, i) => i > condicion && (purga < 0 || i < purga) && /^\s*exit\s+0\b/.test(linea),
    )
    if (corta < 0)
      problemas.push('consulta cv-cache pero no cortocircuita (falta exit 0 antes de purgar)')
  }
  if (purga < 0) problemas.push('no purga la caché (.cache/tectonic)')
  if (prefetch < 0) problemas.push('no ejecuta cv-prefetch')
  if (purga >= 0 && prefetch >= 0 && purga > prefetch) problemas.push('purga DESPUÉS del prefetch')
  const cacheFinal = lineas.findIndex((linea, i) => i > prefetch && /just\s+cv-cache\b/.test(linea))
  if (cacheFinal < 0) problemas.push('no vuelve a exigir la marca (cv-cache) tras el prefetch')
  if (/\|\|\s*true/.test(texto)) problemas.push('usa || true')
  return problemas
}
/** `cv-cache` no se queda en la marca: compila una sonda con --only-cached. */
function problemasDeSonda(justfile: string): string[] {
  const texto = lineasDeReceta(justfile, 'cv-cache').join('\n')
  return /tectonic\s+--only-cached/.test(texto)
    ? []
    : ['cv-cache no compila una sonda --only-cached: una caché corrupta con marca pasaría']
}

describe('cv-cache-reparar: purga antes de prefetch y marca al final', () => {
  const justfile = leer('justfile')

  it('está entera', () => {
    assert.deepEqual(problemasDeReparacion(justfile), [])
    assert.deepEqual(problemasDeSonda(justfile), [])
  })

  it('quitar la sonda de compilación se pone rojo', () => {
    const mutado = justfile.replace(
      'tectonic --only-cached "$sonda/sonda.tex"',
      'true "$sonda/sonda.tex"',
    )
    assert.notEqual(mutado, justfile)
    assert.ok(problemasDeSonda(mutado).length > 0)
  })

  it('quitar la condición (purgar siempre) se pone rojo', () => {
    const mutado = justfile.replace('if just cv-cache; then', 'if false; then')
    assert.notEqual(mutado, justfile)
    assert.ok(
      problemasDeReparacion(mutado).some((p) => p.includes('cv-cache')),
      problemasDeReparacion(mutado).join('; '),
    )
  })

  it('quitar el exit 0 del cortocircuito se pone rojo', () => {
    const mutado = justfile.replace(
      'if just cv-cache; then\n      echo "cv-cache-reparar: caché completa, no se toca"\n      exit 0\n',
      'if just cv-cache; then\n      echo "cv-cache-reparar: caché completa, no se toca"\n',
    )
    assert.notEqual(mutado, justfile)
    assert.ok(
      problemasDeReparacion(mutado).some((p) => p.includes('cortocircuita')),
      problemasDeReparacion(mutado).join('; '),
    )
  })

  it('quitar la purga se pone rojo', () => {
    const mutado = justfile.replace(/^\s+rm -rf \.cache\/tectonic$/m, '')
    assert.notEqual(mutado, justfile)
    assert.ok(problemasDeReparacion(mutado).some((p) => p.includes('purga')))
  })

  it('quitar la comprobación final de la marca se pone rojo', () => {
    const mutado = justfile.replace(
      /(cv-cache-reparar:[\s\S]*?just cv-prefetch\n)\s+just cv-cache\n/,
      '$1',
    )
    assert.notEqual(mutado, justfile)
    assert.ok(problemasDeReparacion(mutado).some((p) => p.includes('marca')))
  })

  it('mover la purga después del prefetch se pone rojo', () => {
    const mutado = justfile
      .replace(/^\s+rm -rf \.cache\/tectonic$/m, '')
      .replace('    just cv-prefetch', '    just cv-prefetch\n    rm -rf .cache/tectonic')
    assert.notEqual(mutado, justfile)
    assert.ok(problemasDeReparacion(mutado).some((p) => p.includes('DESPUÉS')))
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

  it('el SEGUIMIENTO marca la campaña liberada y no deja pendientes', () => {
    assert.match(seguimiento, /^\| CV-01 \|[^\n]*INTEGRADO/m)
    assert.match(seguimiento, /^\| CV-20 \|[^\n]*INTEGRADO/m)
    assert.match(seguimiento, /^\| CV-21 \|[^\n]*INTEGRADO/m)
    assert.match(seguimiento, /^\| CV-22 \|[^\n]*LIBERADO/m)
    const pendientes = [...seguimiento.matchAll(/^\| CV-\d\d \| [^|\n]*\| PENDIENTE \|/gm)].length
    assert.equal(pendientes, 0)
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
