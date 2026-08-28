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
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { perfil } from '~/data/perfil'
import { servicios } from '~/data/servicios'

const config = useRuntimeConfig()
const idPresupuesto = useId()

const forma = ref({
  nombre: '',
  correo: '',
  empresa: '',
  tipo: 'sitio',
  plazo: '',
  mensaje: '',
  sitioWeb: '', // trampa
})

/**
 * El presupuesto, como campo de dinero.
 *
 * Antes era texto libre y llegaba «4654351»: ilegible para quien lo escribe —no
 * sabe si puso seis ceros o siete— e inútil para quien lo lee. Ahora se separa en
 * dos: una MONEDA, porque el trabajo es remoto y no todo el mundo piensa en pesos,
 * y una CIFRA que se formatea mientras se teclea.
 *
 * Sigue siendo opcional. Un cliente que aún no tiene número no debe encallar aquí:
 * es más importante que escriba a que rellene este campo.
 */
const MONEDAS = {
  MXN: { simbolo: '$', local: 'es-MX' },
  USD: { simbolo: 'US$', local: 'en-US' },
  EUR: { simbolo: '€', local: 'es-ES' },
} as const
type Moneda = keyof typeof MONEDAS

const moneda = ref<Moneda>('MXN')
const campoPresupuesto = ref<HTMLInputElement | null>(null)
// Solo dígitos. La vista se deriva; el estado nunca guarda separadores, para que
// no haya que limpiarlos al enviar ni al volver a formatear.
const presupuestoDigitos = ref('')

const presupuestoVista = computed(() =>
  presupuestoDigitos.value
    ? new Intl.NumberFormat(MONEDAS[moneda.value].local).format(Number(presupuestoDigitos.value))
    : '',
)

/**
 * ═══ POR QUÉ ESTE CAMPO NO ESTÁ ATADO CON `:value` ═══
 *
 * Porque atarlo lo VACIABA. `/servicios/` se prerrenderiza, así que el `<input>`
 * existe en el HTML antes de que Vue arranque; y al hidratar, Vue repinta a la
 * fuerza la propiedad `value` de los `<input>` con el estado inicial —vacío—,
 * borrando lo que se hubiera tecleado en esa ventana.
 *
 * Ese, y no otro, es el fallo que se reportó: «4654351» llegaba como «54,351» en un
 * dominio y «654,351» en otro. Se pierde el PREFIJO —lo tecleado antes de que
 * hidratara— y la cantidad depende de la latencia, por eso cambiaba entre dominios
 * y por eso en local no se reproducía nunca.
 *
 * Medido contra producción el 2026-08-27, tres intentos de tres: tecleando nada más
 * llegar el HTML, este campo quedaba VACÍO mientras los de `v-model` conservaban
 * todo. Sin la prop `value` no hay nada que repintar, y el problema desaparece en
 * vez de quedar mitigado.
 *
 * A cambio, el valor lo escribe este manejador —de forma síncrona, dentro del
 * propio evento— y el observador de `moneda`. Nadie más toca la caja.
 */
