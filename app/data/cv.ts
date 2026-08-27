/**
 * El CV, en dos idiomas.
 *
 * ═══ QUÉ SE REUTILIZA Y QUÉ NO ═══
 *
 * Lo que NO depende del idioma —el nombre de un proyecto, su repositorio, su año,
 * su stack— sale de `proyectos.ts`. El CV solo declara QUÉ proyectos destaca, por
 * slug, y escribe su propia prosa: la de un CV es más apretada que la de la web,
 * y además hay que traducirla. Así, el día que un proyecto cambie de nombre o de
 * repositorio, cambia en un sitio y el CV se entera.
 *
 * Lo mismo con `perfil`: nombre completo, ubicación, correo, teléfono y enlaces
 * vienen de allí. Aquí no se repite ni un dato de contacto.
 *
 * ═══ POR QUÉ UNA SOLA COLUMNA Y SOBRE PAPEL CLARO ═══
 *
 * Un CV lo lee primero un ATS y después una persona con prisa. Las dos columnas
 * confunden al ATS —lee el documento por orden de flujo y mezcla las dos— y el
 * fondo oscuro arruina la impresión. La identidad de enerby entra por la
 * tipografía, el filete y un único acento; no por invertir el papel.
 */
import { perfil } from './perfil'

export interface Puesto {
  rol: string
  org: string
  periodo: string
  lugar: string
  puntos: string[]
  /** Línea de tecnologías al pie del puesto. Solo donde aporta. */
  tecnologias?: string
}

export interface Estudio {
  titulo: string
  centro: string
  periodo: string
  nota: string
}

export interface GrupoHabilidad {
  titulo: string
  lineas: string[]
}

export interface DestacadoCV {
  /** Slug en proyectos.ts — de ahí salen nombre, repo, año y stack. */
  slug: string
  /** La prosa del CV, más apretada que la de la web. */
  lineas: string[]
}

export interface Etiquetas {
  perfil: string
  destacados: string
  experiencia: string
  habilidades: string
  blandas: string
  formacion: string
  idiomas: string
  adicional: string
  stack: string
  imprimir: string
  descargar: string
  volver: string
  otroIdioma: string
  otroIdiomaRuta: string
}

export interface CV {
  codigo: 'es' | 'en'
  titular: string
  resumen: string
  destacados: DestacadoCV[]
  experiencia: Puesto[]
  habilidades: GrupoHabilidad[]
  blandas: string[]
  formacion: Estudio[]
  idiomas: string[]
  adicional: { k: string; v: string }[]
  etiquetas: Etiquetas
}

/** Los tres proyectos que el CV destaca. El orden es el orden de peso técnico. */
const DESTACADOS_ES: DestacadoCV[] = [
  {
    slug: 'nexus-ai-gateway',
    lineas: [
      'Proxy en Rust que intercepta y enruta tráfico de APIs de LLM (Claude, OpenAI) hacia backends alternativos (NVIDIA NIM, Ollama, OpenRouter).',
      'Transformación de peticiones, reintentos, circuit breaker y concurrencia acotada con streaming SSE.',
    ],
  },
  {
    slug: 'nexus-beacon-receiver',
    lineas: [
      'Microservicio serverless que recibe señales diarias de las instancias del gateway, las almacena en Cloudflare D1 y expone estadísticas agregadas de uso.',
      'Worker en Rust compilado a WebAssembly: escalado automático y coste cero en reposo.',
    ],
  },
  {
    slug: 'enerby-dev',
    lineas: [
      'Portafolio propio en Nuxt 4 sobre Cloudflare Pages: cinco páginas prerrenderizadas, identidad y sistema de iconos propios.',
      'Un solo gate reproducible que el CI ejecuta en vez de repetir, con escaneo de secretos bloqueante.',
    ],
  },
]

const DESTACADOS_EN: DestacadoCV[] = [
  {
    slug: 'nexus-ai-gateway',
    lineas: [
      'Rust proxy that intercepts and routes LLM API traffic (Claude, OpenAI) to alternative backends (NVIDIA NIM, Ollama, OpenRouter).',
      'Request transformation, retries, circuit breaker and bounded concurrency with SSE streaming.',
    ],
  },
  {
    slug: 'nexus-beacon-receiver',
    lineas: [
      'Serverless microservice that receives daily beacons from gateway instances, stores them in Cloudflare D1 and exposes aggregated usage statistics.',
      'Rust Worker compiled to WebAssembly: automatic scaling and zero cost at rest.',
    ],
  },
  {
    slug: 'enerby-dev',
    lineas: [
      'Personal portfolio on Nuxt 4 over Cloudflare Pages: five prerendered pages, custom identity and icon system.',
      'A single reproducible gate that CI runs instead of duplicating, with blocking secret scanning.',
    ],
  },
]

