<!--
  Recursos — la sección con interruptor.

  Vive detrás de `sitio.recursos.activo`. Cuando está apagado, esta ruta responde
  404 DE VERDAD, no una página vacía con código 200: si el contenido no existe,
  un buscador tiene que enterarse por el código de estado, que es el único canal
  que lee de forma fiable.

  Arranca apagada. Una sección de recursos con cero piezas dice algo de ti, y lo
  que dice no es bueno; es mejor que no exista hasta que haya qué leer.

  Cuando se encienda, las piezas irán en `app/data/recursos.ts` con la misma
  forma que `proyectos.ts` — datos tipados, no un CMS. Con menos de veinte
  artículos, un CMS es infraestructura que se administra a cambio de nada.
-->
<script setup lang="ts">
import { perfil } from '~/data/perfil'
import { urlCanonica } from '~/data/rutas'
import { sitio } from '~/data/sitio'

if (!sitio.recursos.activo) {
  throw createError({
    statusCode: 404,
    message: 'La sección de recursos está desactivada',
    fatal: true,
  })
}

const descripcion = sitio.recursos.nota

useSeoMeta({
  title: 'Recursos',
  description: descripcion,
  ogTitle: `Recursos · ${perfil.alias}`,
  ogDescription: descripcion,
  ogType: 'website',
  ogUrl: urlCanonica('/recursos'),
  ogImage: `${perfil.sitio}/og.png`,
  twitterCard: 'summary_large_image',
})
useHead({ link: [{ rel: 'canonical', href: urlCanonica('/recursos') }] })
</script>

<template>
  <div>
    <EncabezadoPagina clave="notes://" titulo="Notas de lo que voy midiendo." para="todos">
      {{ sitio.recursos.nota }}
    </EncabezadoPagina>

    <Seccion clave="piezas" titulo="" titulo-oculto="Las piezas">
      <Revelar class="panel flex flex-col items-start gap-6 p-8 sm:p-12">
        <Icono nombre="nota" class="w-20 text-azul" />
        <div>
          <h2 class="text-2xl font-light tracking-tight text-light">Todavía no hay nada aquí.</h2>
          <p class="medida mt-3 text-[0.98rem] leading-relaxed text-muted">
            Esta sección está encendida pero aún sin piezas. Prefiero dejarlo dicho a rellenarla
            con artículos genéricos: lo que se publique aquí saldrá de algo que haya medido de
            verdad, no de un calendario editorial.
          </p>
        </div>
        <Boton a="/portafolio" tipo="linea">Mientras tanto, el trabajo</Boton>
      </Revelar>
    </Seccion>
  </div>
</template>
