<!--
  La cabecera fija.

  Dos comportamientos y ninguno decorativo:

  1. AL BAJAR SE CONDENSA. Sobre la portada es transparente y alta; en cuanto se
     pasa de 24 px de scroll se pone de cristal, se encoge y aparece su filete.
     Sirve para que el glifo no compita con el titular al llegar, y para que la
     navegación sea legible sobre cualquier contenido después.

  2. EL SUBRAYADO CRECE DESDE LA IZQUIERDA. La página actual lo lleva completo y
     en aqua. Es la única señal de «dónde estoy», y por eso no se comparte con
     ningún otro estado.

  El menú móvil no es un `<dialog>` ni un portal: es un panel que ocupa la
  pantalla, cierra con Escape, devuelve el foco al botón y bloquea el scroll del
  fondo mientras está abierto. Esas cuatro cosas son las que casi siempre faltan.

  Y una quinta que este componente daba por hecha y NO cumplía: que se pueda
  cerrar TOCÁNDOLO. El panel se pintaba encima de su propio botón de cerrar, así
  que en un móvil —donde no hay tecla Escape— el menú no tenía salida ninguna.
  Lo que lo impide ahora es el `relative z-50` de la barra, y hay un gate en
  `verificacion/recorrido.mjs` que lo comprueba tocando de verdad. Ese gate lo corre
  `just antes-de-subir`, NO el CI de GitHub: levanta dos navegadores y el gate barato
  tiene que seguir siéndolo. O sea que protege el despliegue, no el merge.

  Su fondo es OPACO, no translúcido. Con transparencia se veía el titular de la
  portada por detrás de los enlaces del menú y los dos textos competían: ninguno
  se leía. Un panel de navegación no gana nada dejando ver lo que tapa.
-->
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { perfil } from '~/data/perfil'
import { navegacion } from '~/data/sitio'

const desplazado = ref(false)
const abierto = ref(false)
const botonMenu = ref<HTMLButtonElement | null>(null)
const ruta = useRoute()

function alScroll() {
  desplazado.value = window.scrollY > 24
}
function alTeclado(e: KeyboardEvent) {
  if (e.key === 'Escape' && abierto.value) cerrar()
}
function cerrar() {
  abierto.value = false
  botonMenu.value?.focus()
}

// Girar el móvil a horizontal cruza el breakpoint, y ahí el panel y su botón son
// `md:hidden`: desaparecen los dos y el scroll se queda bloqueado. La página queda
// muerta, sin nada visible que lo explique. Medido a 844 px —el ancho horizontal de
// un iPhone 14— con `abierto` en `true`: panel `none`, botón `none`,
// `html.overflow` en `hidden` y la rueda sin efecto.
//
// El umbral sale de `matchMedia` con las mismas 48rem que usa Tailwind, no de un
// 768 escrito a mano en un segundo sitio que luego se desincroniza.
const yaNoEsMovil = ref<MediaQueryList | null>(null)
function alCambiarAncho(e: MediaQueryListEvent) {
  if (e.matches) abierto.value = false
}

onMounted(() => {
  alScroll()
  window.addEventListener('scroll', alScroll, { passive: true })
  window.addEventListener('keydown', alTeclado)
  yaNoEsMovil.value = window.matchMedia('(min-width: 48rem)')
  yaNoEsMovil.value.addEventListener('change', alCambiarAncho)
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', alScroll)
  window.removeEventListener('keydown', alTeclado)
  yaNoEsMovil.value?.removeEventListener('change', alCambiarAncho)
  document.documentElement.style.removeProperty('overflow')
})

// Un menú a pantalla completa con el fondo aún desplazable es un clásico: se
// cierra el menú y has perdido el sitio donde estabas.
watch(abierto, (v) => {
  document.documentElement.style.overflow = v ? 'hidden' : ''
})

// Navegar cierra el menú. Sin esto, en móvil se toca un enlace, la página cambia
// debajo y el panel sigue tapándola.
watch(
  () => ruta.fullPath,
  () => {
    abierto.value = false
  },
)

const activa = (a: string) => (a === '/' ? ruta.path === '/' : ruta.path.startsWith(a))
</script>

