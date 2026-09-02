<!--
  El armazón de todas las páginas: fondo, cabecera fija, contenido y pie.

  El enlace de salto va antes que nada. Es invisible hasta que alguien navega con
  teclado, y entonces es lo primero que recibe el foco. Cuesta cuatro líneas y es
  la diferencia entre una web navegable y una que obliga a tabular veinte veces
  por la navegación en cada página.

  El `pt` del main compensa la cabecera fija: sin él, el primer titular de cada
  página nace debajo del cristal.
-->
<script setup lang="ts">
/**
 * Las fuentes del SITIO, precargadas aquí y no en la configuración global.
 *
 * Una lista global no puede acertar en dos documentos distintos: `/cv/` usa este
 * mismo `head` y no pinta la ligera, así que precargaba 8,5 KB que acababan en
 * estado `unloaded` mientras dejaba para después la única que se ve al abrir la
 * hoja. Cada layout precarga lo suyo y el problema desaparece por construcción.
 *
 * Las tres son críticas para el primer pintado del sitio: la ligera y la normal
 * componen los titulares, y la mono, las etiquetas.
 */
useHead({
  link: [
    {
      rel: 'preload',
      as: 'font',
      type: 'font/woff2',
      href: '/fonts/jost-300.woff2',
      crossorigin: '',
    },
    {
      rel: 'preload',
      as: 'font',
      type: 'font/woff2',
      href: '/fonts/jost-400.woff2',
      crossorigin: '',
    },
    {
      rel: 'preload',
      as: 'font',
      type: 'font/woff2',
      href: '/fonts/jbmono-400.woff2',
      crossorigin: '',
    },
  ],
})
</script>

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

    <!-- Se monta en cliente y solo si el navegador puede traducir: en el HTML
         que se indexa no deja ni un byte. Ver su cabecera. -->
    <Cortesia />
  </div>
</template>
