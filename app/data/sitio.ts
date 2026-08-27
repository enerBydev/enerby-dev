/**
 * La configuración del sitio: qué existe y qué no.
 *
 * ═══ EL INTERRUPTOR DE RECURSOS ═══
 *
 * `recursos.activo` es UN booleano y apaga o enciende la sección entera:
 *
 *   · el enlace desaparece de la navegación y del pie
 *   · la tarjeta de acceso desaparece de la portada
 *   · la ruta /recursos deja de prerrenderizarse y responde 404 de verdad
 *   · el sitemap deja de anunciarla
 *
 * Está así y no como un botón en la página porque un visitante no decide si tu
 * blog existe. Lo decides tú, y se decide en un sitio: esta línea. Encenderlo es
 * cambiar `false` por `true`, hacer commit y esperar dos minutos al despliegue.
 *
 * Arranca APAGADO a propósito: una sección de recursos vacía dice más de ti que
 * no tenerla, y lo que dice no es bueno.
 */
export const sitio = {
  recursos: {
    activo: false,
    /** Se muestra en la propia página cuando está encendida pero aún sin piezas. */
    nota: 'Notas técnicas sobre lo que voy midiendo. En construcción.',
  },
} as const

export interface Enlace {
  /** Lo que se lee. */
  texto: string
  /** La ruta interna. */
  a: string
  /** El registro técnico del kit — se ve al pasar el ratón por la navegación. */
  clave: string
  /** Para quién es esta página. Ordena el menú por audiencia, no por capricho. */
  para: string
}

/**
 * La navegación, derivada del interruptor. NO hay una segunda lista en ningún
 * componente: si la hubiera, encender recursos actualizaría el menú y no el pie,
 * o al revés, y nadie se daría cuenta hasta que alguien lo viera roto.
 */
export const navegacion: Enlace[] = [
  { texto: 'Inicio', a: '/', clave: 'index', para: 'todos' },
  { texto: 'Portafolio', a: '/portafolio', clave: 'work', para: 'todos' },
  { texto: 'Contrátame', a: '/contratame', clave: 'hire', para: 'empresas que contratan' },
  { texto: 'Servicios', a: '/servicios', clave: 'services', para: 'clientes con un proyecto' },
  ...(sitio.recursos.activo
    ? [{ texto: 'Recursos', a: '/recursos', clave: 'notes', para: 'todos' }]
    : []),
]
