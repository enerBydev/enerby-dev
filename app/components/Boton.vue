<!--
  El botón, en tres registros. Uno solo, no siete: cada variante extra es una
  decisión que alguien tendrá que tomar mal más adelante.

    señal   fondo aqua sobre negro. La acción principal de la página. UNO por
            pantalla — si hay dos, no hay ninguna.
    linea   contorno azul. Las acciones secundarias.
    llano   solo texto con filete inferior. Enlaces que no piden turno.

  La flecha no es un carácter tipográfico: es SVG. Un glifo de flecha que falte
  en la fuente subseteada se ve como una caja en un motor y bien en el otro, y
  eso solo se descubre mirando los dos (pasó con U+232B, y se pagó).

  Renderiza <NuxtLink> si `a` es una ruta interna, <a> si es externa, y <button>
  si no hay destino. El componente decide la etiqueta correcta para que quien lo
  usa no tenga que acordarse.
-->
<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    a?: string
    tipo?: 'señal' | 'linea' | 'llano'
    /** Muestra la flecha. Se apaga en los botones que no llevan a otro sitio. */
    flecha?: boolean
  }>(),
  { a: '', tipo: 'linea', flecha: true },
)

const externo = computed(() => /^(https?:|mailto:|tel:)/.test(props.a))

/**
 * Un destino que apunta a un ARCHIVO no puede ser un NuxtLink.
 *
 * NuxtLink intercepta el clic y hace navegación de cliente: el router busca una
 * ruta para `/cv/enerby-cv-es.pdf`, no la encuentra, y pinta el 404 de Nuxt. Al
 * recargar sí funciona, porque entonces es una petición HTTP de verdad — y esa
 * asimetría es exactamente el síntoma que se reportó.
 *
 * Se detecta por extensión en vez de con un prop, para que el arreglo cubra la
 * CLASE entera: cualquier enlace futuro a un .pdf, .zip o .txt queda protegido sin
 * que nadie tenga que acordarse.
 */
const archivo = computed(() => !externo.value && /\.[a-z0-9]{2,5}(?:[?#]|$)/i.test(props.a))
const nativo = computed(() => externo.value || archivo.value)

const etiqueta = computed(() => {
  if (!props.a) return 'button'
  return nativo.value ? 'a' : resolveComponent('NuxtLink')
})
const atributos = computed(() => {
  if (!props.a) return {}
  if (archivo.value) {
    // `download` pide al navegador que lo guarde en vez de intentar abrirlo.
    return { href: props.a, download: '' }
  }
  if (externo.value) {
    const abre = props.a.startsWith('http')
    return {
      href: props.a,
      ...(abre ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
    }
  }
  return { to: props.a }
})
</script>

<template>
  <component :is="etiqueta" v-bind="atributos" class="boton" :class="`boton-${props.tipo}`">
    <span class="boton-texto"><slot /></span>
    <span v-if="props.flecha" class="boton-flecha" aria-hidden="true">
      <Icono nombre="flecha" :contenedor="false" class="w-full" />
    </span>
  </component>
</template>

<style scoped>
.boton {
  display: inline-flex;
  align-items: center;
  gap: 0.7rem;
  font-family: var(--font-mono);
  font-size: 0.74rem;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  padding: 0.85rem 1.35rem;
  border: 1px solid transparent;
  transition:
    background-color 200ms ease,
    border-color 200ms ease,
    color 200ms ease;
  text-decoration: none;
  cursor: pointer;
}

.boton-flecha {
  width: 1rem;
  flex: none;
  transition: transform 240ms cubic-bezier(0.22, 0.68, 0.28, 1);
}
.boton:hover .boton-flecha,
.boton:focus-visible .boton-flecha {
  transform: translateX(4px);
}

.boton-señal {
  background: var(--color-aqua);
  color: var(--color-negro);
  border-color: var(--color-aqua);
}
.boton-señal:hover,
.boton-señal:focus-visible {
  background: var(--color-light);
  border-color: var(--color-light);
}

.boton-linea {
  border-color: var(--color-filete);
  color: var(--color-aqua);
  background: transparent;
}
.boton-linea:hover,
.boton-linea:focus-visible {
  border-color: var(--color-aqua);
  background: rgba(0, 255, 255, 0.05);
}

.boton-llano {
  padding-inline: 0;
  padding-block: 0.4rem;
  color: var(--color-azul);
  border-bottom: 1px solid var(--color-filete);
}
.boton-llano:hover,
.boton-llano:focus-visible {
  color: var(--color-aqua);
  border-bottom-color: var(--color-aqua);
}

@media (prefers-reduced-motion: reduce) {
  .boton,
  .boton-flecha {
    transition: none;
  }
  .boton:hover .boton-flecha {
    transform: none;
  }
}
</style>
