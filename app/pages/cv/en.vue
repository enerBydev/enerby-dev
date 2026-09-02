<!--
  The CV in English. Same sheet, same data structure, different language.
-->
<script setup lang="ts">
import { cvEn } from '~/data/cv'
import { metaSocial } from '~/data/og'
import { perfil } from '~/data/perfil'
import { urlCanonica } from '~/data/rutas'

definePageMeta({ layout: 'hoja' })

const descripcion = `Résumé of ${perfil.nombreCompleto}: ${cvEn.titular}. Available as PDF.`

useHead({ title: 'CV (English)' })
useSeoMeta(
  metaSocial({
    // EN INGLÉS. La versión inglesa servía la tarjeta con el título en español:
    // quien recibía el enlace veía una vista previa en un idioma y una página en
    // otro. Es la página que más se manda en una candidatura fuera de México.
    titulo: `Résumé · ${perfil.nombre}`,
    descripcion,
    ruta: '/cv/en',
    tipo: 'profile',
    idioma: 'en_US',
    idiomaAlterno: 'es_MX',
  }),
)

useHead({
  htmlAttrs: { lang: 'en' },
  link: [
    { rel: 'canonical', href: urlCanonica('/cv/en') },
    { rel: 'alternate', hreflang: 'es', href: urlCanonica('/cv') },
    { rel: 'alternate', hreflang: 'en', href: urlCanonica('/cv/en') },
    // `x-default` es la respuesta a «¿y si el visitante no habla ninguno de
    // los dos?». Sin él, Google elige por su cuenta cuál servir. Apunta al
    // español porque es el original y el único que se escribe una vez: el
    // inglés es una traducción humana de él, no un documento paralelo.
    { rel: 'alternate', hreflang: 'x-default', href: urlCanonica('/cv') },
  ],
})
</script>

<template>
  <HojaCV :cv="cvEn" pdf="/cv/enerby-cv-en.pdf" />
</template>