function alEscribirPresupuesto(e: Event) {
  const el = e.target as HTMLInputElement

  // Escribir en mitad de una composición IME la cancela en Chrome y Safari, y puede
  // duplicar el texto en Firefox. Se deja pasar y se reformatea en `compositionend`,
  // que llama aquí con `isComposing` ya en falso.
  if ((e as InputEvent).isComposing) return

  const antes = el.value

  // ═══ MIENTRAS HAYA UN DECIMAL POSIBLE, NO SE REFORMATEA ═══
  //
  // Reformatear en cada tecla borra los separadores, así que «1.234,56» NUNCA
  // llegaba a existir entero en el campo: el punto desaparecía en la tecla
  // siguiente y la coma también. Sin el texto completo no hay forma de decidir si
  // un separador era de millares o decimal, y el resultado medido era 123.456 —
  // cien veces el presupuesto.
  //
  // Con esto, mientras el texto acabe en un separador o en un separador con uno o
  // dos dígitos, se deja EXACTAMENTE como la persona lo escribió. En cuanto llega
  // el tercer dígito ya se sabe que era de millares y se reformatea; y si sale del
  // campo antes, `alSalirDelPresupuesto` lo resuelve.
  //
  // También cubre el PEGADO, que era la otra puerta: al pegar llega la cadena
  // entera de golpe y esta rama la conserva tal cual hasta el `blur`.
  if (/[.,]\d{0,2}$/.test(antes)) {
    presupuestoDigitos.value = digitosDePresupuesto(antes)
    return
  }

  const cursorAntes = el.selectionStart ?? antes.length
  const tipo = (e as InputEvent).inputType ?? ''
  let digitosALaIzquierda = antes.slice(0, cursorAntes).replace(/\D/g, '').length

  // Doce dígitos de tope: por encima de eso no es un presupuesto, es un dedo
  // apoyado en una tecla, y `Number` empieza a perder precisión.
  let digitos = antes.replace(/\D/g, '').slice(0, 12)

  // ═══ BORRAR SOBRE UN SEPARADOR ═══
  //
  // Si el navegador borró una coma, no desapareció ningún dígito: el reformateo la
  // repone y el cursor vuelve al mismo sitio. Con `Delete` eso deja a la persona
  // pulsando indefinidamente sin avanzar nunca — comprobado, seis pulsaciones con
  // idéntico resultado. Se detecta porque los dígitos no han cambiado, y se borra
  // el dígito que la persona quería borrar.
  if (digitos === presupuestoDigitos.value) {
    if (tipo === 'deleteContentForward') {
      digitos = digitos.slice(0, digitosALaIzquierda) + digitos.slice(digitosALaIzquierda + 1)
    } else if (tipo === 'deleteContentBackward' && digitosALaIzquierda > 0) {
      digitosALaIzquierda -= 1
      digitos = digitos.slice(0, digitosALaIzquierda) + digitos.slice(digitosALaIzquierda + 1)
    }
  }

  presupuestoDigitos.value = digitos
  // Se reutiliza el mismo `computed` que usa el observador de moneda: si hubiera dos
  // llamadas a `Intl` con las mismas entradas, tocar una y no la otra las haría
  // divergir en silencio.
  const formateado = presupuestoVista.value
  el.value = formateado

  // El cursor se recoloca contando DÍGITOS, no índices: los separadores se mueven al
  // reformatear, los dígitos no. Sin esto, escribir en mitad de la cifra manda el
  // cursor al final.
  let pos = 0
  let vistos = 0
  while (pos < formateado.length && vistos < digitosALaIzquierda) {
    if (/\d/.test(formateado[pos] as string)) vistos++
    pos++
  }
  el.setSelectionRange(pos, pos)
}

// Cambiar de moneda reformatea la cifra. Se escribe a mano porque el campo no está
// atado: ver la explicación de arriba.
/**
 * Al salir del campo —o al enviar—, se decide qué era cada separador.
 *
 * Aquí sí se puede, porque el número ya está completo. Es idempotente: aplicarlo dos
 * veces da lo mismo, así que llamarlo desde `blur` y desde `enviar()` no hace daño.
 *
 * Desde `enviar()` hace falta: pulsando **Enter dentro del campo** no hay `blur`
 * ninguno —medido: la secuencia de eventos va del `input` directo al `submit`— y sin
 * esta llamada el defecto sobrevivía intacto justo para quien usa el teclado.
 */
function alSalirDelPresupuesto() {
  const el = campoPresupuesto.value
  if (!el) return
  presupuestoDigitos.value = digitosDePresupuesto(el.value)
  el.value = presupuestoVista.value
}

watch(moneda, () => {
  if (campoPresupuesto.value) campoPresupuesto.value.value = presupuestoVista.value
})

/**
 * Adopta lo que se hubiera tecleado ANTES de que esto montara.
 *
 * Quitar la atadura evita que la hidratación borre el campo, pero no basta: esas
 * pulsaciones entraron en un `<input>` de HTML plano, sin manejador detrás, así que
 * el estado sigue vacío. Sin esto, la cifra se VE en la caja y NO se envía —una
 * pérdida silenciosa, que es peor que el borrado visible, porque nadie se entera.
 *
 * Medido: tecleando antes de hidratar, el campo conservaba «4654351» sin formatear
 * y `presupuestoEnviado` seguía en cadena vacía.
 */
onMounted(() => {
  const el = campoPresupuesto.value
  if (!el?.value) return
  presupuestoDigitos.value = el.value.replace(/\D/g, '').slice(0, 12)
  el.value = presupuestoVista.value
})

/** Lo que viaja al servidor: legible tal cual en el panel y en el aviso. */
const presupuestoEnviado = computed(() =>
  // `> 0` y no «cadena no vacía»: teclear un cero producía «$0 MXN» en la base de
  // datos, y eso no es lo mismo que «no lo dijo». El campo es opcional a propósito.
  Number(presupuestoDigitos.value) > 0
    ? `${MONEDAS[moneda.value].simbolo}${presupuestoVista.value} ${moneda.value}`
    : '',
)

const enviando = ref(false)
const enviado = ref(false)
const error = ref('')
const tokenTurnstile = ref('')
const contenedorTurnstile = ref<HTMLElement | null>(null)

