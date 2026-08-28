<!--
  La página de error del sitio.

  ═══ POR QUÉ EXISTE ═══

  Porque hasta ahora no existía, y quien llegaba por un enlace viejo, una URL mal
  tecleada o un proyecto renombrado aterrizaba en la pantalla de fábrica de Nuxt:
  en INGLÉS dentro de un documento con `lang="es"`, con el nombre del framework en
  el título de la pestaña, sin cabecera ni pie, y con un único enlace de salida.

  En un portafolio cuyo argumento es «mido antes de opinar», la única página que
  algunos visitantes verán no puede ser la que vino en la caja.

  ═══ POR QUÉ NO SE PARECE A UNA PÁGINA DE ERROR AL USO ═══

  Porque un 404 casi nunca es culpa de quien llega. Lo útil no es decirle que se ha
  equivocado, es darle a dónde ir. De ahí tres salidas concretas en vez de un «volver
  al inicio», y de ahí que el mensaje no acuse a nadie — la misma regla que gobierna
  el formulario de contacto.

  El `dist/_redirects` que había (`/* /404.html 404`) estaba MUERTO: el worker
  responde antes de que ese fichero entre en juego, así que nunca se servía.
-->
<script setup lang="ts">
import type { NuxtError } from '#app'
import { perfil } from '~/data/perfil'

const props = defineProps<{ error: NuxtError }>()

const esNoEncontrado = computed(() => props.error?.statusCode === 404)

const titulo = computed(() => (esNoEncontrado.value ? 'Esta página no existe' : 'Algo se rompió'))

const explicacion = computed(() =>
  esNoEncontrado.value
    ? 'Puede que el enlace fuera viejo, que la dirección tenga una errata, o que yo haya movido algo sin dejar un puente. Lo tercero es culpa mía.'
    : 'Ha fallado algo por mi parte, no por la tuya. Si te urge, escríbeme y lo miro.',
)

// `noindex` para que un 404 no acabe en el índice de un buscador.
useHead({ meta: [{ name: 'robots', content: 'noindex' }] })
useSeoMeta({ title: titulo.value })

/**
 * Las salidas son enlaces del componente del sitio, y limpian el error al pulsar.
 *
 * `clearError` hace falta porque sin él el estado de error se queda pegado y la
 * ruta nueva se pinta DEBAJO de esta página. Se engancha en captura para que corra
 * antes de que el enlace navegue.
 *
 * Y son enlaces de verdad, no botones: así funcionan con el clic central, con
 * ctrl+clic y —lo que importa aquí— sin JavaScript, que es justo el estado en el que
 * alguien puede acabar viendo una página de error.
 */
function limpiar(evento: MouseEvent) {
  // Ni con teclas modificadoras ni con el botón central: ahí el navegador abre otra
  // pestaña y ESTA página debe quedarse como está.
  if (
    evento.defaultPrevented ||
    evento.metaKey ||
    evento.ctrlKey ||
    evento.shiftKey ||
    evento.altKey
  ) {
    return
  }
  clearError()
}
</script>

<template>
  <div class="medida mx-auto flex min-h-[70svh] flex-col justify-center px-6 py-24">
    <p class="etiqueta">{{ error?.statusCode ?? '???' }}</p>
    <h1 class="mt-4 text-3xl font-light tracking-tight text-light sm:text-4xl">{{ titulo }}</h1>
    <p class="medida mt-5 text-[0.98rem] leading-relaxed text-muted">{{ explicacion }}</p>

    <!-- El `clearError` va en CADA enlace, no en el contenedor.
         Con `@click.capture` en el div, un clic en el hueco entre botones limpiaba
         el error sin navegar: la página de error desaparecía y la app pintaba la
         portada bajo una URL que sigue respondiendo 404. Y con ctrl+clic se abría
         la pestaña nueva Y la original perdía la página. Medido las dos cosas. -->
    <div class="mt-10 flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <Boton a="/" tipo="señal" @click="limpiar">Ir al inicio</Boton>
      <Boton a="/portafolio" @click="limpiar">Ver el trabajo</Boton>
      <Boton a="/servicios" @click="limpiar">Escribirme</Boton>
    </div>

    <p class="mt-10 text-[0.88rem] leading-relaxed text-muted">
      O directamente:
      <a
        :href="`mailto:${perfil.email}`"
        class="break-all border-b border-filete font-mono text-azul transition-colors duration-200 hover:border-aqua hover:text-aqua"
      >{{ perfil.email }}</a>
    </p>
  </div>
</template>
