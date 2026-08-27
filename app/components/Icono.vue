<!--
  El sistema de iconos, dibujado desde cero para este sitio.

  ═══ LA GRAMÁTICA ═══

  El logotipo es una x contenida entre corchetes: [x]. Los iconos heredan esa
  frase literalmente — cada uno es ALGO CONTENIDO ENTRE CORCHETES. No es un
  adorno: es lo que hace que un icono de este sitio no pueda confundirse con un
  icono comprado, porque su contenedor es la marca.

  Reglas del sistema, y son fijas:
    · lienzo 56×56, siempre
    · corchetes a trazo 2, contenido a trazo 3
      (el logotipo usa 5 y 13 sobre 132; la proporción se conserva, el contraste
       se suaviza porque a 40 px un trazo de 13 tapa el dibujo)
    · el contenido vive en x∈[17,39], y∈[16,40] — nunca toca los corchetes
    · nada de relleno: todo es contorno, como el kit
    · el color viene de `currentColor`; el icono no decide su color

  Los iconos de utilidad (flecha, externo, correo) NO llevan corchetes: los
  corchetes significan «esto es un concepto del catálogo», y una flecha no lo es.
  Pasar `contenedor="false"` los quita.
-->
<script setup lang="ts">
withDefaults(
  defineProps<{
    nombre: string
    /** Los corchetes de la marca. Se quitan en los iconos de utilidad. */
    contenedor?: boolean
    /** Descripción para lectores de pantalla. Sin ella el icono es decorativo. */
    titulo?: string
  }>(),
  { contenedor: true, titulo: '' },
)
</script>

<template>
  <svg
    viewBox="0 0 56 56"
    fill="none"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    :role="titulo ? 'img' : 'presentation'"
    :aria-hidden="titulo ? undefined : 'true'"
    class="icono"
  >
    <title v-if="titulo">{{ titulo }}</title>

    <!-- Los corchetes de la marca. Trazo fino: contienen, no compiten. -->
    <g v-if="contenedor" class="icono-corchete" stroke-width="2">
      <path d="M16 9 H9 V47 H16" />
      <path d="M40 9 H47 V47 H40" />
    </g>

    <g class="icono-marca" stroke-width="3">
      <!-- sitio · un marco con su barra de título -->
      <template v-if="nombre === 'sitio'">
        <path d="M18 20 H38 V37 H18 Z" />
        <path d="M18 25.5 H38" />
        <path d="M21.5 22.75 H21.6" stroke-width="2.6" />
        <path d="M25 22.75 H25.1" stroke-width="2.6" />
      </template>

      <!-- app · dos superficies apiladas, la de delante desplazada -->
      <template v-else-if="nombre === 'app'">
        <path d="M18 18 H32 V30" />
        <path d="M24 26 H38 V39 H24 Z" />
      </template>

      <!-- api · tres nodos que sí se hablan entre sí -->
      <template v-else-if="nombre === 'api'">
        <path d="M20 19.5 H20.1" stroke-width="5" />
        <path d="M20 36.5 H20.1" stroke-width="5" />
        <path d="M37 28 H37.1" stroke-width="5" />
        <path d="M21.5 21 L35.5 26.5" stroke-width="2.4" />
        <path d="M21.5 35 L35.5 29.5" stroke-width="2.4" />
      </template>

      <!-- automatización · un ciclo que se cierra solo, con su punta -->
      <template v-else-if="nombre === 'automatizacion'">
        <path d="M36.5 24.5 A9.5 9.5 0 1 1 28 18.5" />
        <path d="M28 13 L33.5 18.5 L28 24" stroke-width="2.6" />
      </template>

      <!-- rendimiento · la línea que sube, y dónde llega -->
      <template v-else-if="nombre === 'rendimiento'">
        <path d="M18 37 L24.5 30 L29.5 33.5 L38 20" />
        <path d="M38 20 H38.1" stroke-width="6" />
      </template>

      <!-- infraestructura · capas, y la de abajo sostiene -->
      <template v-else-if="nombre === 'infra'">
        <path d="M28 17 L38 22 L28 27 L18 22 Z" />
        <path d="M18 28 L28 33 L38 28" stroke-width="2.6" />
        <path d="M18 34 L28 39 L38 34" stroke-width="2.6" />
      </template>

      <!-- código · el contenido entre dos chevrones -->
      <template v-else-if="nombre === 'codigo'">
        <path d="M23 20 L17 28 L23 36" />
        <path d="M33 20 L39 28 L33 36" />
      </template>

      <!-- datos · el cilindro de siempre, sin rellenar -->
      <template v-else-if="nombre === 'datos'">
        <path d="M18 21 A10 4 0 1 0 38 21 A10 4 0 1 0 18 21" />
        <path d="M18 21 V35 A10 4 0 0 0 38 35 V21" />
        <path d="M18 28 A10 4 0 0 0 38 28" stroke-width="2.2" />
      </template>

      <!-- escudo · mantenimiento y seguridad -->
      <template v-else-if="nombre === 'escudo'">
        <path d="M28 17 L38 21 V29 C38 34.5 33.5 38 28 40 C22.5 38 18 34.5 18 29 V21 Z" />
      </template>

      <!-- brújula · orientación, consultoría, proceso -->
      <template v-else-if="nombre === 'brujula'">
        <circle cx="28" cy="28" r="10" />
        <path d="M32.5 23.5 L25.5 30.5 M23.5 32.5 L30.5 25.5" stroke-width="2.6" />
      </template>

      <!-- persona · el perfil, para «contrátame» -->
      <template v-else-if="nombre === 'persona'">
        <circle cx="28" cy="23" r="5.5" />
        <path d="M18.5 39 C19.5 33 23.5 30.5 28 30.5 C32.5 30.5 36.5 33 37.5 39" />
      </template>

      <!-- carpeta · el portafolio -->
      <template v-else-if="nombre === 'carpeta'">
        <path d="M18 37 V20 H25.5 L28.5 24 H38 V37 Z" />
      </template>

      <!-- nota · recursos y blog -->
      <template v-else-if="nombre === 'nota'">
        <path d="M20 18 H36 V38 H20 Z" />
        <path d="M24.5 24.5 H31.5 M24.5 30 H31.5" stroke-width="2.4" />
      </template>

      <!-- correo -->
      <template v-else-if="nombre === 'correo'">
        <path d="M17 21 H39 V35 H17 Z" />
        <path d="M17 22 L28 30 L39 22" stroke-width="2.4" />
      </template>

      <!-- repositorio · una rama, sin imitar la marca de nadie -->
      <template v-else-if="nombre === 'repo'">
        <circle cx="21" cy="20" r="3.5" stroke-width="2.6" />
        <circle cx="21" cy="37" r="3.5" stroke-width="2.6" />
        <circle cx="35" cy="24" r="3.5" stroke-width="2.6" />
        <path d="M21 23.5 V33.5" stroke-width="2.4" />
        <path d="M35 27.5 C35 32 29 31 24.4 33.5" stroke-width="2.4" />
      </template>

      <!-- flecha · utilidad, sin corchetes -->
      <template v-else-if="nombre === 'flecha'">
        <path d="M15 28 H41" stroke-width="2.6" />
        <path d="M33 20 L41 28 L33 36" stroke-width="2.6" />
      </template>

      <!-- externo · sale del sitio -->
      <template v-else-if="nombre === 'externo'">
        <path d="M34 22 H22 V40 H40 V28" stroke-width="2.6" />
        <path d="M30 26 L40 16" stroke-width="2.6" />
        <path d="M32 16 H40 V24" stroke-width="2.6" />
      </template>

      <!-- descarga -->
      <template v-else-if="nombre === 'descarga'">
        <path d="M28 16 V33" stroke-width="2.6" />
        <path d="M21 27 L28 34 L35 27" stroke-width="2.6" />
        <path d="M18 39 H38" stroke-width="2.6" />
      </template>

      <!-- menú y cierre · para la navegación en móvil -->
      <template v-else-if="nombre === 'menu'">
        <path d="M14 21 H42 M14 28 H42 M14 35 H42" stroke-width="2.6" />
      </template>
      <template v-else-if="nombre === 'cerrar'">
        <path d="M17 17 L39 39 M39 17 L17 39" stroke-width="2.6" />
      </template>
    </g>
  </svg>
