<!--
  La banda del CV: el currículum, expuesto donde se busca.

  Tres acciones y en este orden: primero VER —porque leerlo en el navegador no
  obliga a descargar nada y se ve igual que el papel—, después los dos PDF para
  quien tiene que subir un archivo a un portal de empleo.

  El PDF no es un documento aparte: es lo que un navegador imprime de /cv. Por eso
  no pueden divergir.
-->
<template>
  <div class="grupo-icono panel flex flex-col gap-6 p-7 sm:flex-row sm:items-center sm:gap-8 sm:p-8">
    <Icono nombre="nota" class="w-14 shrink-0 text-azul sm:w-16" />

    <div class="flex-1">
      <p class="etiqueta mb-2">currículum</p>
      <h3 class="text-xl font-light tracking-tight text-light sm:text-2xl">
        El CV completo, en dos idiomas.
      </h3>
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
