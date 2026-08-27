<!--
  La página.

  Un portafolio tiene un solo trabajo: que quien contrata sepa, en treinta
  segundos, quién eres y si puedes hacer lo que necesita. Todo lo demás es
  decoración con coste.

  Por eso el orden es este y no otro:
    quién  →  qué has hecho  →  con qué  →  quién eres  →  cómo te escriben

  El trabajo va ANTES que la biografía a propósito. La biografía la lee quien ya
  decidió que le interesas; el trabajo es lo que provoca esa decisión.
-->
<script setup lang="ts">
import { perfil } from '~/data/perfil'
import { proyectos } from '~/data/proyectos'
import { urlCanonica } from '~/data/rutas'
import { stack } from '~/data/stack'

const descripcion = perfil.resumen

useSeoMeta({
  title: `${perfil.nombre} · ${perfil.titular}`,
  description: descripcion,
  ogTitle: `${perfil.nombre} · ${perfil.titular}`,
  ogDescription: descripcion,
  ogType: 'website',
  ogUrl: urlCanonica('/'),
  ogImage: `${perfil.sitio}/og.png`,
  ogImageWidth: 1200,
  ogImageHeight: 630,
  twitterCard: 'summary_large_image',
  twitterTitle: `${perfil.nombre} · ${perfil.titular}`,
  twitterDescription: descripcion,
  twitterImage: `${perfil.sitio}/og.png`,
})

useHead({
  link: [{ rel: 'canonical', href: urlCanonica('/') }],
  script: [
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Person',
        name: perfil.nombre,
        alternateName: perfil.alias,
        jobTitle: perfil.titular,
        description: descripcion,
        email: `mailto:${perfil.email}`,
        url: urlCanonica('/'),
        sameAs: perfil.enlaces.map((e) => e.href),
      }),
    },
  ],
})
</script>

<template>
  <div class="mx-auto w-full max-w-5xl px-5 sm:px-8">
    <!-- ═══════════ quién ═══════════ -->
    <header class="flex min-h-[88svh] flex-col justify-center py-20">
      <p class="etiqueta mb-10">identity://enerby</p>

      <div class="flex items-center gap-5 sm:gap-7">
        <GlifoX class="w-14 shrink-0 text-aqua sm:w-20" />
        <img
          src="/brand/wordmark-duotone.svg"
          alt="enerby"
          width="430"
          height="150"
          class="h-auto w-40 sm:w-56"
        >
      </div>

      <h1 class="mt-10 text-4xl sm:text-6xl">
        {{ perfil.nombre }}
      </h1>
      <p class="mt-2 font-mono text-base text-aqua sm:text-lg">
        {{ perfil.titular }}
      </p>

      <p class="medida mt-7 text-lg leading-relaxed text-light/85 sm:text-xl">
        {{ perfil.resumen }}
      </p>

      <div class="mt-10 flex flex-wrap items-center gap-3">
        <a
          href="#trabajo"
          class="border border-aqua bg-aqua px-5 py-3 font-mono text-xs uppercase tracking-[0.14em] text-ink transition-colors duration-150 hover:bg-light hover:border-light"
        >
          Ver trabajo
        </a>
        <a
          :href="`mailto:${perfil.email}`"
          class="border border-hair px-5 py-3 font-mono text-xs uppercase tracking-[0.14em] text-aqua transition-colors duration-150 hover:border-aqua hover:bg-aqua/5"
        >
          Escribirme
        </a>
      </div>

      <p class="mt-10 font-mono text-xs text-muted">
        {{ perfil.ubicacion }} · {{ perfil.disponibilidad }}
      </p>
    </header>

    <main id="contenido">
      <!-- ═══════════ qué has hecho ═══════════ -->
      <SeccionBloque id="trabajo" clave="01 · trabajo seleccionado" titulo="Cuatro piezas, no catorce.">
        <p class="medida mb-10 text-muted">
          Cada una dice qué problema resolvía antes de decir con qué se hizo. El código está
          abierto donde se pudo.
        </p>
        <div class="grid gap-5 md:grid-cols-2">
          <TarjetaProyecto v-for="p in proyectos" :key="p.slug" :proyecto="p" />
        </div>
      </SeccionBloque>

      <!-- ═══════════ con qué ═══════════ -->
      <SeccionBloque id="stack" clave="02 · stack" titulo="Agrupado por para qué sirve.">
        <p class="medida mb-10 text-muted">
          Sin barras de porcentaje: nadie sabe contra qué se mide un «85 %». Cada nombre de
          esta lista está respaldado por alguno de los proyectos de arriba.
        </p>
        <div class="grid gap-px border border-hair-soft bg-hair-soft sm:grid-cols-2">
          <div v-for="g in stack" :key="g.clave" class="bg-ink p-6">
            <p class="etiqueta mb-3">{{ g.clave }}</p>
            <h3 class="mb-4 text-lg">{{ g.titulo }}</h3>
            <ul class="flex flex-wrap gap-x-3 gap-y-1.5 font-mono text-xs text-muted">
              <li v-for="i in g.items" :key="i">{{ i }}</li>
            </ul>
          </div>
        </div>
      </SeccionBloque>

      <!-- ═══════════ quién eres ═══════════ -->
      <SeccionBloque id="sobre" clave="03 · sobre mí" titulo="Cómo trabajo.">
        <div class="medida space-y-5 text-light/85">
          <p v-for="(parrafo, i) in perfil.sobre" :key="i" class="leading-relaxed">
            {{ parrafo }}
          </p>
        </div>
      </SeccionBloque>

      <!-- ═══════════ cómo te escriben ═══════════ -->
      <SeccionBloque id="contacto" clave="04 · contacto" titulo="Directo, sin formulario.">
        <p class="medida mb-8 text-muted">
          Un formulario añade un paso y un punto de fallo. El correo funciona.
        </p>
        <a
          :href="`mailto:${perfil.email}`"
          class="inline-block border-b border-hair font-mono text-lg text-aqua transition-colors duration-150 hover:border-aqua sm:text-2xl"
        >
          {{ perfil.email }}
        </a>
        <ul class="mt-8 flex flex-wrap gap-x-8 gap-y-3 font-mono text-sm">
          <li v-for="e in perfil.enlaces" :key="e.href">
            <a
              :href="e.href"
              rel="noopener noreferrer"
              target="_blank"
              class="border-b border-hair text-muted transition-colors duration-150 hover:border-aqua hover:text-aqua"
            >
              {{ e.handle }}
            </a>
          </li>
        </ul>
      </SeccionBloque>
    </main>

    <footer class="flex flex-wrap items-center justify-between gap-4 border-t border-hair py-10 font-mono text-xs text-muted">
      <span>{{ perfil.nombre }} · {{ perfil.ubicacion }}</span>
      <span class="text-aqua">[x] / dev</span>
    </footer>
  </div>
</template>
