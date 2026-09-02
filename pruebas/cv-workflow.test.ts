/**
 * Que el workflow del CV se dispare con TODO lo que compone la hoja.
 *
 * ═══ POR QUÉ ESTO ES UNA PRUEBA Y NO UN COMENTARIO ═══
 *
 * Porque un filtro de `paths` incompleto **no da error**: simplemente no dispara, y
 * los PDF se quedan mintiendo para siempre. No hay build en rojo, no hay aviso, no
 * hay nada. Y el PDF es justo el archivo que se manda en una candidatura.
 *
 * Ya pasó dos veces. La primera con `perfil.ts` y `cv.ts`. La segunda la dejó
 * abierta el arreglo de la primera: la hoja saca nombre, año, repo y stack de los
 * destacados desde `content/proyectos.json`, y ese archivo no estaba en la lista.
 * Medido: el commit `1e54214` tocó solo ese JSON y el workflow no se disparó.
 *
 * ═══ POR QUÉ SE DERIVA DE LOS IMPORTS Y NO ES UNA LISTA A MANO ═══
 *
 * Una lista escrita a mano tiene el mismo defecto que la que vigila: hay que
 * acordarse de actualizarla. Esto lee los `import` de `HojaCV.vue` y exige que cada
 * módulo del que depende esté en el filtro. Añadir un import nuevo sin tocar el
 * workflow pone la prueba en rojo sola.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const raiz = new URL('../', import.meta.url)
const flujo = readFileSync(new URL('.github/workflows/cv.yml', raiz), 'utf8')
const hoja = readFileSync(new URL('app/components/HojaCV.vue', raiz), 'utf8')

/**
 * Los `paths` del disparador `push`, y SOLO ésos.
 *
 * Recoger cualquier item entrecomillado del fichero no vale: una revisión lo
 * demostró moviendo `content/proyectos.json` a un `pull_request.paths` nuevo — un
 * workflow perfectamente válido en el que un push a main con ese fichero ya NO
 * regenera los PDF, o sea la regresión exacta que esto vigila — y la prueba seguía
 * en verde. Aquí se acota al bloque, que es donde la afirmación es cierta.
 */
