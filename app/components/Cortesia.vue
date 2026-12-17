<!--
  Traducción de cortesía, con el traductor local del navegador.

  ═══ QUÉ RESUELVE ═══

  Traducir el sitio entero y el CV a cualquier idioma SIN reescribir el contenido
  ni una segunda vez. El texto se escribe una vez en español; el navegador de quien
  visita hace el resto, en su máquina, sin servicio externo, sin clave y sin coste.

  ═══ POR QUÉ NO APARECE EN EL HTML QUE SE INDEXA ═══

  Porque no debe. Este control es una comodidad del visitante, no contenido: no
  genera URL, no entra en el sitemap y no cambia lo que ve un rastreador. Se monta
  en cliente y solo si el navegador PUEDE traducir, así que en el HTML servido no
  hay ni un byte suyo. Eso también significa que un buscador nunca indexará una
  traducción automática atribuida a Rene, que es justo lo que no se quiere.

  ═══ POR QUÉ SE ESCONDE EN VEZ DE SALIR EN GRIS ═══

  Hoy solo Chrome trae la API `Translator`. Un botón que en Firefox o Safari
  estuviera visible y no hiciera nada sería peor que no tenerlo: promete y falla.
  Se comprueba `'Translator' in self` ANTES de renderizar nada, así que quien no
  puede usarlo ni se entera de que existe. Y quien usa Firefox ya tiene su propio
  traductor integrado en el menú del navegador.

  ═══ LA REGLA QUE LO SEPARA DE UN WIDGET DE TRADUCCIÓN CUALQUIERA ═══

  Si la página ya está ESCRITA en el idioma pedido, se navega a ella en vez de
  traducirla. Pedir «English» en `/cv/` lleva a `/cv/en/`, que ya existe:
  base escrita a mano y borradores de máquina revisados. Sustituir un texto
  revisado por uno automático teniendo el bueno a un enlace sería empeorar el
  producto por consistencia mal entendida.
-->
<script setup lang="ts">
import { IDIOMA_BASE, IDIOMAS, NO_TRADUCIR, queOfrecer, vaTraducido } from '~/utils/traducir'

/**
 * La API del navegador, declarada mínima.
 *
 * No hay tipos oficiales en el `lib.dom` de TypeScript todavía, y traerse un
 * paquete de tipos para tres métodos sería más dependencia que código. Se declara
 * lo que se usa y nada más: si la API cambia, falla aquí y en un solo sitio.
 */
interface TraductorDelNavegador {
  translate(texto: string): Promise<string>
  destroy?: () => void
}
interface ApiTraductor {
  availability(o: { sourceLanguage: string; targetLanguage: string }): Promise<string>
  create(o: {
    sourceLanguage: string
    targetLanguage: string
    monitor?: (m: EventTarget) => void
  }): Promise<TraductorDelNavegador>
}

const disponible = ref(false)
const abierto = ref(false)
const trabajando = ref(false)
const progreso = ref(0)
const idiomaActual = ref(IDIOMA_BASE)
const fallo = ref('')

const ruta = useRoute()

/**
 * El texto original de cada nodo, para poder volver.
 *
 * Sin esto, «volver al original» tendría que recargar la página, y recargar
 * pierde el sitio donde estabas leyendo. Se guarda el nodo, no un índice: el DOM
 * puede reordenarse entre medias y un índice apuntaría a otro sitio.
 */
const originales = new Map<Text, string>()

function api(): ApiTraductor | undefined {
  return (globalThis as unknown as { Translator?: ApiTraductor }).Translator
}

/**
 * Espera una promesa, pero no para siempre.
 *
 * Devuelve `undefined` al vencer el plazo, que quien llama distingue de cualquier
 * valor legítimo de la API. No cancela nada —no se puede— pero deja de esperar, y
 * eso es lo que separa «tardó» de «se colgó».
 */
function conPlazo<T>(promesa: Promise<T>, ms: number): Promise<T | undefined> {
  return Promise.race([promesa, new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))])
}

onMounted(() => {
  // `Translator` existe pero puede no estar utilizable (contexto inseguro, política
  // del sitio). Basta la detección para decidir si SE ENSEÑA el control; si luego
  // falla de verdad, se dice con palabras en vez de dejar la interfaz colgada.
  disponible.value = typeof api()?.create === 'function'
})

