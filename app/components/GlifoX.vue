<!--
  El símbolo del kit: una x continua y redondeada contenida por corchetes.

  Proporciones intactas, que es la primera regla del brand kit: corchetes con
  trazo 5, equis con trazo 13, sobre un lienzo de 132. `currentColor` para que
  herede el color de donde se ponga.
-->
<script setup lang="ts">
withDefaults(defineProps<{ etiqueta?: string }>(), { etiqueta: 'enerby' })
</script>

<template>
  <svg
    viewBox="0 0 132 132"
    role="img"
    :aria-label="etiqueta"
    fill="none"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path d="M31 15H18V101H31 M101 15H114V101H101" stroke-width="5" />
    <path d="M46 36L86 80 M86 36L46 80" stroke-width="13" />
  </svg>
</template>
