<!--
  Envoltorio de sección: etiqueta técnica con su filete, y titular.

  La etiqueta no decora — nombra, como los sellos de esquina de los banners del
  kit. El filete que la sigue es la forma que tiene esta marca de separar: por
  línea, no por relleno ni por caja de color.
-->
<script setup lang="ts">
defineProps<{
  clave: string
  titulo?: string
  id?: string
  /**
   * Título que existe para los lectores de pantalla pero no se pinta.
   *
   * ═══ POR QUÉ HACE FALTA ═══
   *
   * Sin él, una sección sin título visible no emite `<h2>`, y lo que va dentro
   * arranca en `<h3>`. En `/servicios` eso producía la secuencia medida
   * H1 → H3×6 → H2: quien navega saltando entre encabezados —que es cómo se lee una
   * página con lector— recibía seis tarjetas colgando de una sección inexistente, y
   * un H2 posterior que parecía bajar de nivel cuando en realidad subía.
   *
   * La alternativa era bajar las tarjetas a H2, pero entonces seis servicios
   * quedarían al mismo nivel que las secciones de la página, que tampoco es cierto.
   * Un título oculto dice la verdad sin cambiar el diseño.
   */
  tituloOculto?: string
}>()
</script>

<template>
  <section :id="id" class="mx-auto w-full max-w-6xl scroll-mt-28 px-5 py-16 sm:px-8 sm:py-24">
    <Revelar>
      <p class="etiqueta flex items-center gap-4">
        <span translate="no">{{ clave }}</span>
        <span class="h-px flex-1 bg-filete-suave" />
      </p>
    </Revelar>
    <h2 v-if="!titulo && tituloOculto" class="sr-only">{{ tituloOculto }}</h2>
    <Revelar v-if="titulo" :i="1">
      <h2 class="titular-seccion mt-5">{{ titulo }}</h2>
    </Revelar>
    <div class="mt-8">
      <slot />
    </div>
  </section>
</template>
