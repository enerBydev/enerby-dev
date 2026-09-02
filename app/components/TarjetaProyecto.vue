<!--
  Tarjeta de proyecto.

  El orden es el orden en que se pregunta: qué es, qué problema resolvía, con
  qué. El enlace a la ficha va en el título y cubre toda la tarjeta con un
  ::after, para que el área de clic sea grande sin anidar enlaces dentro de un
  enlace — que rompe la navegación por teclado y el lector de pantalla.

  ═══ LA CAJA DE ARRIBA ESTÁ EN LAS CINCO TARJETAS ═══

  Con captura del home si el proyecto tiene demo que respondía cuando corrió
  `just miniaturas`; con un bloque generado —la `clave` en mono sobre la retícula
  de marca— cuando no. Y esto último NO es el plan B: tres de las cinco piezas no
  tienen demo y una es una herramienta de línea de comandos, así que el bloque
  generado es el estado NORMAL de la mayoría de las tarjetas.

  Tratarlo como un hueco a rellenar tendría dos consecuencias malas: una rejilla
  de alturas desiguales, y la insinuación de que a tres proyectos les falta algo.
  Lo que les falta es una URL pública, que no es lo mismo que faltarles trabajo.

  La caja lleva `aspect-ratio` fijo y no altura automática: sin él, la imagen
  reserva cero píxeles hasta que descarga y empuja el texto hacia abajo al
  llegar. La proporción es la de la captura (1068×668), así que la reserva es
  exacta y el desplazamiento acumulado, cero.
-->
<script setup lang="ts">
import { rutaDeMiniatura, tieneMiniatura } from '~/data/miniaturas'
import type { Proyecto } from '~/data/proyectos'

const props = defineProps<{ proyecto: Proyecto }>()

const captura = computed(() =>
  tieneMiniatura(props.proyecto.slug) ? rutaDeMiniatura(props.proyecto.slug) : '',
)

const etiquetaEstado: Record<Proyecto['estado'], string> = {
  activo: 'en curso',
  entregado: 'entregado',
  archivado: 'archivado',
}
</script>

<template>
  <!--
    SIN `overflow-hidden` en el artículo, y no es un olvido: `.panel::before` es el
    filete aqua del hover y vive en `inset: -1px` con `width: 100% + 2px`, o sea
    FUERA de la caja a propósito, para tapar el borde. Recortar el artículo lo
    borraría, y el hover perdería su señal sin que nada fallara. La imagen se
    recorta ella sola, que es donde hace falta.
  -->
  <article class="grupo-icono panel flex h-full flex-col">
    <!--
      `aria-hidden` y `alt=""` a propósito: la captura no aporta información que
      no esté ya en el título, el resumen y el problema, que van justo debajo.
      Describirla obligaría a un lector de pantalla a oír «captura de la página
      de inicio de X» antes de llegar al nombre — ruido delante del dato.
    -->
    <div
      class="relative shrink-0 overflow-hidden border-b border-filete-suave bg-[var(--color-fondo)]"
      style="aspect-ratio: 1068 / 668"
      aria-hidden="true"
    >
      <img
        v-if="captura"
        :src="captura"
        alt=""
        width="1068"
        height="668"
        loading="lazy"
        decoding="async"
        class="h-full w-full object-cover object-top"
      >
      <template v-else>
        <div class="reticula absolute inset-0" />
        <div class="absolute inset-0 flex items-center justify-center">
          <span translate="no" class="etiqueta etiqueta-señal text-[0.78rem]">{{ proyecto.clave }}</span>
        </div>
      </template>
    </div>

    <div class="flex flex-1 flex-col gap-4 p-7 sm:p-8">
      <header class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 class="text-xl font-light tracking-tight text-light sm:text-2xl">
          <NuxtLink
            :to="`/proyectos/${proyecto.slug}`"
            class="after:absolute after:inset-0 after:content-['']"
          >
            {{ proyecto.nombre }}
          </NuxtLink>
        </h3>
        <p class="font-mono text-[0.7rem] tracking-wider text-muted">
          {{ etiquetaEstado[proyecto.estado] }} · {{ proyecto.anio }}
        </p>
      </header>

      <p class="text-[0.97rem] leading-relaxed text-light/78">{{ proyecto.resumen }}</p>

      <p class="border-l border-filete pl-4 text-[0.9rem] leading-relaxed text-muted">
        {{ proyecto.problema }}
      </p>

      <ul
        class="mt-auto flex flex-wrap gap-x-3 gap-y-1 border-t border-filete-suave pt-4 font-mono text-[0.68rem] tracking-wider text-muted"
      >
        <li v-for="t in proyecto.stack" :key="t">{{ t }}</li>
      </ul>
    </div>
  </article>
</template>
