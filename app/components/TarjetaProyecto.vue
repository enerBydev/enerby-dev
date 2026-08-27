<!--
  Tarjeta de proyecto.

  El orden es el orden en que se pregunta: qué es, qué problema resolvía, con
  qué. El enlace a la ficha va en el título y cubre toda la tarjeta con un
  ::after, para que el área de clic sea grande sin anidar enlaces dentro de un
  enlace — que rompe la navegación por teclado y el lector de pantalla.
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
  <article class="grupo-icono panel flex h-full flex-col gap-4 p-7 sm:p-8">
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
  </article>
</template>
