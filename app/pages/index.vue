<!--
  La portada.

  Un portafolio tiene un solo trabajo: que quien llega sepa en treinta segundos
  quién eres y si le sirves. Esta portada hace eso y además REPARTE — porque a
  partir de aquí hay tres caminos y no son el mismo:

    · quien contrata para un puesto  →  /contratame
    · quien tiene un proyecto        →  /servicios
    · quien solo quiere ver trabajo  →  /portafolio

  El «sobre mí» vive aquí, integrado, y no en su propia página. Una página
  «Acerca de» es donde va el texto que nadie sabe dónde poner; puesta en la
  portada, entre lo que haces y lo que has hecho, ese mismo texto se lee.
-->
<script setup lang="ts">
import { busco } from '~/data/contratame'
import { metaSocial, personaJsonLd } from '~/data/og'
import { perfil } from '~/data/perfil'
import { proyectos } from '~/data/proyectos'
import { urlCanonica } from '~/data/rutas'
import { sitio } from '~/data/sitio'
import { stack } from '~/data/stack'

const descripcion = perfil.resumen
const destacados = proyectos.slice(0, 2)

useHead({ title: `${perfil.nombre} · ${perfil.titular}` })
useSeoMeta(
  metaSocial({
    titulo: `${perfil.nombre} · ${perfil.titular}`,
    descripcion,
    ruta: '/',
    tipo: 'website',
  }),
)

useHead({
  link: [{ rel: 'canonical', href: urlCanonica('/') }],
  script: [
    {
      type: 'application/ld+json',
      // EL ÚNICO nodo `Person` del sitio, y va aquí porque la raíz es donde «vive»
      // la persona. Había dos, en esta página y en /contratame, con `url` y campos
      // distintos: dos descripciones de la misma persona que ya habían divergido.
      // Un buscador que lea las dos no sabe cuál creer, y el `sameAs` —que es lo
      // que de verdad rinde, porque enlaza el nombre con los perfiles— quedaba a
      // medias en las dos.
      innerHTML: JSON.stringify(
        personaJsonLd({
          descripcion,
          sabeDe: stack.flatMap((g) => g.items),
          busca: busco.modalidad,
        }),
      ),
    },
  ],
})
</script>

