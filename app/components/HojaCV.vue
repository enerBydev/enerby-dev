<!--
  La hoja del CV.

  ═══ CLARA, Y DE UNA SOLA COLUMNA ═══

  Un CV lo lee primero un ATS y después una persona con prisa. Dos columnas
  confunden al ATS, que recorre el documento por orden de flujo y acaba mezclando
  las dos; el fondo oscuro arruina la impresión y gasta tóner ajeno. La identidad
  de enerby entra por la tipografía, el filete y un solo acento — no por invertir
  el papel.

  ═══ Y POR ESO «IDIOMAS» Y «ADICIONAL» SOLO SE EMPAREJAN EN PANTALLA ═══

  Son dos listas cortas, y apiladas gastan el doble de alto del que necesitan. En
  PANTALLA van en paralelo, que es donde las lee una persona.

  Al IMPRIMIR vuelven a apilarse, y no es una concesión: es el párrafo de arriba
  aplicado. Se midió con un extractor por posición —el que usan pdfminer, Tika y
  pdf.js, y por tanto la mayoría de los ATS— y con las dos columnas en el papel
  partía una frase en dos y separaba el encabezado IDIOMAS de su contenido. El
  ahorro era de 22,7 mm sobre 646, un 3,5 %, y ni siquiera quitaba una página.

  Cambiar cómo lo lee una máquina que decide si te llaman, a cambio de un 3,5 %
  de alto que nadie nota, es un mal negocio. El `.dos-columnas` de «Habilidades
  blandas» sí se imprime a dos porque cada elemento es una viñeta autocontenida:
  ahí el entrelazado no cambia lo que se lee.

  ═══ LO QUE SE VE ES LO QUE SE IMPRIME ═══

  En pantalla, la hoja flota sobre el fondo oscuro del sitio como un documento
  sobre una mesa. Al imprimir desaparece la mesa y queda la hoja, idéntica. No hay
  una versión web y otra de impresión que puedan divergir: hay una sola, y el
  medio decide qué la rodea.
-->
<script setup lang="ts">
import type { CV } from '~/data/cv'
import { contactoCV } from '~/data/cv'
import { proyectoPorSlug } from '~/data/proyectos'

const props = defineProps<{ cv: CV; pdf: string }>()

/**
 * ¿Esta carga es la que va a imprimirse a PDF?
 *
 * Lo dice la query, no una prop: es una decisión de quien navega, y la página
 * no tiene por qué saber quién la abre. En el HTML prerrenderizado la query está
 * vacía, que es justo lo que se quiere: lo que se indexa no lleva teléfono.
 */
const paraImprimir = computed(() => useRoute().query.imprimir === '1')

// «Volver» a donde estabas de verdad, no a un destino fijo.
// El tercer argumento dice qué NO cuenta como «donde estabas»: las dos versiones
// del CV son el mismo documento en dos idiomas, no dos páginas.
const volver = useVolver({
  reserva: '/portafolio',
  etiquetaReserva: props.cv.etiquetas.volver,
  // Las dos versiones del CV son el mismo documento en dos idiomas, no dos páginas.
  esLaMisma: (r) => r === '/cv' || r.startsWith('/cv/'),
  // El verbo, para que el botón no hable en español dentro del CV en inglés.
  verbo: props.cv.etiquetas.verboVolver,
  nombres: props.cv.etiquetas.nombresVolver,
})

/** Nombre, repo, año y stack salen de proyectos.ts; la prosa, del CV. */
const destacados = computed(() =>
  props.cv.destacados
    .map((d) => ({ ...d, p: proyectoPorSlug(d.slug) }))
    .filter((d) => d.p !== undefined),
)

