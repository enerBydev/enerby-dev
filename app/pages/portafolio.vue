<!--
  El portafolio: todas las piezas.

  A diferencia de la portada, aquí no hay recorte. Quien llega a esta página ya
  decidió que quiere mirar, y esconderle la mitad para «no abrumar» es tratarle
  como si no supiera lo que ha venido a hacer.
-->
<script setup lang="ts">
import { perfil } from '~/data/perfil'
import type { CategoriaProyecto } from '~/data/proyectos'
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

/**
 * Las mitades del oficio, cada una con su rótulo.
 *
 * ═══ POR QUÉ UN `Record` Y NO UN ARRAY LITERAL ═══
 *
 * Porque un array no está atado al tipo. Con la primera versión —dos objetos
 * escritos a mano— añadir una categoría a `CategoriaProyecto` sin tocar este
 * archivo compilaba, pasaba las 145 pruebas y pasaba el recorrido… y las piezas de
 * la categoría nueva **desaparecían de la página** mientras el contador seguía
 * diciendo cuántas había. Medido por una revisión, y era exactamente el defecto que
 * este archivo dice evitar.
 *
 * Con un `Record<CategoriaProyecto, …>` el compilador exige la entrada nueva y
 * `just typecheck` se pone rojo en la línea que hay que editar. Eso no se rodea.
 *
 * El criterio vive en `CategoriaProyecto`, no aquí: ¿lo abre una persona en un
 * navegador, o lo consume otro programa?
 *
 * Un grupo VACÍO no se pinta. Con cinco piezas el reparto sale desigual, y una
 * cabecera de sección sobre una lista vacía es peor que no dividir: anuncia algo
 * que no está. La categoría se edita desde el panel, así que el reparto puede
 * cambiar sin tocar una línea de código.
 */
const ROTULOS: Record<CategoriaProyecto, { titulo: string; entradilla: string }> = {
  software: {
    titulo: 'Desarrollo de software',
    entradilla:
      'Servicios, herramientas y binarios. Lo que consume otro programa, el sistema o la red.',
  },
  web: {
    titulo: 'Desarrollo web',
    entradilla: 'Lo que una persona abre en un navegador.',
  },
}

const grupos = (Object.keys(ROTULOS) as CategoriaProyecto[])
  .map((clave) => ({
    clave,
    ...ROTULOS[clave],
    piezas: proyectos.filter((p) => p.categoria === clave),
  }))
  .filter((g) => g.piezas.length > 0)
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

    <!--
      El `id` no es decoración: es lo que permite enlazar a un grupo concreto
      («mira mi trabajo de backend» → /portafolio#software) y lo que el recorrido
      usa para comprobar que la página agrupa de verdad.
    -->
    <Seccion v-for="g in grupos" :key="g.clave" :clave="g.clave" :id="g.clave" :titulo="g.titulo">
      <p class="mb-6 max-w-2xl text-[0.95rem] leading-relaxed text-muted">{{ g.entradilla }}</p>
      <div class="grid gap-5 md:grid-cols-2">
        <Revelar v-for="(p, i) in g.piezas" :key="p.slug" :i="i % 2" class="h-full">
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