/**
 * En qué punto está la verificación. Un booleano de «cargando» no bastaba.
 *
 * ═══ EL DEFECTO QUE ESTO ARREGLA (medido en producción el 2026-08-27) ═══
 *
 * El widget está en modo *managed*: para muchos visitantes no se resuelve solo,
 * pinta una casilla que HAY QUE MARCAR. Quien no la marcaba y pulsaba Enviar veía
 * el botón en «Enviando…» durante DIEZ SEGUNDOS —mintiendo, porque no estaba
 * enviando nada, estaba esperando un token que ya no iba a llegar— y después
 * recibía «No se pudo verificar que no eres un bot. Recarga la página». Recargar
 * no arregla nada: lo que faltaba era marcar la casilla, y eso no se decía en
 * ninguna parte.
 *
 * Con un solo booleano no se puede distinguir «aún cargando» —donde esperar SÍ
 * sirve— de «cargado y esperando a que marques» —donde esperar no sirve de nada— ni
 * de «el widget se rompió», que no es culpa de quien escribe y merece decirse así.
 */
type EstadoTurnstile = 'inactivo' | 'cargando' | 'pendiente' | 'listo' | 'roto'
const estadoTurnstile = ref<EstadoTurnstile>('inactivo')

/**
 * Esperando a que el widget resuelva. NO es lo mismo que `enviando`.
 *
 * Se separan porque el botón tiene que estar bloqueado en los dos casos —si no, un
 * segundo clic manda un segundo POST con el mismo token— pero NO puede decir
 * «Enviando…» mientras solo está esperando: eso es justo el fingimiento de diez
 * segundos que este arreglo existe para quitar. Bloqueado sí; mintiendo no.
 */
const esperandoVerificacion = ref(false)
const ocupado = computed(() => enviando.value || esperandoVerificacion.value)
/** El párrafo del aviso, para llevarle el foco: `scrollIntoView` mueve la vista, no el foco. */
const avisoError = ref<HTMLElement | null>(null)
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
  cancelarPlazoDeCarga()
  if (!contenedorTurnstile.value || !window.turnstile) {
    // Llegó el `onload` pero no hay API ni contenedor: no hay widget y no lo va a
    // haber. Decirlo es mejor que quedarse en «cargando…» para siempre.
    estadoTurnstile.value = 'roto'
    return
  }
  try {
    montarWidgetOFallar()
  } catch {
    // `render` lanza con una sitekey retirada o un contenedor imposible. Sin este
    // catch, el paso a `pendiente` de abajo no se ejecutaba y el estado se quedaba
    // en `cargando` PARA SIEMPRE — y ahí el aviso mandaba a marcar una casilla que
    // no existe en la página. Medido: 9,4 s y el mismo defecto con otra lengua.
    estadoTurnstile.value = 'roto'
  }
}

function montarWidgetOFallar() {
  if (!contenedorTurnstile.value || !window.turnstile) return
  widgetId = window.turnstile.render(contenedorTurnstile.value, {
    sitekey: config.public.turnstileSiteKey,
    theme: 'dark',
    // El idioma lo manda el documento, no el navegador: con `auto`, alguien con
    // Chrome en inglés veía «Verify you are human» dentro de un formulario en
    // español. Aquí el sitio es español y punto.
    language: 'es',
    // El token de Turnstile caduca a los cinco minutos. Sin este callback, alguien
    // que rellena el formulario despacio lo envía con un token muerto y recibe un
    // «no se pudo verificar» que no entiende y que no es culpa suya.
    'expired-callback': () => {
      tokenTurnstile.value = ''
      estadoTurnstile.value = 'pendiente'
      window.turnstile?.reset(widgetId)
    },
    // Sin esto, un widget que falla —dominio fuera de la lista, red que bloquea
    // challenges.cloudflare.com, clave retirada— es SILENCIO ABSOLUTO: no hay
    // aviso, el botón sigue habilitado, y quien escribe acaba recibiendo una
    // acusación de bot por un fallo que es enteramente mío.
    //
    // El CÓDIGO importa: Turnstile llama a esto tanto por fallos de configuración
    // (110***, sin arreglo posible desde aquí) como por fallos TRANSITORIOS de red
    // (300***, 600***), que él mismo reintenta. Tratar los dos igual convertía un
    // parpadeo de red en un formulario roto para el resto de la sesión.
    'error-callback': (codigo?: string) => {
      tokenTurnstile.value = ''
      const transitorio = /^(3|6)\d{2}/.test(String(codigo ?? ''))
      estadoTurnstile.value = transitorio ? 'pendiente' : 'roto'
      if (transitorio) window.turnstile?.reset(widgetId)
      // `true` le dice a Turnstile que ya lo hemos gestionado nosotros.
      return true
    },
    // El desafío tiene su propio tiempo límite. Cuando expira, el widget se queda
    // inerte: hay que reiniciarlo o no vuelve a pedir nada nunca.
    'timeout-callback': () => {
      tokenTurnstile.value = ''
      estadoTurnstile.value = 'pendiente'
      window.turnstile?.reset(widgetId)
    },
    callback: (t: string) => {
      tokenTurnstile.value = t
      estadoTurnstile.value = 'listo'
    },
  })
  // Ya pintado y esperando a la persona. Que `render` devuelva un id no significa
  // que haya token: en modo *managed* casi nunca lo hay todavía.
  if (estadoTurnstile.value === 'cargando') {
    estadoTurnstile.value = 'pendiente'
    montadoEn = Date.now()
    comprobarQueOcupaSitio()
  }
}

