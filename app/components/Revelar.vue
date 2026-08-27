<!--
  Entrada al entrar en pantalla, escrita a mano.

  Por qué un IntersectionObserver y no una librería: la librería más pequeña de
  animación al scroll pesa más que todo el CSS de este sitio, y esto son doce
  líneas. Y por qué no `animation-timeline: view()`, que sería aún menos código:
  Firefox todavía no lo implementa, y este sitio se verifica en los dos motores.

  Tres decisiones que importan:

  1. EL CONTENIDO NUNCA SE OCULTA DESDE EL CSS ESTÁTICO. La clase que pone
     opacity:0 la añade el propio JavaScript al montar. Si el JS no corre —o si
     el navegador no trae IntersectionObserver— la página se ve entera. Una
     animación no puede ser el motivo de que alguien vea una web en blanco.

  2. SE OBSERVA UNA VEZ Y SE DEJA DE OBSERVAR. Reanimar al volver a subir marea
     al lector y gasta batería.

  3. EL ESCALONADO ES CSS, no JS. `--i` alimenta un animation-delay; el navegador
     lo resuelve en el compositor sin despertar al hilo principal.

  Y una trampa pagada el 2026-08-27: ESTE COMPONENTE NO PUEDE SER `display:
  contents`. Un elemento sin caja no intersecta nunca, así que el observador no
  dispara y el contenido se queda marcado como pendiente para siempre. Cuando
  envuelve una tarjeta dentro de una rejilla, el Revelar ES la celda —lleva
  `h-full` para que la tarjeta la llene— en vez de desaparecer con `contents`.
  Se cazó recorriendo el sitio con Firefox y contando elementos aún invisibles
  dentro del viewport; a ojo no se veía, porque la opacidad de un elemento sin
  caja tampoco se aplica y las tarjetas se pintaban igual.
-->
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    /** Posición en el escalonado. Cada unidad son 85 ms. */
    i?: number
    /** La etiqueta que se renderiza. `div` por defecto; `li` dentro de listas. */
    como?: string
  }>(),
  { i: 0, como: 'div' },
)

const raiz = ref<HTMLElement | null>(null)
let observador: IntersectionObserver | null = null

onMounted(() => {
  const el = raiz.value
  if (!el) return

  // Sin soporte, no se toca nada: el contenido ya está visible.
  if (typeof IntersectionObserver === 'undefined') return

  // Quien pidió menos movimiento no recibe ni el estado inicial invisible.
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

  el.classList.add('revelar-listo')

  observador = new IntersectionObserver(
    (entradas) => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue
        e.target.classList.add('revelar-dentro')
        observador?.unobserve(e.target)
      }
    },
    // El margen negativo abajo evita que algo se revele mientras aún está a un
    // píxel de asomar: la entrada se ve, no se adivina.
    { threshold: 0, rootMargin: '0px 0px -12% 0px' },
  )
  observador.observe(el)
})

onBeforeUnmount(() => observador?.disconnect())
</script>

<template>
  <component :is="props.como" ref="raiz" :style="{ '--i': props.i }">
    <slot />
  </component>
</template>
