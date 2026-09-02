<!--
  El encabezado de una página interior.

  Tres piezas fijas: la etiqueta técnica que dice para quién es la página, el
  titular, y una entradilla corta. La etiqueta «para quién» no es decoración —
  este sitio tiene una página para empleadores y otra para clientes, y decirlo en
  voz alta ahorra a un visitante leer la que no le toca.
-->
<script setup lang="ts">
defineProps<{ clave: string; titulo: string; para?: string }>()
</script>

<template>
  <header class="mx-auto w-full max-w-6xl px-5 pb-14 pt-10 sm:px-8 sm:pb-20 sm:pt-16">
    <Revelar>
      <p class="etiqueta flex flex-wrap items-center gap-x-4 gap-y-2">
        <span translate="no" class="etiqueta-señal">{{ clave }}</span>
        <span v-if="para" class="h-px w-10 bg-filete" />
        <span v-if="para">para {{ para }}</span>
      </p>
    </Revelar>
    <Revelar :i="1">
      <h1 class="titular mt-6">{{ titulo }}</h1>
    </Revelar>
    <Revelar v-if="$slots.default" :i="2">
      <div class="medida mt-7 text-lg leading-relaxed text-light/80 sm:text-xl">
        <slot />
      </div>
    </Revelar>
  </header>
</template>