<template>
  <header
    class="fixed inset-x-0 top-0 z-40 transition-[background-color,border-color,padding] duration-300"
    :class="desplazado ? 'cristal border-b border-filete-suave py-3' : 'border-b border-transparent py-6'"
  >
    <!--
        `relative z-50` no es decoración: sin él esta barra tiene z-index `auto` y el
        panel de abajo (`z-30`, opaco, a pantalla completa) se pinta ENCIMA de su
        propio botón de cerrar. Medido en los dos motores: `elementFromPoint` sobre
        el centro del botón devolvía `div#menu-movil`, y el clic no llegaba nunca.
        En un móvil, donde no hay Escape, eso deja el menú sin ninguna salida.
      -->
      <div
        class="relative z-50 mx-auto flex w-full max-w-6xl items-center justify-between gap-6 px-5 sm:px-8"
      >
      <!-- La marca lleva a la portada. Siempre, en todo sitio, sin excepción. -->
      <NuxtLink to="/" class="group flex items-center gap-3" :aria-label="`${perfil.alias} — inicio`">
        <GlifoX
          class="w-7 shrink-0 text-aqua transition-transform duration-300 group-hover:scale-105 sm:w-8"
        />
        <span class="font-mono text-sm tracking-[0.2em] text-light">
          ener<span class="text-aqua">by</span>
        </span>
      </NuxtLink>

      <!-- Navegación de escritorio -->
      <nav aria-label="Principal" class="hidden md:block">
        <ul class="flex items-center gap-7">
          <li v-for="e in navegacion" :key="e.a">
            <NuxtLink
              :to="e.a"
              class="enlace-nav"
              :class="{ 'enlace-nav-activo': activa(e.a) }"
              :aria-current="activa(e.a) ? 'page' : undefined"
            >
              {{ e.texto }}
            </NuxtLink>
          </li>
          <li>
            <Boton a="/contratame#escribir" tipo="señal" :flecha="false">Hablemos</Boton>
          </li>
        </ul>
      </nav>

      <!-- Botón del menú móvil -->
      <button
        ref="botonMenu"
        type="button"
        class="w-9 text-aqua md:hidden"
        :aria-expanded="abierto"
        aria-controls="menu-movil"
        :aria-label="abierto ? 'Cerrar menú' : 'Abrir menú'"
        @click="abierto = !abierto"
      >
        <Icono :nombre="abierto ? 'cerrar' : 'menu'" :contenedor="false" class="w-full" />
      </button>
    </div>

    <!-- Panel móvil -->
    <div
      v-show="abierto"
      id="menu-movil"
      class="fixed inset-0 top-0 z-30 flex flex-col bg-negro px-6 pb-10 pt-24 md:hidden"
    >
      <nav aria-label="Principal, móvil">
        <ul class="flex flex-col">
          <li v-for="(e, i) in navegacion" :key="e.a" class="border-b border-filete-suave">
            <!--
              Cierra en el propio clic y no solo por el `watch` de la ruta: tocar el
              enlace de la página en la que YA estás no cambia `fullPath`, así que el
              watcher no dispara y el panel se queda abierto sin que pase nada. Un
              elemento de menú que al tocarlo no hace nada lee como una web rota.
              El watcher sigue, como red para las navegaciones de atrás/adelante.
            -->
            <NuxtLink
              :to="e.a"
              class="flex items-baseline justify-between gap-4 py-5"
              :aria-current="activa(e.a) ? 'page' : undefined"
              @click="abierto = false"
            >
              <span
                class="text-2xl font-light tracking-tight"
                :class="activa(e.a) ? 'text-aqua' : 'text-light'"
              >{{ e.texto }}</span>
              <span translate="no" class="etiqueta">{{ String(i + 1).padStart(2, '0') }} · {{ e.clave }}</span>
            </NuxtLink>
          </li>
        </ul>
      </nav>
      <!--
        El `@click` va en el BOTÓN, no en el div. Estando ya en /contratame#escribir
        —que es justo donde deja este botón— el `fullPath` no cambia y el watcher no
        dispara, así que sin esto el panel se queda abierto sin que pase nada. Pero
        en el div envolvente se disparaba de más: el div ocupa los 342 px de ancho
        del panel y el botón acaba en 167, así que tocar el hueco de la derecha
        —abajo, justo donde cae el pulgar— cerraba el menú sin ir a ningún sitio.
      -->
      <div class="mt-10">
        <Boton a="/contratame#escribir" tipo="señal" @click="abierto = false">Hablemos</Boton>
      </div>
      <p class="etiqueta mt-auto pt-10">{{ perfil.ubicacion }}</p>
    </div>
  </header>
</template>

<style scoped>
.enlace-nav {
  position: relative;
  font-family: var(--font-mono);
  font-size: 0.76rem;
  letter-spacing: 0.1em;
  color: var(--color-muted);
  padding-block: 0.35rem;
  transition: color 200ms ease;
}
.enlace-nav:hover,
.enlace-nav:focus-visible {
  color: var(--color-light);
}

/* El subrayado crece desde la izquierda. `scaleX` sobre un pseudo-elemento se
   compone en la GPU; animar `width` obligaría a recalcular el diseño en cada
   fotograma por un adorno. */
.enlace-nav::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 1px;
  background: var(--color-aqua);
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 260ms cubic-bezier(0.22, 0.68, 0.28, 1);
}
.enlace-nav:hover::after,
.enlace-nav:focus-visible::after {
  transform: scaleX(1);
}

.enlace-nav-activo {
  color: var(--color-light);
}
.enlace-nav-activo::after {
  transform: scaleX(1);
}

@media (prefers-reduced-motion: reduce) {
  .enlace-nav::after {
    transition: none;
  }
}
</style>
