/**
 * «Volver» que vuelve de verdad.
 *
 * ═══ EL FALLO QUE ARREGLA ═══
 *
 * Un enlace «volver» con destino fijo miente en cuanto alguien llega desde otro
 * sitio: entras al CV desde Servicios, pulsas volver y apareces en el Portafolio,
 * que no es donde estabas. Es pequeño y se nota: el botón dice una cosa y hace
 * otra.
 *
 * ═══ POR QUÉ NO ES UN `<button>` CON `history.back()` ═══
 *
 * Porque sin JavaScript no habría nada que pulsar, y porque `history.back()` a
 * secas se sale del sitio si has llegado directo desde un buscador — te devuelve a
 * Google. Aquí se renderiza SIEMPRE un enlace real con destino de reserva, y solo
 * si el router sabe que hay una página ANTERIOR DENTRO DEL SITIO se intercepta el
 * clic para volver de verdad. Sin JS: enlace normal. Con JS y sin historial:
 * enlace normal. Con JS e historial: vuelve donde estabas.
 *
 * El nombre de la página anterior también se resuelve, así que la etiqueta dice
 * «volver a Servicios» en vez de un genérico.
 */
import type { ComputedRef } from 'vue'
import { navegacion } from '~/data/sitio'

export interface Volver {
  /** Destino de reserva. Es el `to` real del enlace. */
  destino: ComputedRef<string>
  /** La etiqueta, con el nombre de la página anterior si se conoce. */
  texto: ComputedRef<string>
  /** Se pasa a `@click`. Intercepta solo si hay historial interno. */
  alPulsar: (e: MouseEvent) => void
}

/** Normaliza una ruta para compararla: sin query, sin hash, sin barra final. */
function normalizar(ruta: string): string {
  const sinCola = ruta.split(/[?#]/)[0] ?? ''
  return `/${sinCola.replace(/^\/+|\/+$/g, '')}`
}

export interface OpcionesVolver {
  /** A dónde ir si no hay historial interno: llegada directa, buscador, enlace pegado. */
  reserva?: string
  /** El texto para ese caso. Va traducido por quien llama. */
  etiquetaReserva?: string
  /**
   * Rutas que NO cuentan como «donde estabas»: las variantes del MISMO documento.
   *
   * `/cv` y `/cv/en` son un documento en dos idiomas, no dos páginas. Sin esto, el
   * botón hacía **ping-pong entre ellas y no salía nunca**: medido en producción,
   * entrar a /cv → English → Volver aterrizaba en /cv, y desde ahí Volver apuntaba
   * a /cv/en. El visitante quedaba atrapado en el CV. Y encima la etiqueta decía
   * «volver a el CV» estando ya en el CV.
   *
   * Recibe la ruta ya NORMALIZADA, porque el `back` real trae barra final
   * (`'/cv/'`): Cloudflare Pages responde 308 a `/cv`, así que comparar contra
   * `'/cv'` a secas no habría cazado nada.
   */
  esLaMisma?: (ruta: string) => boolean
  /**
   * El verbo, para que el botón no hable en otro idioma que la página.
   *
   * `etiquetaReserva` ya venía traducida, pero solo se usa cuando NO hay historial.
   * Con historial, el texto se componía siempre en español: el CV en inglés
   * enseñaba «volver al portafolio» a un lector inglés. La traducción tiene que
   * cubrir los dos caminos o no cubre nada.
   */
  verbo?: string
  /** Cómo se llama cada destino reconocido, con su preposición ya contraída. */
  nombres?: { proyecto: string; cv: string }
}

export function useVolver({
  reserva = '/portafolio',
  etiquetaReserva = 'volver al portafolio',
  esLaMisma = () => false,
  verbo = 'volver',
  nombres = { proyecto: 'al proyecto', cv: 'al CV' },
}: OpcionesVolver = {}): Volver {
  const router = useRouter()
  const anterior = ref<string | null>(null)

  onMounted(() => {
    // `history.state.back` es la ruta anterior DE ESTA aplicación. Si el visitante
    // llegó directo —buscador, enlace pegado, pestaña nueva—, es null, y entonces
    // el enlace de reserva es lo correcto y no hay nada que interceptar.
    const previa = (router.options.history.state as { back?: string | null })?.back
    const sirve =
      typeof previa === 'string' && previa.startsWith('/') && !esLaMisma(normalizar(previa))
    anterior.value = sirve ? previa : null
  })

  /**
   * El nombre legible de una ruta, con su preposición ya contraída.
   *
   * Devuelve «al proyecto», no «el proyecto»: componer `volver a ${n}` producía
   * **«volver a el CV»**, que además de estar mal escrito se leía absurdo. La
   * contracción es del idioma, así que se resuelve donde se elige la palabra.
   */
  function nombreDe(ruta: string): string | null {
    const limpia = normalizar(ruta)
    const enMenu = navegacion.find((n) => n.a === limpia)
    if (enMenu) return `a ${enMenu.texto}`
    if (limpia.startsWith('/proyectos/')) return nombres.proyecto
    if (limpia === '/cv' || limpia.startsWith('/cv/')) return nombres.cv
    return null
  }

  const destino = computed(() => anterior.value ?? reserva)
  const texto = computed(() => {
    if (!anterior.value) return etiquetaReserva
    const n = nombreDe(anterior.value)
    return n ? `${verbo} ${n}` : verbo
  })

  function alPulsar(e: MouseEvent) {
    // Se respetan las formas de abrir en otra pestaña: ctrl/cmd/shift/alt y el
    // botón central. Interceptarlas rompería una costumbre que la gente tiene.
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return
    }
    if (!anterior.value) return
    e.preventDefault()
    router.back()
  }

  return { destino, texto, alPulsar }
}
