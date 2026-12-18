<!--
  El panel interno.

  ═══ CÓMO PUBLICA ═══

  No hay base de datos. El panel edita el JSON que ya alimenta al sitio y, al
  publicar, lo escribe en el repositorio con la API de GitHub. El push dispara el
  despliegue que ya existe. Consecuencias que importan:

    · cada cambio del portafolio es un COMMIT, con fecha, diff y marcha atrás
    · el contenido nunca sale de tu repositorio
    · se publica en `develop`, no en `main`: el despliegue de esa rama se
      actualiza, pero PRODUCCIÓN no cambia hasta el release
    · publicar tarda lo que tarda un despliegue (~2 min 30 s), y ese retraso es
      margen para arrepentirse, no un coste
    · si la rama se movió mientras editabas, la publicación se rechaza (409) en
      vez de pisar lo que otro escribió: recargar y volver a aplicar es el camino

  ═══ LA CERRADURA ═══

  NO HAY CONTRASEÑA QUE TECLEAR. Cloudflare Access va delante de /panel, y todo el
  panel cuelga de ahí —su API incluida, en /panel/api/*— para que una sola
  aplicación lo cubra y baste una sesión: entras con tu correo, Access te deja pasar
  y le adjunta a cada petición un JWT firmado que el servidor verifica. Por eso la página intenta
  cargar el contenido SIN pedir nada, y solo enseña el formulario de token si esa
  vía falla — que en la práctica solo ocurre en desarrollo local, donde no hay
  Access delante.

  El bearer de reserva, cuando se usa, se guarda en `sessionStorage` y no en
  `localStorage`: se borra al cerrar la pestaña.
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { esProyecto } from '~/data/contrato-proyecto'
import type { CV, DestacadoCV, Puesto } from '~/data/cv'
import type { Proyecto } from '~/data/proyectos'

definePageMeta({ layout: 'hoja' })

useSeoMeta({
  title: 'Panel',
  // Fuera de los buscadores. No es la defensa —eso es Access— pero no hay razón
  // para que una página de acceso aparezca en un resultado de búsqueda.
  robots: 'noindex, nofollow',
})

// ── acceso ────────────────────────────────────────────────────────────────────
const CLAVE = 'enerby-panel-token'
const token = ref('')
const entrando = ref(false)
const errorAcceso = ref('')

// ── contenido ─────────────────────────────────────────────────────────────────
const proyectos = ref<Proyecto[]>([])
/**
 * Entradas del archivo que ni siquiera son fichas — un `null`, un número, una
 * cadena suelta.
 *
 * Se guardan aparte en vez de tirarlas. Tirarlas sería repetir el defecto que este
 * panel acaba de dejar de tener: publicar borraba en silencio lo que no entendía.
 * Y dejarlas pasar al formulario tumba la página entera — medido: una entrada
 * `null` daba «Cannot read properties of null (reading 'nombre')» y el panel no
 * cargaba, ni para editar el CV, ni para ver los mensajes.
 *
 * Mientras haya alguna, no se puede publicar: hay que arreglar el archivo. Es la
 * única salida que no pierde nada.
 */
const noSonFichas = ref<unknown[]>([])
const cv = ref<{ es: CV; en: CV } | null>(null)
const cargado = ref(false)

/**
 * El estado del CV inglés, tal como lo devuelve el endpoint.
 *
 * Se declara aquí y no se importa del servidor para no atar la app a `server/`:
 * es el contrato de una respuesta, y la prueba del panel comprueba que el
 * endpoint manda estos campos. El EN en sí NO vive aquí: vive en `cv.en`, crudo,
 * y esta vista no lo modifica.
 */
interface UnidadDeTraduccion {
  clave: string
  ruta: string
  rutaIndice: string
  estado: 'humano' | 'maquina' | 'revisado' | 'pendiente' | null
  accion: string
  motivo: string
  proveedor: string | null
  modelo: string | null
  fecha: string | null
  revisable: boolean
  diff: string
  textoEn: string | null
}
interface TraduccionDelCv {
  ok: boolean
  error?: string
  unidades: UnidadDeTraduccion[]
  resumen: { humano: number; maquina: number; revisado: number; pendiente: number }
  bloqueos: string[]
  huerfanas: number
  revisables: number
  comandoRevision: string
}
const traduccion = ref<TraduccionDelCv | null>(null)

/**
 * De dónde salió lo que se está editando, para no publicar sobre otra cosa.
 *
 * `baseSha` es la punta de rama que se cargó y `huellas` la huella de cada
 * archivo leído. El endpoint las comprueba contra el repositorio antes de
 * commitear; si algo cambió, 409 y no se escribe. Sin `baseSha` (GitHub no
 * respondió al cargar) no se publica: a ciegas es como se pisa trabajo ajeno.
 */
const baseSha = ref('')
const huellas = ref<Record<string, string>>({})
/** La rama de publicación, servida por la API para no repetir el literal. */
const rama = ref('develop')

// ── mensajes del formulario ───────────────────────────────────────────────────
interface Mensaje {
  id: number
  creado: string
  nombre: string
  correo: string
  empresa: string | null
  tipo: string
  plazo: string | null
  presupuesto: string | null
  mensaje: string
  leido: number
}
const mensajes = ref<Mensaje[]>([])
const sinBase = ref(false)
const sinLeer = computed(() => mensajes.value.filter((m) => !m.leido).length)

async function cargarMensajes(t: string) {
  try {
    const r = await $fetch<{ mensajes: Mensaje[]; sinBase: boolean }>('/panel/api/mensajes', {
      headers: autorizacion(t),
    })
    mensajes.value = r.mensajes
    sinBase.value = r.sinBase
  } catch {
    // Que no haya mensajes no puede impedir editar el contenido: son dos cosas
    // distintas y una caída de D1 no debe bloquear la otra.
    sinBase.value = true
  }
}

async function marcarLeido(m: Mensaje) {
  const nuevo = m.leido ? 0 : 1
  m.leido = nuevo
  await $fetch('/panel/api/leido', {
    method: 'POST',
    headers: autorizacion(token.value),
    body: { id: m.id, leido: !!nuevo },
  }).catch(() => {
    m.leido = nuevo ? 0 : 1
  })
}

const fecha = (iso: string) =>
  new Date(iso).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })

// ── estado de la interfaz ─────────────────────────────────────────────────────
const pestana = ref<'proyectos' | 'cv' | 'mensajes'>('proyectos')
const idioma = ref<'es' | 'en'>('es')
const abierto = ref<string | null>(null)
const mensaje = ref('')
const publicando = ref(false)
const resultado = ref<{ url: string; sha: string } | null>(null)
const errorPublicar = ref('')