/**
 * Los destacados agrupados por mitad del oficio, igual que el portafolio.
 *
 * El CV enseñaba una lista plana mientras `/portafolio` los divide en «Desarrollo
 * de software» y «Desarrollo web». Dos documentos del mismo trabajo contando la
 * misma historia de dos formas distintas se lee como descuido, y en un CV el orden
 * ES el argumento: agrupado dice «hago las dos cosas», en lista dice «hice cinco
 * cosas».
 *
 * Un grupo vacío no se pinta, por lo mismo que en el portafolio: una cabecera sobre
 * una lista sin piezas anuncia algo que no está.
 */
const destacadosPorCategoria = computed(() => {
  // El respaldo restaura la reversibilidad: sin él, un `content/cv.json` sin la
  // clave nueva —un revert, una pestaña del panel abierta desde antes del
  // despliegue— tumba el prerender con un 500 y Pages no publica. Medido: cuatro
  // errores y `dist/cv/index.html` sin generar. El esquema cambia en una fase, así
  // que el lector tiene que tolerar los datos viejos.
  const rotulos = props.cv.etiquetas.categorias ?? { software: 'Software', web: 'Web' }
  // Las claves salen del propio objeto, no de una lista escrita al lado: así una
  // categoría nueva entra sola, y si falta su rótulo lo dice el compilador en
  // `cv.ts` — que es donde hay que editarlo.
  return (Object.keys(rotulos) as (keyof typeof rotulos)[])
    .map((clave) => ({
      clave,
      titulo: rotulos[clave],
      piezas: destacados.value.filter((d) => d.p?.categoria === clave),
    }))
    .filter((g) => g.piezas.length > 0)
})

