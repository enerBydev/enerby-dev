<!--
  El formulario de Servicios.

  ═══ POR QUÉ AQUÍ Y NO EN CONTRÁTAME ═══

  A un reclutador el correo le sobra: escribe desde su buzón a propósito, porque
  necesita el hilo para reenviarlo a su equipo. A un cliente con un proyecto en la
  cabeza, un correo en blanco le intimida —no sabe qué contar ni en qué orden— y
  estos campos son el guion que le falta.

  ═══ EL CORREO SIGUE ESTANDO ═══

  Debajo del formulario, no escondido. Un formulario es una promesa: «esto llega».
  Quien no se fía —y con razón, porque muchos no llegan— tiene la dirección a la
  vista y puede escribir por su cuenta. Quitarla sería obligar a confiar.

  ═══ SIN JAVASCRIPT ═══

  El formulario no funciona sin JS —Turnstile lo necesita— y por eso la dirección
  de correo está SIEMPRE visible debajo, no dentro de un `<noscript>`. Un
  `<noscript>` en una plantilla de Vue rompe la hidratación: con JS activo el
  navegador trata su contenido como texto plano y el DOM del cliente deja de
  coincidir con el que renderizó el servidor. Se cazó en el recorrido, en los dos
  motores, y además era redundante.
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { perfil } from '~/data/perfil'
import { servicios } from '~/data/servicios'

const config = useRuntimeConfig()

const forma = ref({
  nombre: '',
  correo: '',
  empresa: '',
  tipo: 'sitio',
  plazo: '',
  presupuesto: '',
  mensaje: '',
  sitioWeb: '', // trampa
})

const enviando = ref(false)
const enviado = ref(false)
const error = ref('')
const tokenTurnstile = ref('')
const contenedorTurnstile = ref<HTMLElement | null>(null)
const turnstileCargando = ref(false)
let widgetId: string | undefined
let pedido = false

const restantes = computed(() => 4000 - forma.value.mensaje.length)

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opciones: Record<string, unknown>) => string
      reset: (id?: string) => void
      remove: (id?: string) => void
    }
    alCargarTurnstile?: () => void
  }
}

function montarWidget() {
  if (!contenedorTurnstile.value || !window.turnstile) return
  widgetId = window.turnstile.render(contenedorTurnstile.value, {
    sitekey: config.public.turnstileSiteKey,
    theme: 'dark',
    // El token de Turnstile caduca a los cinco minutos. Sin este callback, alguien
    // que rellena el formulario despacio lo envía con un token muerto y recibe un
    // «no se pudo verificar» que no entiende y que no es culpa suya.
    'expired-callback': () => {
      tokenTurnstile.value = ''
      window.turnstile?.reset(widgetId)
    },
    callback: (t: string) => {
      tokenTurnstile.value = t
    },
  })
}

/**
 * Turnstile se carga cuando alguien EMPIEZA a rellenar, no al abrir la página.
 *
 * Es un script de un tercero con su propio iframe: cargarlo siempre significa que
 * todo el que pasa por Servicios lo descarga aunque nunca vaya a escribir. Cargarlo
 * en el primer foco lo mueve al único momento en que hace falta, y de paso quita
 * de la consola el ruido que ese iframe genera en el resto de las visitas.
 *
 * Se llama una sola vez: `pedido` lo garantiza sin depender de quitar el listener.
 */
function pedirTurnstile() {
  if (pedido) return
  pedido = true
  turnstileCargando.value = true

  if (window.turnstile) {
    montarWidget()
    turnstileCargando.value = false
    return
  }
  window.alCargarTurnstile = () => {
    montarWidget()
    turnstileCargando.value = false
  }
  const s = document.createElement('script')
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=alCargarTurnstile'
  s.async = true
  s.defer = true
  s.onerror = () => {
    turnstileCargando.value = false
  }
  document.head.appendChild(s)
}

onBeforeUnmount(() => {
  if (widgetId) window.turnstile?.remove(widgetId)
})

/** Espera al token si aún no ha llegado. Sin esto, quien rellena rápido y envía
 *  antes de que el widget resuelva recibe un «no se pudo verificar» que no es
 *  culpa suya y que no entiende. */
async function esperarToken(msMax = 9000): Promise<void> {
  const hasta = Date.now() + msMax
  while (!tokenTurnstile.value && Date.now() < hasta) {
    await new Promise((r) => setTimeout(r, 150))
  }
}