/**
 * El documento que se EDITA: siempre el español.
 *
 * El inglés es generado y de solo lectura (ver la pestaña EN): lo escribe el
 * pipeline de traducción, no este formulario. Antes el editor colgaba de
 * `cv[idioma]`, así que cambiar un destacado en ES obligaba a repetirlo a mano
 * en EN y los dos documentos se descompensaban en silencio.
 */
const cvEs = computed(() => (cv.value ? cv.value.es : null))

/** Sin token: la sesión de Access viaja sola en la cookie del mismo origen. */
function autorizacion(t: string): Record<string, string> {
  return t ? { authorization: `Bearer ${t}` } : {}
}

async function cargar(t: string) {
  // `unknown[]`, y no `Proyecto[]`: el endpoint sirve el archivo TAL CUAL para que
  // una ficha que no cumpla el contrato se pueda ver y arreglar en vez de
  // desaparecer al publicar. Declararlo `Proyecto[]` sería una afirmación, no una
  // comprobación — `vue-tsc` la aceptaría y todo el formulario operaría sobre una
  // garantía que ya no existe.
  const datos = await $fetch<{
    proyectos: unknown[]
    cv: { es: CV; en: CV }
    traduccion: TraduccionDelCv
    rama: string
    baseSha: string
    huellas: Record<string, string>
  }>('/panel/api/contenido', { headers: autorizacion(t) })
  // El reparto vive en `~/utils/fichas` y no aquí: dentro del componente no se
  // puede probar sin levantar un navegador, y lo que no se prueba se afirma.
  const reparto = repartirFichas<Proyecto>(datos.proyectos, proyectoNuevo)
  proyectos.value = reparto.editables
  noSonFichas.value = reparto.noSonFichas
  cv.value = datos.cv
  traduccion.value = datos.traduccion ?? null
  rama.value = datos.rama ?? rama.value
  baseSha.value = datos.baseSha ?? ''
  huellas.value = datos.huellas ?? {}
  cargado.value = true
  await cargarMensajes(t)
  await cargarSalud(t)
}

/**
 * El estado de las integraciones.
 *
 * Existe porque hasta ahora la única forma de saber si un token rotado funcionaba
 * era USARLO: publicar y ver si salía 403 tras dos minutos de despliegue. Los dos
 * fallos que cubre son silenciosos por diseño y los dos ya han pasado aquí.
 *
 * Va aparte de `cargar` y con su propio `catch`: si esta comprobación falla, el
 * panel tiene que seguir funcionando. Un diagnóstico que puede tumbar aquello que
 * diagnostica no sirve de nada.
 */
const salud = ref<{ nombre: string; ok: boolean; detalle: string }[]>([])
const saludCargando = ref(false)

async function cargarSalud(t: string) {
  saludCargando.value = true
  try {
    const r = await $fetch<{ integraciones: typeof salud.value }>('/panel/api/salud', {
      headers: autorizacion(t),
    })
    salud.value = r.integraciones
  } catch {
    salud.value = [{ nombre: 'Comprobación', ok: false, detalle: 'no se pudo consultar el estado' }]
  } finally {
    saludCargando.value = false
  }
}

async function entrar() {
  errorAcceso.value = ''
  entrando.value = true
  try {
    await cargar(token.value)
    sessionStorage.setItem(CLAVE, token.value)
  } catch (e) {
    const codigo = (e as { statusCode?: number }).statusCode
    errorAcceso.value =
      codigo === 401
        ? 'Ese token no es el del panel.'
        : codigo === 503
          ? 'El panel no está configurado en este despliegue. Falta NUXT_PANEL_TOKEN.'
          : `No se pudo cargar el contenido (${codigo ?? 'sin código'}).`
  } finally {
    entrando.value = false
  }
}

function salir() {
  sessionStorage.removeItem(CLAVE)
  token.value = ''
  cargado.value = false
  proyectos.value = []
  cv.value = null
  traduccion.value = null
  baseSha.value = ''
  huellas.value = {}
}

const comprobando = ref(true)
// En producción hay Access delante y NO existe token de reserva: ofrecer un
// formulario de token ahí es mandar a alguien a una puerta que no abre. Solo se
// enseña en desarrollo local; fuera, lo que se dice es que la sesión no está y
// cómo recuperarla.
const enLocal = ref(false)

onMounted(async () => {
  enLocal.value = import.meta.dev || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  // Primero SIN token: si Access dejó pasar, su cookie ya viaja con la petición y
  // no hay nada que preguntar. Este es el camino normal en producción.
  try {
    await cargar('')
    return
  } catch (e) {
    // Sin sesión de Access válida. Puede ser desarrollo local —donde no la hay— o
    // que caducó. El mensaje se guarda: decir «algo falló» no ayuda a nadie.
    const codigo = (e as { statusCode?: number }).statusCode
    errorAcceso.value = codigo ? `La API respondió ${codigo}.` : ''
  } finally {
    comprobando.value = false
  }

  const guardado = sessionStorage.getItem(CLAVE)
  if (!guardado) return
  token.value = guardado
  try {
    await cargar(guardado)
  } catch {
    sessionStorage.removeItem(CLAVE)
    token.value = ''
  }
})

// ── proyectos ─────────────────────────────────────────────────────────────────
function proyectoNuevo(): Proyecto {
  return {
    slug: '',
    nombre: '',
    resumen: '',
    problema: '',
    aporte: [''],
    stack: [''],
    estado: 'activo',
    categoria: 'software',
    anio: String(new Date().getFullYear()),
    clave: '',
  }
}

function anadirProyecto() {
  proyectos.value = [proyectoNuevo(), ...proyectos.value]
  abierto.value = 'nuevo-0'
}

function quitarProyecto(i: number) {
  proyectos.value = proyectos.value.filter((_, k) => k !== i)
}

function moverProyecto(i: number, delta: number) {
  const j = i + delta
  if (j < 0 || j >= proyectos.value.length) return
  const copia = [...proyectos.value]
  const [x] = copia.splice(i, 1)
  copia.splice(j, 0, x as Proyecto)
  proyectos.value = copia
}

// ── destacados del CV ─────────────────────────────────────────────────────────
//
// El CV declara QUÉ proyectos destaca, por slug, y escribe su propia prosa. Hasta
// ahora el panel no los tocaba: añadir un proyecto en la pestaña «Proyectos» no lo
// metía en el CV nunca, y no había forma de arreglarlo desde aquí. Resultado
// medido: 5 fichas en el panel, 3 en el CV, y `oc-diagdoc` y
// `affinity-legacy-bridge` fuera sin que nada lo dijera.

/** Los proyectos que el CV NO destaca. Sirve para verlo, no para decidir por nadie. */
const sinDestacar = computed(() => {
  if (!cvEs.value) return []
  const yaEstan = new Set(cvEs.value.destacados.map((d) => d.slug))
  return proyectos.value.filter((p) => p.slug && !yaEstan.has(p.slug))
})