/** Todos los nodos de texto traducibles del documento. */
function nodosDeTexto(): Text[] {
  const salida: Text[] = []
  const paseador = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(nodo) {
      const padre = (nodo as Text).parentElement
      if (!padre) return NodeFilter.FILTER_REJECT
      // `closest` y no una comprobación del padre directo: `<code><span>x</span></code>`
      // tiene un `span` en medio, y mirar solo un nivel traduciría el código igual.
      if (padre.closest(NO_TRADUCIR)) return NodeFilter.FILTER_REJECT
      // El propio control queda fuera: traducir el menú de idiomas mientras se usa
      // es desorientador, y sus etiquetas ya están en el idioma de destino.
      if (padre.closest('[data-cortesia]')) return NodeFilter.FILTER_REJECT
      return vaTraducido(nodo.nodeValue ?? '') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT
    },
  })
  let n = paseador.nextNode()
  while (n) {
    salida.push(n as Text)
    n = paseador.nextNode()
  }
  return salida
}

async function traducirA(codigo: string) {
  fallo.value = ''
  const decision = queOfrecer(ruta.path, idiomaActual.value, codigo)

  if (decision.modo === 'ya-esta') {
    abierto.value = false
    return
  }
  // La regla: si existe escrita, se va. Ver la cabecera.
  if (decision.modo === 'ir') {
    abierto.value = false
    await navigateTo(decision.a)
    return
  }

  const Traductor = api()
  if (!Traductor) return

  trabajando.value = true
  progreso.value = 0
  try {
    // ═══ CON PLAZO, Y NO POR PRUDENCIA ABSTRACTA ═══
    //
    // Medido en este entorno: `availability()` NO RESUELVE NUNCA cuando el equipo
    // no alcanza el servidor de modelos de Chrome. No rechaza, no da error — se
    // queda pendiente. Sin plazo, el botón se queda en «…» para siempre y la única
    // salida de quien mira es recargar.
    //
    // Es el mismo defecto que apareció el mismo día en el gate del recorrido:
    // esperar una promesa que nadie va a resolver. Ahí colgaba un CI; aquí colgaría
    // la interfaz de una persona, que es peor porque no hay quien lo mate.
    const estado = await conPlazo(
      Traductor.availability({ sourceLanguage: IDIOMA_BASE, targetLanguage: decision.idioma }),
      8000,
    )
    if (estado === undefined) {
      fallo.value = 'El traductor de tu navegador no responde. Vuelve a intentarlo.'
      return
    }
    if (estado === 'unavailable') {
      fallo.value = 'Tu navegador no tiene ese idioma disponible.'
      return
    }

    const traductor = await conPlazo(
      Traductor.create({
        sourceLanguage: IDIOMA_BASE,
        targetLanguage: decision.idioma,
        // La primera vez, el modelo se DESCARGA: son decenas de megabytes y puede
        // tardar. Sin este contador la interfaz parecería colgada y la gente
        // recargaría a mitad, dejando la descarga a medias una y otra vez.
        monitor(m) {
          m.addEventListener('downloadprogress', (e) => {
            progreso.value = Math.round(((e as ProgressEvent).loaded ?? 0) * 100)
          })
        },
      }),
      // Cinco minutos: la PRIMERA vez, `create()` descarga decenas de megabytes de
      // modelo, y cortarlo a los ocho segundos como el `availability()` haría
      // imposible el único caso en que la espera está justificada. El contador de
      // progreso es lo que hace tolerable esperar tanto: se ve avanzar.
      300000,
    )
    if (!traductor) {
      fallo.value = 'La descarga del traductor no terminó. El texto original sigue intacto.'
      return
    }

    const nodos = nodosDeTexto()
    for (const nodo of nodos) {
      if (!originales.has(nodo)) originales.set(nodo, nodo.nodeValue ?? '')
    }

    // De seis en seis. Uno a uno tarda de más en una página con ~200 nodos; todos a
    // la vez satura el traductor local y el navegador empieza a rechazar. Seis es
    // lo que mantiene la página respondiendo mientras se rellena de arriba abajo,
    // que además se ve bien: el texto se va traduciendo a la vista.
    const LOTE = 6
    for (let i = 0; i < nodos.length; i += LOTE) {
      const lote = nodos.slice(i, i + LOTE)
      await Promise.all(
        lote.map(async (nodo) => {
          const original = originales.get(nodo) ?? ''
          try {
            nodo.nodeValue = await traductor.translate(original)
          } catch {
            // Un nodo que falla se queda como estaba. Cortar la traducción entera
            // por una frase dejaría la página a medias en dos idiomas, que es peor
            // que dejar una frase sin traducir.
          }
        }),
      )
    }

    idiomaActual.value = decision.idioma
    document.documentElement.lang = decision.idioma
    traductor.destroy?.()
    abierto.value = false
  } catch {
    fallo.value = 'No se pudo traducir. El texto original sigue intacto.'
  } finally {
    trabajando.value = false
    progreso.value = 0
  }
}

