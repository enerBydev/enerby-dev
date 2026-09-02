<!--
  El CV en español.

  Es la misma página que se imprime, con UNA excepción deliberada: el teléfono solo
  aparece con `?imprimir=1`, que es como navega `verificacion/cv.mjs`. Ver el
  comentario del bloque de contacto en `HojaCV.vue`. Salvo eso, no hay una versión
  web y otra de impresión
  que puedan divergir. El PDF de `public/cv/` es un artefacto de esta página,
  generado con `just cv`.
-->
<script setup lang="ts">
import { cvEs } from '~/data/cv'
import { perfil } from '~/data/perfil'
import { urlCanonica } from '~/data/rutas'

definePageMeta({ layout: 'hoja' })

const descripcion = `Currículum de ${perfil.nombreCompleto}: ${cvEs.titular}. Disponible en PDF.`

useSeoMeta({
  title: 'CV',
  description: descripcion,
  ogTitle: `CV · ${perfil.nombre}`,
  ogDescription: descripcion,
  ogType: 'profile',
  ogUrl: urlCanonica('/cv'),
  ogImage: `${perfil.sitio}/og.png`,
  twitterCard: 'summary_large_image',
})

useHead({
  htmlAttrs: { lang: 'es' },
  link: [
    { rel: 'canonical', href: urlCanonica('/cv') },
    // Las dos variantes se declaran entre sí: sin esto, un buscador las trata
    // como contenido duplicado y elige una por su cuenta.
    { rel: 'alternate', hreflang: 'es', href: urlCanonica('/cv') },
    { rel: 'alternate', hreflang: 'en', href: urlCanonica('/cv/en') },
  ],
})
</script>

<template>
  <HojaCV :cv="cvEs" pdf="/cv/enerby-cv-es.pdf" />
</template>