/** Los proyectos que este destacado puede elegir: los libres, más el que ya tiene. */
function elegiblesPara(suyo: string) {
  return proyectos.value.filter((p) => p.slug === suyo || sinDestacar.value.includes(p))
}

/** El nombre de un proyecto por su slug, para no enseñar solo el identificador. */
const nombreDeSlug = (slug: string) =>
  proyectos.value.find((p) => p.slug === slug)?.nombre ?? '(no existe)'

/**
 * Las operaciones de ESTRUCTURA tocan SOLO el ES.
 *
 * El inglés es un documento GENERADO: lo escribe el pipeline de traducción desde
 * el ES, con su lock y su revisión. Este formulario no lo edita, así que tampoco
 * puede espejarle cambios: publicar rechaza cualquier EN distinto del vigente
 * (400) y el agregado se regenera con el EN que ya está en la rama.
 *
 * Consecuencia que la interfaz dice: cambiar la estructura en ES (un destacado,
 * un curso) deja el EN viejo hasta que se corre el pipeline, y publicar lo
 * bloquea con un mensaje que pide justo eso. Es preferible a dos documentos que
 * se descompensan en silencio.
 */
function enEs(fn: (c: CV) => void) {
  if (!cv.value) return
  fn(cv.value.es)
}

function anadirDestacado() {
  // Se propone el primero que falte: es lo que casi siempre se quiere y evita
  // empezar por un slug vacío, que `publicar` rechazaría.
  const sugerido = sinDestacar.value[0]?.slug
  if (!sugerido) return
  enEs((c) => {
    c.destacados = [...c.destacados, { slug: sugerido, lineas: [''] }]
  })
}

function quitarDestacado(i: number) {
  enEs((c) => {
    c.destacados = c.destacados.filter((_, k) => k !== i)
  })
}

function moverDestacado(i: number, delta: number) {
  enEs((c) => {
    const j = i + delta
    if (j < 0 || j >= c.destacados.length) return
    const copia = [...c.destacados]
    const [x] = copia.splice(i, 1)
    copia.splice(j, 0, x as DestacadoCV)
    c.destacados = copia
  })
}

/** El slug también es estructura: cambiarlo en un idioma y no en el otro los desparejaría. */
function elegirProyecto(i: number, slug: string) {
  enEs((c) => {
    const d = c.destacados[i]
    if (d) d.slug = slug
  })
}

// ── cursos y certificaciones ──────────────────────────────────────────────────
function anadirCurso() {
  enEs((c) => {
    c.cursos = [...(c.cursos ?? []), { titulo: '', emisor: '', periodo: '' }]
  })
}

function quitarCurso(i: number) {
  enEs((c) => {
    c.cursos = (c.cursos ?? []).filter((_, k) => k !== i)
  })
}

// ── experiencia del CV ────────────────────────────────────────────────────────
function puestoNuevo(): Puesto {
  return { rol: '', org: '', periodo: '', lugar: '', puntos: [''] }
}

function anadirPuesto() {
  if (!cvEs.value) return
  cvEs.value.experiencia = [puestoNuevo(), ...cvEs.value.experiencia]
}

function quitarPuesto(i: number) {
  if (!cvEs.value) return
  cvEs.value.experiencia = cvEs.value.experiencia.filter((_, k) => k !== i)
}

function moverPuesto(i: number, delta: number) {
  if (!cvEs.value) return
  const j = i + delta
  const lista = cvEs.value.experiencia
  if (j < 0 || j >= lista.length) return
  const copia = [...lista]
  const [x] = copia.splice(i, 1)
  copia.splice(j, 0, x as Puesto)
  cvEs.value.experiencia = copia
}

// ── publicar ──────────────────────────────────────────────────────────────────
async function publicar() {
  errorPublicar.value = ''
  resultado.value = null
  // Con entradas que no son fichas, publicar las perdería: el formulario no las
  // puede representar, así que no viajarían en el cuerpo. Se para AQUÍ y se dice
  // qué pasa, en vez de dejar que el servidor lo rechace con un mensaje sobre un
  // índice que en esta pantalla no existe.
  if (noSonFichas.value.length > 0) {
    errorPublicar.value =
      `Hay ${noSonFichas.value.length} entrada(s) en content/proyectos.json que no son ` +
      `fichas (un null, un número o una cadena suelta). Publicar ahora las perdería. ` +
      `Arregla el archivo en el repositorio y vuelve a entrar.`
    return
  }
  // Sin punta de rama no hay comprobación posible, y publicar sin ella es
  // exactamente lo que este cambio quita: mejor no dejar el botón hacer nada.
  if (!baseSha.value) {
    errorPublicar.value =
      'No se pudo comprobar la rama al cargar el panel (¿GitHub no respondió?). ' +
      'Recarga antes de publicar: sin eso no se sabe si pisarías trabajo ajeno.'
    return
  }
  publicando.value = true
  try {
    // `cv.value` y `proyectos.value` ENTEROS, tal como se cargaron: nada se
    // reconstruye campo a campo. Una reconstrucción perdería las claves que el
    // formulario no conoce, que es justo lo que este panel no puede hacer.
    const r = await $fetch<{ sha: string; url: string; huellas: Record<string, string> }>(
      '/panel/api/publicar',
      {
        method: 'POST',
        headers: autorizacion(token.value),
        body: {
          proyectos: proyectos.value,
          cv: cv.value,
          mensaje: mensaje.value,
          baseSha: baseSha.value,
          huellas: huellas.value,
        },
      },
    )
    resultado.value = r
    // Lo publicado es la punta nueva: se puede seguir editando y publicando sin
    // recargar. Las huellas las devuelve el servidor porque son las del contenido
    // que acaba de quedar escrito, no las de lo que había al cargar.
    baseSha.value = r.sha
    huellas.value = { ...huellas.value, ...r.huellas }
    mensaje.value = ''
  } catch (e) {
    const err = e as { statusCode?: number; data?: { message?: string }; message?: string }
    // El mensaje del servidor dice QUÉ CAMPO falla. Sustituirlo por un genérico
    // convertiría un error accionable en «algo salió mal».
    errorPublicar.value = err.data?.message ?? err.message ?? 'No se pudo publicar'
  } finally {
    publicando.value = false
  }
}
/**
 * Recargar, desde el SCRIPT y no desde la plantilla.
 *
 * Estaba como `@click="() => location.reload()"`, y en el scope de una plantilla de
 * Vue `location` no resuelve al global: el botón «Volver a entrar» no hacía NADA, en
 * silencio. Es el mismo defecto que ya costó el botón de imprimir del CV con
 * `window.print()`, repetido en el único sitio donde no se había mirado.
 *
 * Lo cazó `vue-tsc --build` en cuanto la comprobación de tipos empezó a comprobar
 * algo: con `--noEmit` sobre un `tsconfig` de `files: []` salía verde.
 */
