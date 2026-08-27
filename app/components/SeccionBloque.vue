<!--
  Envoltorio de sección: una etiqueta técnica arriba, con su filete, y el título.

  La etiqueta no decora — numera y nombra, como los sellos de esquina de los
  banners del kit (`identity://enerby`). El filete que la sigue es la forma que
  tiene la marca de separar: por línea, no por relleno.
-->
<script setup lang="ts">
defineProps<{ clave: string; titulo?: string; id?: string }>()
</script>

<template>
  <section :id="id" class="scroll-mt-24 py-16 sm:py-24">
    <p class="etiqueta mb-5 flex items-center gap-4">
      <span>{{ clave }}</span>
      <span class="h-px flex-1 bg-hair" />
    </p>
    <h2 v-if="titulo" class="mb-8 text-3xl sm:text-4xl">{{ titulo }}</h2>
    <slot />
  </section>
</template>