function pathsDelPush(yaml: string): string[] {
  const lineas = yaml.split('\n')
  const iPush = lineas.findIndex((l) => /^\s{2}push:\s*$/.test(l))
  if (iPush === -1) return []
  const iPaths = lineas.findIndex((l, i) => i > iPush && /^\s{4}paths:\s*$/.test(l))
  if (iPaths === -1) return []
  const salida: string[] = []
  for (const linea of lineas.slice(iPaths + 1)) {
    if (/^\s*(#|$)/.test(linea)) continue
    const item = linea.match(/^\s{6,}- "([^"]+)"/)
    if (!item) break // primera línea que no es un item del bloque: se acabó
    salida.push(item[1] ?? '')
  }
  return salida
}

const vigilados = pathsDelPush(flujo)

describe('el workflow del CV', () => {
  it('vigila los datos de los que la hoja saca su contenido', () => {
    // Lo que se ve en el PDF y NO estaba vigilado: el commit que borró dos
    // proyectos no regeneró nada.
    for (const ruta of ['content/cv.json', 'content/proyectos.json', 'app/components/HojaCV.vue']) {
      assert.ok(vigilados.includes(ruta), `falta «${ruta}» en los paths de cv.yml`)
    }
  })

  it('vigila los módulos de datos que la hoja importa', () => {
    // De `~/data/cv` a `app/data/cv.ts`. Caza el alias `~/data/x` y las rutas
    // relativas, con comillas simples o dobles.
    //
    // LO QUE NO HACE, y conviene decirlo en vez de prometerlo: no sigue los
    // imports TRANSITIVOS (`cv.ts` importa `./perfil`, que está en el workflow a
    // mano) ni los dinámicos. Una revisión midió que el regex anterior tampoco
    // cazaba `'@/data/…'`, subcarpetas, dígitos ni mayúsculas, mientras el
    // comentario afirmaba que la lista se mantenía sola. Prometer menos y
    // cumplirlo vale más que lo contrario.
    const importados = [...hoja.matchAll(/from ['"](?:~|@|\.\.?)\/(?:data\/)?([\w-]+)['"]/g)].map(
      (m) => m[1] ?? '',
    )
    assert.ok(importados.length > 0, 'no se encontró ningún import de datos en HojaCV.vue')
    for (const modulo of new Set(importados)) {
      assert.ok(
        vigilados.includes(`app/data/${modulo}.ts`),
        `HojaCV.vue importa «${modulo}» y cv.yml no vigila «app/data/${modulo}.ts»`,
      )
    }
  })

  it('y las piezas que deciden CÓMO se imprime, que no son derivables', () => {
    // Una revisión las midió: ninguna se alcanza desde los imports de HojaCV.vue,
    // y las cuatro cambian el PDF.
    //   layouts/hoja.vue  esconde del papel lo que no se imprime
    //   main.css          `@media print` — sin él, el CV salía con marco negro
    //   cv/index.vue, cv/en.vue  son las páginas que se imprimen
    for (const ruta of [
      'app/layouts/hoja.vue',
      'app/assets/css/main.css',
      'app/pages/cv/index.vue',
      'app/pages/cv/en.vue',
    ]) {
      assert.ok(vigilados.includes(ruta), `falta «${ruta}»: cambia el PDF y no dispara`)
    }
  })

  it('el disparador es un push a main, no otra cosa', () => {
    // La prueba vigila la LISTA de rutas, y eso deja libre el resto del
    // disparador: cambiar la rama, el evento o el trabajo dejaría los PDF sin
    // regenerar con la lista intacta y todo en verde.
    assert.match(flujo, /^on:$/m)
    assert.match(flujo, /^\s{2}push:$/m)
    assert.match(flujo, /branches:\s*\[main\]/)
  })

  it('y el contrato que decide qué proyectos existen', () => {
    // `proyectos.ts` filtra por `esProyecto`: si el contrato cambia, cambia el
    // conjunto de destacados que la hoja resuelve, aunque ningún dato se toque.
    assert.ok(vigilados.includes('app/data/contrato-proyecto.ts'), 'falta el contrato')
  })
})

describe('los PDF del repositorio no se quedan viejos', () => {
  /**
   * El botón «Descargar» de /cv apunta a un PDF versionado en el repositorio. Si la
   * maquetación cambia y nadie lo regenera, la página y el archivo que se descarga
   * dejan de ser la misma cosa — y el que va a una candidatura es el archivo.
   *
   * El olvido es reincidente: pasó en este mismo PR. Se compara por FECHA DE COMMIT
   * y no por contenido, porque extraer texto de un PDF exige herramientas que el
   * gate barato no tiene, y porque los bytes llevan fecha de generación y nunca
   * coinciden.
   *
   * `<=` y no `<`: regenerarlos en el mismo commit que cambia la maquetación es lo
   * correcto, y ahí las dos fechas son iguales.
   */
  const fechaDe = (rutas: string[]) => {
    const salida = execFileSync('git', ['log', '-1', '--format=%ct', '--', ...rutas], {
      cwd: new URL('../', import.meta.url).pathname,
      encoding: 'utf8',
    }).trim()
    return salida ? Number(salida) : 0
  }

  it('se regeneran cuando cambia lo que los compone', () => {
    const fuentes = fechaDe(vigilados.filter((r) => !r.startsWith('public/')))
    const pdfs = fechaDe(['public/cv/enerby-cv-es.pdf', 'public/cv/enerby-cv-en.pdf'])
    assert.ok(pdfs > 0, 'no se encontraron los PDF en el historial')
    assert.ok(
      pdfs >= fuentes,
      `los PDF son más viejos que la hoja: regenéralos con «just cv» y commitéalos. ` +
        `(PDF ${new Date(pdfs * 1000).toISOString().slice(0, 16)}, ` +
        `fuentes ${new Date(fuentes * 1000).toISOString().slice(0, 16)})`,
    )
  })
})