/**
 * ¿El widget llegó a ocupar sitio de verdad?
 *
 * ═══ POR QUÉ NO BASTA CON QUE `render()` DEVUELVA UN ID ═══
 *
 * Porque `api.js` y el iframe del reto son dos peticiones distintas, y hay redes que
 * dejan pasar la primera y bloquean la segunda: varios bloqueadores de contenido y
 * los proxis corporativos que filtran marcos pero no scripts. En ese caso `render()`
 * devuelve su id tan contento, el código concluye «ya está pintado, esperando a que
 * marquen», y lo que la persona ve es… nada. Al pulsar Enviar se le decía «marca la
 * casilla «Verifique que es un ser humano»» señalando un hueco vacío.
 *
 * Medido bloqueando `challenges.cloudflare.com/cdn-cgi/challenge-platform/*` y
 * dejando pasar `api.js`: con el reto disponible el contenedor mide 74 px; con el
 * reto bloqueado mide 0 y el aviso seguía mandando a marcar una casilla ausente.
 *
 * Es el mismo defecto que este archivo persigue desde el principio —decirle a
 * alguien que haga algo que no puede hacer— por la última puerta que quedaba.
 */
const ALTO_MINIMO = 20

/**
 * ═══ POR QUÉ ES UN SONDEO Y NO UNA FOTO ═══
 *
 * La primera versión medía UNA VEZ, 1,2 s después de `render()`. Medido con un
 * Turnstile de tiempo controlado: un reto que tardaba 1300 ms quedaba declarado
 * `roto` **con la casilla de 74 px en pantalla**. A la persona se le sustituía
 * «marca la casilla» por «no se ha podido cargar, y eso es cosa mía» y se le mandaba
 * a escribir un correo, con el widget funcionando delante.
 *
 * El iframe del reto es una petición de red aparte: en un móvil o en 3G tarda más
 * que en esta máquina. Declarar averiado lo que solo va lento es la misma familia de
 * defecto que este archivo persigue, invertida.
 *
 * Así que se sondea hasta `PLAZO_DE_CARGA` —el mismo que ya gobierna la carga— y
 * solo se concluye `roto` si NUNCA ganó altura.
 */
function comprobarQueOcupaSitio() {
  const hasta = Date.now() + PLAZO_DE_CARGA
  const mirar = () => {
    if (estadoTurnstile.value !== 'pendiente') return
    const alto = contenedorTurnstile.value?.getBoundingClientRect().height ?? 0
    if (alto >= ALTO_MINIMO) return
    if (Date.now() >= hasta) {
      estadoTurnstile.value = 'roto'
      return
    }
    setTimeout(mirar, 250)
  }
  // Dos fotogramas antes de la primera medida: el layout del widget no está hecho
  // en el mismo tick en que `render()` vuelve.
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(mirar, 250)))
}

/**
 * Plazo máximo para que el widget aparezca.
 *
 * ═══ POR QUÉ NO BASTA CON `s.onerror` ═══
 *
 * Porque el `onerror` de un `<script>` solo dispara con un fallo de RED. No dispara
 * si un proxy corporativo responde **200 con una página de bloqueo** —el script se
 * parsea, revienta con `SyntaxError`, y eso va a `window.onerror`, no al elemento—,
 * ni si una caché rancia devuelve algo que nunca llama a `alCargarTurnstile`.
 *
 * En esos casos el estado se quedaba en `cargando` PARA SIEMPRE: el texto decía
 * «cargando la verificación…» indefinidamente y, al pulsar Enviar, se mandaba a
 * marcar una casilla que no estaba en la página. Medido: 9,4 segundos y la misma
 * forma que el defecto original, solo que con otra lengua.
 */
const PLAZO_DE_CARGA = 8000
let temporizadorDeCarga: ReturnType<typeof setTimeout> | undefined

