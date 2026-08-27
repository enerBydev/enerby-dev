<!--
  El armazón de todas las páginas: fondo, cabecera fija, contenido y pie.

  El enlace de salto va antes que nada. Es invisible hasta que alguien navega con
  teclado, y entonces es lo primero que recibe el foco. Cuesta cuatro líneas y es
  la diferencia entre una web navegable y una que obliga a tabular veinte veces
  por la navegación en cada página.

  El `pt` del main compensa la cabecera fija: sin él, el primer titular de cada
  página nace debajo del cristal.
-->
<template>
  <div class="flex min-h-screen flex-col">
    <a
      href="#contenido"
      class="etiqueta sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:border focus:border-aqua focus:bg-negro focus:px-4 focus:py-2"
    >
      saltar al contenido
    </a>

    <Fondo />
    <CabeceraSitio />

    <main id="contenido" class="flex-1 pt-24 sm:pt-28">
      <slot />
    </main>

    <PieSitio />
  </div>
</template>
