<script setup lang="ts">
import { perfil } from '~/data/perfil'

useHead({
  titleTemplate: (t) => (t ? `${t} · ${perfil.alias}` : `${perfil.nombre} · ${perfil.titular}`),
})
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
