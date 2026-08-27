/**
 * Trabajo seleccionado.
 *
 * Seis piezas, no veinte. Un portafolio con veinte proyectos no dice que sabes
 * veinte cosas, dice que no sabes cuáles importan.
 *
 * Las dos primeras son las de más peso técnico y estaban solo en el CV: se
 * trajeron aquí el 2026-08-27 para que el portafolio y el CV cuenten lo mismo.
 * Un CV que destaca proyectos que la web no enseña se lee como inconsistencia.
 *
 * Cada ficha responde lo mismo, en el orden en que se pregunta:
 *   qué es · qué problema resolvía · qué hice yo · con qué · dónde verlo
 *
 * El campo `problema` es el que casi nunca aparece en los portafolios y es el
 * que separa "usé estas tecnologías" de "resolví esto".
 */

export type EstadoProyecto = 'activo' | 'entregado' | 'archivado'

export interface Proyecto {
  slug: string
  nombre: string
  /** Una línea, la que se lee en la tarjeta. */
  resumen: string
  /** Qué había que resolver. Sin esto, la ficha es un listado de tecnologías. */
  problema: string
  /** Qué hice, en primera persona y en concreto. */
  aporte: string[]
  stack: string[]
  estado: EstadoProyecto
  anio: string
  repo?: string
  demo?: string
  /** Aparece en la ficha como marca de agua discreta. Del kit: el registro mono. */
  clave: string
}

