<!--
  La tarjeta de acceso de la portada: lleva a una de las otras páginas.

  El enlace cubre toda la tarjeta con un ::after en vez de envolverla, para que
  el área de clic sea grande sin anidar enlaces dentro de un enlace — que rompe
  la navegación por teclado y confunde al lector de pantalla.

  Lleva `grupo-icono`, que es lo que hace que los corchetes del icono se abran al
  pasar el ratón por CUALQUIER parte de la tarjeta, no solo por el icono.
-->
<script setup lang="ts">
defineProps<{ icono: string; clave: string; titulo: string; a: string; para?: string }>()
</script>

<template>
  <article class="grupo-icono panel flex h-full flex-col gap-5 p-7 sm:p-8">
    <div class="flex items-start justify-between gap-4">
      <Icono :nombre="icono" class="w-14 text-azul transition-colors duration-300 sm:w-16" />
      <span translate="no" class="etiqueta">{{ clave }}</span>
    </div>

    <div>
      <h3 class="text-2xl font-light tracking-tight text-light">
        <NuxtLink :to="a" class="after:absolute after:inset-0 after:content-['']">
          {{ titulo }}
        </NuxtLink>
      </h3>
      <p v-if="para" class="etiqueta mt-1.5">para {{ para }}</p>
    </div>

    <p class="text-[0.97rem] leading-relaxed text-muted">
      <slot />
    </p>

    <span class="mt-auto flex items-center gap-2.5 pt-2 font-mono text-[0.7rem] uppercase tracking-[0.15em] text-aqua">
      <span>entrar</span>
      <Icono nombre="flecha" :contenedor="false" class="w-4 flecha" />
    </span>
  </article>
</template>

<style scoped>
.flecha {
  transition: transform 240ms cubic-bezier(0.22, 0.68, 0.28, 1);
}
.panel:hover .flecha,
.panel:focus-within .flecha {
  transform: translateX(5px);
}
@media (prefers-reduced-motion: reduce) {
  .flecha {
    transition: none;
  }
  .panel:hover .flecha {
    transform: none;
  }
}
</style>
