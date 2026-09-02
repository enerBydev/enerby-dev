/**
 * Trabajo seleccionado.
 *
 * ═══ LOS DATOS VIVEN EN content/proyectos.json ═══
 *
 * Aquí solo quedan el TIPO y las funciones. El contenido salió a JSON para que el
 * panel interno pueda editarlo sin generar TypeScript — generar código desde un
 * formulario es frágil y produce diffs ilegibles. El tipo sigue mandando: si el
 * JSON se desincroniza del contrato, lo rompe `just typecheck`, no un visitante.
 *
 * Pocas piezas, no veinte. Un portafolio con veinte proyectos no dice que sabes
 * veinte cosas, dice que no sabes cuáles importan.
 *
 * AQUÍ NO VA EL NÚMERO, y eso es un arreglo, no una omisión. Este comentario decía
 * «siete piezas» y describía a Pickando como la tercera. Hoy son cinco y Pickando
 * no está: lo quitaste tú desde el panel el 2026-08-27, junto con VideoGeniusAI.
 * El panel edita `content/proyectos.json`, no este archivo, así que **la cifra se
 * volvía falsa por diseño en cuanto alguien usaba el producto bien**. Lo irónico es
 * que la frase decía cifrarse «a propósito, para que si se añade una octava esta
 * línea deje de ser cierta y se vea en el diff» — y no se vio, porque el diff que
 * la invalida es de otro archivo.
 *
 * Tampoco hay un gate que compare la cifra con el JSON: se pondría rojo cada vez
 * que edites contenido desde el panel, que es uso normal. Un gate que falla por
 * usar bien el producto acaba ignorado, y entonces no protege nada.
 *
 * Las dos primeras son las de más peso técnico y estaban solo en el CV: se
 * trajeron aquí el 2026-08-27 para que el portafolio y el CV cuenten lo mismo.
 * Un CV que destaca proyectos que la web no enseña se lee como inconsistencia.
 *
 * Cada ficha responde lo mismo, en el orden en que se pregunta:
 *   qué es · qué problema resolvía · qué hice yo · con qué · dónde verlo
 *
 * El campo `problema` es el que casi nunca aparece en los portafolios y es el
 * que separa "usé estas tecnologías" de "resolví esto".
 */

export type EstadoProyecto = 'activo' | 'entregado' | 'archivado'

/**
 * En qué mitad del oficio cae cada pieza.
 *
 * ═══ EL CRITERIO, ESCRITO PARA QUE NO DERIVE ═══
 *
 * ¿El entregable es una interfaz que una persona abre en un navegador? → `web`.
 * ¿Es un binario, un servicio o una herramienta que consume otro programa, el
 * sistema o la red? → `software`.
 *
 * No es «lleva frontend» ni «corre en la nube»: un microservicio desplegado en el
 * edge sigue siendo software, porque quien lo usa es otro programa. Sin este
 * criterio por escrito, la categoría se convierte en lo que a cada uno le parezca
 * el día que añade una ficha.
 *
 * ═══ EL DESEMPATE, QUE ES LO QUE DE VERDAD HARÁ FALTA ═══
 *
 * **Manda el entregable, no la demo.** `oc-diagdoc` lleva una demo web y aun así es
 * software: lo que se entrega es una herramienta de línea de comandos, y la demo
 * solo enseña su salida. Una pieza con demo no se vuelve web por tenerla, igual que
 * una web no se vuelve software por tener API.
 */
export type CategoriaProyecto = 'software' | 'web'

export interface Proyecto {
  slug: string
  nombre: string
  /** Una línea, la que se lee en la tarjeta. */
  resumen: string
  /** Qué había que resolver. Sin esto, la ficha es un listado de tecnologías. */
  problema: string
  /** Qué hice, en primera persona y en concreto. */
  aporte: string[]
  stack: string[]
  estado: EstadoProyecto
  /** Ver `CategoriaProyecto`: el criterio está escrito ahí, no aquí. */
  categoria: CategoriaProyecto
  anio: string
  repo?: string
  demo?: string
  /** Aparece en la ficha como marca de agua discreta. Del kit: el registro mono. */
  clave: string
}

import datos from '../../content/proyectos.json'
import { esProyecto } from './contrato-proyecto'

/**
 * Las fichas TAL CUAL están en el archivo, sin filtrar.
 *
 * Existe porque el panel las edita y las vuelve a publicar enteras, y hasta ahora
 * cargaba la lista ya filtrada: una ficha que no pasara el contrato era invisible
 * en el formulario y **el siguiente «Publicar» la borraba del repositorio**, sin
 * decir nada. Perder contenido por no entenderlo es peor que enseñarlo roto.
 *
 * Para pintar el sitio se usa `proyectos`, que sí filtra. Esto es solo para editar.
 */
export const proyectosCrudos: unknown[] = datos as unknown[]

/**
 * Las fichas que cumplen el contrato, que son las que se pintan.
 *
 * `filter` y no `map`+throw a propósito: una ficha rota no puede tumbar el sitio
 * entero. Pero eso la hace desaparecer EN SILENCIO, así que quien la edita tiene
 * que verla igual — de ahí `proyectosCrudos`.
 */
export const proyectos: Proyecto[] = proyectosCrudos.filter(esProyecto)

/**
 * Si alguna ficha se ha quedado fuera, el BUILD se cae. No el sitio: el build.
 *
 * ═══ POR QUÉ ESTO NO CONTRADICE AL `filter` DE ARRIBA ═══
 *
 * El `filter` existe para que una ficha rota no tumbe el sitio en producción, y
 * sigue haciendo eso: el JSON se hornea en el bundle, así que si el build pasa, los
 * datos son válidos para siempre en ese despliegue y esta línea no puede dispararse
 * en tiempo de ejecución. Lo único que puede es impedir que se publique un sitio
 * más pobre.
 *
 * ═══ LA PUERTA QUE CIERRA, Y NO ES LA DE LA CATEGORÍA ═══
 *
 * Cloudflare Pages está git-conectado y ejecuta `pnpm run build`. NO ejecuta
 * `just ci`. Así que el CI en rojo **no detiene el despliegue**: son dos caminos
 * distintos, y hasta ahora solo uno miraba el contrato.
 *
 * Medido con un `pnpm run build` real, quitando `categoria` a las cinco fichas —el
 * estado exacto que produce un panel viejo publicando durante los dos minutos y
 * medio de un despliegue:
 *
 *   EXIT=0                  el build pasa
 *   /portafolio             cero secciones, contador «piezas: 0», cero tarjetas
 *   dist/proyectos/         NO EXISTE — las cinco URL indexadas fuera del build
 *   sitemap.xml             cero URL de proyecto
 *   CV                      la sección de destacados desaparece
 *   /proyectos/<slug>/      HTTP 404 duro sobre una URL ya indexada
 *
 * Un sitio vacío publicándose sin que nada falle. Y esto no es de la categoría: es
 * la puerta por la que CUALQUIER campo obligatorio nuevo puede vaciar el sitio.
 */
if (proyectos.length !== proyectosCrudos.length) {
  const perdidas = proyectosCrudos.length - proyectos.length
  throw new Error(
    `${perdidas} ficha(s) de content/proyectos.json no cumplen el contrato y se ` +
      `caerían del sitio sin avisar. Ejecuta «just probar» para ver cuál y por qué.`,
  )
}

export const proyectoPorSlug = (slug: string): Proyecto | undefined =>
  proyectos.find((p) => p.slug === slug)