export const cvEs: CV = {
  codigo: 'es',
  titular: 'Desarrollador de Software Full-Stack · Rust y desarrollo asistido por IA',
  resumen:
    'Desarrollador Full-Stack que aprende construyendo. Diseño, desarrollo y despliego proyectos reales con Rust y TypeScript, apoyándome en flujos de trabajo asistidos por IA (Claude Code, Codex) para avanzar con rapidez y criterio. He llevado proyectos propios hasta producción —un proxy para tráfico de APIs de LLM y un microservicio serverless en Cloudflare— sobre una base de formación técnica en informática (CONALEP) y experiencia en campo técnico y trato con cliente. Me interesan la seguridad informática y la divulgación responsable de vulnerabilidades. Mi mayor fortaleza no es memorizar sintaxis: es integrar herramientas, resolver problemas y persistir hasta dejar la solución funcionando y desplegada.',
  destacados: DESTACADOS_ES,
  experiencia: [
    {
      rol: 'Desarrollador de Software Full-Stack · Rust y desarrollo asistido por IA',
      org: 'enerBydev — Proyectos propios y trabajos por contrato',
      periodo: '2025 – Actualidad',
      lugar: 'Nuevo Laredo, Tamaulipas (Remoto / Presencial)',
      puntos: [
        'Desarrollo de aplicaciones full-stack con Rust (Tokio, Axum, Dioxus) y con TypeScript (Nuxt, Vue).',
        'NEXUS-AI-Gateway: proxy en Rust que enruta tráfico de LLM hacia endpoints compatibles con OpenAI, con manejo de concurrencia por semáforos, streaming SSE y circuit breaker.',
        'Despliegue y operación en Cloudflare (Pages, Workers, D1), Railway y Google Cloud, con pipelines reproducibles en local y en CI.',
        'Diseño UI/UX, desarrollo web, branding y producción audiovisual.',
      ],
      tecnologias:
        'Rust · Tokio · Axum · Dioxus · TypeScript · Nuxt · Cloudflare · Google Cloud · Railway · Docker · Git · Linux',
    },
    {
      rol: 'Técnico Instalador de Sistemas de Seguridad y Multimedia',
      org: 'SeCe',
      periodo: '2023 – 2024',
      lugar: 'Nuevo Laredo, Tamaulipas',
      puntos: [
        'Instalación y configuración de sistemas CCTV (análogo e IP), paneles de alarma y control de acceso en entornos residenciales y corporativos.',
        'Diagnóstico y resolución de fallas técnicas en campo con multímetro y herramientas de red.',
        'Lectura de planos eléctricos y manuales técnicos; atención directa a clientes y documentación de trabajos.',
      ],
    },
    {
      rol: 'Gestor de Cobranza / Ejecutivo de Cobranza',
      org: 'Financiera Independencia S.A.B. de C.V.',
      periodo: 'Jul – Dic 2022',
      lugar: 'Nuevo Laredo, Tamaulipas',
      puntos: [
        'Gestión de cartera vencida mediante plataformas internas de cobranza y sistemas CRM.',
        'Negociación telefónica y cierre de acuerdos de pago bajo metas semanales de recuperación.',
        'Registro y seguimiento de compromisos de pago; manejo de objeciones y técnicas de cierre.',
      ],
    },
    {
      rol: 'Creador de Contenido / Community Manager / Emprendedor',
      org: 'XLEAN (Proyecto propio)',
      periodo: '2018 – 2022',
      lugar: 'Nuevo Laredo, Tamaulipas',
      puntos: [
        'Producción de contenido audiovisual (foto, vídeo, motion graphics) para redes sociales.',
        'Gestión de comunidades digitales y análisis de métricas de interacción.',
        'Estrategias de contenido, campañas de marketing digital e identidades visuales para clientes.',
      ],
    },
    {
      rol: 'Diseñador Web · Capturista de Datos · Auxiliar de Bodega',
      org: 'OverseasTrade',
      periodo: 'Ene – May 2020',
      lugar: 'Nuevo Laredo, Tamaulipas',
      puntos: [
        'Diseño y mantenimiento del sitio corporativo de una empresa de comercio internacional.',
        'Captura, validación y organización de datos de inventario en sistemas digitales.',
        'Apoyo operativo en bodega: recepción, clasificación y despacho de mercancía.',
      ],
    },
    {
      rol: 'Otras experiencias previas',
      org: 'Industrias Tri-Con de México · Prosegur',
      periodo: '2019 – 2020',
      lugar: 'Nuevo Laredo, Tamaulipas',
      puntos: [
        'Materialista de producción (Tri-Con): control y distribución de materiales e inventario físico en planta.',
        'Guardia de seguridad privada (Prosegur): custodia, control de acceso y reporte de incidencias.',
      ],
    },
  ],
  habilidades: [
    {
      titulo: 'Desarrollo de software',
      lineas: [
        'Rust · Python · C# · TypeScript · JavaScript · HTML/CSS · Bash',
        'Tokio · Axum · Dioxus (Rust/WASM) · Vue · Nuxt · React · Angular',
        'Claude API · OpenAI API · NVIDIA NIM · Ollama',
        'Proxy servers · Streaming SSE · Circuit breaker · Concurrencia · APIs REST',
      ],
    },
    {
      titulo: 'Infraestructura y operación',
      lineas: [
        'Cloudflare (Workers, Pages, D1, R2) · Google Cloud · Railway · Oracle Cloud',
        'Docker · Podman · Nix · GitHub Actions · Git · SSH',
        'Linux (Pop!_OS, Ubuntu) · Bases de datos relacionales',
      ],
    },
    {
      titulo: 'Diseño digital',
      lineas: [
        'Adobe Photoshop · Illustrator · Premiere Pro · After Effects · DaVinci Resolve',
        'UX/UI · Diseño responsive · Identidad visual y logotipos · Motion graphics',
        'WordPress · Elementor · Diseño de tiendas en línea',
      ],
    },
    {
      titulo: 'Sistemas técnicos',
      lineas: [
        'CCTV análogo e IP · Paneles de alarma · Control de acceso · Sistemas AV',
        'Mantenimiento preventivo y correctivo de PCs · Redes básicas',
        'Diagnóstico de fallas · Multímetro · Lectura de planos eléctricos',
      ],
    },
  ],
  blandas: [
    'Adaptabilidad y aprendizaje rápido',
    'Trabajo autónomo y bajo presión',
    'Resolución de problemas técnicos',
    'Atención al detalle y precisión',
    'Comunicación efectiva con clientes',
    'Gestión del tiempo y priorización',
    'Orientación a resultados',
    'Capacidad de negociación',
  ],
  formacion: [
    {
      titulo: 'Licenciatura en Ingeniería en Desarrollo de Software',
      centro: 'Universidad Abierta y a Distancia de México (UnADM) · En línea',
      periodo: 'Proceso de admisión 2026',
      nota: 'En proceso de admisión (convocatoria 2026); pendiente de resultados. Programa con validez oficial (SEP).',
    },
    {
      titulo: 'Técnico Superior en Desarrollo de Negocios, área Mercadotecnia',
      centro: 'Universidad Tecnológica de Nuevo Laredo (UTNLD)',
      periodo: '2015 – 2018 (trunca)',
      nota: 'Estudios cursados sin titulación. Materias relevantes: mercadotecnia, publicidad, gestión comercial y emprendimiento.',
    },
    {
      titulo: 'PTB en Informática — Bachillerato Técnico',
      centro: 'CONALEP Nuevo Laredo',
      periodo: '2012 – 2015',
      nota: 'Concluido. Especialidad en programación, mantenimiento de equipos y redes básicas.',
    },
  ],
  idiomas: ['Español — nativo', 'Inglés — lectura técnica avanzada, conversación en desarrollo'],
  adicional: [
    { k: 'Disponibilidad', v: 'Inmediata' },
    { k: 'Modalidad', v: 'Remoto o presencial en Nuevo Laredo' },
    { k: 'Esquemas', v: 'Tiempo completo · Por proyectos' },
  ],
  etiquetas: {
    perfil: 'Perfil profesional',
    destacados: 'Proyectos destacados',
    experiencia: 'Experiencia laboral',
    habilidades: 'Habilidades técnicas',
    blandas: 'Habilidades blandas',
    formacion: 'Formación académica',
    idiomas: 'Idiomas',
    adicional: 'Información adicional',
    stack: 'Stack',
    imprimir: 'Guardar como PDF',
    descargar: 'Descargar PDF',
    volver: 'volver al portafolio',
    otroIdioma: 'English',
    otroIdiomaRuta: '/cv/en',
  },
}

