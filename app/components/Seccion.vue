<!--
  Envoltorio de sección: etiqueta técnica con su filete, y titular.

  La etiqueta no decora — nombra, como los sellos de esquina de los banners del
  kit. El filete que la sigue es la forma que tiene esta marca de separar: por
  línea, no por relleno ni por caja de color.
-->
<script setup lang="ts">
defineProps<{ clave: string; titulo?: string; id?: string }>()
</script>

<template>
  <section :id="id" class="mx-auto w-full max-w-6xl scroll-mt-28 px-5 py-16 sm:px-8 sm:py-24">
    <Revelar>
      <p class="etiqueta flex items-center gap-4">
        <span>{{ clave }}</span>
        <span class="h-px flex-1 bg-filete-suave" />
      </p>
    </Revelar>
    <Revelar v-if="titulo" :i="1">
      <h2 class="titular-seccion mt-5">{{ titulo }}</h2>
    </Revelar>
    <div class="mt-8">
      <slot />
    </div>
  </section>
</template>
