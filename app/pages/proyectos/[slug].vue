<!--
  Ficha de proyecto.

  Para quien ya se interesó por la tarjeta y quiere el detalle: qué problema
  había, qué hice yo, y dónde comprobarlo. Nada más.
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
  throw createError({ statusCode: 404, message: 'Proyecto no encontrado', fatal: true })
}

const p = proyectoPorSlug(String(route.params.slug)) ?? noEncontrado()

const volver = useVolver({ reserva: '/portafolio', etiquetaReserva: 'volver al portafolio' })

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
// activo y el portafolio enlaza a cada ficha, así que Nitro las descubre solo.
// Declararlas otra vez sería una segunda lista que se desincroniza.
const etiquetaEstado = { activo: 'en curso', entregado: 'entregado', archivado: 'archivado' }[
  p.estado
]
</script>

<template>
  <div class="mx-auto w-full max-w-4xl px-5 sm:px-8">
    <header class="pb-14 pt-10 sm:pt-16">
      <Revelar>
        <NuxtLink
          :to="volver.destino.value"
          class="etiqueta group inline-flex items-center gap-2.5"
          @click="volver.alPulsar"
        >
          <Icono
            nombre="flecha"
            :contenedor="false"
            class="w-4 rotate-180 transition-transform duration-200 group-hover:-translate-x-1"
          />
          {{ volver.texto.value }}
        </NuxtLink>
      </Revelar>

      <Revelar :i="1">
        <p class="etiqueta etiqueta-señal mt-12">{{ p.clave }}</p>
        <h1 class="titular mt-4">{{ p.nombre }}</h1>
      </Revelar>

      <Revelar :i="2">
        <p class="medida mt-6 text-lg leading-relaxed text-light/82">{{ p.resumen }}</p>
      </Revelar>

      <Revelar :i="3">
        <p class="mt-6 font-mono text-xs tracking-wider text-muted">
          {{ etiquetaEstado }} · {{ p.anio }}
        </p>
        <div class="mt-7 flex flex-wrap gap-3">
          <Boton v-if="p.demo" :a="p.demo" tipo="señal">Ver en vivo</Boton>
          <Boton v-if="p.repo" :a="p.repo">Código</Boton>
        </div>
      </Revelar>
    </header>

    <div class="pb-8">
      <section class="mb-14">
        <Revelar>
          <p class="etiqueta mb-4 flex items-center gap-4">
            <span>el problema</span>
            <span class="h-px flex-1 bg-filete-suave" />
          </p>
          <p class="medida leading-relaxed text-light/82">{{ p.problema }}</p>
        </Revelar>
      </section>

      <section class="mb-14">
        <Revelar>
          <p class="etiqueta mb-5 flex items-center gap-4">
            <span>qué hice</span>
            <span class="h-px flex-1 bg-filete-suave" />
          </p>
        </Revelar>
        <ul class="medida flex flex-col gap-4">
          <Revelar
            v-for="(a, i) in p.aporte"
            :key="i"
            como="li"
            :i="i"
            class="grid grid-cols-[1.1rem_1fr] gap-4 leading-relaxed text-light/82"
          >
            <svg viewBox="0 0 10 10" aria-hidden="true" class="mt-[0.62rem] w-3 shrink-0 text-aqua">
              <path d="M0 5 H10" stroke="currentColor" stroke-width="1.6" />
            </svg>
            <span>{{ a }}</span>
          </Revelar>
        </ul>
      </section>

      <section class="mb-16">
        <Revelar>
          <p class="etiqueta mb-4 flex items-center gap-4">
            <span>stack</span>
            <span class="h-px flex-1 bg-filete-suave" />
          </p>
          <ul class="flex flex-wrap gap-x-4 gap-y-2 font-mono text-sm text-muted">
            <li v-for="t in p.stack" :key="t">{{ t }}</li>
          </ul>
        </Revelar>
      </section>

      <Revelar class="panel flex flex-wrap items-center justify-between gap-6 p-7 sm:p-8">
        <div>
          <p class="etiqueta mb-2">siguiente</p>
          <p class="text-lg font-light text-light">¿Quieres algo parecido?</p>
        </div>
        <div class="flex flex-wrap gap-3">
          <Boton a="/servicios" tipo="señal">Servicios</Boton>
          <Boton a="/contratame">Contratarme</Boton>
        </div>
      </Revelar>
    </div>
  </div>
</template>
