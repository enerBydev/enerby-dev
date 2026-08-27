/**
 * Los servicios, para quien llega con un proyecto y un presupuesto.
 *
 * Esta página habla a un cliente, no a un reclutador. La diferencia es real: al
 * reclutador le importa cómo trabajas dentro de un equipo; al cliente le importa
 * qué recibe, cuándo y qué pasa después de la entrega. Por eso cada servicio dice
 * el ENTREGABLE, no la tecnología. La tecnología es asunto mío.
 *
 * Seis, no catorce. El sitio de referencia lista catorce servicios y el efecto es
 * el contrario del buscado: catorce cosas hechas a medias. Seis con entregable
 * concreto se leen como un oficio.
 */

export interface Servicio {
  clave: string
  /** El nombre del icono en Icono.vue. */
  icono: string
  titulo: string
  /** Una línea. Qué es, sin adjetivos. */
  resumen: string
  /** Lo que el cliente recibe. Cosas, no promesas. */
  entrega: string[]
  /** Para quién es. Ayuda a auto-descartarse, que ahorra tiempo a los dos. */
  para: string
}

export const servicios: Servicio[] = [
  {
    clave: 'web',
    icono: 'sitio',
    titulo: 'Sitio web a medida',
    resumen:
      'El sitio de tu negocio, construido a mano y servido desde el edge. Sin plantilla de mercado y sin plugins que caducan.',
    entrega: [
      'Diseño propio, no una plantilla retocada',
      'Carga por debajo del segundo y accesible con teclado',
      'Panel para editar los textos sin tocar código',
      'El repositorio y el dominio a tu nombre',
    ],
    para: 'Negocios que necesitan presencia seria y quieren ser dueños de lo que se les entrega.',
  },
  {
    clave: 'app',
    icono: 'app',
    titulo: 'Aplicación web',
    resumen:
      'Una herramienta que hace un trabajo concreto: reservas, catálogo, panel interno, calculadora de presupuestos.',
    entrega: [
      'Interfaz, servidor y base de datos, no solo la pantalla',
      'Autenticación y roles si hacen falta',
      'Despliegue automático desde el primer día',
      'Documentación de cómo se opera',
    ],
    para: 'Quien ya tiene el proceso resuelto en una hoja de cálculo y se le quedó pequeña.',
  },
  {
    clave: 'api',
    icono: 'api',
    titulo: 'API e integraciones',
    resumen:
      'Conectar lo que ya usas: pasarela de pago, mensajería, ERP, CRM. Que dejen de copiarse datos a mano.',
    entrega: [
      'API documentada, versionada y con pruebas',
      'Reintentos y registro de errores, no silencio',
      'Webhooks e integraciones con servicios de terceros',
      'Un panel donde ver qué pasó y cuándo',
    ],
    para: 'Equipos con dos o tres sistemas que no se hablan entre sí.',
  },
  {
    clave: 'auto',
    icono: 'automatizacion',
    titulo: 'Automatización de procesos',
    resumen:
      'Convertir una tarea manual y repetida en un proceso que corre solo y avisa cuando algo falla.',
    entrega: [
      'El proceso automatizado, con reintentos',
      'Alertas cuando algo se sale de lo esperado',
      'Historial consultable de cada ejecución',
      'Un plan de vuelta atrás si hace falta',
    ],
    para: 'Quien dedica horas cada semana a mover información de un sitio a otro.',
  },
  {
    clave: 'perf',
    icono: 'rendimiento',
    titulo: 'Rendimiento y rescate',
    resumen:
      'Un sitio que va lento, que se cae, o que nadie sabe ya cómo desplegar. Primero se mide; después se toca.',
    entrega: [
      'Auditoría con números antes y después',
      'Las correcciones aplicadas, por orden de impacto',
      'El despliegue reproducible, ejecutable en tu máquina',
      'Un informe de qué estaba mal y por qué',
    ],
    para: 'Proyectos heredados que funcionan de milagro y nadie quiere tocar.',
  },
  {
    clave: 'infra',
    icono: 'infra',
    titulo: 'Infraestructura y despliegue',
    resumen:
      'El camino desde tu repositorio hasta producción: automático, repetible y con un botón de marcha atrás.',
    entrega: [
      'Pipeline que corre igual en local que en el servidor',
      'Entornos separados de pruebas y producción',
      'Escaneo de secretos y de dependencias en cada cambio',
      'Vuelta a la versión anterior en un comando',
      'El destino que pida la pieza: Cloudflare, Railway o Google Cloud',
    ],
    para: 'Equipos que despliegan a mano y cruzan los dedos.',
  },
]

/** Cómo trabajo, en cuatro tiempos. Se usa en Servicios y en Contrátame. */
export interface Paso {
  n: string
  titulo: string
  texto: string
}

export const proceso: Paso[] = [
  {
    n: '01',
    titulo: 'Conversación',
    texto:
      'Media hora. Qué problema hay, qué has probado ya y qué pasa si no se resuelve. Salgo de ahí sabiendo si soy la persona adecuada; si no lo soy, te lo digo.',
  },
  {
    n: '02',
    titulo: 'Alcance por escrito',
    texto:
      'Qué entra, qué no entra, qué recibes y cuándo. Sin este documento no empiezo: el 90 % de los proyectos que se tuercen se tuercen aquí, no en el código.',
  },
  {
    n: '03',
    titulo: 'Construcción a la vista',
    texto:
      'Un enlace donde ves el avance real, actualizado en cada cambio. Nada de tres semanas de silencio y una sorpresa al final.',
  },
  {
    n: '04',
    titulo: 'Entrega y llaves',
    texto:
      'El repositorio, el dominio y los accesos a tu nombre. Documentado para que otra persona pueda continuar. No trabajo con clientes cautivos.',
  },
]