</template>

<style scoped>
/* SIN `width` A PROPÓSITO. Los estilos `scoped` de Vue no viven en una @layer y
   las utilidades de Tailwind sí, y la capa implícita gana a cualquier @layer: un
   `width` aquí anularía el `w-4` del sitio de llamada pasara lo que pasara con la
   especificidad. La flecha de «entrar» salía de 144 px en vez de 16 y no había
   forma de corregirlo desde fuera. El tamaño lo pone quien coloca el icono, que
   es quien sabe cuánto mide el hueco.

   Vector-effect tampoco: a estos tamaños, escalar el trazo con el icono es lo
   correcto — un icono grande con trazo de icono pequeño se ve desinflado. */
.icono {
  height: auto;
  display: block;
}

/* Los corchetes contienen, no compiten: viven un paso por detrás del contenido.
   Al pasar el ratón por la tarjeta que los envuelve, se abren un poco y suben a
   pleno color. Es el único movimiento del icono, y dura lo que dura un hover. */
.icono-corchete {
  opacity: 0.42;
  transition:
    opacity 260ms ease,
    transform 260ms cubic-bezier(0.22, 0.68, 0.28, 1);
  transform-origin: center;
}

:is(.grupo-icono:hover, .grupo-icono:focus-within) .icono-corchete {
  opacity: 0.95;
  transform: scaleX(1.075);
}

@media (prefers-reduced-motion: reduce) {
  .icono-corchete {
    transition: none;
  }
  :is(.grupo-icono:hover, .grupo-icono:focus-within) .icono-corchete {
    transform: none;
  }
}
</style>
