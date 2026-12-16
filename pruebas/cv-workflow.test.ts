/**
 * El workflow del CV: congelado, manual y de solo lectura.
 *
 * ═══ POR QUÉ CAMBIA ESTA PRUEBA ═══
 *
 * Antes vigilaba que un push a main con cambios en la hoja regenerase los PDF.
 * Ese pipeline escribía en main con `git commit` + `git push`, y durante la
 * campaña LaTeX es un segundo escritor sobre la rama que solo debe moverse con
 * el release aprobado (CV-22). La reescritura completa es CV-12; hasta entonces
 * el workflow queda congelado a mano, sin escritura.
 *
 * La comprobación de frescura por fechas de commit se retira a propósito:
 * mientras el pipeline está congelado los PDF no se regeneran. Vuelve en CV-17,
 * que es el único issue autorizado a tocar `public/cv/`.
 *
 * ═══ POR QUÉ HAY MUTACIONES EN MEMORIA ═══
 *
 * Una guarda que nunca se ha visto roja no se sabe si vigila algo. Cada caso
 * muta una COPIA del YAML (nunca el archivo real) y exige que la guarda lo
 * detecte. Si mañana alguien "simplifica" la guarda hasta hacerla tautológica,
 * estas pruebas se ponen rojas.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { disparadores, problemasCvWorkflow } from './apoyo/gobierno.ts'

const raiz = new URL('../', import.meta.url)
const flujo = readFileSync(new URL('.github/workflows/cv.yml', raiz), 'utf8')

/** Copia del workflow con un `push` a la rama de integración y un path dado. */
const conPath = (patron: string) =>
  flujo.replace(
    'on:\n  workflow_dispatch:',
    `on:\n  push:\n    branches: [feature/cv-latex]\n    paths:\n      - "${patron}"\n  workflow_dispatch:`,
  )

describe('el workflow del CV queda congelado y sin escritura', () => {
  it('no tiene ningún problema de gobierno', () => {
    assert.deepEqual(problemasCvWorkflow(flujo), [])
  })

  it('solo se dispara a mano', () => {
    assert.deepEqual(disparadores(flujo), ['workflow_dispatch'])
  })

  it('termina en salto de línea', () => {
    assert.ok(flujo.endsWith('\n'), 'cv.yml debe terminar con un salto de línea')
  })

  it('declara permisos de solo lectura', () => {
    assert.match(flujo, /^permissions:\n {2}contents: read$/m)
  })

  it('no commitea ni empuja los PDF', () => {
    // Sin comentarios: el encabezado NOMBRA el write-back que se retiró, y una
    // guarda que se dispara con la explicación obliga a borrar la explicación.
    const codigo = flujo
      .split('\n')
      .filter((linea) => !/^\s*#/.test(linea))
      .join('\n')
    for (const prohibido of [
      /\bgit push\b/,
      /\bgit commit\b/,
      /\bgit add\b/,
      /\bgit config user\./,
    ]) {
      assert.doesNotMatch(codigo, prohibido)
    }
  })
})

describe('las guardas se ponen rojas con las mutaciones que vigilan', () => {
  // Copias en memoria: ninguna de estas mutaciones toca el archivo real.
  const conPushAMain = flujo.replace(
    'on:\n  workflow_dispatch:',
    'on:\n  push:\n    branches: [main]\n  workflow_dispatch:',
  )

  it('detectan un git push a main', () => {
    const mutado = `${flujo}\n      - run: git push origin main\n`
    assert.ok(problemasCvWorkflow(mutado).some((problema) => problema.regla === 'escritura'))
  })

  it('detectan un push a main', () => {
    assert.ok(problemasCvWorkflow(conPushAMain).some((problema) => problema.regla === 'disparador'))
  })

  it('detectan contents: write', () => {
    // Contra la línea de CÓDIGO, no contra la primera coincidencia: el comentario
    // también dice «contents: read» y mutarlo no cambiaría el permiso real.
    const mutado = flujo.replace(
      'permissions:\n  contents: read',
      'permissions:\n  contents: write',
    )
    assert.ok(problemasCvWorkflow(mutado).some((problema) => problema.regla === 'permisos'))
  })

  it('detectan un path que se muerde la cola', () => {
    assert.ok(
      problemasCvWorkflow(conPath('public/cv/**')).some((problema) => problema.regla === 'bucle'),
    )
  })

  it('detectan pull_request_target', () => {
    const mutado = flujo.replace('workflow_dispatch:', 'pull_request_target:')
    assert.ok(problemasCvWorkflow(mutado).some((problema) => problema.regla === 'seguridad'))
  })

  it('detectan un path AMPLIO que cubre public/cv', () => {
    // `public/**` no nombra public/cv, pero lo cubre. La regla no puede ser una
    // lista de prefijos literales.
    assert.ok(
      problemasCvWorkflow(conPath('public/**')).some((problema) => problema.regla === 'bucle'),
    )
  })

  it('NO marcan un path que no toca la salida del CV', () => {
    // Control contra el falso positivo: app/** no se dispara por los PDF.
    assert.deepEqual(problemasCvWorkflow(conPath('app/**')), [])
  })

  it('detectan git -c ... push', () => {
    const mutado = `${flujo}\n      - run: git -c user.name=x push origin main\n`
    assert.ok(problemasCvWorkflow(mutado).some((problema) => problema.regla === 'escritura'))
  })

  it('NO marcan un git log que solo menciona push', () => {
    // Control contra el falso positivo: «push» como argumento de log no es un push.
    const mutado = `${flujo}\n      - run: git log --grep push\n`
    assert.deepEqual(problemasCvWorkflow(mutado), [])
  })

  it('detectan contents: write entre comillas', () => {
    for (const valor of ['"write"', "'write'"]) {
      const mutado = flujo.replace(
        'permissions:\n  contents: read',
        `permissions:\n  contents: ${valor}`,
      )
      assert.ok(problemasCvWorkflow(mutado).some((problema) => problema.regla === 'permisos'))
    }
  })

  it('detectan contents: write a nivel de job', () => {
    const mutado = flujo.replace(
      '  pdf:\n    runs-on: ubuntu-latest',
      '  pdf:\n    permissions:\n      contents: write\n    runs-on: ubuntu-latest',
    )
    assert.ok(problemasCvWorkflow(mutado).some((problema) => problema.regla === 'permisos'))
  })

  it('detectan permissions: write-all', () => {
    const mutado = flujo.replace('permissions:\n  contents: read', 'permissions: write-all')
    assert.ok(problemasCvWorkflow(mutado).some((problema) => problema.regla === 'permisos'))
  })
})