function cancelarPlazoDeCarga() {
  if (temporizadorDeCarga) clearTimeout(temporizadorDeCarga)
  temporizadorDeCarga = undefined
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
  estadoTurnstile.value = 'cargando'

  if (window.turnstile) {
    montarWidget()
    return
  }
  window.alCargarTurnstile = () => {
    montarWidget()
  }
  const s = document.createElement('script')
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=alCargarTurnstile'
  s.async = true
  s.defer = true
  // El script de un tercero puede no llegar: un bloqueador, un corte. Antes esto
  // solo apagaba el «cargando…» y dejaba el formulario con aspecto de estar listo.
  //
  // `pedido = false` para que se pueda REINTENTAR: un parpadeo de red en el primer
  // foco dejaba el formulario roto el resto de la sesión, y solo se salía recargando
  // la página, cosa que el mensaje no decía en ninguna parte.
  s.onerror = () => {
    cancelarPlazoDeCarga()
    pedido = false
    estadoTurnstile.value = 'roto'
  }
  document.head.appendChild(s)

  // Y el plazo, para los fallos que `onerror` no ve (ver PLAZO_DE_CARGA).
  temporizadorDeCarga = setTimeout(() => {
    if (estadoTurnstile.value === 'cargando') {
      pedido = false
      estadoTurnstile.value = 'roto'
    }
  }, PLAZO_DE_CARGA)
}

/** Reintentar a mano tras un fallo de carga. Sin esto solo se sale recargando. */
function reintentarTurnstile() {
  if (estadoTurnstile.value !== 'roto') return
  error.value = ''
  estadoTurnstile.value = 'inactivo'
  pedirTurnstile()
}

onBeforeUnmount(() => {
  cancelarPlazoDeCarga()
  quitarWidget()
})

/** Retira el widget del DOM. Idempotente: `remove` con un id ya retirado lanza. */
function quitarWidget() {
  if (!widgetId) return
  try {
    window.turnstile?.remove(widgetId)
  } catch {
    // Ya no estaba. No es un problema y no debe tumbar nada.
  }
  widgetId = undefined
}

/**
 * El aviso desaparece en cuanto deja de ser cierto.
 *
 * Sin esto, quien pulsaba Enviar sin marcar y luego marcaba la casilla se quedaba
 * mirando un error que decía que marcara la casilla — con la casilla ya marcada. El
 * único texto del formulario contradecía lo que la persona acababa de hacer.
 */
watch(tokenTurnstile, (t) => {
  if (t) error.value = ''
})

/**
 * Espera mientras el widget AÚN PUEDE resolver solo.
 *
 * ═══ POR QUÉ SE MIRA EL ESTADO Y NO SOLO EL RELOJ ═══
 *
 * La versión anterior esperaba nueve segundos fijos a que apareciera un token. Eso
 * está bien cuando el widget se está resolviendo —quien rellena rápido no tiene por
 * qué recibir un error— y está mal cuando el widget ya está pintado esperando a que
 * marquen la casilla: ahí el token NO va a llegar por esperar, y esos nueve
 * segundos son puro engaño con el botón puesto en «Enviando…».
 *
 * Así que solo se espera mientras el estado sea `cargando`. En cuanto se sabe que
 * la pelota está en el tejado de la persona, se le dice.
 */
const ESPERA_MAXIMA = 9000

/**
 * Margen que se le da a un widget RECIÉN pintado para resolverse solo.
 *
 * ═══ POR QUÉ HACE FALTA, ADEMÁS DE ESPERAR EN `cargando` ═══
 *
 * Porque a mucha gente Turnstile la deja pasar sin casilla, y ese token llega unos
 * cientos de milisegundos DESPUÉS de que el widget se pinte. Sin este margen, quien
 * pulsaba Enviar durante la carga recibía «te falta marcar la casilla» y trescientos
 * milisegundos más tarde tenía el token y ninguna casilla que marcar. Lo destapó el
 * propio gate de este PR, midiendo clics durante la carga.
 *
 * Es corto a propósito: pasado ese margen, la pelota es de la persona y esperar más
 * sería fingir otra vez.
 */
const GRACIA_TRAS_MONTAR = 1500
let montadoEn = 0

async function esperarSiPuedeResolverSolo(msMax = ESPERA_MAXIMA): Promise<void> {
  const hasta = Date.now() + msMax
  while (!tokenTurnstile.value && Date.now() < hasta) {
    const estado = estadoTurnstile.value
    const cargando = estado === 'cargando'
    const reciénPintado =
      estado === 'pendiente' && montadoEn > 0 && Date.now() - montadoEn < GRACIA_TRAS_MONTAR
    if (!cargando && !reciénPintado) return
    await new Promise((r) => setTimeout(r, 150))
  }
}