// Solo para el TEXTO. El `href` usa la URL entera: quitarle el esquema la deja
// inservible como enlace, y ese fue el motivo de que el repo se pintara como texto
// muerto durante meses.
const limpiarRepo = (url?: string) => (url ? url.replace(/^https?:\/\//, '') : '')
</script>

<template>
  <div class="envoltorio-hoja mx-auto w-full max-w-[880px] px-4 py-10 sm:px-8 sm:py-16">
    <!-- Barra de herramientas. Nunca se imprime. -->
    <div class="sin-impresion mb-8 flex flex-wrap items-center justify-between gap-4">
      <NuxtLink
        :to="volver.destino.value"
        class="etiqueta group inline-flex items-center gap-2.5"
        @click="volver.alPulsar"
      >
        <Icono
          nombre="flecha"
          :contenedor="false"
          class="w-4 rotate-180 transition-transform duration-200 group-hover:-translate-x-1"
        />
        {{ volver.texto.value }}
      </NuxtLink>

      <div class="flex flex-wrap items-center gap-3">
        <!--
          `replace` y no un push: cambiar de idioma NO es navegar a otro sitio, es
          releer el mismo documento. Con push, vue-router escribía `back = /cv/` y
          el botón «Volver» se quedaba atrapado entre las dos versiones. De paso, el
          botón Atrás del navegador deja de rebotar entre idiomas.
        -->
        <NuxtLink :to="cv.etiquetas.otroIdiomaRuta" replace class="etiqueta hover:text-aqua">
          {{ cv.etiquetas.otroIdioma }}
        </NuxtLink>
        <Boton :a="pdf" tipo="señal" :flecha="false">{{ cv.etiquetas.descargar }}</Boton>
      </div>
    </div>

    <article id="hoja" class="hoja" :lang="cv.codigo">
      <!-- ═══ cabecera ═══ -->
      <header class="hoja-cabecera">
        <div class="hoja-glifo" aria-hidden="true">
          <svg viewBox="0 0 132 132" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
            <path d="M31 15H18V101H31 M101 15H114V101H101" stroke-width="5" />
            <path d="M46 36L86 80 M86 36L46 80" stroke-width="13" />
          </svg>
        </div>
        <h1>{{ contactoCV.nombre }}</h1>
        <p class="hoja-titular">{{ cv.titular }}</p>
        <p class="hoja-contacto">
          <span>{{ contactoCV.ubicacion[cv.codigo] }}</span>
          <span class="sep">|</span>
          <a :href="`mailto:${contactoCV.email}`">{{ contactoCV.email }}</a>
          <!--
            EL TELÉFONO SOLO EN EL PDF, y no es paranoia de más.

            `/cv/` y `/cv/en/` están en el sitemap y sin `noindex` a propósito: que
            Google encuentre este CV cuando alguien busque el nombre es una ventaja.
            Pero un número en texto plano dentro de una página indexada es
            exactamente el dato que recogen los bots que arman listas para robocalls
            y SMS. El correo se queda —es el canal esperado para un primer contacto
            y aguanta mejor el spam masivo—; el teléfono se va donde ya cumple su
            función.

            Quien descarga el PDF ya decidió que le interesas, y ese paso filtra a
            casi todo el rascado automático. No es perfecto —Google también indexa
            texto de PDF— pero es un salto real de exposición.

            La página se PRERRENDERIZA, así que el HTML servido no lo lleva: solo
            aparece tras la hidratación, y solo con `?imprimir=1`, que es como se
            pide la versión imprimible desde el navegador. El PDF canónico no
            sale de esta página: lo compila LaTeX (`just cv`).

            LO QUE ESTO NO ES, medido y no supuesto: el número sigue en el bundle
            de JavaScript, y ese chunk se declara con `modulepreload` desde LAS DOCE
            páginas — o sea que está a UN GET de distancia de `/cv/`, sin ejecutar
            una línea de código. Lo mismo el PDF, enlazado con un `<a>` normal y sin
            `Disallow` en robots.txt.

            Una versión anterior de este comentario decía «quien analice los .js lo
            encuentra», que sugiere un trabajo deliberado. La verdad es más floja:
            un `wget -r` de un salto lo tiene. Lo que se gana es pasar de «el número
            en el CUERPO de una página indexada» a «el número a un salto de ella».
            Los bots que arman listas raspan texto de HTML, así que sigue siendo una
            mejora real — pero es esa, y no otra.
          -->
          <template v-if="paraImprimir">
            <span class="sep">|</span>
            <span>{{ contactoCV.telefono }}</span>
          </template>
        </p>
        <p class="hoja-contacto">
          <template v-for="(e, i) in contactoCV.enlaces" :key="e.href">
            <span v-if="i > 0" class="sep">|</span>
            <a :href="e.href" class="hoja-enlace">{{ e.texto }}</a>
          </template>
        </p>
      </header>

      <!-- ═══ perfil ═══ -->
      <section>
        <h2>{{ cv.etiquetas.perfil }}</h2>
        <p class="parrafo">{{ cv.resumen }}</p>
      </section>

      <!-- ═══ proyectos destacados ═══ -->
      <section>
        <h2>{{ cv.etiquetas.destacados }}</h2>
        <!--
          Agrupados como en /portafolio. En un CV el ORDEN es el argumento:
          agrupado dice «hago las dos cosas», en lista dice «hice cinco cosas».
          Un grupo vacío no se pinta, por lo mismo que allí.
        -->
        <template v-for="g in destacadosPorCategoria" :key="g.clave">
          <h3 class="grupo-categoria">{{ g.titulo }}</h3>
          <div v-for="d in g.piezas" :key="d.slug" class="entrada">
            <div class="entrada-fila">
              <h4>{{ d.p!.nombre }}</h4>
              <span class="entrada-meta">{{ d.p!.anio }}</span>
            </div>
            <p v-if="d.p!.repo || d.p!.demo" class="entrada-sub">
              <a v-if="d.p!.repo" :href="d.p!.repo" class="hoja-enlace">{{ limpiarRepo(d.p!.repo) }}</a>
              <span v-if="d.p!.repo && d.p!.demo" class="sep">|</span>
              <!--
                `demo` NO se pintaba en absoluto. El caso peor se veía hoy mismo:
                el destacado `enerby-dev` no tiene `repo`, así que su fila salía
                vacía — y su `demo`, que sí existe, tampoco aparecía.
              -->
              <a v-if="d.p!.demo" :href="d.p!.demo" class="hoja-enlace">{{ limpiarRepo(d.p!.demo) }}</a>
            </p>
            <ul>
              <li v-for="(l, i) in d.lineas" :key="i">{{ l }}</li>
            </ul>
            <p class="entrada-tec">{{ cv.etiquetas.stack }}: {{ d.p!.stack.join(' · ') }}</p>
        </div>
        </template>
      </section>

      <!-- ═══ experiencia ═══ -->
      <section>
        <h2>{{ cv.etiquetas.experiencia }}</h2>
        <div v-for="(e, i) in cv.experiencia" :key="i" class="entrada">
          <div class="entrada-fila">
            <h3>{{ e.rol }}</h3>
            <span class="entrada-meta">{{ e.periodo }}</span>
          </div>
          <div class="entrada-fila">
            <p class="entrada-sub">{{ e.org }}</p>
            <span class="entrada-meta">{{ e.lugar }}</span>
          </div>
          <ul>
            <li v-for="(pt, j) in e.puntos" :key="j">{{ pt }}</li>
          </ul>
          <p v-if="e.tecnologias" class="entrada-tec">{{ e.tecnologias }}</p>
        </div>
      </section>

      <!-- ═══ habilidades ═══ -->
      <section>
        <h2>{{ cv.etiquetas.habilidades }}</h2>
        <div v-for="g in cv.habilidades" :key="g.titulo" class="entrada entrada-compacta">
          <h3>{{ g.titulo }}</h3>
          <p v-for="(l, i) in g.lineas" :key="i" class="entrada-linea">{{ l }}</p>
        </div>
      </section>

      <!-- ═══ blandas ═══ -->
      <section>
        <h2>{{ cv.etiquetas.blandas }}</h2>
        <ul class="dos-columnas">
          <li v-for="b in cv.blandas" :key="b">{{ b }}</li>
        </ul>
      </section>

      <!-- ═══ formación ═══ -->
      <section>
        <h2>{{ cv.etiquetas.formacion }}</h2>
        <div v-for="f in cv.formacion" :key="f.titulo" class="entrada">
          <div class="entrada-fila">
            <h3>{{ f.titulo }}</h3>
            <span class="entrada-meta">{{ f.periodo }}</span>
          </div>
          <p class="entrada-sub">{{ f.centro }}</p>
          <p class="entrada-linea">{{ f.nota }}</p>
        </div>
      </section>

      <!--
        ═══ cursos y certificaciones ═══

        `v-if` sobre la longitud, que cubre a la vez «la clave no está» y «la lista
        está vacía». Un CV sin cursos NO enseña la sección: una sección vacía dice
        más de ti que no tenerla, y lo que dice no es bueno. Es la misma doctrina
        del interruptor de Recursos en `sitio.ts`.

        Y por eso el campo es opcional en el tipo: declararlo requerido no compraría
        ninguna garantía —el compilador no ve una clave ausente en un JSON
        aseverado— y a cambio obligaría a que existiera aunque estuviese vacía.
      -->
      <section v-if="cv.cursos?.length">
        <h2>{{ cv.etiquetas.cursos }}</h2>
        <div v-for="c in cv.cursos" :key="c.titulo" class="entrada entrada-compacta">
          <div class="entrada-fila">
            <h3>{{ c.titulo }}</h3>
            <span class="entrada-meta">{{ c.periodo }}</span>
          </div>
          <p class="entrada-sub">
            <span>{{ c.emisor }}</span>
            <template v-if="c.credencial">
              <span class="sep">|</span>
              <a :href="c.credencial" class="hoja-enlace">{{ limpiarRepo(c.credencial) }}</a>
            </template>
          </p>
        </div>
      </section>

      <!--
        ═══ idiomas e información adicional, en paralelo SOLO EN PANTALLA ═══

        Son dos listas cortas y apiladas gastan el doble de alto del que necesitan,
        así que en pantalla van lado a lado. En papel NO: ver la cabecera de este
        archivo — un extractor por posición parte las frases y separa el encabezado
        de su contenido, y el PDF es justo lo que lee el ATS.

        En pantallas estrechas también se apilan: dos columnas de 4 cm no se leen.
      -->
      <div class="pareja sin-corte">
        <section>
          <h2>{{ cv.etiquetas.idiomas }}</h2>
          <p v-for="i in cv.idiomas" :key="i" class="entrada-linea">{{ i }}</p>
        </section>

        <section>
          <h2>{{ cv.etiquetas.adicional }}</h2>
          <dl class="adicional">
            <template v-for="a in cv.adicional" :key="a.k">
              <dt>{{ a.k }}</dt>
              <dd>{{ a.v }}</dd>
            </template>
          </dl>
        </section>
      </div>
    </article>
  </div>
</template>

<style scoped>
/* =============================================================================
   La hoja
   =============================================================================
   Medidas en milímetros y puntos, no en rem: esto es un documento de papel y el
   tamaño de fuente del navegador no debe moverlo. En pantalla se ve exactamente
   con las proporciones con las que se va a imprimir.
   ============================================================================= */
.hoja {
  background: #ffffff;
  color: #14181a;
  font-family: 'Jost', 'Century Gothic', system-ui, sans-serif;
  font-size: 10.2pt;
  line-height: 1.5;
  letter-spacing: 0;
  padding: 14mm 15mm;
  border: 1px solid rgba(46, 127, 184, 0.25);
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.55);
}

.hoja-cabecera {
  text-align: center;
  padding-bottom: 4mm;
  border-bottom: 1.5pt solid #14181a;
  margin-bottom: 5mm;
  position: relative;
}
.hoja-glifo {
  width: 9mm;
  margin: 0 auto 3mm;
  color: #0f7fb5;
}
.hoja-glifo svg {
  width: 100%;
  height: auto;
  display: block;
}
.hoja h1 {
  font-size: 20pt;
  font-weight: 500;
  letter-spacing: -0.02em;
  margin: 0 0 1.5mm;
  color: #0b0e10;
}
.hoja-titular {
  font-size: 10.5pt;
  color: #3d4a4d;
  margin: 0 0 3mm;
}
.hoja-contacto {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 7.8pt;
  color: #3d4a4d;
  margin: 0 0 1mm;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0 2mm;
}
.hoja-contacto a {
  color: #0f7fb5;
  text-decoration: none;
}
.hoja-contacto .sep {
  color: rgba(46, 127, 184, 0.5);
}

.hoja section {
  margin-bottom: 5mm;
}
.hoja h2 {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 8pt;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #0f7fb5;
  margin: 0 0 2.5mm;
  padding-bottom: 1.2mm;
  border-bottom: 0.6pt solid rgba(46, 127, 184, 0.35);
}
/* `h4` va con `h3`: el nombre del proyecto bajó un nivel al agruparse por
   categoría, pero su papel en la página —y por tanto su aspecto— no cambió. */
.hoja h3,
.hoja h4 {
  font-size: 10.4pt;
  font-weight: 500;
  color: #0b0e10;
  margin: 0;
  letter-spacing: -0.01em;
}
.parrafo {
  margin: 0;
  text-align: justify;
  hyphens: auto;
}

/* Una entrada de trabajo NO se parte entre dos páginas: media entrada arriba y
   media abajo es el defecto de maquetación más común de un CV. */
.entrada {
  margin-bottom: 3.5mm;
  break-inside: avoid;
  page-break-inside: avoid;
}
.entrada-compacta {
  margin-bottom: 2.5mm;
}
.entrada-fila {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0 3mm;
}
.entrada-meta {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 7.6pt;
  color: #5a686b;
  white-space: nowrap;
}
/* El rótulo de cada mitad del oficio. Discreto: lo que manda son los proyectos,
   esto solo dice de qué familia son. Mismo tratamiento que un h2 pero un peldaño
   por debajo, para que la jerarquía se lea igual en pantalla que con lector. */
.grupo-categoria {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 7.6pt;
  font-weight: 500;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #3d4a4d;
  margin: 2.5mm 0 1mm;
}
.grupo-categoria:first-of-type {
  margin-top: 1mm;
}

.entrada-sub {
  font-size: 9.4pt;
  font-style: italic;
  color: #3d4a4d;
  margin: 0.4mm 0 1mm;
}
/* Los enlaces de la hoja son PULSABLES pero no gritan: heredan el color de donde
   están y no llevan subrayado. Un CV lleno de azul subrayado se lee peor, y el
   objetivo aquí era que se pudieran pulsar, no que se notaran. En la cabecera hay
   una regla más específica (`.hoja-contacto a`) que sí les da el azul del kit. */
.hoja-enlace {
  color: inherit;
  text-decoration: none;
}
.entrada-sub .sep {
  color: rgba(61, 74, 77, 0.45);
  margin: 0 1.5mm;
}
.entrada-linea {
  font-size: 9.4pt;
  color: #3d4a4d;
  margin: 0 0 0.8mm;
}
.entrada-tec {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 7.6pt;
  color: #5a686b;
  margin: 1.2mm 0 0;
}
.hoja ul {
  list-style: none;
  margin: 1mm 0 0;
  padding: 0;
}
.hoja ul li {
  position: relative;
  padding-left: 4mm;
  margin-bottom: 0.9mm;
}
.hoja ul li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0.52em;
  width: 2.2mm;
  height: 0.6pt;
  background: #0f7fb5;
}
.dos-columnas {
  columns: 2;
  column-gap: 8mm;
}
/* Dos secciones hermanas en paralelo, y SOLO en pantalla.

   `grid` y no `columns`: con `columns` el navegador reparte el CONTENIDO entre las
   dos y podría partir una sección por la mitad; aquí lo que va en paralelo son los
   dos bloques enteros.
  
   La regla vive dentro de `@media screen` a propósito. En papel se apilan, porque
   un extractor por posición —el que usan los ATS— mezcla las columnas: ver la
   cabecera del archivo. */
