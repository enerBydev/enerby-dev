/**
 * La matriz de mutaciones no puede encogerse en silencio (CV-18).
 *
 * La matriz de verdad se ejecuta con `just cv-mutaciones`, que copia el árbol y
 * pone rojo cada gate: es caro para el gate de cada commit. Esta prueba es la
 * barata que la protege:
 *
 *  · toda mutación OBLIGATORIA del alcance sigue declarada;
 *  · los ids no se repiten y cada una tiene gate y expectativa;
 *  · el texto a mutar EXISTE HOY exactamente una vez (si un refactor lo mueve,
 *    la matriz lo diría NO EJECUTADA; mejor saberlo en `just ci`);
 *  · el gate apunta a un archivo que existe.
 *
 * Desactivar una mutación (borrarla) rompe la primera comprobación, no la salta
 * en silencio.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { MUTACIONES, OBLIGATORIAS } from '../verificacion/cv-mutaciones.mjs'

const raiz = new URL('../', import.meta.url)

describe('la matriz de mutaciones del CV', () => {
  it('declara todas las mutaciones obligatorias del alcance', () => {
    // El suelo no encoge: con 17 obligatorias, un suelo de 15 dejaba quitar DOS
    // de AMBAS listas (mutaciones y obligatorias) sin que nada se pusiera rojo.
    // Medido en CV-19: quitar «panel-acepta-en» de las dos listas seguía verde.
    // Fijarlo al número actual convierte cualquier retirada en rojo; añadir una
    // mutación nueva no lo baja.
    assert.ok(
      OBLIGATORIAS.length >= 17,
      'el suelo de mutaciones obligatorias no puede encoger (hoy: 17)',
    )
    const ids = new Set(MUTACIONES.map((m) => m.id))
    for (const id of OBLIGATORIAS) assert.ok(ids.has(id), `falta la mutación obligatoria «${id}»`)
  })

  it('cada mutación declarada es obligatoria: ninguna se puede borrar sin rojo', () => {
    const obligatorias = new Set(OBLIGATORIAS)
    for (const mutacion of MUTACIONES) {
      assert.ok(
        obligatorias.has(mutacion.id),
        `«${mutacion.id}» no está en OBLIGATORIAS: borrarla no pondría roja la matriz`,
      )
    }
  })

  it('sin ids repetidos y con gate y expectativa en todas', () => {
    const vistos = new Set()
    for (const mutacion of MUTACIONES) {
      assert.ok(!vistos.has(mutacion.id), `id repetido: ${mutacion.id}`)
      vistos.add(mutacion.id)
      assert.ok(mutacion.gate.length > 0, `${mutacion.id}: sin gate`)
      assert.ok(mutacion.espera?.length > 0, `${mutacion.id}: sin expectativa`)
      assert.notEqual(mutacion.buscar, mutacion.reemplazar, `${mutacion.id}: no muta nada`)
      assert.ok(!mutacion.archivo.startsWith('/'), `${mutacion.id}: archivo absoluto`)
    }
  })

  it('cada mutación se puede aplicar HOY: el texto aparece exactamente una vez', () => {
    for (const mutacion of MUTACIONES) {
      const ruta = new URL(mutacion.archivo, raiz)
      assert.ok(existsSync(ruta), `${mutacion.id}: no existe ${mutacion.archivo}`)
      const texto = readFileSync(ruta, 'utf8')
      const veces = texto.split(mutacion.buscar).length - 1
      assert.equal(
        veces,
        1,
        `${mutacion.id}: «buscar» aparece ${veces} veces en ${mutacion.archivo} (se exige 1)`,
      )
    }
  })

  it('cada gate apunta a un archivo que existe', () => {
    for (const mutacion of MUTACIONES) {
      const objetivo = mutacion.gate.find((arg) => arg.endsWith('.ts') || arg.endsWith('.mjs'))
      assert.ok(objetivo, `${mutacion.id}: el gate no nombra un archivo`)
      assert.ok(existsSync(new URL(objetivo, raiz)), `${mutacion.id}: no existe ${objetivo}`)
    }
  })
})