/**
 * Lleva el foco al aviso que se acaba de poner.
 *
 * ═══ DOS COSAS QUE NO SON OBVIAS ═══
 *
 * 1. **`nextTick`**: el párrafo del aviso vive tras un `v-if`, así que en el momento
 *    de asignar `error` TODAVÍA NO EXISTE en el DOM y `avisoError.value` es `null`.
 *    Llamar a `focus()` ahí no hacía nada, en silencio.
 * 2. **El foco se había perdido antes**: al pulsar Enviar con el teclado, el botón
 *    pasa a `disabled` y el navegador lo desenfoca al `<body>`. Medido con teclado:
 *    foco antes = BUTTON, durante = BODY, después = BODY. Quien no ve la pantalla
 *    pulsaba Enter y no recibía absolutamente nada — ni el error, ni un cambio de
 *    estado, ni un sitio donde estar.
 *
 * `scrollIntoView` mueve la vista, no el foco. Son cosas distintas, y faltaba la
 * segunda.
 */
async function avisar() {
  await nextTick()
  avisoError.value?.focus()
}

/**
 * Qué decirle a quien pulsa Enviar sin token, según de quién sea la pelota.
 *
 * ═══ POR QUÉ EL DEFECTO ES «CASILLA» Y NO AL REVÉS ═══
 *
 * Porque mandar a marcar una casilla que no está en la página es exactamente el
 * defecto que este código existe para matar, con otra lengua. La primera versión
 * preguntaba por `roto`/`inactivo` y todo lo demás caía en el mensaje de la casilla
 * — así que un widget atascado en `cargando` (proxy corporativo que responde 200 con
 * una página de bloqueo, caché rancia, `render` que lanza) mandaba a marcar algo que
 * no existía, y tardaba 9,4 s en decirlo. Ahora **solo** `pendiente` —el único
 * estado en el que la casilla está pintada de verdad— se gana ese mensaje.
 *
 * ═══ ESTO ES UN CINTURÓN, Y NO TIENE GATE: SE DICE ═══
 *
 * Los tirantes son `PLAZO_DE_CARGA` (8 s), que dispara ANTES que `ESPERA_MAXIMA`
 * (9 s), así que en la práctica no se puede llegar aquí con el estado en `cargando`.
 * Se intentó escribir una comprobación de comportamiento que cazara la inversión de
 * este `if` y no se pudo, precisamente por eso: el estado es inalcanzable. Queda
 * como defensa en profundidad y **sin gate**, dicho en voz alta en vez de fingir una
 * cobertura que no existe — que es el defecto que este archivo lleva tres revisiones
 * persiguiendo.
 */
function faltaVerificacion(): string {
  if (estadoTurnstile.value === 'pendiente') {
    return 'Te falta marcar la casilla «Verifique que es un ser humano», justo encima del botón. Márcala y vuelve a enviar.'
  }
  return `La verificación de Cloudflare no se ha podido cargar, y eso es cosa mía, no tuya. Escríbeme a ${perfil.email} y lo vemos por correo.`
}

/**
 * Qué falta de lo obligatorio, o cadena vacía si no falta nada.
 *
 * ═══ POR QUÉ NO LO HACE EL NAVEGADOR ═══
 *
 * Porque el `<form>` lleva `novalidate`, que desactiva los globos nativos. Se puso
 * para dar mensajes propios… y luego no se daba ninguno: `enviar()` iba directo a
 * pedir el token y, al no haberlo, mostraba «Te falta marcar la casilla». Medido con
 * los tres campos VACÍOS, en los dos motores: ése era el único aviso que recibía la
 * persona. Se le señalaba lo único que no le faltaba.
 *
 * Y hay un segundo daño, medido contra el worker real: un mensaje demasiado corto
 * llegaba al servidor, que respondía 400 — y ese 400 QUEMA EL TOKEN y devuelve el
 * widget a «pendiente». Así que arreglabas el mensaje, pulsabas Enviar y recibías
 * «te falta marcar la casilla». Dos mensajes seguidos que se contradicen, por un
 * solo error de quien escribe.
 *
 * Los veinte caracteres son los mismos que exige `server/api/contacto.post.ts`: dos
 * cifras distintas aquí y allí serían un rechazo que el cliente no sabe explicar.
 */
function faltaAlgunCampo(): string {
  const f = forma.value
  if (!f.nombre.trim()) return 'Te falta el nombre.'
  if (!f.correo.trim()) return 'Te falta el correo: es por donde te respondo.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.correo.trim())) {
    return 'Ese correo no parece válido. Revísalo, que es por donde te respondo.'
  }
  if (!f.mensaje.trim()) return 'Te falta contarme el problema.'
  if (f.mensaje.trim().length < 20) return 'Cuéntame un poco más: al menos veinte caracteres.'
  return ''
}