function volverAlOriginal() {
  for (const [nodo, texto] of originales) {
    // El nodo puede haber salido del documento entre medias (una navegación, un
    // `v-if`). Escribirle igual no rompe nada, pero comprobarlo evita retener DOM
    // muerto vivo por la referencia del mapa.
    if (nodo.isConnected) nodo.nodeValue = texto
  }
  originales.clear()
  idiomaActual.value = IDIOMA_BASE
  document.documentElement.lang = IDIOMA_BASE
  abierto.value = false
}

const nombreActual = computed(
  () => IDIOMAS.find((i) => i.codigo === idiomaActual.value)?.nombre ?? 'Español',
)
</script>

<template>
  <!--
    `translate="no"` sobre el propio control: cuando el traductor de Firefox o el
    de Google actúen sobre la página, este menú no debe cambiar de idioma con
    ella. Sus etiquetas ya están en el idioma que ofrecen.
  -->
  <div
    v-if="disponible"
    data-cortesia
    translate="no"
    class="sin-impresion fixed bottom-4 right-4 z-40 print:hidden"
  >
    <div v-if="abierto" class="mb-2 max-h-[60vh] w-52 overflow-y-auto border border-filete bg-negro/95 backdrop-blur">
      <p class="border-b border-filete-suave px-3 py-2 text-[0.62rem] leading-relaxed text-muted">
        Traducción automática de tu navegador, en tu equipo. El original está en
        español; el CV también existe en inglés.
      </p>
      <button
        v-for="i in IDIOMAS"
        :key="i.codigo"
        type="button"
        class="block w-full px-3 py-2 text-left font-mono text-[0.72rem] tracking-wider text-light/80 hover:bg-panel-alto hover:text-aqua"
        :disabled="trabajando"
        @click="traducirA(i.codigo)"
      >
        {{ i.nombre }}
      </button>
      <button
        v-if="idiomaActual !== IDIOMA_BASE"
        type="button"
        class="block w-full border-t border-filete-suave px-3 py-2 text-left font-mono text-[0.72rem] tracking-wider text-aqua hover:bg-panel-alto"
        @click="volverAlOriginal"
      >
        ← Español (original)
      </button>
    </div>

    <p v-if="fallo" class="mb-2 w-52 border border-filete bg-negro/95 px-3 py-2 text-[0.66rem] leading-relaxed text-light/80">
      {{ fallo }}
    </p>

    <button
      type="button"
      class="etiqueta flex items-center gap-2 border border-filete bg-negro/90 px-3 py-2 normal-case backdrop-blur hover:border-aqua hover:text-aqua"
      :aria-expanded="abierto"
      aria-label="Elegir idioma"
      @click="abierto = !abierto"
    >
      <!--
        El icono es un globo dibujado, no un emoji ni una bandera. Una bandera es
        un país, no un idioma: el español de esta web es de México y el inglés del
        CV no es de ningún sitio en particular.
      -->
      <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.7 2.5 15.3 0 18M12 3c-2.5 2.7-2.5 15.3 0 18" />
      </svg>
      <span v-if="trabajando">{{ progreso ? `${progreso}%` : '…' }}</span>
      <span v-else>{{ nombreActual }}</span>
    </button>
  </div>
</template>
