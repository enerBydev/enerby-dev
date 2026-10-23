<!--
  El pie.

  Repite la navegación porque quien llega al final de una página larga no va a
  subir hasta arriba para seguir: eso es fricción gratuita. Y repite el correo
  porque el final de una página es exactamente donde alguien decide escribir.

  La lista sale de `navegacion`, la misma que la cabecera. Si el interruptor de
  recursos se enciende, aparece en los dos sitios a la vez o en ninguno.
-->
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { perfil } from '~/data/perfil'
import { navegacion } from '~/data/sitio'

const anio = ref('')

onMounted(() => {
  anio.value = new Intl.DateTimeFormat('es-MX', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
  }).format(new Date())
})
</script>

<template>
  <footer class="mt-24 border-t border-filete-suave">
    <div class="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8">
      <div class="grid gap-12 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div class="flex items-center gap-3">
            <GlifoX class="w-8 shrink-0 text-aqua" />
            <span class="font-mono text-sm tracking-[0.2em] text-light">
              ener<span class="text-aqua">by</span>
            </span>
          </div>
          <p class="medida mt-5 max-w-sm text-[0.95rem] leading-relaxed text-muted">
            {{ perfil.titular }}. {{ perfil.ubicacion }}.
          </p>
          <div class="mt-6">
            <Correo tamano="linea" />
          </div>
        </div>

        <nav aria-label="Pie de página">
          <p class="etiqueta mb-4">navegar</p>
          <ul class="flex flex-col gap-2.5">
            <li v-for="e in navegacion" :key="e.a">
              <NuxtLink :to="e.a" class="enlace-pie">{{ e.texto }}</NuxtLink>
            </li>
          </ul>
        </nav>

        <div>
          <p class="etiqueta mb-4">encontrarme</p>
          <ul class="flex flex-col gap-2.5">
            <li v-for="l in perfil.enlaces" :key="l.href">
              <a :href="l.href" rel="noopener noreferrer" target="_blank" class="enlace-pie">
                {{ l.handle }}
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div
        class="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-filete-suave pt-8 font-mono text-[0.7rem] tracking-wider text-muted"
      >
        <span>© {{ anio || '2026' }} {{ perfil.nombre }}</span>
        <span class="text-aqua">[x] / dev</span>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.enlace-pie {
  font-size: 0.95rem;
  color: var(--color-muted);
  transition: color 180ms ease;
}
.enlace-pie:hover,
.enlace-pie:focus-visible {
  color: var(--color-aqua);
}
</style>