export const cvEn: CV = {
  codigo: 'en',
  titular: 'Full-Stack Software Developer · Rust & AI-assisted development',
  resumen:
    "Full-Stack developer who learns by building. I design, develop and deploy real projects with Rust and TypeScript, using AI-assisted workflows (Claude Code, Codex) to move fast and with judgment. I've taken personal projects to production —a proxy for LLM API traffic and a serverless microservice on Cloudflare— on a foundation of formal technical training in computer science (CONALEP) and hands-on experience in technical fieldwork and client-facing roles. I'm interested in information security and responsible vulnerability disclosure. My greatest strength isn't memorizing syntax: it's integrating tools, solving problems and persisting until the solution works and ships.",
  destacados: DESTACADOS_EN,
  experiencia: [
    {
      rol: 'Full-Stack Software Developer · Rust & AI-assisted development',
      org: 'enerBydev — Personal projects & contract work',
      periodo: '2025 – Present',
      lugar: 'Nuevo Laredo, Tamaulipas (Remote / On-site)',
      puntos: [
        'Full-stack application development with Rust (Tokio, Axum, Dioxus) and TypeScript (Nuxt, Vue).',
        'NEXUS-AI-Gateway: Rust proxy routing LLM traffic to OpenAI-compatible endpoints, with semaphore-bounded concurrency, SSE streaming and circuit breakers.',
        'Deployment and operation on Cloudflare (Pages, Workers, D1), Railway and Google Cloud, with pipelines that run identically locally and in CI.',
        'UI/UX design, web development, branding and audiovisual production.',
      ],
      tecnologias:
        'Rust · Tokio · Axum · Dioxus · TypeScript · Nuxt · Cloudflare · Google Cloud · Railway · Docker · Git · Linux',
    },
    {
      rol: 'Security & Multimedia Systems Installation Technician',
      org: 'SeCe',
      periodo: '2023 – 2024',
      lugar: 'Nuevo Laredo, Tamaulipas',
      puntos: [
        'Installation and configuration of CCTV systems (analog and IP), alarm panels and access control in residential and corporate settings.',
        'On-site fault diagnosis and resolution using a multimeter and network tools.',
        'Electrical blueprint and technical manual reading; direct client service and job documentation.',
      ],
    },
    {
      rol: 'Collections Agent / Collections Executive',
      org: 'Financiera Independencia S.A.B. de C.V.',
      periodo: 'Jul – Dec 2022',
      lugar: 'Nuevo Laredo, Tamaulipas',
      puntos: [
        'Managed overdue accounts using internal collections platforms and CRM systems.',
        'Phone negotiation and closing of payment agreements under weekly recovery targets.',
        'Recording and follow-up of payment commitments; objection handling and closing techniques.',
      ],
    },
    {
      rol: 'Content Creator / Community Manager / Entrepreneur',
      org: 'XLEAN (Personal venture)',
      periodo: '2018 – 2022',
      lugar: 'Nuevo Laredo, Tamaulipas',
      puntos: [
        'Audiovisual content production (photo, video, motion graphics) for social media.',
        'Digital community management and engagement-metrics analysis.',
        'Content strategy, digital marketing campaigns and visual identity for clients.',
      ],
    },
    {
      rol: 'Web Designer · Data Entry Clerk · Warehouse Assistant',
      org: 'OverseasTrade',
      periodo: 'Jan – May 2020',
      lugar: 'Nuevo Laredo, Tamaulipas',
      puntos: [
        'Design and maintenance of the corporate website for an international-trade company.',
        'Entry, validation and organization of inventory data in digital systems.',
        'Warehouse support: receiving, sorting and dispatching merchandise.',
      ],
    },
    {
      rol: 'Earlier experience',
      org: 'Industrias Tri-Con de México · Prosegur',
      periodo: '2019 – 2020',
      lugar: 'Nuevo Laredo, Tamaulipas',
      puntos: [
        'Production materials handler (Tri-Con): materials control, distribution and physical inventory tracking on the plant floor.',
        'Private security guard (Prosegur): custody, access control and incident reporting.',
      ],
    },
  ],
  habilidades: [
    {
      titulo: 'Software development',
      lineas: [
        'Rust · Python · C# · TypeScript · JavaScript · HTML/CSS · Bash',
        'Tokio · Axum · Dioxus (Rust/WASM) · Vue · Nuxt · React · Angular',
        'Claude API · OpenAI API · NVIDIA NIM · Ollama',
        'Proxy servers · SSE streaming · Circuit breaker · Concurrency · REST APIs',
      ],
    },
    {
      titulo: 'Infrastructure & operations',
      lineas: [
        'Cloudflare (Workers, Pages, D1, R2) · Google Cloud · Railway · Oracle Cloud',
        'Docker · Podman · Nix · GitHub Actions · Git · SSH',
        'Linux (Pop!_OS, Ubuntu) · Relational databases',
      ],
    },
    {
      titulo: 'Digital design',
      lineas: [
        'Adobe Photoshop · Illustrator · Premiere Pro · After Effects · DaVinci Resolve',
        'UX/UI · Responsive design · Visual identity and logo design · Motion graphics',
        'WordPress · Elementor · E-commerce store design',
      ],
    },
    {
      titulo: 'Technical systems',
      lineas: [
        'Analog & IP CCTV · Alarm panels · Access control · AV systems',
        'Preventive and corrective PC maintenance · Basic networking',
        'Fault diagnosis · Multimeter · Electrical blueprint reading',
      ],
    },
  ],
  blandas: [
    'Adaptability and fast learning',
    'Self-directed work under pressure',
    'Technical problem-solving',
    'Attention to detail and precision',
    'Effective client communication',
    'Time management and prioritization',
    'Results-oriented',
    'Negotiation skills',
  ],
  formacion: [
    {
      titulo: 'B.Eng. in Software Development',
      centro: 'Universidad Abierta y a Distancia de México (UnADM) · Online',
      periodo: 'Admission in progress — 2026',
      nota: 'Currently in the admission process (2026 call); awaiting results. Officially accredited programme (SEP).',
    },
    {
      titulo: 'Associate Degree in Business Development, Marketing',
      centro: 'Universidad Tecnológica de Nuevo Laredo (UTNLD)',
      periodo: '2015 – 2018 (incomplete)',
      nota: 'Coursework completed without degree. Relevant subjects: marketing, advertising, business management and entrepreneurship.',
    },
    {
      titulo: 'Technical Baccalaureate in Computer Science (PTB)',
      centro: 'CONALEP Nuevo Laredo',
      periodo: '2012 – 2015',
      nota: 'Completed. Focus on programming, equipment maintenance and basic networking.',
    },
  ],
  idiomas: [
    'Spanish — native',
    'English — advanced technical reading, conversational (developing)',
  ],
  adicional: [
    { k: 'Availability', v: 'Immediate' },
    { k: 'Work mode', v: 'Remote or on-site in Nuevo Laredo' },
    { k: 'Schedule', v: 'Full-time · Project-based' },
  ],
  etiquetas: {
    perfil: 'Professional summary',
    destacados: 'Featured projects',
    experiencia: 'Work experience',
    habilidades: 'Technical skills',
    blandas: 'Soft skills',
    formacion: 'Education',
    idiomas: 'Languages',
    adicional: 'Additional information',
    stack: 'Stack',
    imprimir: 'Save as PDF',
    descargar: 'Download PDF',
    volver: 'back to portfolio',
    otroIdioma: 'Español',
    otroIdiomaRuta: '/cv',
  },
}

/** Datos de contacto de la cabecera del CV. Salen de `perfil`, no se repiten. */
export const contactoCV = {
  nombre: perfil.nombreCompleto,
  ubicacion: 'Nuevo Laredo, Tamaulipas, México',
  email: perfil.email,
  telefono: perfil.telefono,
  enlaces: ['github.com/enerBydev', 'linkedin.com/in/enerbydev', 'enerby.dev'],
}