@media screen and (min-width: 561px) {
  .pareja {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0 8mm;
    align-items: start;
  }
  .pareja > section {
    margin-bottom: 0;
  }
}
.dos-columnas li {
  break-inside: avoid;
}
.adicional {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.8mm 4mm;
  margin: 0;
}
.adicional dt {
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 7.6pt;
  color: #5a686b;
  text-transform: lowercase;
  letter-spacing: 0.08em;
}
.adicional dd {
  margin: 0;
  font-size: 9.4pt;
  color: #3d4a4d;
}
.sin-corte {
  break-inside: avoid;
  page-break-inside: avoid;
}


/* =============================================================================
   Impresión
   =============================================================================
   Sin sombra, sin borde y sin relleno propio: los márgenes los pone @page, y
   duplicarlos deja el texto flotando en mitad del folio.
   ============================================================================= */
@page {
  size: A4;
  margin: 13mm 14mm;
}

@media print {
  .sin-impresion {
    display: none !important;
  }
  /* El envoltorio de pantalla desaparece: su ancho máximo en píxeles y su relleno
     se SUMABAN a los márgenes de @page y empujaban el texto fuera del área
     imprimible. Se veía como texto cortado por el borde derecho. */
  .envoltorio-hoja {
    max-width: none !important;
    width: auto !important;
    margin: 0 !important;
    padding: 0 !important;
  }
  .hoja {
    border: none;
    box-shadow: none;
    padding: 0;
    font-size: 9.8pt;
  }
  /* El filete azul y el glifo son parte del documento, no decoración de pantalla:
     sin esto, el navegador los descarta al imprimir en «ahorro de tinta» y el CV
     pierde lo único que lo distingue de una plantilla. */
  .hoja,
  .hoja * {
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
}
</style>
