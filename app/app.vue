<!--
  Raíz de la aplicación.

  Un enlace de salto al contenido antes que nada: invisible hasta que alguien
  navega con teclado, y entonces es lo primero que recibe el foco. Cuesta cuatro
  líneas y es la diferencia entre una web navegable y una que no lo es.
-->
<script setup lang="ts">
import { perfil } from '~/data/perfil'

useHead({
  titleTemplate: (t) => (t ? `${t} · ${perfil.alias}` : `${perfil.nombre} · ${perfil.titular}`),
})
</script>

<template>
  <div class="min-h-screen">
    <a
      href="#contenido"
      class="etiqueta sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:border focus:border-aqua focus:bg-ink focus:px-4 focus:py-2"
    >
      saltar al contenido
    </a>

    <Reticula />
    <NuxtPage />
  </div>
</template>
