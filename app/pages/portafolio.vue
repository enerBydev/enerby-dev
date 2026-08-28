<!--
  El portafolio: todas las piezas.

  A diferencia de la portada, aquí no hay recorte. Quien llega a esta página ya
  decidió que quiere mirar, y esconderle la mitad para «no abrumar» es tratarle
  como si no supiera lo que ha venido a hacer.
-->
<script setup lang="ts">
import { perfil } from '~/data/perfil'
import { proyectos } from '~/data/proyectos'
import { urlCanonica } from '~/data/rutas'

const descripcion =
  'Proyectos de Rene Mendoza: servicios y herramientas de sistemas en Rust, aplicaciones web en Nuxt e infraestructura en Cloudflare, Google Cloud y Railway. Cada uno con el problema que resolvía.'

useSeoMeta({
  title: 'Portafolio',
  description: descripcion,
  ogTitle: `Portafolio · ${perfil.alias}`,
  ogDescription: descripcion,
  ogType: 'website',
  ogUrl: urlCanonica('/portafolio'),
  ogImage: `${perfil.sitio}/og.png`,
  twitterCard: 'summary_large_image',
})
useHead({ link: [{ rel: 'canonical', href: urlCanonica('/portafolio') }] })

// Un índice de lo que hay, contado de los datos y no escrito a mano: una cifra
// escrita a mano se queda vieja en cuanto se añade una pieza, y nadie lo nota.
const enCurso = proyectos.filter((p) => p.estado === 'activo').length
const entregados = proyectos.filter((p) => p.estado === 'entregado').length
</script>

<template>
  <div>
    <EncabezadoPagina clave="work://todo" titulo="El trabajo, sin recortar." para="todos">
      Cada pieza dice qué problema resolvía antes de decir con qué se hizo. Eso es lo que
      separa «usé estas tecnologías» de «resolví esto». El código está abierto donde se pudo.
    </EncabezadoPagina>

    <section class="mx-auto w-full max-w-6xl px-5 sm:px-8">
      <Revelar>
        <dl
          class="grid grid-cols-2 gap-px border border-filete-suave bg-filete-suave sm:grid-cols-4"
        >
          <div class="bg-panel px-5 py-4">
            <dt class="etiqueta">piezas</dt>
            <dd class="mt-1 font-mono text-2xl text-aqua">{{ proyectos.length }}</dd>
          </div>
          <div class="bg-panel px-5 py-4">
            <dt class="etiqueta">en curso</dt>
            <dd class="mt-1 font-mono text-2xl text-light">{{ enCurso }}</dd>
          </div>
          <div class="bg-panel px-5 py-4">
            <dt class="etiqueta">entregadas</dt>
            <dd class="mt-1 font-mono text-2xl text-light">{{ entregados }}</dd>
          </div>
          <div class="bg-panel px-5 py-4">
            <dt class="etiqueta">con código abierto</dt>
            <dd class="mt-1 font-mono text-2xl text-light">
              {{ proyectos.filter((p) => p.repo).length }}
            </dd>
          </div>
        </dl>
      </Revelar>

      <Revelar :i="1" class="mt-5 block">
        <BandaCV :nivel="2" />
      </Revelar>
    </section>

    <Seccion clave="piezas" titulo="" titulo-oculto="Las piezas">
      <div class="grid gap-5 md:grid-cols-2">
        <Revelar v-for="(p, i) in proyectos" :key="p.slug" :i="i % 2" class="h-full">
          <TarjetaProyecto :proyecto="p" />
        </Revelar>
      </div>
    </Seccion>

    <Seccion clave="siguiente" titulo="¿Y si lo que buscas no está aquí?">
      <p class="medida mb-8 text-muted">
        Este portafolio muestra lo que puedo enseñar. Hay trabajo bajo acuerdo de
        confidencialidad que no aparece; si lo que necesitas se parece a algo que no ves,
        pregúntalo y te cuento lo que pueda contar.
      </p>
      <Revelar>
        <Correo />
      </Revelar>
      <div class="mt-10 border-t border-filete-suave pt-8">
        <Boton a="/servicios">Ver qué construyo por encargo</Boton>
      </div>
    </Seccion>
  </div>
</template>
