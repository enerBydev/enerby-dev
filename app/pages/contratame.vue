<!--
  Contrátame: para empresas que contratan.

  No es la página de servicios con otro título. A un cliente le importa qué recibe
  y cuándo; a quien contrata le importa cómo te comportas dentro de un equipo
  durante dos años. Por eso aquí no hay entregables: hay evidencias de conducta,
  lo que busco, lo que NO encaja, y las tres preguntas que siempre salen —
  respondidas antes de la primera llamada.

  Decir en voz alta lo que no encaja parece que resta y suma: quien se descarta
  leyendo esto es alguien con quien la entrevista habría ido mal igual, dos
  semanas más tarde.
-->
<script setup lang="ts">
import { busco, evidencias, preguntas } from '~/data/contratame'
import { perfil } from '~/data/perfil'
import { urlCanonica } from '~/data/rutas'
import { stack } from '~/data/stack'

const descripcion =
  'Rene Mendoza, desarrollador full-stack. Disponible para remoto a jornada completa. Cómo trabajo dentro de un equipo, qué busco y qué no encaja.'

useSeoMeta({
  title: 'Contrátame',
  description: descripcion,
  ogTitle: `Contrátame · ${perfil.alias}`,
  ogDescription: descripcion,
  ogType: 'profile',
  ogUrl: urlCanonica('/contratame'),
  ogImage: `${perfil.sitio}/og.png`,
  twitterCard: 'summary_large_image',
})
useHead({
  link: [{ rel: 'canonical', href: urlCanonica('/contratame') }],
  script: [
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Person',
        name: perfil.nombre,
        jobTitle: perfil.titular,
        email: `mailto:${perfil.email}`,
        url: urlCanonica('/contratame'),
        seeks: { '@type': 'Demand', name: busco.modalidad },
        knowsLanguage: ['es', 'en'],
        knowsAbout: stack.flatMap((g) => g.items),
      }),
    },
  ],
})

const ficha = [
  { k: 'modalidad', v: busco.modalidad },
  { k: 'zona', v: busco.zona },
  { k: 'idiomas', v: busco.idiomas },
  { k: 'arranque', v: busco.arranque },
]
</script>

<template>
  <div>
    <EncabezadoPagina
      clave="hire://perfil"
      titulo="Lo que se lleva un equipo."
      para="empresas que contratan"
    >
      Todo lo que hay debajo apunta a algo comprobable en el portafolio. Si algo de esto no
      se puede verificar, no debería estar escrito.
    </EncabezadoPagina>

    <!-- La ficha rápida arriba del todo: quien filtra currículums decide aquí. -->
    <section class="mx-auto w-full max-w-6xl px-5 sm:px-8">
      <Revelar>
        <dl class="grid gap-px border border-filete-suave bg-filete-suave sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="f in ficha" :key="f.k" class="bg-panel px-6 py-5">
            <dt class="etiqueta">{{ f.k }}</dt>
            <dd class="mt-2 text-[0.95rem] leading-snug text-light/88">{{ f.v }}</dd>
          </div>
        </dl>
      </Revelar>
    </section>

    <Seccion clave="01 · evidencias" titulo="Cuatro cosas, y dónde comprobarlas.">
      <div class="grid gap-5 md:grid-cols-2">
        <Revelar
          v-for="(e, i) in evidencias"
          :key="e.clave"
          :i="i % 2"
          class="grupo-icono panel flex flex-col gap-5 p-7 sm:p-8"
        >
          <div class="flex items-start justify-between gap-4">
            <Icono :nombre="e.icono" class="w-16 text-azul" />
            <span class="etiqueta">{{ e.clave }}</span>
          </div>
          <h3 class="text-xl font-light tracking-tight text-light sm:text-2xl">{{ e.titulo }}</h3>
          <p class="text-[0.96rem] leading-relaxed text-light/75">{{ e.texto }}</p>
        </Revelar>
      </div>
    </Seccion>

    <Seccion clave="02 · encaje" titulo="Dónde encajo, y dónde no.">
      <div class="grid gap-5 lg:grid-cols-2">
        <Revelar class="panel border-l-2 border-l-senal p-7 sm:p-8">
          <p class="etiqueta etiqueta-señal mb-4">encaja</p>
          <p class="text-[1.02rem] leading-relaxed text-light/85">{{ busco.equipo }}</p>
        </Revelar>
        <Revelar :i="1" class="panel border-l-2 border-l-filete p-7 sm:p-8">
          <p class="etiqueta mb-4">no encaja</p>
          <p class="text-[1.02rem] leading-relaxed text-muted">{{ busco.noEncaja }}</p>
        </Revelar>
      </div>
    </Seccion>

    <Seccion clave="03 · stack" titulo="Con qué llego.">
      <div class="grid gap-px border border-filete-suave bg-filete-suave sm:grid-cols-2 lg:grid-cols-4">
        <Revelar v-for="(g, i) in stack" :key="g.clave" :i="i" class="bg-panel p-6">
          <p class="etiqueta mb-3">{{ g.clave }}</p>
          <h3 class="mb-4 text-lg font-light text-light">{{ g.titulo }}</h3>
          <ul class="flex flex-wrap gap-x-3 gap-y-1.5 font-mono text-xs text-muted">
            <li v-for="it in g.items" :key="it">{{ it }}</li>
          </ul>
        </Revelar>
      </div>
    </Seccion>

    <Seccion clave="04 · lo que siempre preguntan" titulo="Respondido de antemano.">
      <div class="flex flex-col gap-px border border-filete-suave bg-filete-suave">
        <Revelar
          v-for="(q, i) in preguntas"
          :key="q.p"
          :i="i"
          class="bg-panel p-7 sm:p-8"
        >
          <h3 class="text-lg font-light tracking-tight text-aqua sm:text-xl">{{ q.p }}</h3>
          <p class="medida mt-3 text-[0.98rem] leading-relaxed text-light/78">{{ q.r }}</p>
        </Revelar>
      </div>
    </Seccion>

    <Seccion id="escribir" clave="05 · siguiente paso" titulo="Escríbeme y dime qué necesitas.">
      <p class="medida mb-8 text-muted">
        Con el puesto, el equipo y lo que hay que construir. Respondo aunque la respuesta sea
        que no encajo; dejar un correo sin contestar es la forma más barata de quedar mal.
      </p>

      <Revelar>
        <a
          :href="`mailto:${perfil.email}?subject=Oportunidad`"
          class="inline-block break-all border-b border-filete font-mono text-xl text-aqua transition-colors duration-200 hover:border-aqua sm:text-3xl"
        >{{ perfil.email }}</a>
      </Revelar>

      <ul class="mt-8 flex flex-wrap gap-x-8 gap-y-3 font-mono text-sm">
        <li v-for="e in perfil.enlaces" :key="e.href">
          <a
            :href="e.href"
            rel="noopener noreferrer"
            target="_blank"
            class="inline-flex items-center gap-2 border-b border-filete pb-0.5 text-muted transition-colors duration-200 hover:border-aqua hover:text-aqua"
          >
            {{ e.handle }}
            <Icono nombre="externo" :contenedor="false" class="w-3.5" />
          </a>
        </li>
      </ul>
    </Seccion>
  </div>
</template>
