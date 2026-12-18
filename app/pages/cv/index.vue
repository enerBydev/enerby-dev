<!--
  El CV en español.

  Es la misma página que se imprime, con UNA excepción deliberada: el teléfono solo
  aparece con `?imprimir=1`, para la impresión web desde el navegador. Ver el
  comentario del bloque de contacto en `HojaCV.vue`. Salvo eso, no hay una versión
  web y otra de impresión que puedan divergir. El PDF de `public/cv/` ya NO es un
  artefacto de esta página: sale del documento LaTeX con `just cv`.
-->
<script setup lang="ts">
import { cvEs } from '~/data/cv'
import { metaSocial } from '~/data/og'
import { perfil } from '~/data/perfil'
import { urlCanonica } from '~/data/rutas'

definePageMeta({ layout: 'hoja' })

const descripcion = `Currículum de ${perfil.nombreCompleto}: ${cvEs.titular}. Disponible en PDF.`

useHead({ title: 'CV' })
useSeoMeta(
  metaSocial({
    titulo: `CV · ${perfil.nombre}`,
    descripcion,
    ruta: '/cv',
    tipo: 'profile',
    idioma: 'es_MX',
    // El mismo documento existe en inglés: decirlo deja que la plataforma —y el
    // buscador— sepan que son dos caras de lo mismo y no dos páginas distintas.
    idiomaAlterno: 'en_US',
  }),
)

useHead({
  htmlAttrs: { lang: 'es' },
  link: [
    { rel: 'canonical', href: urlCanonica('/cv') },
    // Las dos variantes se declaran entre sí: sin esto, un buscador las trata
    // como contenido duplicado y elige una por su cuenta.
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
  <HojaCV :cv="cvEs" pdf="/cv/enerby-cv-es.pdf" />
</template>
