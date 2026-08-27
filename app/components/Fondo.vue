<!--
  El fondo de marca: la retícula de 38 px del kit, los dos raíles verticales al
  16 % y al 84 %, y una marea azul que respira detrás de todo.

  La marea es lo que separa este fondo de una imagen fija. Es un halo azul muy
  grande y muy tenue que cruza la pantalla en 48 segundos; nadie lo ve moverse,
  y sin embargo la página deja de sentirse muerta. Ese es el registro que se
  buscaba: sobrio y con algo detrás.

  Todo decorativo y sin interacción: `aria-hidden` y `pointer-events-none`.
-->
<template>
  <div aria-hidden="true" class="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
    <!-- La marea. Va DEBAJO de la retícula para que la ilumine por detrás. -->
    <div
      class="marea absolute left-1/2 top-0 h-[120vmax] w-[120vmax] -translate-x-1/2 -translate-y-1/3"
      style="
        background: radial-gradient(
          circle at 50% 50%,
          rgba(46, 127, 184, 0.16) 0%,
          rgba(11, 35, 52, 0.1) 38%,
          transparent 68%
        );
      "
    />

    <!-- La retícula, desvanecida hacia abajo para no competir con el texto. -->
    <div
      class="reticula absolute inset-0"
      style="
        -webkit-mask-image: radial-gradient(ellipse 130% 62% at 50% 0%, #000 0%, transparent 76%);
        mask-image: radial-gradient(ellipse 130% 62% at 50% 0%, #000 0%, transparent 76%);
      "
    />

    <!-- Los dos raíles del banner `protocol`. Solo en pantallas anchas. -->
    <div class="absolute inset-y-0 left-[16%] hidden w-px bg-azul opacity-25 lg:block" />
    <div class="absolute inset-y-0 left-[84%] hidden w-px bg-azul opacity-25 lg:block" />

    <!-- Un pozo de negro al pie: el contenido acaba entrando en la sombra. -->
    <div
      class="absolute inset-x-0 bottom-0 h-64"
      style="background: linear-gradient(to top, #04070b, transparent)"
    />
  </div>
</template>
