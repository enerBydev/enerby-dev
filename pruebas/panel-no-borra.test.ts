/**
 * Que el panel no borre lo que no entiende.
 *
 * ═══ EL DEFECTO, MEDIDO ═══
 *
 * El panel carga el contenido de `/panel/api/contenido` y, al publicar, sube TAL
 * CUAL lo que cargó. Ese endpoint devolvía `proyectos`, que es
 * `datos.filter(esProyecto)` — la lista ya validada.
 *
 * O sea: una ficha que no cumpliera el contrato era invisible en el formulario y
 * **el siguiente «Publicar» la borraba del repositorio**, en silencio. Sin error,
 * sin aviso, sin nada que mirar después. Y basta un campo mal escrito a mano para
 * caer en ello.
 *
 * Perder contenido por no entenderlo es peor que enseñarlo roto: lo roto se ve y
 * se arregla; lo borrado hay que saber que existía.
 *
 * ═══ LO QUE SE AFIRMA AQUÍ, Y POR QUÉ SOBRE EL FUENTE ═══
 *
 * Que lo que el panel carga es TODO lo que hay en el archivo, y que lo que se
 * pinta sigue estando validado. No que las fichas sean válidas — de eso se encarga
 * `publicar`, que sigue negándose a subir una rota. Ese es el reparto correcto:
 * enseñar el problema en vez de tragárselo.
 *
 * Se comprueba leyendo el FUENTE y no importando el módulo, porque
 * `app/data/proyectos.ts` importa el JSON con la resolución de Vite y fuera del
 * bundler no carga. La propiedad que importa es estructural de todos modos: de
 * dónde saca cada quien su lista.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const raiz = new URL('../', import.meta.url)
const endpoint = readFileSync(new URL('server/routes/panel/api/contenido.get.ts', raiz), 'utf8')
const modulo = readFileSync(new URL('app/data/proyectos.ts', raiz), 'utf8')

describe('el panel no puede borrar lo que no entiende', () => {
  it('lo que se edita es TODO lo que hay en el archivo, sin filtrar', () => {
    // `proyectosCrudos` es el archivo tal cual. En cuanto alguien le cuele un
    // `.filter`, vuelve el borrado silencioso.
    assert.match(
      modulo,
      /export const proyectosCrudos: unknown\[\] = datos as unknown\[\]\s*$/m,
      'proyectosCrudos dejó de ser el archivo entero',
    )
  })

  it('el endpoint del panel sirve las CRUDAS, no las filtradas', () => {
    // Es la línea concreta que producía la pérdida.
    assert.match(
      endpoint,
      /proyectos:\s*proyectosCrudos/,
      'contenido.get.ts volvió a servir la lista filtrada: publicar borrará lo que no valide',
    )

    // ── LISTA BLANCA, no lista negra ─────────────────────────────────────────
    //
    // Preguntar «¿hay un import malo?» ha fallado DOS veces seguidas. Primero un
    // alias (`import { proyectos as proyectosCrudos }`), y cuando eso se cerró, un
    // namespace:
    //     import * as fichas from '…/data/proyectos'
    //     const proyectosCrudos = fichas.proyectos
    // que no casaba ningún patrón, dejaba `biome` limpio, `just ci` en 130/130 y el
    // cableado en TODO OK — mientras el endpoint servía otra vez la lista filtrada.
    // Medido con el archivo roto: servía 5 de 8 entradas.
    //
    // Una lista negra tiene que acertar en TODAS las formas de escribirlo; una
    // blanca, en una. Se exige la línea exacta, y que el identificador `proyectos`
    // no aparezca en ningún otro sitio del archivo salvo como clave de la
    // respuesta. Eso cierra a la vez el alias, el namespace y el `const` intermedio.
    const IMPORT_ESPERADO = "import { proyectosCrudos } from '../../../../app/data/proyectos'"
    assert.ok(
      endpoint.split('\n').some((l) => l.trim() === IMPORT_ESPERADO),
      `contenido.get.ts debe importar exactamente:\n  ${IMPORT_ESPERADO}`,
    )
    const otrasMenciones = endpoint
      .split('\n')
      .filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
      .filter((l) => l.trim() !== IMPORT_ESPERADO)
      .filter((l) => /\bproyectos\b(?!Crudos)/.test(l.replace(/proyectos:\s*proyectosCrudos/, '')))
      .filter((l) => !l.includes("app/data/proyectos'"))
    assert.deepEqual(
      otrasMenciones,
      [],
      `contenido.get.ts menciona «proyectos» fuera del import y de la clave de respuesta`,
    )
  })

  it('y el CV se sirve crudo igual que los proyectos', () => {
    // La mitad del arreglo que no tenía NINGÚN gate: revertir `cv: cvCrudo` a
    // `{ es: cvEs, en: cvEn }` dejaba todo verde, porque hoy el archivo solo tiene
    // esas dos claves. El día que alguien añada un tercer idioma o metadatos, el
    // siguiente «Publicar» los borra. Es el mismo defecto, un archivo más allá.
    assert.match(
      endpoint,
      /cv:\s*cvCrudo/,
      'contenido.get.ts reconstruye el CV: publicar borrará las claves que no estén',
    )
    // Sobre el CÓDIGO, no sobre los comentarios: el archivo explica el defecto
    // citando la forma antigua, y eso no puede poner la prueba en rojo.
    const codigo = endpoint
      .split('\n')
      .filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
      .join('\n')
    assert.doesNotMatch(codigo, /cv:\s*\{/, 'el CV vuelve a servirse reconstruido')
  })

  it('y el CABLEADO lo comprueba además por comportamiento', () => {
    // Las dos capas hacen falta y ninguna sustituye a la otra, que es la misma
    // división que este repo ya documenta entre `just estilos` y `just recorrido`:
    //
    //   esta prueba          caza la REGRESIÓN de código, hoy, con el archivo sano.
    //   el gate del cableado caza el DAÑO real —que falte una ficha— pero solo
    //                        muerde si alguna es inválida, que hoy no lo es.
    //
    // Decirlo importa: sin esta línea, el verde del cableado se leería como
    // cobertura de algo que hoy no puede fallar.
    const cableado = readFileSync(new URL('verificacion/cableado.mjs', raiz), 'utf8')
    assert.match(cableado, /el panel carga TODAS las fichas del archivo/)
  })

  it('pero lo que se PINTA sigue estando validado', () => {
    // La otra mitad del reparto: el sitio no puede pintar una ficha rota. Si
    // alguien quita este filtro para «arreglar» lo de arriba, rompe la mitad
    // contraria — y esta prueba lo dice.
    assert.match(
      modulo,
      /export const proyectos: Proyecto\[\] = proyectosCrudos\.filter\(esProyecto\)/,
      'lo que se pinta dejó de estar validado',
    )
  })
})
