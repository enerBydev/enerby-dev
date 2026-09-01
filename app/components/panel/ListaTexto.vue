<!--
  Editor de una lista de textos: viñetas de un puesto, líneas de una habilidad,
  elementos de un stack.

  Cada fila puede subir, bajar y borrarse. El orden importa —en un CV, el primer
  punto de un puesto es el que se lee— así que moverlo tiene que costar un clic,
  no cortar y pegar.

  `Añadir` deja el foco en el campo nuevo: sin eso, añadir tres líneas seguidas
  obliga a coger el ratón entre cada una.
-->
<script setup lang="ts">
import { nextTick, ref, useId } from 'vue'

withDefaults(defineProps<{ etiqueta: string; ayuda?: string; area?: boolean; mono?: boolean }>(), {
  ayuda: '',
  area: false,
  mono: false,
})

const modelo = defineModel<string[]>({ required: true })
const id = useId()
const contenedor = ref<HTMLElement | null>(null)

function mover(i: number, delta: number) {
  const j = i + delta
  if (j < 0 || j >= (modelo.value ?? []).length) return
  const copia = [...(modelo.value ?? [])]
  const [x] = copia.splice(i, 1)
  copia.splice(j, 0, x as string)
  modelo.value = copia
}

async function anadir() {
  modelo.value = [...(modelo.value ?? []), '']
  await nextTick()
  const campos = contenedor.value?.querySelectorAll<HTMLElement>('.control')
  campos?.[campos.length - 1]?.focus()
}

function quitar(i: number) {
  modelo.value = (modelo.value ?? []).filter((_, k) => k !== i)
}

function actualizar(i: number, valor: string) {
  modelo.value = (modelo.value ?? []).map((v, k) => (k === i ? valor : v))
}
</script>

<template>
  <fieldset class="flex flex-col gap-2 border-0 p-0">
    <legend class="etiqueta mb-1">{{ etiqueta }}</legend>
    <div ref="contenedor" class="flex flex-col gap-2">
      <div v-for="(v, i) in modelo" :key="`${id}-${i}`" class="flex items-start gap-2">
        <textarea
          v-if="area"
          :value="v"
          rows="2"
          class="control flex-1"
          :class="{ 'control-mono': mono }"
          :aria-label="`${etiqueta}, elemento ${i + 1}`"
          @input="actualizar(i, ($event.target as HTMLTextAreaElement).value)"
        />
        <input
          v-else
          :value="v"
          type="text"
          class="control flex-1"
          :class="{ 'control-mono': mono }"
          :aria-label="`${etiqueta}, elemento ${i + 1}`"
          @input="actualizar(i, ($event.target as HTMLInputElement).value)"
        >
        <div class="flex shrink-0 gap-1">
          <button type="button" class="mini" :disabled="i === 0" :aria-label="`Subir el elemento ${i + 1}`" @click="mover(i, -1)">↑</button>
          <button type="button" class="mini" :disabled="i === modelo.length - 1" :aria-label="`Bajar el elemento ${i + 1}`" @click="mover(i, 1)">↓</button>
          <button type="button" class="mini mini-quitar" :aria-label="`Quitar el elemento ${i + 1}`" @click="quitar(i)">×</button>
        </div>
      </div>
    </div>
    <div>
      <button type="button" class="anadir" @click="anadir">+ añadir</button>
    </div>
    <p v-if="ayuda" class="text-[0.75rem] leading-relaxed text-muted">{{ ayuda }}</p>
  </fieldset>
</template>

<style scoped>
.control {
  width: 100%;
  background: var(--color-negro);
  border: 1px solid var(--color-filete);
  color: var(--color-light);
  padding: 0.55rem 0.75rem;
  font-size: 0.9rem;
  line-height: 1.55;
  font-family: var(--font-display);
  transition: border-color 180ms ease;
}
textarea.control {
  resize: vertical;
}
.control-mono {
  font-family: var(--font-mono);
  font-size: 0.82rem;
}
.control:hover { border-color: var(--color-senal); }
.control:focus {
  outline: 2px solid var(--color-aqua);
  outline-offset: 1px;
  border-color: var(--color-aqua);
}
.mini {
  width: 1.9rem;
  height: 2.1rem;
  border: 1px solid var(--color-filete);
  background: transparent;
  color: var(--color-azul);
  font-family: var(--font-mono);
  font-size: 0.8rem;
  cursor: pointer;
  transition: border-color 160ms ease, color 160ms ease;
}
.mini:hover:not(:disabled) { border-color: var(--color-aqua); color: var(--color-aqua); }
.mini:disabled { opacity: 0.3; cursor: default; }
.mini-quitar:hover { border-color: #E8A33D; color: #E8A33D; }
.anadir {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  color: var(--color-azul);
  background: transparent;
  border: 1px dashed var(--color-filete);
  padding: 0.45rem 0.9rem;
  cursor: pointer;
  transition: border-color 160ms ease, color 160ms ease;
}
.anadir:hover { border-color: var(--color-aqua); color: var(--color-aqua); }
</style>
