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

export function useVolver(
  reserva = '/portafolio',
  etiquetaReserva = 'volver al portafolio',
): Volver {
  const router = useRouter()
  const anterior = ref<string | null>(null)

  onMounted(() => {
    // `history.state.back` es la ruta anterior DE ESTA aplicación. Si el visitante
    // llegó directo —buscador, enlace pegado, pestaña nueva—, es null, y entonces
    // el enlace de reserva es lo correcto y no hay nada que interceptar.
    const previa = (router.options.history.state as { back?: string | null })?.back
    anterior.value = typeof previa === 'string' && previa.startsWith('/') ? previa : null
  })

  /** El nombre legible de una ruta, si se puede reconocer. */
  function nombreDe(ruta: string): string | null {
    // Sin asertos `!`: se parte por el primer separador que aparezca, que es lo
    // que se quiere, y el resultado siempre existe.
    const sinCola = ruta.split(/[?#]/)[0] ?? ''
    const limpia = `/${sinCola.replace(/^\/+|\/+$/g, '')}`
    const enMenu = navegacion.find((n) => n.a === limpia)
    if (enMenu) return enMenu.texto
    if (limpia.startsWith('/proyectos/')) return 'el proyecto'
    if (limpia === '/cv' || limpia.startsWith('/cv/')) return 'el CV'
    return null
  }

  const destino = computed(() => anterior.value ?? reserva)
  const texto = computed(() => {
    if (!anterior.value) return etiquetaReserva
    const n = nombreDe(anterior.value)
    return n ? `volver a ${n}` : 'volver'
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
