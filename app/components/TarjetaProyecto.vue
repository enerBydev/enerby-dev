<!--
  Tarjeta de proyecto.

  El orden es el orden en que se pregunta: qué es, qué problema resolvía, con
  qué. El enlace a la ficha va en el título y cubre toda la tarjeta con un
  ::after, para que el área de clic sea grande sin anidar enlaces dentro de un
  enlace — que rompe la navegación por teclado y el lector de pantalla.

  Se separa por filete, no por relleno: la gramática del kit.
-->
<script setup lang="ts">
import type { Proyecto } from '~/data/proyectos'

defineProps<{ proyecto: Proyecto }>()

const etiquetaEstado: Record<Proyecto['estado'], string> = {
  activo: 'en curso',
  entregado: 'entregado',
  archivado: 'archivado',
}
</script>

<template>
  <article
    class="group relative flex flex-col gap-4 border border-hair-soft bg-raise p-6 transition-colors duration-150 hover:border-hair focus-within:border-aqua sm:p-7"
  >
    <header class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h3 class="text-xl tracking-tight sm:text-2xl">
        <NuxtLink
          :to="`/proyectos/${proyecto.slug}`"
          class="after:absolute after:inset-0 after:content-['']"
        >
          {{ proyecto.nombre }}
        </NuxtLink>
      </h3>
      <p class="font-mono text-xs tracking-wider text-muted">
        {{ etiquetaEstado[proyecto.estado] }} · {{ proyecto.anio }}
      </p>
    </header>

    <p class="medida text-[0.975rem] leading-relaxed text-light/85">
      {{ proyecto.resumen }}
    </p>

    <p class="medida border-l border-hair pl-4 text-[0.9rem] leading-relaxed text-muted">
      {{ proyecto.problema }}
    </p>

    <ul class="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-2 font-mono text-[0.7rem] tracking-wider text-muted">
      <li v-for="t in proyecto.stack" :key="t">{{ t }}</li>
    </ul>
  </article>
</template>