async function enviar() {
  // ═══ EL GUARDIA DE DOBLE ENVÍO ═══
  //
  // La primera versión de este arreglo lo QUITÓ sin querer: al mover
  // `enviando = true` detrás de la espera, el botón se quedaba habilitado y
  // diciendo «Enviar» durante toda la ventana de carga del widget. Medido: tres
  // clics separados 300 ms producían TRES POST con el mismo token. El primero
  // insertaba en la base y avisaba; los otros dos quemaban el token y devolvían
  // «la verificación caducó, vuelve a enviarlo» — es decir, lo último que veía la
  // persona era un error pidiéndole reenviar un mensaje que YA HABÍA LLEGADO.
  if (ocupado.value) return
  error.value = ''

  // El campo de dinero, normalizado ANTES de leerlo: pulsando Enter dentro de él no
  // hay `blur`, y sin esta llamada se enviaba «$123,456 MXN» por «1.234,56».
  alSalirDelPresupuesto()

  // Los campos PRIMERO. Pedir la verificación antibot a quien no ha escrito nada es
  // gastar su tiempo y el del servicio para decirle lo que no le faltaba.
  const falta = faltaAlgunCampo()
  if (falta) {
    error.value = falta
    await avisar()
    return
  }

  esperandoVerificacion.value = true
  try {
    pedirTurnstile()
    await esperarSiPuedeResolverSolo()
  } finally {
    esperandoVerificacion.value = false
  }

  // NO se envía sin token. Antes sí se enviaba, el servidor lo rechazaba con razón,
  // y la persona recibía una acusación de bot por no haber marcado una casilla que
  // nadie le había dicho que marcara.
  if (!tokenTurnstile.value) {
    error.value = faltaVerificacion()
    contenedorTurnstile.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    await avisar()
    return
  }

  enviando.value = true
  try {
    // SIN `retry`: el servidor devuelve 503 en los fallos que son suyos, y 503 está
    // en la lista de códigos que ofetch reintenta. Hoy no pasa nada —un POST no se
    // reintenta— pero añadir `retry:` aquí haría que se reenviara con un token ya
    // quemado, y el segundo intento fallaría siempre por una razón distinta.
    await $fetch('/api/contacto', {
      method: 'POST',
      body: {
        ...forma.value,
        presupuesto: presupuestoEnviado.value,
        turnstile: tokenTurnstile.value,
      },
    })
    enviado.value = true
    // El `v-if` saca el formulario del DOM sin desmontar el componente, así que
    // `onBeforeUnmount` no dispara y el widget quedaba huérfano con sus temporizadores.
    quitarWidget()
  } catch (e) {
    const err = e as { data?: { message?: string }; message?: string }
    error.value = err.data?.message ?? err.message ?? 'No se pudo enviar. Escríbeme por correo.'
    // También aquí: un error del servidor sin foco es invisible para quien no ve la
    // pantalla, y ésta es la rama en la que ni siquiera se intentaba.
    await avisar()
    // El token es de un solo uso: sin reiniciar, un segundo intento falla siempre
    // aunque el problema original ya esté arreglado. Y el estado vuelve atrás con
    // él: si se queda en `listo` sin token, el siguiente Enviar dice «marca la
    // casilla» cuando en realidad hay que esperar a que el widget se rehaga.
    tokenTurnstile.value = ''
    // Tras el `reset` el widget vuelve a estar pintado y esperando, así que el
    // estado tiene que decirlo. Antes, un 503 transitorio dejaba `roto` para
    // siempre: se le decía «vuelve a intentarlo en un minuto» y, al intentarlo,
    // «no se ha podido cargar, escríbeme por correo». Dos mensajes seguidos que se
    // contradicen.
    if (estadoTurnstile.value !== 'inactivo') estadoTurnstile.value = 'pendiente'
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
        <!-- El texto cerraba en «que te ignoro»: lo último que leía alguien que
             acababa de contar su problema era una idea negativa, y en ningún momento
             se le daba las gracias. El «gracias» delante y el cierre en línea aparte
             arreglan las dos cosas sin volverlo una fórmula de mostrador. -->
        <p class="medida mt-3 text-[0.98rem] leading-relaxed text-muted">
          Gracias por escribir. Te respondo desde
          <span class="font-mono text-azul">{{ perfil.email }}</span>, normalmente en menos de un
          día laborable — y si no ves nada, mira en el correo no deseado antes de pensar que te
          ignoro.
        </p>
        <p class="medida mt-3 text-[0.95rem] leading-relaxed text-muted/70">
          Que tengas un buen día.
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
        <div class="campo">
          <label :for="idPresupuesto" class="etiqueta">presupuesto aproximado</label>
          <div class="dinero">
            <select
              v-model="moneda"
              class="control dinero-moneda"
              aria-label="Moneda del presupuesto"
            >
              <option v-for="(m, k) in MONEDAS" :key="k" :value="k">{{ k }}</option>
            </select>
            <span class="dinero-simbolo" aria-hidden="true">{{ MONEDAS[moneda].simbolo }}</span>
            <!-- SIN `:value` a propósito: esa prop es la que la hidratación
                 repinta, vaciando lo que se hubiera tecleado. Ver el manejador. -->
            <input
              :id="idPresupuesto"
              ref="campoPresupuesto"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              class="control dinero-cifra"
              placeholder="una cifra aproximada"
              @input="alEscribirPresupuesto"
              @compositionend="alEscribirPresupuesto"
              @blur="alSalirDelPresupuesto"
            >
          </div>
        </div>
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

      <!-- `data-estado` es un ancla para el recorrido: permite exigir que el mensaje
           CORRESPONDA al estado, y no solo que sea uno de los dos posibles. Sin eso,
           decirle a todo el mundo «es cosa mía» dejaba el gate en verde. -->
      <div :data-estado="estadoTurnstile">
        <div ref="contenedorTurnstile" />
        <!-- El estado del widget se DICE. Antes solo se anunciaba «cargando», y el
             caso más frecuente —pintado y esperando a que marques— no tenía texto
             ninguno: la casilla estaba ahí y nada indicaba que hubiera que tocarla. -->
        <!-- Región viva: sin esto, quien navega con lector de pantalla no se entera
             de ninguno de estos cambios de estado. -->
        <div aria-live="polite">
          <p
            v-if="estadoTurnstile === 'cargando'"
            class="mt-2 font-mono text-[0.72rem] text-muted"
          >
            cargando la verificación…
          </p>
          <p
            v-else-if="estadoTurnstile === 'pendiente'"
            class="mt-2 font-mono text-[0.72rem] text-muted"
          >
            marca la casilla para poder enviar
          </p>
          <p
            v-else-if="estadoTurnstile === 'listo'"
            class="mt-2 font-mono text-[0.72rem] text-aqua"
          >
            verificación lista
          </p>
          <p
            v-else-if="estadoTurnstile === 'roto'"
            class="mt-2 text-[0.8rem] leading-relaxed text-[#E8A33D]"
          >
            La verificación no se ha podido cargar, y eso es cosa mía.
            <button
              type="button"
              class="border-b border-filete text-azul transition-colors duration-200 hover:border-aqua hover:text-aqua"
              @click="reintentarTurnstile"
            >Reintentar</button>, o escríbeme al correo de abajo.
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-4">
        <!-- Bloqueado mientras se espera Y mientras se envía —si no, un segundo clic
             manda un segundo POST con el mismo token— pero con textos distintos: decir
             «Enviando…» sin estar enviando es el fingimiento que aquí se quita. -->
        <button type="submit" class="btn-señal" :disabled="ocupado">
          {{ enviando ? 'Enviando…' : esperandoVerificacion ? 'Comprobando…' : 'Enviar' }}
        </button>
        <p class="font-mono text-[0.72rem] text-muted">* obligatorio</p>
      </div>

      <!-- `data-aviso` es un ancla para el recorrido: buscarlo por clase de estilo
           haría que un retoque visual apagara un gate en silencio. -->
      <!-- `role="alert"` para que un lector de pantalla lo anuncie, y `tabindex="-1"`
           para poder llevarle el foco: `scrollIntoView` mueve la vista y deja el foco
           en el botón, así que quien no ve la pantalla no se enteraba de nada. -->
      <p
        v-if="error"
        ref="avisoError"
        data-aviso="error"
        role="alert"
        tabindex="-1"
        class="text-[0.9rem] leading-relaxed text-[#E8A33D] outline-none"
      >{{ error }}</p>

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
}
textarea.control {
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

/* El campo de dinero: moneda, símbolo y cifra en una sola pieza, para que se lea
   como un importe y no como tres controles sueltos. */
.dinero {
  display: flex;
  align-items: stretch;
  border: 1px solid var(--color-filete);
  transition: border-color 180ms ease;
}
.dinero:hover { border-color: var(--color-senal); }
.dinero:focus-within {
  outline: 2px solid var(--color-aqua);
  outline-offset: 1px;
  border-color: var(--color-aqua);
}
/* Los controles de dentro pierden su borde y su foco propios: el contorno lo pinta
   el contenedor, o se verían dos rectángulos encajados. */
.dinero .control {
  border: none;
  outline: none;
}
.dinero-moneda {
  width: auto;
  flex: none;
  font-family: var(--font-mono);
  font-size: 0.82rem;
  letter-spacing: 0.08em;
  color: var(--color-azul);
  border-right: 1px solid var(--color-filete) !important;
  padding-inline: 0.7rem;
}
.dinero-simbolo {
  display: flex;
  align-items: center;
  padding-inline: 0.7rem 0.15rem;
  font-family: var(--font-mono);
  font-size: 0.9rem;
  color: var(--color-muted);
}
.dinero-cifra {
  flex: 1;
  min-width: 0;
  font-variant-numeric: tabular-nums;
}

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