<template>
  <div>
    <!-- ═══════════════════ quién ═══════════════════ -->
    <header class="mx-auto flex w-full max-w-6xl flex-col justify-center px-5 py-16 sm:px-8 sm:py-24">
      <div class="flex items-center gap-6 sm:gap-8">
        <!-- El único momento orquestado del sitio: el glifo se dibuja al llegar. -->
        <GlifoX animar class="w-16 shrink-0 text-aqua sm:w-24" />
        <div class="h-16 w-px bg-filete sm:h-24" />
        <div>
          <p class="etiqueta etiqueta-señal">identity://enerby</p>
          <p class="mt-2 font-mono text-sm text-muted sm:text-base">{{ perfil.ubicacion }}</p>
        </div>
      </div>

      <Revelar :i="1">
        <h1 class="titular mt-12">{{ perfil.nombre }}</h1>
      </Revelar>

      <Revelar :i="2">
        <p class="mt-4 font-mono text-base text-aqua sm:text-lg">{{ perfil.titular }}</p>
      </Revelar>

      <Revelar :i="3">
        <p class="medida mt-8 text-lg leading-relaxed text-light/82 sm:text-xl">
          {{ perfil.resumen }}
        </p>
      </Revelar>

      <Revelar :i="4">
        <div class="mt-10 flex flex-wrap items-center gap-3">
          <Boton a="/portafolio" tipo="señal">Ver el trabajo</Boton>
          <Boton a="/contratame">Contratarme</Boton>
        </div>
      </Revelar>

      <Revelar :i="5">
        <p class="mt-10 flex flex-wrap items-center gap-x-3 gap-y-2 font-mono text-xs text-muted">
          <span>{{ perfil.disponibilidad }}</span>
          <span class="text-filete">·</span>
          <NuxtLink to="/cv" class="border-b border-filete pb-0.5 text-azul transition-colors duration-200 hover:border-aqua hover:text-aqua">
            currículum completo
          </NuxtLink>
        </p>
      </Revelar>
    </header>

    <!-- ═══════════════════ a dónde vas ═══════════════════ -->
    <Seccion clave="01 · por dónde empezar" titulo="Tres caminos, y no son el mismo.">
      <p class="medida mb-10 text-muted">
        Depende de a qué has venido. Cada página está escrita para una sola de estas tres
        personas, así que ninguna te hace leer lo que no te toca.
      </p>

      <div class="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        <Revelar :i="0" class="h-full">
          <TarjetaAccion
            icono="carpeta"
            clave="work"
            titulo="Portafolio"
            a="/portafolio"
            para="quien quiere ver trabajo"
          >
            Todo lo que he construido, con el problema que resolvía delante de la tecnología
            con la que se hizo.
          </TarjetaAccion>
        </Revelar>

        <Revelar :i="1" class="h-full">
          <TarjetaAccion
            icono="persona"
            clave="hire"
            titulo="Contrátame"
            a="/contratame"
            para="empresas que contratan"
          >
            Cómo me comporto dentro de un equipo, qué busco y qué no encaja conmigo. Dicho
            antes de la primera entrevista.
          </TarjetaAccion>
        </Revelar>

        <Revelar :i="2" class="h-full">
          <TarjetaAccion
            icono="brujula"
            clave="services"
            titulo="Servicios"
            a="/servicios"
            para="quien tiene un proyecto"
          >
            Qué puedo construirte, qué recibes exactamente y cómo trabajo desde la primera
            conversación hasta las llaves.
          </TarjetaAccion>
        </Revelar>

        <Revelar v-if="sitio.recursos.activo" :i="3" class="h-full">
          <TarjetaAccion icono="nota" clave="notes" titulo="Recursos" a="/recursos" para="todos">
            Notas técnicas sobre lo que voy midiendo.
          </TarjetaAccion>
        </Revelar>
      </div>
    </Seccion>

    <!-- ═══════════════════ quién eres (el «sobre mí») ═══════════════════ -->
    <Seccion id="sobre" clave="02 · sobre mí" titulo="Cómo trabajo.">
      <div class="grid gap-12 lg:grid-cols-[1.35fr_1fr] lg:gap-16">
        <div class="flex flex-col gap-6">
          <Revelar v-for="(parrafo, i) in perfil.sobre" :key="i" :i="i">
            <p class="medida text-[1.02rem] leading-relaxed text-light/82">{{ parrafo }}</p>
          </Revelar>
        </div>

        <Revelar :i="2">
          <div class="panel p-7">
            <p class="etiqueta mb-5">de un vistazo</p>
            <dl class="flex flex-col divide-y divide-filete-suave">
              <div class="flex items-baseline justify-between gap-4 py-3 first:pt-0">
                <dt class="font-mono text-[0.72rem] tracking-wider text-muted">ubicación</dt>
                <dd class="text-right text-[0.93rem] text-light/85">{{ perfil.ubicacion }}</dd>
              </div>
              <div class="flex items-baseline justify-between gap-4 py-3">
                <dt class="font-mono text-[0.72rem] tracking-wider text-muted">estado</dt>
                <dd class="text-right text-[0.93rem] text-aqua">{{ perfil.disponibilidad }}</dd>
              </div>
              <div class="flex items-baseline justify-between gap-4 py-3">
                <dt class="font-mono text-[0.72rem] tracking-wider text-muted">piezas</dt>
                <dd class="text-right text-[0.93rem] text-light/85">
                  {{ proyectos.length }} en el portafolio
                </dd>
              </div>
              <div class="flex items-baseline justify-between gap-4 py-3 last:pb-0">
                <dt class="font-mono text-[0.72rem] tracking-wider text-muted">correo</dt>
                <dd class="text-right">
                  <Correo tamano="linea" />
                </dd>
              </div>
            </dl>
          </div>
        </Revelar>
      </div>

      <Revelar :i="3" class="mt-5">
        <BandaCV />
      </Revelar>
    </Seccion>

    <!-- ═══════════════════ qué has hecho ═══════════════════ -->
    <Seccion clave="03 · trabajo reciente" titulo="Dos piezas, y el resto en el portafolio.">
      <div class="grid gap-5 md:grid-cols-2">
        <Revelar v-for="(p, i) in destacados" :key="p.slug" :i="i" class="h-full">
          <TarjetaProyecto :proyecto="p" />
        </Revelar>
      </div>
      <div class="mt-8">
        <Boton a="/portafolio">Ver los {{ proyectos.length }} proyectos</Boton>
      </div>
    </Seccion>

    <!-- ═══════════════════ con qué ═══════════════════ -->
    <Seccion clave="04 · stack" titulo="Agrupado por para qué sirve.">
      <p class="medida mb-10 text-muted">
        Sin barras de porcentaje: nadie sabe contra qué se mide un «85 %». Cada nombre de esta
        lista está respaldado por alguno de los proyectos del portafolio.
      </p>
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

    <!-- ═══════════════════ cómo te escriben ═══════════════════ -->
    <Seccion clave="05 · contacto" titulo="Directo, sin formulario.">
      <p class="medida mb-8 text-muted">
        Un formulario añade un paso y un punto de fallo entre alguien que quiere escribirme y
        yo. El correo funciona desde hace cincuenta años.
      </p>
      <Revelar>
        <Correo />
      </Revelar>
      <div class="mt-10 flex flex-wrap gap-3 border-t border-filete-suave pt-8">
        <Boton a="/contratame">Si contratas, empieza aquí</Boton>
        <Boton a="/servicios">Si tienes un proyecto</Boton>
      </div>
    </Seccion>
  </div>
</template>
