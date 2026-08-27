<!--
  El armazón del CV: una hoja, y nada más alrededor.

  No lleva la cabecera ni el pie del sitio a propósito. Un CV es un documento,
  no una página de una web: la navegación fija compite con él en pantalla y, al
  imprimir, o sale en el papel o hay que esconderla con reglas que se olvidan.
  Quitarla del árbol es más simple que ocultarla.

  El fondo oscuro se conserva EN PANTALLA —la hoja clara flota sobre él, como un
  documento sobre una mesa— y desaparece al imprimir, donde el papel manda.
-->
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
