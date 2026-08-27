<!--
  El símbolo del kit: una x continua contenida por corchetes.

  Proporciones exactas del original: lienzo 132×132, corchetes a trazo 5 y aspa a
  trazo 13. No se redibuja «a ojo» ni se sustituye por una fuente.

  Con `animar`, el glifo SE DIBUJA al montar: primero los corchetes, después el
  aspa. Es el único momento orquestado del sitio y solo ocurre en la portada;
  repetirlo en cada página lo convertiría en un tic.

  El largo del trazado va en `--largo` porque `stroke-dasharray` necesita un
  número: se midió una vez con getTotalLength y se dejó fijo, para no forzar al
  navegador a recalcular geometría en el primer fotograma.
-->
<script setup lang="ts">
withDefaults(defineProps<{ animar?: boolean }>(), { animar: false })
</script>

<template>
  <svg
    viewBox="0 0 132 132"
    fill="none"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    role="img"
    aria-label="Símbolo de enerby: una equis contenida entre corchetes"
  >
    <path
      d="M31 15H18V101H31 M101 15H114V101H101"
      stroke-width="5"
      :class="animar ? 'trazo' : ''"
      style="--largo: 220"
    />
    <path
      d="M46 36L86 80 M86 36L46 80"
      stroke-width="13"
      :class="animar ? 'trazo' : ''"
      :style="animar ? '--largo: 120; animation-delay: 420ms' : ''"
    />
  </svg>
</template>
