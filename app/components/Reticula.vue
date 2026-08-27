<!--
  El fondo de marca: la retícula de 38 px de los banners `protocol` a su opacidad
  exacta, más las dos reglas verticales en 16 % y 84 %.

  Decorativo y sin interacción: `aria-hidden` y `pointer-events-none`. Se
  desvanece hacia abajo para que no compita con el contenido.
-->
<template>
  <div aria-hidden="true" class="pointer-events-none fixed inset-0 -z-10">
    <div
      class="reticula absolute inset-0"
      style="
        -webkit-mask-image: radial-gradient(ellipse 120% 70% at 50% 0%, #000 0%, transparent 78%);
        mask-image: radial-gradient(ellipse 120% 70% at 50% 0%, #000 0%, transparent 78%);
      "
    />
    <div class="absolute inset-y-0 left-[16%] hidden w-px bg-aqua opacity-[0.09] lg:block" />
    <div class="absolute inset-y-0 left-[84%] hidden w-px bg-aqua opacity-[0.09] lg:block" />
  </div>
</template>
