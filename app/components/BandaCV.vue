<!--
  La banda del CV: el currículum, expuesto donde se busca.

  Tres acciones y en este orden: primero VER —porque leerlo en el navegador no
  obliga a descargar nada y se ve igual que el papel—, después los dos PDF para
  quien tiene que subir un archivo a un portal de empleo.

  El PDF no es un documento aparte: es lo que un navegador imprime de /cv. Por eso
  no pueden divergir.
-->
<script setup lang="ts">
import { perfil } from '~/data/perfil'
</script>

<template>
  <div class="grupo-icono panel flex flex-col gap-6 p-7 sm:flex-row sm:items-center sm:gap-8 sm:p-8">
    <Icono nombre="nota" class="w-14 shrink-0 text-azul sm:w-16" />

    <div class="flex-1">
      <p class="etiqueta mb-2">currículum</p>
      <h3 class="text-xl font-light tracking-tight text-light sm:text-2xl">
        El CV completo, en dos idiomas.
      </h3>
      <p class="medida mt-2 text-[0.93rem] leading-relaxed text-muted">
        Trayectoria, formación y el detalle técnico que no cabe en esta web. Se lee en el
        navegador o se descarga en PDF; los dos son el mismo documento.
      </p>
    </div>

    <div class="flex shrink-0 flex-wrap items-center gap-3">
      <Boton a="/cv" tipo="señal">Ver el CV</Boton>
      <a :href="`${perfil.sitio}/cv/enerby-cv-es.pdf`" class="enlace-pdf" download>PDF ES</a>
      <a :href="`${perfil.sitio}/cv/enerby-cv-en.pdf`" class="enlace-pdf" download>PDF EN</a>
    </div>
  </div>
</template>

<style scoped>
.enlace-pdf {
  font-family: var(--font-mono);
  font-size: 0.7rem;
  letter-spacing: 0.14em;
  padding: 0.85rem 1rem;
  border: 1px solid var(--color-filete);
  color: var(--color-azul);
  transition:
    border-color 200ms ease,
    color 200ms ease;
}
.enlace-pdf:hover,
.enlace-pdf:focus-visible {
  border-color: var(--color-aqua);
  color: var(--color-aqua);
}
</style>
