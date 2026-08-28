<!--
  La banda del CV: el currículum, expuesto donde se busca.

  Tres acciones y en este orden: primero VER —porque leerlo en el navegador no
  obliga a descargar nada y se ve igual que el papel—, después los dos PDF para
  quien tiene que subir un archivo a un portal de empleo.

  El PDF no es un documento aparte: es lo que un navegador imprime de /cv. Por eso
  no pueden divergir.
-->
<script setup lang="ts">
/**
 * El nivel de encabezado lo decide QUIEN LLAMA, porque solo él sabe de qué cuelga.
 *
 * Estaba fijo en `h3` y el componente se usa en dos sitios: en la portada va dentro
 * de una sección con su `h2` —correcto— y en `/portafolio` cuelga directo del `h1`,
 * donde producía un salto H1 → H3. Quien lee saltando entre encabezados recibía una
 * pieza colgando de una sección que no existe.
 *
 * Lo cazó el gate de jerarquía, no una lectura: el arreglo anterior había puesto un
 * título accesible a la sección de piezas y aun así la página seguía saltando, por
 * este componente que estaba antes.
 */
withDefaults(defineProps<{ nivel?: 2 | 3 }>(), { nivel: 3 })
</script>

<template>
  <div class="grupo-icono panel flex flex-col gap-6 p-7 sm:flex-row sm:items-center sm:gap-8 sm:p-8">
    <Icono nombre="nota" class="w-14 shrink-0 text-azul sm:w-16" />

    <div class="flex-1">
      <p class="etiqueta mb-2">currículum</p>
      <component
        :is="`h${nivel}`"
        class="text-xl font-light tracking-tight text-light sm:text-2xl"
      >
        El CV completo, en dos idiomas.
      </component>
      <p class="medida mt-2 text-[0.93rem] leading-relaxed text-muted">
        Trayectoria, formación y el detalle técnico que no cabe en esta web. Se lee en el
        navegador o se descarga en PDF; los dos son el mismo documento.
      </p>
    </div>

    <div class="flex shrink-0 flex-wrap items-center gap-3">
      <Boton a="/cv" tipo="señal">Ver el CV</Boton>
      <Boton a="/cv/enerby-cv-es.pdf" tipo="linea" :flecha="false">PDF ES</Boton>
      <Boton a="/cv/enerby-cv-en.pdf" tipo="linea" :flecha="false">PDF EN</Boton>
    </div>
  </div>
</template>
