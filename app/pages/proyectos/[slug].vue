<!--
  Ficha de proyecto.
  Existe para quien ya se interesó por la tarjeta y quiere el detalle: qué
  problema había, qué hice yo, y dónde comprobarlo. Nada más.
-->
<script setup lang="ts">
import { perfil } from '~/data/perfil'
import { proyectoPorSlug } from '~/data/proyectos'
import { urlCanonica } from '~/data/rutas'

const route = useRoute()

// 404 real, no una página vacía que devuelve 200: un buscador necesita el código.
// `createError(..., fatal: true)` no devuelve nunca, pero TypeScript no lo sabe, así
// que la comprobación se escribe como función que devuelve `never`: así el compilador
// estrecha el tipo solo y no hace falta un aserto `!` que apaga el chequeo.
function noEncontrado(): never {
  throw createError({ statusCode: 404, statusMessage: 'Proyecto no encontrado', fatal: true })
}

const p = proyectoPorSlug(String(route.params.slug)) ?? noEncontrado()

useSeoMeta({
  title: p.nombre,
  description: p.resumen,
  ogTitle: `${p.nombre} · ${perfil.alias}`,
  ogDescription: p.resumen,
  ogType: 'article',
  ogUrl: urlCanonica(`/proyectos/${p.slug}`),
  ogImage: `${perfil.sitio}/og.png`,
  twitterCard: 'summary_large_image',
})

useHead({ link: [{ rel: 'canonical', href: urlCanonica(`/proyectos/${p.slug}`) }] })

// No hace falta declarar estas rutas para el prerrenderizado: `crawlLinks` está
// activo en nuxt.config y el índice enlaza a cada ficha, así que Nitro las
// descubre solo. Declararlas otra vez seria una segunda lista que se
// desincroniza.
</script>

<template>
  <div class="mx-auto w-full max-w-3xl px-5 sm:px-8">
    <header class="pt-16 sm:pt-24">
      <NuxtLink
        to="/#trabajo"
        class="etiqueta inline-block border-b border-transparent transition-colors duration-150 hover:border-aqua"
      >
        ← volver al trabajo
      </NuxtLink>

      <p class="etiqueta mt-12 text-muted">{{ p.clave }}</p>
      <h1 class="mt-3 text-4xl sm:text-5xl">{{ p.nombre }}</h1>
      <p class="medida mt-5 text-lg leading-relaxed text-light/85">{{ p.resumen }}</p>

      <div class="mt-8 flex flex-wrap gap-3">
        <a
          v-if="p.demo"
          :href="p.demo"
          rel="noopener noreferrer"
          target="_blank"
          class="border border-aqua bg-aqua px-4 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-ink transition-colors duration-150 hover:border-light hover:bg-light"
        >
          Ver en vivo
        </a>
        <a
          v-if="p.repo"
          :href="p.repo"
          rel="noopener noreferrer"
          target="_blank"
          class="border border-hair px-4 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-aqua transition-colors duration-150 hover:border-aqua hover:bg-aqua/5"
        >
          Código
        </a>
      </div>
    </header>

    <main id="contenido" class="py-14 sm:py-20">
      <section class="mb-14">
        <p class="etiqueta mb-4 flex items-center gap-4">
          <span>el problema</span>
          <span class="h-px flex-1 bg-hair" />
        </p>
        <p class="medida leading-relaxed text-light/85">{{ p.problema }}</p>
      </section>

      <section class="mb-14">
        <p class="etiqueta mb-4 flex items-center gap-4">
          <span>qué hice</span>
          <span class="h-px flex-1 bg-hair" />
        </p>
        <ul class="medida space-y-3">
          <li
            v-for="(a, i) in p.aporte"
            :key="i"
            class="grid grid-cols-[1.25rem_1fr] leading-relaxed text-light/85"
          >
            <span class="font-mono text-aqua">—</span>
            <span>{{ a }}</span>
          </li>
        </ul>
      </section>

      <section>
        <p class="etiqueta mb-4 flex items-center gap-4">
          <span>stack</span>
          <span class="h-px flex-1 bg-hair" />
        </p>
        <ul class="flex flex-wrap gap-x-4 gap-y-2 font-mono text-sm text-muted">
          <li v-for="t in p.stack" :key="t">{{ t }}</li>
        </ul>
      </section>
    </main>

    <footer class="flex flex-wrap items-center justify-between gap-4 border-t border-hair py-10 font-mono text-xs text-muted">
      <NuxtLink to="/" class="transition-colors duration-150 hover:text-aqua">
        {{ perfil.nombre }}
      </NuxtLink>
      <span class="text-aqua">[x] / dev</span>
    </footer>
  </div>
</template>
