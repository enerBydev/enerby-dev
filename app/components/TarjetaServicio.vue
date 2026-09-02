<!--
  La tarjeta de servicio.

  Orden deliberado: icono, título, qué es, QUÉ RECIBES, para quién.

  La lista de entregables va antes que el «para quién» porque es lo que responde
  la pregunta que un cliente hace de verdad —qué me llevo por mi dinero— y el
  «para quién» va al final porque su trabajo es dejar que alguien se auto-descarte
  sin escribir un correo. Las dos cosas ahorran tiempo; en ese orden.
-->
<script setup lang="ts">
import type { Servicio } from '~/data/servicios'

defineProps<{ servicio: Servicio }>()
</script>

<template>
  <article class="grupo-icono panel flex h-full flex-col gap-5 p-7 sm:p-8">
    <div class="flex items-start justify-between gap-4">
      <Icono :nombre="servicio.icono" class="w-16 text-azul" />
      <span translate="no" class="etiqueta">{{ servicio.clave }}</span>
    </div>

    <h3 class="text-xl font-light tracking-tight text-light sm:text-2xl">
      {{ servicio.titulo }}
    </h3>

    <p class="text-[0.97rem] leading-relaxed text-light/75">{{ servicio.resumen }}</p>

    <div class="border-t border-filete-suave pt-5">
      <p class="etiqueta mb-3">qué recibes</p>
      <ul class="flex flex-col gap-2">
        <li
          v-for="e in servicio.entrega"
          :key="e"
          class="grid grid-cols-[0.9rem_1fr] gap-3 text-[0.9rem] leading-relaxed text-muted"
        >
          <!-- La marca de lista es SVG, no un carácter: un glifo que falte en la
               fuente subseteada se ve como una caja, y solo en un motor. -->
          <svg viewBox="0 0 10 10" aria-hidden="true" class="mt-[0.55rem] w-2.5 shrink-0">
            <path d="M1 5 H9" stroke="currentColor" stroke-width="1.6" class="text-aqua" />
          </svg>
          <span>{{ e }}</span>
        </li>
      </ul>
    </div>

    <p class="mt-auto border-l border-filete pl-4 pt-1 text-[0.87rem] leading-relaxed text-muted/90">
      {{ servicio.para }}
    </p>
  </article>
</template>