function recargar() {
  window.location.reload()
}
</script>

<template>
  <div class="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
    <!-- ═══ comprobando la sesión de Access ═══ -->
    <p v-if="comprobando" class="etiqueta">comprobando la sesión…</p>

    <!-- ═══ sin sesión de Access (producción) ═══ -->
    <div v-else-if="!cargado && !enLocal" class="mx-auto max-w-md">
      <div class="mb-8 flex items-center gap-4">
        <GlifoX class="w-10 shrink-0 text-aqua" />
        <div>
          <p class="etiqueta etiqueta-señal">panel://interno</p>
          <h1 class="mt-1 text-2xl font-light tracking-tight">Sesión no válida</h1>
        </div>
      </div>
      <div class="panel flex flex-col gap-5 p-7">
        <p class="text-[0.92rem] leading-relaxed text-muted">
          Cloudflare Access te dejó entrar en la página, pero la sesión no vale para cargar el
          contenido — normalmente porque caducó. Volver a entrar lo arregla.
        </p>
        <div class="flex flex-wrap items-center gap-3">
          <button type="button" class="btn-señal" @click="recargar">
            Volver a entrar
          </button>
          <a href="/cdn-cgi/access/logout" class="etiqueta hover:text-aqua">cerrar sesión</a>
          <NuxtLink to="/" class="etiqueta hover:text-aqua">volver al sitio</NuxtLink>
        </div>
        <p v-if="errorAcceso" class="text-[0.85rem] leading-relaxed text-[#E8A33D]">
          {{ errorAcceso }}
        </p>
      </div>
    </div>

    <!-- ═══ acceso de reserva · SOLO desarrollo local ═══ -->
    <div v-else-if="!cargado" class="mx-auto max-w-md">
      <div class="mb-8 flex items-center gap-4">
        <GlifoX class="w-10 shrink-0 text-aqua" />
        <div>
          <p class="etiqueta etiqueta-señal">panel://interno</p>
          <h1 class="mt-1 text-2xl font-light tracking-tight">Acceso</h1>
        </div>
      </div>

      <form class="panel flex flex-col gap-5 p-7" @submit.prevent="entrar">
        <p class="text-[0.88rem] leading-relaxed text-muted">
          Desarrollo local: aquí no hay Cloudflare Access delante, así que el panel pide el
          token de reserva. En producción se entra con el correo y esta pantalla no existe.
        </p>
        <PanelCampo
          v-model="token"
          etiqueta="token de reserva"
          mono
          placeholder="•••••••••••••••"
          ayuda="Se guarda solo en esta pestaña y se borra al cerrarla."
        />
        <div class="flex items-center gap-3">
          <button type="submit" class="btn-señal" :disabled="entrando || !token">
            {{ entrando ? 'Comprobando…' : 'Entrar' }}
          </button>
          <NuxtLink to="/" class="etiqueta hover:text-aqua">volver al sitio</NuxtLink>
        </div>
        <p v-if="errorAcceso" class="text-[0.88rem] leading-relaxed text-[#E8A33D]">
          {{ errorAcceso }}
        </p>
      </form>
    </div>

    <!-- ═══ panel ═══ -->
    <div v-else class="flex flex-col gap-8">
      <header class="flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-4">
          <GlifoX class="w-9 shrink-0 text-aqua" />
          <div>
            <p class="etiqueta etiqueta-señal">panel://interno</p>
            <h1 class="mt-0.5 text-xl font-light tracking-tight">Contenido</h1>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <NuxtLink to="/" class="etiqueta hover:text-aqua">ver el sitio</NuxtLink>
          <!-- Cerrar la sesión de Access, no solo olvidar el bearer: si no, «salir»
               deja la puerta abierta y la siguiente recarga vuelve a entrar sola. -->
          <a
            href="/cdn-cgi/access/logout"
            class="btn-linea"
            @click="salir"
          >Salir</a>
        </div>
      </header>

      <nav class="flex gap-px border border-filete-suave bg-filete-suave">
        <button
          v-for="p in (['proyectos', 'cv', 'mensajes'] as const)"
          :key="p"
          type="button"
          class="pestana"
          :class="{ 'pestana-activa': pestana === p }"
          :aria-current="pestana === p ? 'true' : undefined"
          @click="pestana = p"
        >
          <span v-if="p === 'proyectos'">Proyectos ({{ proyectos.length }})</span>
          <span v-else-if="p === 'cv'">CV</span>
          <span v-else class="inline-flex items-center gap-2">
            Mensajes
            <span v-if="sinLeer" class="insignia">{{ sinLeer }}</span>
          </span>
        </button>
      </nav>

      <!-- ── proyectos ── -->
      <section v-show="pestana === 'proyectos'" class="flex flex-col gap-4">
        <div class="flex items-center justify-between gap-4">
          <p class="text-[0.9rem] text-muted">
            El orden es el orden en que se muestran. Los dos primeros salen también en la portada.
          </p>
          <button type="button" class="btn-linea shrink-0" @click="anadirProyecto">
            + Proyecto
          </button>
        </div>

        <!--
          Lo que el archivo trae y este formulario no puede representar. Se enseña
          en vez de tirarlo: tirarlo sería repetir el defecto que este panel acaba
          de dejar de tener. Y mientras esté aquí, publicar está bloqueado, porque
          esas entradas no viajarían en el cuerpo y se perderían.
        -->
        <div
          v-if="noSonFichas.length"
          class="panel mb-4 border-l-2 border-[#E8A33D] p-5 text-[0.9rem] leading-relaxed"
        >
          <p class="mb-2 font-mono text-[0.72rem] uppercase tracking-[0.12em] text-[#E8A33D]">
            {{ noSonFichas.length }} entrada(s) que no son fichas
          </p>
          <p class="text-muted">
            <code>content/proyectos.json</code> trae {{ noSonFichas.length }} entrada(s) que no son
            objetos —un <code>null</code>, un número o una cadena suelta—. No se pueden editar aquí
            y <strong>publicar las perdería</strong>, así que está bloqueado hasta que arregles el
            archivo en el repositorio.
          </p>
        </div>

        <article v-for="(p, i) in proyectos" :key="`p-${i}`" class="panel">
          <header class="flex flex-wrap items-center justify-between gap-3 p-5">
            <button
              type="button"
              class="flex flex-1 items-baseline gap-3 text-left"
              :aria-expanded="abierto === `p-${i}`"
              @click="abierto = abierto === `p-${i}` ? null : `p-${i}`"
            >
              <span class="font-mono text-[0.7rem] text-azul">{{ String(i + 1).padStart(2, '0') }}</span>
              <span class="text-lg font-light">{{ p.nombre || '(sin nombre)' }}</span>
              <span class="font-mono text-[0.7rem] text-muted">{{ p.slug || 'sin-slug' }}</span>
              <!--
                Una ficha que no cumple el contrato NO se publica: el build se cae
                antes. Pero el formulario la enseñaba idéntica a las demás —con los
                campos que faltaban ya rellenos por defecto—, así que el problema
                era invisible hasta pulsar Publicar y leer un error sobre un índice.
                Marcarla es la misma doctrina del aviso de arriba: enseñar el
                problema en vez de tragárselo.
              -->
              <span
                v-if="!esProyecto(p)"
                class="font-mono text-[0.66rem] uppercase tracking-[0.1em] text-[#E8A33D]"
                title="Le falta algo obligatorio: el sitio no la publicaría"
              >incompleta</span>
            </button>
            <div class="flex shrink-0 gap-1">
              <button type="button" class="mini" :disabled="i === 0" aria-label="Subir" @click="moverProyecto(i, -1)">↑</button>
              <button type="button" class="mini" :disabled="i === proyectos.length - 1" aria-label="Bajar" @click="moverProyecto(i, 1)">↓</button>
              <button type="button" class="mini mini-quitar" aria-label="Quitar" @click="quitarProyecto(i)">×</button>
            </div>
          </header>

          <div v-show="abierto === `p-${i}`" class="flex flex-col gap-5 border-t border-filete-suave p-5 sm:p-6">
            <div class="grid gap-5 sm:grid-cols-2">
              <PanelCampo v-model="p.nombre" etiqueta="nombre" />
              <PanelCampo v-model="p.slug" etiqueta="slug" mono ayuda="Minúsculas, números y guiones. Es la URL: /proyectos/<slug>." />
              <PanelCampo v-model="p.anio" etiqueta="año" mono />
              <PanelCampo v-model="p.clave" etiqueta="clave" mono ayuda="El registro técnico de la tarjeta, p. ej. proxy/llm." />
            </div>

            <div class="flex flex-col gap-1.5">
              <span class="etiqueta">estado</span>
              <div class="flex gap-2">
                <button
                  v-for="e in (['activo', 'entregado', 'archivado'] as const)"
                  :key="e"
                  type="button"
                  class="chip"
                  :class="{ 'chip-activo': p.estado === e }"
                  @click="p.estado = e"
                >{{ e }}</button>
              </div>
            </div>

            <!--
              El reparto del portafolio se decide AQUÍ, no en el código. Con pocas
              piezas la división sale desigual, y eso es una decisión de contenido:
              poder cambiarla desde el panel es lo que la vuelve reversible en cinco
              segundos en vez de un cambio de código.
            -->
            <div class="flex flex-col gap-1.5">
              <span class="etiqueta">categoría</span>
              <div class="flex gap-2">
                <button
                  v-for="c in (['software', 'web'] as const)"
                  :key="c"
                  type="button"
                  class="chip"
                  :class="{ 'chip-activo': p.categoria === c }"
                  @click="p.categoria = c"
                >{{ c }}</button>
              </div>
              <span class="text-[0.78rem] leading-relaxed text-muted">
                ¿Lo abre una persona en un navegador? <strong>web</strong>. ¿Lo consume otro
                programa, el sistema o la red? <strong>software</strong> — aunque corra en la nube.
              </span>
            </div>

            <PanelCampo v-model="p.resumen" etiqueta="resumen" area :filas="2" ayuda="Una línea. Es lo que se lee en la tarjeta." />
            <PanelCampo v-model="p.problema" etiqueta="problema" area :filas="3" ayuda="Qué había que resolver. Sin esto, la ficha es un listado de tecnologías." />
            <PanelListaTexto v-model="p.aporte" etiqueta="qué hice" area />
            <PanelListaTexto v-model="p.stack" etiqueta="stack" mono />

            <div class="grid gap-5 sm:grid-cols-2">
              <PanelCampo v-model="p.repo as string" etiqueta="repositorio (opcional)" mono placeholder="https://github.com/…" />
              <PanelCampo v-model="p.demo as string" etiqueta="demo (opcional)" mono placeholder="https://…" />
            </div>
          </div>
        </article>
      </section>

      <!-- ── cv ── -->
      <section v-show="pestana === 'cv'" class="flex flex-col gap-5">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="flex gap-px border border-filete-suave bg-filete-suave">
            <button
              v-for="l in (['es', 'en'] as const)"
              :key="l"
              type="button"
              class="pestana pestana-mini"
              :class="{ 'pestana-activa': idioma === l }"
              @click="idioma = l"
            >{{ l === 'es' ? 'Español' : 'English' }}</button>
          </div>
          <p class="text-[0.85rem] text-muted">
            El ES es la fuente y se edita aquí. El EN es generado: se consulta y se revisa, no se
            escribe a mano.
          </p>
        </div>

        <!-- panel-en:solo-lectura:inicio -->
        <!--
          El EN es un documento GENERADO: lo escribe el pipeline de traducción
          (borradores de máquina + revisión humana), no este formulario. Aquí solo
          se enseña lo que hay, con qué procedencia y qué falta antes de un
          release. Ningún control de este bloque escribe.
        -->
        <template v-if="idioma === 'en'">
          <div
            data-solo-lectura
            class="panel flex flex-col gap-4 border-l-2 border-aqua p-5 sm:p-6"
          >
            <div class="flex flex-wrap items-baseline justify-between gap-3">
              <h2 class="text-lg font-light">English · solo lectura</h2>
              <span class="font-mono text-[0.7rem] uppercase tracking-[0.12em] text-aqua">
                generado por el pipeline
              </span>
            </div>
            <p class="text-[0.9rem] leading-relaxed text-muted">
              El CV inglés no se edita a mano aquí. Parte de un texto escrito a mano y se mantiene
              con borradores de máquina que una persona revisa: quien escribe
              <code>content/cv/en.json</code> es el pipeline, con su lock y su procedencia. Para
              cambiarlo, cambia el ES y corre la revisión.
            </p>
            <div v-if="traduccion" class="flex flex-col gap-2">
              <p class="etiqueta">revisión</p>
              <code
                class="block overflow-x-auto whitespace-pre-wrap break-all bg-negro/50 p-3 font-mono text-[0.76rem] text-light/80"
              >{{ traduccion.comandoRevision }}</code>
              <p class="text-[0.85rem] leading-relaxed text-muted">
                Marca como revisado con el diff de cada unidad. No toca el EN: solo el lock.
              </p>
            </div>
          </div>

          <div v-if="!traduccion" class="panel p-5 text-[0.9rem] text-[#E8A33D]">
            El estado de la traducción no llegó en la respuesta.
          </div>

          <div
            v-else-if="!traduccion.ok"
            class="panel border-l-2 border-[#E8A33D] p-5 text-[0.9rem] leading-relaxed"
          >
            <p class="mb-2 font-mono text-[0.72rem] uppercase tracking-[0.12em] text-[#E8A33D]">
              no se pudo leer el estado del EN
            </p>
            <p class="text-muted">{{ traduccion.error }}</p>
            <p class="mt-2 text-muted">
              El documento se sigue sirviendo tal cual. Reconcilia el EN o corre el pipeline antes
              de publicar.
            </p>
          </div>

          <template v-else>
            <div class="flex flex-wrap gap-2" data-estado-resumen>
              <span class="chip chip-activo">humano {{ traduccion.resumen.humano }}</span>
              <span class="chip">máquina {{ traduccion.resumen.maquina }}</span>
              <span class="chip">revisado {{ traduccion.resumen.revisado }}</span>
              <span class="chip">pendiente {{ traduccion.resumen.pendiente }}</span>
            </div>

            <div
              v-if="traduccion.bloqueos.length"
              class="panel border-l-2 border-[#E8A33D] p-5 text-[0.9rem] leading-relaxed"
            >
              <p class="mb-2 font-mono text-[0.72rem] uppercase tracking-[0.12em] text-[#E8A33D]">
                antes de un release
              </p>
              <ul class="list-disc pl-5 text-muted">
                <li v-for="b in traduccion.bloqueos" :key="b">{{ b }}</li>
              </ul>
              <p v-if="traduccion.revisables" class="mt-2 text-muted">
                {{ traduccion.revisables }} unidad(es) esperan revisión humana con el comando de
                arriba.
              </p>
            </div>
            <p v-else class="text-[0.9rem] text-aqua">
              Sin bloqueos: el EN está vigente y revisado.
            </p>

            <details v-for="u in traduccion.unidades" :key="u.clave" class="panel">
              <summary class="flex cursor-pointer flex-wrap items-baseline gap-3 p-4">
                <span class="font-mono text-[0.72rem] text-azul">{{ u.rutaIndice }}</span>
                <span
                  class="font-mono text-[0.66rem] uppercase tracking-[0.1em]"
                  :class="u.estado === 'maquina' || u.estado === 'pendiente' ? 'text-[#E8A33D]' : 'text-aqua'"
                >{{ u.estado ?? u.accion }}</span>
                <span class="font-mono text-[0.68rem] text-muted">
                  {{ u.proveedor ?? 'sin procedencia' }}{{ u.modelo ? ` · ${u.modelo}` : '' }}
                </span>
                <span v-if="u.revisable" class="font-mono text-[0.66rem] text-[#E8A33D]">revisar</span>
              </summary>
              <div class="flex flex-col gap-3 border-t border-filete-suave p-4">
                <p class="text-[0.85rem] leading-relaxed text-muted">{{ u.motivo }}</p>
                <p class="text-[0.82rem] leading-relaxed text-muted">
                  procedencia: {{ u.proveedor ?? 'no consta' }} · {{ u.modelo ?? 'no consta' }} ·
                  fecha: {{ u.fecha ?? 'no consta (el lock no guarda fecha)' }}
                </p>
                <pre
                  v-if="u.diff"
                  class="overflow-x-auto whitespace-pre-wrap bg-negro/50 p-3 font-mono text-[0.75rem] leading-relaxed text-light/80"
                >{{ u.diff }}</pre>
                <p
                  v-else
                  class="whitespace-pre-wrap text-[0.9rem] leading-relaxed text-light/85"
                >{{ u.textoEn ?? '(sin EN)' }}</p>
              </div>
            </details>
          </template>
        </template>
        <!-- panel-en:solo-lectura:fin -->

        <template v-if="idioma === 'es' && cvEs">
          <div class="panel flex flex-col gap-5 p-5 sm:p-6">
            <PanelCampo v-model="cvEs.titular" etiqueta="titular" />
            <PanelCampo v-model="cvEs.resumen" etiqueta="perfil profesional" area :filas="6" />
          </div>

          <!--
            ── Proyectos destacados ──
            El CV elige CUÁLES enseña, y esa elección no estaba en ninguna parte
            editable: había 5 fichas en la pestaña «Proyectos» y 3 en el CV, sin
            forma de cuadrarlas. Un CV no lleva todo el portafolio a propósito —es
            una página—, pero la selección tiene que poder hacerse.
          -->
          <div class="flex items-center justify-between gap-4">
            <h2 class="text-lg font-light">
              Proyectos destacados ({{ cvEs.destacados.length }} de {{ proyectos.length }})
            </h2>
            <button
              type="button"
              class="btn-linea"
              :disabled="!sinDestacar.length"
              :title="sinDestacar.length ? '' : 'Todos los proyectos ya están destacados'"
              @click="anadirDestacado"
            >+ Destacado</button>
          </div>

          <p v-if="sinDestacar.length" class="text-[0.85rem] leading-relaxed text-muted">
            Fuera del CV:
            <span v-for="(p, i) in sinDestacar" :key="p.slug">
              <span v-if="i > 0">, </span>
              <span class="font-mono text-[0.8rem]">{{ p.slug }}</span>
            </span>
            — el portafolio los enseña, este CV no.
          </p>

          <article v-for="(d, i) in cvEs.destacados" :key="`d-${idioma}-${i}`" class="panel">
            <header class="flex flex-wrap items-center justify-between gap-3 p-5">
              <button
                type="button"
                class="flex flex-1 items-baseline gap-3 text-left"
                :aria-expanded="abierto === `d-${i}`"
                @click="abierto = abierto === `d-${i}` ? null : `d-${i}`"
              >
                <span class="text-[0.98rem] font-light">{{ nombreDeSlug(d.slug) }}</span>
                <span class="font-mono text-[0.7rem] text-muted">{{ d.slug || 'sin-slug' }}</span>
              </button>
              <div class="flex shrink-0 gap-1">
                <button type="button" class="mini" :disabled="i === 0" aria-label="Subir" @click="moverDestacado(i, -1)">↑</button>
                <button type="button" class="mini" :disabled="i === cvEs.destacados.length - 1" aria-label="Bajar" @click="moverDestacado(i, 1)">↓</button>
                <button type="button" class="mini mini-quitar" aria-label="Quitar" @click="quitarDestacado(i)">×</button>
              </div>
            </header>
            <div v-show="abierto === `d-${i}`" class="flex flex-col gap-5 border-t border-filete-suave p-5 sm:p-6">
              <!--
                Un desplegable y no un campo de texto: el slug tiene que existir
                entre los proyectos o `publicar` lo rechaza, y escribirlo a mano
                convierte una errata en un error al final del proceso.
              -->
              <div class="flex flex-col gap-1.5">
                <span class="etiqueta">proyecto</span>
                <select
                  :value="d.slug"
                  class="control"
                  @change="elegirProyecto(i, ($event.target as HTMLSelectElement).value)"
                >
                  <!--
                    Solo los libres MÁS el suyo: un slug repetido pinta el proyecto
                    dos veces en el CV, y `publicar` lo rechaza. Que no sea
                    elegible es mejor que explicarlo después en un error.
                  -->
                  <option v-for="p in elegiblesPara(d.slug)" :key="p.slug" :value="p.slug">
                    {{ p.nombre || p.slug }} — {{ p.slug }}
                  </option>
                </select>
                <span class="text-[0.78rem] text-muted">
                  El nombre, el año, el repositorio y el stack salen de la ficha del proyecto:
                  aquí solo se elige cuál y se escribe su prosa.
                </span>
              </div>
              <PanelListaTexto v-model="d.lineas" etiqueta="líneas del CV" area />
            </div>
          </article>

          <div class="flex items-center justify-between gap-4">
            <h2 class="text-lg font-light">Experiencia ({{ cvEs.experiencia.length }})</h2>
            <button type="button" class="btn-linea" @click="anadirPuesto">+ Puesto</button>
          </div>

          <article v-for="(e, i) in cvEs.experiencia" :key="`e-${idioma}-${i}`" class="panel">
            <header class="flex flex-wrap items-center justify-between gap-3 p-5">
              <button
                type="button"
                class="flex flex-1 items-baseline gap-3 text-left"
                :aria-expanded="abierto === `e-${i}`"
                @click="abierto = abierto === `e-${i}` ? null : `e-${i}`"
              >
                <span class="text-[0.98rem] font-light">{{ e.rol || '(sin rol)' }}</span>
                <span class="font-mono text-[0.7rem] text-muted">{{ e.periodo }}</span>
              </button>
              <div class="flex shrink-0 gap-1">
                <button type="button" class="mini" :disabled="i === 0" aria-label="Subir" @click="moverPuesto(i, -1)">↑</button>
                <button type="button" class="mini" :disabled="i === cvEs.experiencia.length - 1" aria-label="Bajar" @click="moverPuesto(i, 1)">↓</button>
                <button type="button" class="mini mini-quitar" aria-label="Quitar" @click="quitarPuesto(i)">×</button>
              </div>
            </header>
            <div v-show="abierto === `e-${i}`" class="flex flex-col gap-5 border-t border-filete-suave p-5 sm:p-6">
              <div class="grid gap-5 sm:grid-cols-2">
                <PanelCampo v-model="e.rol" etiqueta="rol" />
                <PanelCampo v-model="e.org" etiqueta="organización" />
                <PanelCampo v-model="e.periodo" etiqueta="periodo" mono />
                <PanelCampo v-model="e.lugar" etiqueta="lugar" />
              </div>
              <PanelListaTexto v-model="e.puntos" etiqueta="qué hiciste" area />
              <PanelCampo v-model="e.tecnologias as string" etiqueta="tecnologías (opcional)" mono />
            </div>
          </article>

          <div class="panel flex flex-col gap-6 p-5 sm:p-6">
            <PanelListaTexto v-model="cvEs.blandas" etiqueta="habilidades blandas" />
            <PanelListaTexto v-model="cvEs.idiomas" etiqueta="idiomas" />
          </div>

          <div v-for="(g, i) in cvEs.habilidades" :key="`h-${idioma}-${i}`" class="panel flex flex-col gap-5 p-5 sm:p-6">
            <PanelCampo v-model="g.titulo" etiqueta="grupo de habilidades" />
            <PanelListaTexto v-model="g.lineas" etiqueta="líneas" mono />
          </div>

          <!--
            ── Cursos y certificaciones ──
            La sección del CV se oculta sola si esto queda vacío: una sección vacía
            dice más de ti que no tenerla, y lo que dice no es bueno.
          -->
          <div class="flex items-center justify-between gap-4">
            <h2 class="text-lg font-light">
              Cursos y certificaciones ({{ cvEs.cursos?.length ?? 0 }})
            </h2>
            <button type="button" class="btn-linea" @click="anadirCurso">+ Curso</button>
          </div>

          <p v-if="!cvEs.cursos?.length" class="text-[0.85rem] leading-relaxed text-muted">
            Sin ninguno, la sección no aparece en el CV ni en el PDF.
          </p>

          <div v-for="(c, i) in cvEs.cursos ?? []" :key="`c-${idioma}-${i}`" class="panel flex flex-col gap-5 p-5 sm:p-6">
            <div class="flex items-start justify-between gap-3">
              <div class="grid flex-1 gap-5 sm:grid-cols-2">
                <PanelCampo v-model="c.titulo" etiqueta="título" />
                <PanelCampo v-model="c.periodo" etiqueta="periodo" mono />
                <PanelCampo v-model="c.emisor" etiqueta="quién lo emite" />
                <PanelCampo v-model="c.credencial as string" etiqueta="credencial (opcional)" mono placeholder="https://…" />
              </div>
              <button type="button" class="mini mini-quitar" aria-label="Quitar" @click="quitarCurso(i)">×</button>
            </div>
          </div>

          <div v-for="(f, i) in cvEs.formacion" :key="`f-${idioma}-${i}`" class="panel flex flex-col gap-5 p-5 sm:p-6">
            <div class="grid gap-5 sm:grid-cols-2">
              <PanelCampo v-model="f.titulo" etiqueta="titulación" />
              <PanelCampo v-model="f.periodo" etiqueta="periodo" mono />
            </div>
            <PanelCampo v-model="f.centro" etiqueta="centro" />
            <PanelCampo v-model="f.nota" etiqueta="nota" area :filas="2" />
          </div>
        </template>
      </section>

      <!-- ── mensajes ── -->
      <!-- ── estado de las integraciones ── -->
      <section v-if="salud.length" class="mb-6 flex flex-col gap-2 border border-filete-suave p-4">
        <p class="etiqueta">estado</p>
        <ul class="flex flex-col gap-1">
          <li
            v-for="i in salud"
            :key="i.nombre"
            class="flex flex-wrap items-baseline gap-2 font-mono text-[0.78rem]"
          >
            <span :class="i.ok ? 'text-aqua' : 'text-[#E8A33D]'">{{ i.ok ? '✓' : '✗' }}</span>
            <span class="text-light">{{ i.nombre }}</span>
            <span :class="i.ok ? 'text-muted' : 'text-[#E8A33D]'">{{ i.detalle }}</span>
          </li>
        </ul>
        <p v-if="saludCargando" class="font-mono text-[0.72rem] text-muted">comprobando…</p>
      </section>

      <section v-show="pestana === 'mensajes'" class="flex flex-col gap-4">
        <p v-if="sinBase" class="text-[0.9rem] text-[#E8A33D]">
          No hay base de datos conectada en este despliegue, así que no puedo leer los mensajes.
        </p>
        <p v-else-if="mensajes.length === 0" class="text-[0.9rem] text-muted">
          Todavía no ha escrito nadie por el formulario de Servicios.
        </p>

        <article
          v-for="m in mensajes"
          :key="m.id"
          class="panel p-5 sm:p-6"
          :class="{ 'opacity-60': m.leido }"
        >
          <header class="flex flex-wrap items-baseline justify-between gap-3">
            <div class="flex flex-wrap items-baseline gap-3">
              <span class="text-[1.02rem] font-light text-light">{{ m.nombre }}</span>
              <a
                :href="`mailto:${m.correo}?subject=Re: tu mensaje desde enerby.dev`"
                class="border-b border-filete font-mono text-[0.8rem] text-aqua hover:border-aqua"
              >{{ m.correo }}</a>
              <span v-if="m.empresa" class="font-mono text-[0.72rem] text-muted">{{ m.empresa }}</span>
            </div>
            <span class="font-mono text-[0.7rem] text-muted">{{ fecha(m.creado) }}</span>
          </header>

          <p class="mt-2 flex flex-wrap gap-x-4 font-mono text-[0.72rem] text-azul">
            <span>{{ m.tipo }}</span>
            <span v-if="m.plazo">plazo: {{ m.plazo }}</span>
            <span v-if="m.presupuesto">presupuesto: {{ m.presupuesto }}</span>
          </p>

          <p class="medida mt-4 whitespace-pre-line text-[0.95rem] leading-relaxed text-light/85">
            {{ m.mensaje }}
          </p>

          <button type="button" class="btn-linea mt-5" @click="marcarLeido(m)">
            {{ m.leido ? 'Marcar sin leer' : 'Marcar leído' }}
          </button>
        </article>
      </section>

      <!-- ═══ publicar ═══ -->
      <div v-show="pestana !== 'mensajes'" class="panel sticky bottom-4 flex flex-col gap-4 p-5 sm:p-6">
        <div class="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div class="flex-1">
            <PanelCampo
              v-model="mensaje"
              etiqueta="qué cambiaste (opcional)"
              placeholder="añado el proyecto X"
              ayuda="Va en el mensaje del commit. Dentro de un mes lo agradecerás."
            />
          </div>
          <button
            type="button"
            class="btn-señal shrink-0"
            :disabled="publicando || !baseSha"
            @click="publicar"
          >
            {{ publicando ? 'Publicando…' : 'Publicar' }}
          </button>
        </div>

        <p v-if="cargado && !baseSha" class="text-[0.88rem] leading-relaxed text-[#E8A33D]">
          No se pudo comprobar la rama de publicación. Recarga antes de publicar: sin eso no
          se sabe si pisarías trabajo ajeno.
        </p>
        <p v-else class="text-[0.85rem] leading-relaxed text-muted">
          Se publica en <code>{{ rama }}</code>, no en producción: el sitio cambia cuando se
          hace el release. Si la rama se movió mientras editabas, se rechaza en vez de pisar.
          El CV inglés no viaja en esta publicación: lo escribe el pipeline de traducción.
        </p>

        <p
          v-if="traduccion && traduccion.ok && traduccion.bloqueos.length"
          class="text-[0.85rem] leading-relaxed text-[#E8A33D]"
        >
          El EN tiene {{ traduccion.bloqueos.length }} bloqueo(s) de release
          ({{ traduccion.resumen.maquina }} de máquina sin revisar ·
          {{ traduccion.resumen.pendiente }} pendientes). Se revisan en la pestaña English.
        </p>

        <p v-if="errorPublicar" class="text-[0.88rem] leading-relaxed text-[#E8A33D]">
          {{ errorPublicar }}
        </p>

        <div v-if="resultado" class="flex flex-col gap-2 border-t border-filete-suave pt-4">
          <p class="text-[0.9rem] text-light/85">
            Publicado en <code>{{ rama }}</code>. Producción no cambia hasta el release; el
            despliegue de esa rama tarda unos dos minutos y medio.
          </p>
          <a
            :href="resultado.url"
            target="_blank"
            rel="noopener noreferrer"
            class="w-fit border-b border-filete font-mono text-[0.8rem] text-aqua hover:border-aqua"
          >ver el commit {{ resultado.sha.slice(0, 7) }}</a>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.btn-señal,