export const proyectos: Proyecto[] = [
  {
    slug: 'nexus-ai-gateway',
    nombre: 'NEXUS AI Gateway',
    resumen:
      'Proxy en Rust que traduce la API de mensajes de Anthropic a formato compatible con OpenAI y enruta el tráfico hacia NVIDIA NIM, Ollama u OpenRouter.',
    problema:
      'Una herramienta escrita contra la API de un proveedor queda casada con ese proveedor: cambiar de modelo obliga a tocar el código que llama. Y el que manda el tráfico paga cada corte del proveedor de turno, porque no tiene dónde caer.',
    aporte: [
      'Traducción de peticiones y respuestas entre dos formatos de API que no coinciden, incluido el streaming por SSE — que es donde se rompen casi todas las implementaciones.',
      'Reintentos y circuit breaker: cuando un backend empieza a fallar deja de recibir tráfico solo, en vez de agotar el tiempo de espera de cada petición.',
      'Concurrencia acotada con semáforos, para que una ráfaga no tumbe ni al proxy ni al backend que hay detrás.',
    ],
    stack: ['Rust', 'Tokio', 'Axum', 'SSE', 'Docker', 'Linux'],
    estado: 'activo',
    anio: '2025',
    repo: 'https://github.com/enerBydev/nexus-ai-gateway',
    clave: 'proxy/llm',
  },
  {
    slug: 'nexus-beacon-receiver',
    nombre: 'Nexus Beacon Receiver',
    resumen:
      'Microservicio serverless que recibe las señales diarias de las instancias del gateway, las guarda en Cloudflare D1 y expone estadísticas agregadas de uso.',
    problema:
      'Una herramienta que se instala en máquinas ajenas no te dice nada de cómo se usa. Sin ese dato, cada decisión de producto es una corazonada; con telemetría mal hecha, es una fuga de privacidad.',
    aporte: [
      'Worker en Rust compilado a WebAssembly: el mismo lenguaje que el gateway, corriendo en el edge y sin servidor que mantener.',
      'Ingesta diaria en Cloudflare D1 y agregación consultable, en vez de guardar cada evento crudo y decidir después.',
      'Escala automática y disponibilidad sin nada que aprovisionar: el coste en reposo es cero.',
    ],
    stack: ['Rust', 'WebAssembly', 'Cloudflare Workers', 'D1'],
    estado: 'activo',
    anio: '2026',
    repo: 'https://github.com/enerBydev/nexus-beacon-receiver',
    clave: 'edge/telemetria',
  },
  {
    slug: 'oc-diagdoc',
    nombre: 'oc_diagdoc',
    resumen:
      'Herramienta de línea de comandos para auditar documentación técnica extensa, con verificación integral y panel de estadísticas.',
    problema:
      'En un proyecto de documentación grande nadie sabe qué está desactualizado hasta que alguien tropieza. Los enlaces se rompen en silencio y las secciones envejecen sin que ningún proceso lo note.',
    aporte: [
      'Recorrido del árbol de archivos y verificación cruzada de enlaces internos, para que un enlace roto sea un fallo y no un descubrimiento.',
      'Panel de estadísticas en tiempo real sobre cobertura y antigüedad de cada sección.',
      'Salida pensada para CI: sale distinto de cero cuando algo está mal, que es la única forma de que un control cuente.',
    ],
    stack: ['Rust', 'Clap', 'Serde', 'WalkDir'],
    estado: 'entregado',
    anio: '2026',
    repo: 'https://github.com/enerBydev/oc_diagdoc',
    demo: 'https://diag-doc.pages.dev',
    clave: 'cli/docs',
  },
  {
    slug: 'videogeniusai',
    nombre: 'VideoGeniusAI',
    resumen:
      'Plataforma web para generación y edición de vídeo asistida por IA, sobre Nuxt y el ecosistema Nitro/UnJS.',
    problema:
      'Las herramientas de vídeo con IA suelen ser una cadena de servicios sueltos: subes aquí, procesas allá, descargas de un tercer sitio. El coste real no es el modelo, es la fricción entre pasos.',
    aporte: [
      'Interfaz en Nuxt 4 y Vue 3 que unifica el flujo completo en una sola sesión de trabajo.',
      'Lógica de servidor en Nitro, con el toolchain de UnJS para mantener el arranque en frío bajo control.',
      'Diseño de la capa de estado para que un proceso largo pueda reanudarse en vez de reiniciarse.',
    ],
    stack: ['Nuxt 4', 'Vue 3', 'Nitro', 'UnJS', 'TypeScript'],
    estado: 'activo',
    anio: '2026',
    repo: 'https://github.com/enerBydev/VideoGIniusAI',
    clave: 'web/ai',
  },
  {
    slug: 'affinity-legacy-bridge',
    nombre: 'Affinity Legacy Bridge',
    resumen:
      'Kit de instalación que hace funcionar la suite Affinity en distribuciones Linux LTS con glibc antigua.',
    problema:
      'Affinity no tiene versión para Linux, y las soluciones existentes asumen una glibc moderna. En una LTS con glibc 2.35 fallan sin decir por qué: el binario arranca y muere buscando símbolos que no existen.',
    aporte: [
      'Puente sobre Bottles y Flatpak que aísla las bibliotecas necesarias del sistema anfitrión.',
      'Diagnóstico del fallo real —el desajuste de glibc— en vez de tratarlo como un problema de Wine.',
      'Instalación guiada y reproducible, para que no dependa de acertar con el orden de los pasos.',
    ],
    stack: ['Shell', 'Flatpak', 'Bottles', 'Wine', 'Linux'],
    estado: 'entregado',
    anio: '2026',
    repo: 'https://github.com/enerBydev/Affinity-Legacy-Bridge',
    clave: 'linux/compat',
  },
  {
    slug: 'enerby-dev',
    nombre: 'enerby.dev',
    resumen:
      'Este sitio. Nuxt sobre Cloudflare Pages, con identidad propia y un pipeline que se ejecuta igual en local que en CI.',
    problema:
      'Un portafolio es la primera pieza de software que alguien ve de ti. Si su despliegue está roto o su build no se puede reproducir, ya dijo algo antes de que leas una línea.',
    aporte: [
      'Identidad aplicada desde un brand kit propio: cuatro colores, un acento, tipografía autoalojada en 34 KB.',
      'Renderizado híbrido — las rutas se prerrenderizan para que un buscador las lea sin ejecutar nada, y queda servidor para lo que lo necesite.',
      'Un solo gate, `just ci`, que el CI ejecuta en vez de repetir, con escaneo de secretos bloqueante.',
    ],
    stack: ['Nuxt 4', 'TypeScript', 'Tailwind 4', 'Cloudflare Pages', 'Nix'],
    estado: 'activo',
    anio: '2026',
    // Sin `repo` A PROPÓSITO: este repositorio es privado desde el 2026-08-27, y un
    // botón «Código» que lleva a un 404 de GitHub es peor que no ofrecerlo. El sitio
    // en sí es la demostración. Si algún día se abre, se vuelve a añadir el enlace.
    demo: 'https://enerby.dev',
    clave: 'web/self',
  },
]

export const proyectoPorSlug = (slug: string): Proyecto | undefined =>
  proyectos.find((p) => p.slug === slug)
