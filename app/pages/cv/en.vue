<!--
  The CV in English. Same sheet, same data structure, different language.
-->
<script setup lang="ts">
import { cvEn } from '~/data/cv'
import { perfil } from '~/data/perfil'
import { urlCanonica } from '~/data/rutas'

definePageMeta({ layout: 'hoja' })

const descripcion = `Résumé of ${perfil.nombreCompleto}: ${cvEn.titular}. Available as PDF.`

useSeoMeta({
  title: 'CV (English)',
  description: descripcion,
  ogTitle: `CV · ${perfil.nombre}`,
  ogDescription: descripcion,
  ogType: 'profile',
  ogUrl: urlCanonica('/cv/en'),
  ogImage: `${perfil.sitio}/og.png`,
  twitterCard: 'summary_large_image',
})

useHead({
  htmlAttrs: { lang: 'en' },
  link: [
    { rel: 'canonical', href: urlCanonica('/cv/en') },
    { rel: 'alternate', hreflang: 'es', href: urlCanonica('/cv') },
    { rel: 'alternate', hreflang: 'en', href: urlCanonica('/cv/en') },
  ],
})
</script>

<template>
  <HojaCV :cv="cvEn" pdf="/cv/enerby-cv-en.pdf" />
</template>
