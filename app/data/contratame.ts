/**
 * La página para empresas que contratan.
 *
 * Es distinta de Servicios y la diferencia no es cosmética. A un cliente le
 * importa qué recibe y cuándo. A quien contrata le importa cómo te comportas
 * dentro de un equipo durante dos años: cómo revisas código ajeno, qué haces
 * cuando algo se rompe en producción un viernes, y si hay que explicarte dos
 * veces la misma cosa.
 *
 * Por eso aquí no hay entregables: hay evidencias de comportamiento, y cada una
 * apunta a algo que se puede comprobar en el portafolio.
 */

export interface Evidencia {
  icono: string
  clave: string
  titulo: string
  texto: string
}

/** Lo que un equipo se lleva. No adjetivos: hechos con un sitio donde mirarlos. */
export const evidencias: Evidencia[] = [
  {
    icono: 'codigo',
    clave: 'fullstack',
    titulo: 'Los dos extremos, de verdad',
    texto:
      'Servidor, base de datos, interfaz y despliegue, en ese orden de peso. No «también toco frontend»: los proyectos de este sitio incluyen un proxy en Rust con concurrencia y circuit breaker, un servicio de movilidad en tiempo real con WebSocket, una CLI, una plataforma en Nuxt y la infraestructura que las publica — en Cloudflare, en Railway y en Google Cloud.',
  },
  {
    icono: 'brujula',
    clave: 'criterio',
    titulo: 'Mido antes de opinar',
    texto:
      'Un pipeline que no se ejecuta en local no es un pipeline; un control que nunca ha fallado no está probado; una captura de pantalla no demuestra que una aplicación funcione. Las tres las aprendí pagándolas.',
  },
  {
    icono: 'escudo',
    clave: 'oficio',
    titulo: 'Dejo el sitio mejor que lo encontré',
    texto:
      'Escaneo de secretos bloqueante, dependencias auditadas, decisiones escritas donde se van a leer. No documentación ceremonial: la que evita que el siguiente repita el error.',
  },
  {
    icono: 'automatizacion',
    clave: 'autonomía',
    titulo: 'No hay que explicarme dos veces',
    texto:
      'Trabajo solo durante tramos largos y llego con el problema acotado, no con una pregunta abierta. Cuando algo me bloquea de verdad, lo digo pronto y con lo que ya descarté.',
  },
]

/** Lo que busco. Decirlo ahorra una entrevista a las dos partes. */
export const busco = {
  modalidad: 'Remoto, jornada completa o contrato largo',
  zona: 'Nuevo Laredo, México · cómodo en franjas horarias de América y Europa',
  idiomas: 'Español nativo · inglés técnico de lectura y escritura',
  arranque: 'Disponibilidad inmediata',
  equipo:
    'Equipos pequeños donde el código llega a producción y alguien lo usa. Me interesa más un producto con usuarios reales que una arquitectura bonita sin ellos.',
  noEncaja:
    'Si el puesto es mantener un panel de administración sin acceso a decisiones, o si el proceso de despliegue es un documento de Word, no soy la persona.',
}

/** Las tres preguntas que siempre acaban saliendo, respondidas de antemano. */
export interface Pregunta {
  p: string
  r: string
}

export const preguntas: Pregunta[] = [
  {
    p: '¿Rust o TypeScript?',
    r: 'Los dos, para cosas distintas. TypeScript donde manda el ecosistema y la velocidad de cambio; Rust donde el coste de un fallo o de una latencia es alto. Elegir uno de los dos como identidad es una respuesta de foro, no de oficio.',
  },
  {
    p: '¿Cuánto tarda en ser productivo?',
    r: 'La primera aportación útil, en días. Lo que marca la diferencia no es aprender el stack, es entender por qué el código está como está — y eso se acelera si existe algo escrito. Si no existe, lo escribo mientras lo aprendo.',
  },
  {
    p: '¿Qué pasa si algo se rompe en producción?',
    r: 'Primero se restaura el servicio, después se busca la causa, y al final se escribe qué pasó sin buscar culpables. En ese orden. Un incidente sin escribir es un incidente que va a repetirse.',
  },
]
