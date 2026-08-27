<!--
  Un campo del panel: etiqueta, control y ayuda.

  La etiqueta es un `<label>` de verdad con `for`, no un `<div>` que parece una
  etiqueta: es lo que hace que pulsar el texto enfoque el campo y que un lector de
  pantalla sepa qué está leyendo. Cuesta lo mismo y es la diferencia entre un
  formulario usable y uno que solo funciona con ratón y vista.
-->
<script setup lang="ts">
import { useId } from 'vue'

withDefaults(
  defineProps<{
    etiqueta: string
    ayuda?: string
    area?: boolean
    filas?: number
    mono?: boolean
    placeholder?: string
  }>(),
  { ayuda: '', area: false, filas: 3, mono: false, placeholder: '' },
)

const modelo = defineModel<string>({ required: true })
const id = useId()
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <label :for="id" class="etiqueta">{{ etiqueta }}</label>
    <textarea
      v-if="area"
      :id="id"
      v-model="modelo"
      :rows="filas"
      :placeholder="placeholder"
      class="control"
      :class="{ 'control-mono': mono }"
    />
    <input
      v-else
      :id="id"
      v-model="modelo"
      type="text"
      :placeholder="placeholder"
      class="control"
      :class="{ 'control-mono': mono }"
    >
    <p v-if="ayuda" class="text-[0.75rem] leading-relaxed text-muted">{{ ayuda }}</p>
  </div>
</template>

<style scoped>
.control {
  width: 100%;
  background: var(--color-negro);
  border: 1px solid var(--color-filete);
  color: var(--color-light);
  padding: 0.6rem 0.8rem;
  font-size: 0.92rem;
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
.control:hover {
  border-color: var(--color-senal);
}
.control:focus {
  outline: 2px solid var(--color-aqua);
  outline-offset: 1px;
  border-color: var(--color-aqua);
}
.control::placeholder {
  color: color-mix(in srgb, var(--color-muted) 65%, transparent);
}
</style>
