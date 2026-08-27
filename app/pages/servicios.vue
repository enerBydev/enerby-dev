<!--
  Servicios: para quien llega con un proyecto y un presupuesto.

  El sitio de referencia lista catorce servicios y el efecto es el contrario del
  buscado: catorce cosas hechas a medias. Aquí hay seis, cada uno con entregable
  concreto, y eso se lee como un oficio.

  Al final va el proceso, no al principio: primero se mira si lo que haces es lo
  que necesito; solo entonces me interesa cómo lo haces.
-->
<script setup lang="ts">
import { perfil } from '~/data/perfil'
import { urlCanonica } from '~/data/rutas'
import { proceso, servicios } from '~/data/servicios'

const descripcion =
  'Sitios y aplicaciones web a medida, APIs e integraciones, automatización, rendimiento e infraestructura. Con entregables concretos y el repositorio a tu nombre.'

useSeoMeta({
  title: 'Servicios',
  description: descripcion,
  ogTitle: `Servicios · ${perfil.alias}`,
  ogDescription: descripcion,
  ogType: 'website',
  ogUrl: urlCanonica('/servicios'),
  ogImage: `${perfil.sitio}/og.png`,
  twitterCard: 'summary_large_image',
})
useHead({ link: [{ rel: 'canonical', href: urlCanonica('/servicios') }] })
</script>

<template>
  <div>
    <EncabezadoPagina
      clave="services://catalogo"
      titulo="Seis cosas, hechas enteras."
      para="clientes con un proyecto"
    >
      Cada servicio dice lo que recibes, no la tecnología con la que se hace. La tecnología es
      asunto mío; el entregable es tuyo, y también lo es el repositorio.
    </EncabezadoPagina>

    <Seccion clave="01 · catálogo" titulo="">
      <div class="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        <Revelar v-for="(s, i) in servicios" :key="s.clave" :i="i % 3" class="h-full">
          <TarjetaServicio :servicio="s" />
        </Revelar>
      </div>
    </Seccion>

    <Seccion clave="02 · cómo trabajo" titulo="Cuatro tiempos, y el segundo es el importante.">
      <p class="medida mb-10 text-muted">
        El 90 % de los proyectos que se tuercen se tuercen en el alcance, no en el código. Por
        eso el documento del paso 02 no es burocracia: es la pieza que evita la conversación
        incómoda del final.
      </p>

      <ol class="grid gap-px border border-filete-suave bg-filete-suave md:grid-cols-2">
        <Revelar
          v-for="(p, i) in proceso"
          :key="p.n"
          como="li"
          :i="i % 2"
          class="bg-panel p-7 sm:p-8"
        >
          <div class="flex items-baseline gap-4">
            <span class="font-mono text-sm text-aqua">{{ p.n }}</span>
            <h3 class="text-xl font-light tracking-tight text-light">{{ p.titulo }}</h3>
          </div>
          <p class="mt-3 text-[0.95rem] leading-relaxed text-muted">{{ p.texto }}</p>
        </Revelar>
      </ol>
    </Seccion>

    <Seccion clave="03 · lo que no hago" titulo="Y también conviene decirlo.">
      <ul class="flex flex-col gap-4">
        <Revelar
          v-for="(t, i) in [
            'No trabajo con clientes cautivos. El repositorio, el dominio y los accesos quedan a tu nombre desde el primer día, y documentados para que otra persona pueda continuar.',
            'No monto sitios sobre plantillas de mercado con quince plugins. Se rompen en la primera actualización y el arreglo cuesta más que haberlo hecho bien.',
            'No prometo posiciones en buscadores. Hago lo que sí depende de mí —estructura, velocidad, accesibilidad, datos correctos— y eso se puede medir.',
            'No empiezo sin alcance escrito. Ni siquiera en proyectos pequeños: sobre todo en proyectos pequeños.',
          ]"
          :key="i"
          como="li"
          :i="i"
          class="grid grid-cols-[1.5rem_1fr] gap-4 text-[0.98rem] leading-relaxed text-light/75"
        >
          <svg viewBox="0 0 20 20" aria-hidden="true" class="mt-2 w-4 shrink-0 text-azul">
            <path
              d="M4 4 L16 16 M16 4 L4 16"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            />
          </svg>
          <span>{{ t }}</span>
        </Revelar>
      </ul>
    </Seccion>

    <Seccion id="hablar" clave="04 · empezar" titulo="La primera conversación es media hora.">
      <p class="medida mb-8 text-muted">
        Cuéntame qué problema hay, qué has probado ya y qué pasa si no se resuelve. Salgo de
        ahí sabiendo si soy la persona adecuada; si no lo soy, te lo digo y te ahorro el
        presupuesto.
      </p>
      <div class="flex flex-wrap gap-3">
        <Boton :a="`mailto:${perfil.email}?subject=Proyecto`" tipo="señal">
          Escribir sobre un proyecto
        </Boton>
        <Boton a="/portafolio">Ver trabajo antes</Boton>
      </div>
    </Seccion>
  </div>
</template>
