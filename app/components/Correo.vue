<!--
  El bloque de contacto por correo.

  ═══ POR QUÉ NO ES SOLO UN `mailto:` ═══

  Un `mailto:` falla en silencio para una parte grande de quien lo pulsa, y son
  justo las personas que más importan aquí. Un reclutador trabaja en el navegador
  con Gmail o con Outlook Web; si su equipo no tiene cliente de correo asociado,
  el clic no hace NADA — ni error, ni pestaña, ni aviso. La persona asume que el
  enlace está roto y se va. Es el peor fallo posible: invisible para el dueño del
  sitio y terminal para la conversión.

  La respuesta barata y correcta no es quitar el `mailto:` — a mucha gente le
  funciona y lo prefiere — sino DAR LA DIRECCIÓN ADEMÁS DEL ENLACE, y que se
  pueda copiar de un golpe. Quien tiene cliente pulsa el botón; quien no lo tiene
  copia y pega en su webmail. Nadie se queda sin vía.

  Degrada bien: sin JavaScript, o sin API de portapapeles, el botón de copiar
  desaparece y quedan la dirección seleccionable y el `mailto:`.
-->
<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { perfil } from '~/data/perfil'

const props = withDefaults(
  defineProps<{
    /** Asunto sugerido. Cambia según la página: no es lo mismo un puesto que un encargo. */
    asunto?: string
    /** `grande` en las secciones de contacto; `linea` en el pie. */
    tamano?: 'grande' | 'linea'
  }>(),
  { asunto: '', tamano: 'grande' },
)

const enlace = computed(() =>
  props.asunto
    ? `mailto:${perfil.email}?subject=${encodeURIComponent(props.asunto)}`
    : `mailto:${perfil.email}`,
)

// El botón solo existe si el navegador puede copiar de verdad. Un botón que no
// hace nada es peor que no tener botón.
const puedeCopiar = ref(false)
onMounted(() => {
  puedeCopiar.value = typeof navigator !== 'undefined' && !!navigator.clipboard?.writeText
})

const copiado = ref(false)
let temporizador: ReturnType<typeof setTimeout> | null = null

async function copiar() {
  try {
    await navigator.clipboard.writeText(perfil.email)
    copiado.value = true
    if (temporizador) clearTimeout(temporizador)
    temporizador = setTimeout(() => (copiado.value = false), 2200)
  } catch {
    // Si el navegador lo deniega (permisos, contexto no seguro), no se finge
    // éxito: el botón se retira y quedan la dirección y el enlace.
    puedeCopiar.value = false
  }
}

onBeforeUnmount(() => temporizador && clearTimeout(temporizador))
</script>

<template>
  <div v-if="tamano === 'grande'" class="flex flex-col gap-5">
    <a
      :href="enlace"
      class="inline-block w-fit break-all border-b border-filete font-mono text-xl text-aqua transition-colors duration-200 hover:border-aqua sm:text-3xl"
    >{{ perfil.email }}</a>

    <div class="flex flex-wrap items-center gap-3">
      <Boton :a="enlace" tipo="señal">Escribir</Boton>

      <button
        v-if="puedeCopiar"
        type="button"
        class="boton-copiar"
        :aria-label="`Copiar ${perfil.email} al portapapeles`"
        @click="copiar"
      >
        <span class="w-4">
          <Icono :nombre="copiado ? 'escudo' : 'nota'" :contenedor="false" class="w-full" />
        </span>
        <!-- `aria-live` para que un lector de pantalla anuncie el cambio: sin
             esto, quien no ve el botón no sabe si copió. -->
        <span aria-live="polite">{{ copiado ? 'Copiado' : 'Copiar dirección' }}</span>
      </button>
    </div>

    <p class="max-w-prose font-mono text-xs leading-relaxed text-muted">
      Si el botón de escribir no abre nada, tu equipo no tiene cliente de correo asociado:
      copia la dirección y pégala en tu webmail.
    </p>
  </div>

  <a
    v-else
    :href="enlace"
    class="inline-block break-all border-b border-filete font-mono text-sm text-aqua transition-colors duration-200 hover:border-aqua"
  >{{ perfil.email }}</a>
</template>

<style scoped>
.boton-copiar {
  display: inline-flex;
  align-items: center;
  gap: 0.7rem;
  font-family: var(--font-mono);
  font-size: 0.74rem;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  padding: 0.85rem 1.35rem;
  border: 1px solid var(--color-filete);
  color: var(--color-azul);
  background: transparent;
  cursor: pointer;
  transition:
    border-color 200ms ease,
    color 200ms ease,
    background-color 200ms ease;
}
.boton-copiar:hover,
.boton-copiar:focus-visible {
  border-color: var(--color-aqua);
  color: var(--color-aqua);
  background: rgba(0, 255, 255, 0.05);
}
</style>
