<!--
  El armazón del CV: una hoja, y nada más alrededor.

  No lleva la cabecera ni el pie del sitio a propósito. Un CV es un documento,
  no una página de una web: la navegación fija compite con él en pantalla y, al
  imprimir, o sale en el papel o hay que esconderla con reglas que se olvidan.
  Quitarla del árbol es más simple que ocultarla.

  El fondo oscuro se conserva EN PANTALLA —la hoja clara flota sobre él, como un
  documento sobre una mesa— y desaparece al imprimir, donde el papel manda.
-->
<script setup lang="ts">
/**
 * La fuente que el CV pinta ARRIBA del todo, precargada aquí y no en la
 * configuración global.
 *
 * Medido contra producción: `/cv/` y `/cv/en/` precargaban `jost-300`, que esas
 * páginas no pintan en ningún elemento —la `@font-face` acababa en estado
 * `unloaded`—, y NO precargaban `jost-500`, que es la que compone el nombre a
 * 256 px del borde superior. O sea: se pedía por adelantado una fuente que no se
 * usa y se dejaba para después la única que se ve al abrir.
 *
 * Va en el layout del CV porque una lista global no puede acertar en dos
 * documentos distintos: lo que es «primera pantalla» en el sitio no lo es en la
 * hoja.
 */
useHead({
  link: [
    {
      rel: 'preload',
      as: 'font',
      type: 'font/woff2',
      href: '/fonts/jost-500.woff2',
      crossorigin: '',
    },
  ],
})
</script>

<template>
  <div class="min-h-screen">
    <a
      href="#hoja"
      class="etiqueta sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:border focus:border-aqua focus:bg-negro focus:px-4 focus:py-2"
    >
      saltar al documento
    </a>
    <div class="sin-impresion">
      <Fondo />
    </div>
    <slot />

    <!-- Lleva `sin-impresion` en su propia raíz: el CV se imprime y un selector
         de idioma en el papel no significa nada. -->
    <Cortesia />
  </div>
</template>

<style>
/* No es `scoped` a propósito: estas reglas gobiernan la impresión de toda la
   página, incluidos los hijos de la ruta. */
@media print {
  .sin-impresion {
    display: none !important;
  }
}
</style>