.btn-linea {
  font-family: var(--font-mono);
  font-size: 0.74rem;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  padding: 0.8rem 1.3rem;
  cursor: pointer;
  border: 1px solid;
  transition: background-color 200ms ease, border-color 200ms ease, color 200ms ease;
}
.btn-señal {
  background: var(--color-aqua);
  border-color: var(--color-aqua);
  color: var(--color-negro);
}
.btn-señal:hover:not(:disabled),
.btn-señal:focus-visible:not(:disabled) {
  background: var(--color-light);
  border-color: var(--color-light);
}
.btn-señal:disabled { opacity: 0.45; cursor: default; }
.btn-linea {
  background: transparent;
  border-color: var(--color-filete);
  color: var(--color-azul);
}
.btn-linea:hover,
.btn-linea:focus-visible { border-color: var(--color-aqua); color: var(--color-aqua); }

.pestana {
  flex: 1;
  background: var(--color-panel);
  border: none;
  color: var(--color-muted);
  font-family: var(--font-mono);
  font-size: 0.74rem;
  letter-spacing: 0.14em;
  padding: 0.9rem 1.2rem;
  cursor: pointer;
  transition: color 180ms ease, background-color 180ms ease;
}
.pestana-mini { flex: none; }
.pestana:hover { color: var(--color-light); }
.pestana-activa { background: var(--color-panel-alto); color: var(--color-aqua); }

.chip {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.1em;
  padding: 0.45rem 0.85rem;
  border: 1px solid var(--color-filete);
  background: transparent;
  color: var(--color-muted);
  cursor: pointer;
  transition: border-color 160ms ease, color 160ms ease;
}
.chip:hover { border-color: var(--color-senal); color: var(--color-light); }
.chip-activo { border-color: var(--color-aqua); color: var(--color-aqua); }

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

.insignia {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.35rem;
  height: 1.35rem;
  padding: 0 0.35rem;
  background: var(--color-aqua);
  color: var(--color-negro);
  font-size: 0.68rem;
  line-height: 1;
}
</style>