async function enviar() {
  error.value = ''
  enviando.value = true
  try {
    pedirTurnstile()
    await esperarToken()
    await $fetch('/api/contacto', {
      method: 'POST',
      body: { ...forma.value, turnstile: tokenTurnstile.value },
    })
    enviado.value = true
  } catch (e) {
    const err = e as { data?: { message?: string }; message?: string }
    error.value = err.data?.message ?? err.message ?? 'No se pudo enviar. Escríbeme por correo.'
    // El token es de un solo uso: sin reiniciar, un segundo intento falla siempre
    // aunque el problema original ya esté arreglado.
    tokenTurnstile.value = ''
    window.turnstile?.reset(widgetId)
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="panel p-7 sm:p-9">
    <!-- ── enviado ── -->
    <div v-if="enviado" class="flex flex-col items-start gap-5">
      <Icono nombre="correo" class="w-16 text-aqua" />
      <div>
        <h3 class="text-2xl font-light tracking-tight text-light">Recibido.</h3>
        <p class="medida mt-3 text-[0.98rem] leading-relaxed text-muted">
          Te respondo desde <span class="font-mono text-azul">{{ perfil.email }}</span>, normalmente
          en menos de un día laborable. Si no ves nada, mira en el correo no deseado antes de
          pensar que te ignoro.
        </p>
      </div>
      <Boton a="/portafolio" tipo="linea">Mientras tanto, el trabajo</Boton>
    </div>

    <!-- ── formulario ── -->
    <form
      v-else
      class="flex flex-col gap-6"
      novalidate
      @focusin.once="pedirTurnstile"
      @submit.prevent="enviar"
    >
      <div class="grid gap-5 sm:grid-cols-2">
        <label class="campo">
          <span class="etiqueta">nombre *</span>
          <input v-model="forma.nombre" type="text" required autocomplete="name" class="control">
        </label>
        <label class="campo">
          <span class="etiqueta">correo *</span>
          <input v-model="forma.correo" type="email" required autocomplete="email" class="control">
        </label>
        <label class="campo">
          <span class="etiqueta">empresa</span>
          <input v-model="forma.empresa" type="text" autocomplete="organization" class="control">
        </label>
        <label class="campo">
          <span class="etiqueta">qué necesitas</span>
          <select v-model="forma.tipo" class="control">
            <option v-for="s in servicios" :key="s.clave" :value="s.clave">{{ s.titulo }}</option>
            <option value="otro">Otra cosa</option>
          </select>
        </label>
        <label class="campo">
          <span class="etiqueta">para cuándo</span>
          <input v-model="forma.plazo" type="text" class="control" placeholder="sin prisa · este mes · ayer">
        </label>
        <label class="campo">
          <span class="etiqueta">presupuesto aproximado</span>
          <input v-model="forma.presupuesto" type="text" class="control" placeholder="una horquilla basta">
        </label>
      </div>

      <label class="campo">
        <span class="etiqueta">cuéntame el problema *</span>
        <textarea
          v-model="forma.mensaje"
          rows="6"
          required
          maxlength="4000"
          class="control"
          placeholder="Qué hay ahora, qué has probado y qué pasa si no se resuelve."
        />
        <span class="font-mono text-[0.7rem] text-muted">{{ restantes }} caracteres restantes</span>
      </label>

      <!-- La trampa. Fuera de la vista y fuera del orden de tabulación, y con
           `aria-hidden` para que un lector de pantalla tampoco la anuncie. -->
      <div class="trampa" aria-hidden="true">
        <label>
          No rellenes esto
          <input v-model="forma.sitioWeb" type="text" tabindex="-1" autocomplete="off">
        </label>
      </div>

      <div>
        <div ref="contenedorTurnstile" />
        <p v-if="turnstileCargando" class="font-mono text-[0.72rem] text-muted">
          cargando la verificación…
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-4">
        <button type="submit" class="btn-señal" :disabled="enviando">
          {{ enviando ? 'Enviando…' : 'Enviar' }}
        </button>
        <p class="font-mono text-[0.72rem] text-muted">* obligatorio</p>
      </div>

      <p v-if="error" class="text-[0.9rem] leading-relaxed text-[#E8A33D]">{{ error }}</p>

      <div class="border-t border-filete-suave pt-6">
        <p class="text-[0.88rem] leading-relaxed text-muted">
          ¿Prefieres escribir tú? También funciona:
          <a
            :href="`mailto:${perfil.email}?subject=Proyecto`"
            class="break-all border-b border-filete font-mono text-azul transition-colors duration-200 hover:border-aqua hover:text-aqua"
          >{{ perfil.email }}</a>
        </p>
      </div>
    </form>
  </div>
</template>

<style scoped>
.campo {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.control {
  width: 100%;
  background: var(--color-negro);
  border: 1px solid var(--color-filete);
  color: var(--color-light);
  padding: 0.65rem 0.85rem;
  font-size: 0.95rem;
  line-height: 1.55;
  font-family: var(--font-display);
  transition: border-color 180ms ease;
  resize: vertical;
}
.control:hover { border-color: var(--color-senal); }
.control:focus {
  outline: 2px solid var(--color-aqua);
  outline-offset: 1px;
  border-color: var(--color-aqua);
}
.control::placeholder { color: color-mix(in srgb, var(--color-muted) 65%, transparent); }
select.control { appearance: none; cursor: pointer; }

/* Fuera de la vista sin `display:none`: algunos bots ignoran los campos ocultos
   con display, y entonces la trampa no atrapa nada. */
.trampa {
  position: absolute;
  left: -9999px;
  width: 1px;
  height: 1px;
  overflow: hidden;
}

.btn-señal {
  font-family: var(--font-mono);
  font-size: 0.74rem;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  padding: 0.9rem 1.5rem;
  background: var(--color-aqua);
  border: 1px solid var(--color-aqua);
  color: var(--color-negro);
  cursor: pointer;
  transition: background-color 200ms ease, border-color 200ms ease;
}
.btn-señal:hover:not(:disabled),
.btn-señal:focus-visible:not(:disabled) {
  background: var(--color-light);
  border-color: var(--color-light);
}
.btn-señal:disabled { opacity: 0.45; cursor: default; }
</style>
