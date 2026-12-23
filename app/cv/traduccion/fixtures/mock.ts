/**
 * Los fixtures del mock determinista (CV-13).
 *
 * Cada entrada se indexa por el SHA-256 de [VERSION_UNIDADES, contexto, texto ES]
 * (app/cv/traduccion/hash.ts). `es` y `contexto` se guardan para que el mock pueda
 * comprobar que el fixture sigue siendo el de esa unidad: un hash no es un documento.
 *
 * `en` NUNCA es igual a `es`: el mock trata la identidad como un error, no como una
 * traducción. Las entradas cubren TODAS las unidades traducibles de content/cv/es.json;
 * una hoja nueva sin fixture hace fallar la prueba de cobertura, no pasa en silencio.
 *
 * Mantenimiento: si cambia el texto ES, el contexto o VERSION_UNIDADES, el hash cambia y
 * la unidad deja de tener fixture (fallo nombrado). Se actualiza a mano y se revisa el EN.
 */
import type { FixtureMock } from '../tipos.ts'

export const FIXTURES_MOCK: Record<string, FixtureMock> = {
  // titular
  '191eddc9d529ce937153b9ae69bec7463ed63cdf25790e15eeeefa009e61007e': {
    es: 'Desarrollador de Software Fullstack · especializado en backend con Rust',
    contexto: 'CV · cabecera · titular',
    en: 'Full-Stack Software Developer · Rust backend specialist',
  },
  // resumen
  b49f2212ffb0e5984b7eb2e0a97c6f9834d940bf2f56dd898b2252d12db3d12e: {
    es: 'Desarrollador de software con el peso en el backend, que aprende construyendo. Diseño, desarrollo y despliego proyectos reales con Rust y TypeScript, apoyándome en flujos de trabajo asistidos por IA (Claude Code, Codex) para avanzar con rapidez y criterio. He llevado proyectos propios hasta producción —un proxy para tráfico de APIs de LLM y un microservicio serverless en Cloudflare— sobre una base de formación técnica en informática (CONALEP) y experiencia en campo técnico y trato con cliente. Me interesan la seguridad informática y la divulgación responsable de vulnerabilidades. Mi mayor fortaleza no es memorizar sintaxis: es integrar herramientas, resolver problemas y persistir hasta dejar la solución funcionando y desplegada.',
    contexto: 'CV · cabecera · resumen',
    en: "Backend-leaning software developer who learns by building. I design, develop and deploy real projects with Rust and TypeScript, using AI-assisted workflows (Claude Code, Codex) to move fast and with judgment. I've taken personal projects to production —a proxy for LLM API traffic and a serverless microservice on Cloudflare— on a foundation of formal technical training in computer science (CONALEP) and hands-on experience in technical fieldwork and client-facing roles. I'm interested in information security and responsible vulnerability disclosure. My greatest strength isn't memorizing syntax: it's integrating tools, solving problems and persisting until the solution works and ships.",
  },
  // destacados[].lineas[]
  a929e3c4ce581c7394b327b803f63cde9b9844d6ab422c6a3670cb22259e323f: {
    es: 'Proxy en Rust que intercepta y enruta tráfico de APIs de LLM (Claude, OpenAI) hacia backends alternativos (NVIDIA NIM, Ollama, OpenRouter).',
    contexto: 'CV · destacados · viñeta de proyecto',
    en: 'Rust proxy that intercepts and routes LLM API traffic (Claude, OpenAI) to alternative backends (NVIDIA NIM, Ollama, OpenRouter).',
  },
  // destacados[].lineas[]
  '69a61c638ed219a74f1d1129c82e8e78fb3aa771ea753ac7dfd288f825f4be6d': {
    es: 'Transformación de peticiones, reintentos, circuit breaker y concurrencia acotada con streaming SSE.',
    contexto: 'CV · destacados · viñeta de proyecto',
    en: 'Request transformation, retries, circuit breaker and bounded concurrency with SSE streaming.',
  },
  // destacados[].lineas[]
  '2521af812394230ce33e454552cdc9aa15a5b336fe54d53c73ba3160137b0eac': {
    es: 'Microservicio serverless que recibe señales diarias de las instancias del gateway, las almacena en Cloudflare D1 y expone estadísticas agregadas de uso.',
    contexto: 'CV · destacados · viñeta de proyecto',
    en: 'Serverless microservice that receives daily beacons from gateway instances, stores them in Cloudflare D1 and exposes aggregated usage statistics.',
  },
  // destacados[].lineas[]
  '21cfe25bec5286603a8951e86ee2b9a1981e632fd51a84cb3940f365ab79ea3b': {
    es: 'Worker en Rust compilado a WebAssembly: escalado automático y coste cero en reposo.',
    contexto: 'CV · destacados · viñeta de proyecto',
    en: 'Rust Worker compiled to WebAssembly: automatic scaling and zero cost at rest.',
  },
  // destacados[].lineas[]
  ba2852226d2304692aa7019f7901c5d26e7b98c4440faaf28aead3f7bdf9b688: {
    es: 'Portafolio propio en Nuxt 4 sobre Cloudflare Pages: trece rutas prerrenderizadas, identidad y sistema de iconos propios.',
    contexto: 'CV · destacados · viñeta de proyecto',
    en: 'Personal portfolio in Nuxt 4 on Cloudflare Pages: thirteen prerendered routes, custom identity and icon system.',
  },
  // destacados[].lineas[]
  '4cf6860bc04900666fa83d6332027515c58e4caafacb52f1d540226f165a6003': {
    es: 'Un solo gate reproducible que el CI ejecuta en vez de repetir, con escaneo de secretos bloqueante.',
    contexto: 'CV · destacados · viñeta de proyecto',
    en: 'A single reproducible gate that CI runs instead of duplicating, with blocking secret scanning.',
  },
  // experiencia[].rol
  '3274a959e23621a71b00379a91b485a4571bc7b3c6de9a1ceb92d712558b98c9': {
    es: 'Desarrollador de Software Fullstack · especializado en backend con Rust',
    contexto: 'CV · experiencia · puesto',
    en: 'Full-Stack Software Developer · Rust backend specialist',
  },
  // experiencia[].puntos[]
  '10dd208e328e30245d7a3dacbe036ce1294feefd9f7f1eee5f8887ac5652b29f': {
    es: 'Desarrollo de servicios en el backend con Rust (Tokio, Axum), y de interfaces con Dioxus y TypeScript (Nuxt, Vue).',
    contexto: 'CV · experiencia · viñeta',
    en: 'Backend service development in Rust (Tokio, Axum), and interfaces with Dioxus and TypeScript (Nuxt, Vue).',
  },
  // experiencia[].puntos[]
  '8386157d8c71742bfcca7a9e287522a1740b5736ec9542ab4b4db11846c4db7d': {
    es: 'NEXUS-AI-Gateway: proxy en Rust que enruta tráfico de LLM hacia endpoints compatibles con OpenAI, con manejo de concurrencia por semáforos, streaming SSE y circuit breaker.',
    contexto: 'CV · experiencia · viñeta',
    en: 'NEXUS-AI-Gateway: Rust proxy that routes LLM traffic to OpenAI-compatible endpoints, with semaphore-based concurrency control, SSE streaming and circuit breaker.',
  },
  // experiencia[].puntos[]
  '82526bd6154431d81dfbb8bf45b8f7eca66ff69e3897cc28a417d9400f0a9c57': {
    es: 'Despliegue y operación en Cloudflare (Pages, Workers, D1), Railway y Google Cloud, con pipelines reproducibles en local y en CI.',
    contexto: 'CV · experiencia · viñeta',
    en: 'Deployment and operations on Cloudflare (Pages, Workers, D1), Railway and Google Cloud, with reproducible pipelines locally and in CI.',
  },
  // experiencia[].puntos[]
  '8b106c35eecece78a8da3b8935af37c8c71ee6af81087b76e2f13685ecfb9bde': {
    es: 'Diseño UI/UX, desarrollo web, branding y producción audiovisual.',
    contexto: 'CV · experiencia · viñeta',
    en: 'UI/UX design, web development, branding and audiovisual production.',
  },
  // experiencia[].rol
  d42aaf2ccb4d8ff1b8c3b79676c2444594da59c1bbedf4d73f518827130f6b3f: {
    es: 'Técnico Instalador de Sistemas de Seguridad y Multimedia',
    contexto: 'CV · experiencia · puesto',
    en: 'Security and Multimedia Systems Installation Technician',
  },
  // experiencia[].puntos[]
  f84ea9b0bfc1a12203b737377bfaeecf81d72b4469384deb751546bfa38e3444: {
    es: 'Instalación y configuración de sistemas CCTV (análogo e IP), paneles de alarma y control de acceso en entornos residenciales y corporativos.',
    contexto: 'CV · experiencia · viñeta',
    en: 'Installation and configuration of CCTV systems (analog and IP), alarm panels and access control in residential and corporate settings.',
  },
  // experiencia[].puntos[]
  '411b0e162aed131fc4dfcefea0e03578acf2e51582a84932ac4dd36c991b4739': {
    es: 'Diagnóstico y resolución de fallas técnicas en campo con multímetro y herramientas de red.',
    contexto: 'CV · experiencia · viñeta',
    en: 'Diagnosis and resolution of technical faults in the field with a multimeter and network tools.',
  },
  // experiencia[].puntos[]
  e4e7c0f152194e6b74f98dd9f6ac42e0b7438458a2c91ae98e9a2f43985f8d26: {
    es: 'Lectura de planos eléctricos y manuales técnicos; atención directa a clientes y documentación de trabajos.',
    contexto: 'CV · experiencia · viñeta',
    en: 'Reading electrical schematics and technical manuals; direct customer service and job documentation.',
  },
  // experiencia[].rol
  '412fea4fed249f984d9bf2bc3b23cb82b71d57c5114662bc17928afd0870662e': {
    es: 'Gestor de Cobranza / Ejecutivo de Cobranza',
    contexto: 'CV · experiencia · puesto',
    en: 'Collections Manager / Collections Executive',
  },
  // experiencia[].puntos[]
  '2384ff713d135b187d550f98c1a488a05fbce443ad97fa64569b66826b150388': {
    es: 'Gestión de cartera vencida mediante plataformas internas de cobranza y sistemas CRM.',
    contexto: 'CV · experiencia · viñeta',
    en: 'Management of overdue portfolios through internal collections platforms and CRM systems.',
  },
  // experiencia[].puntos[]
  '38e61253340f0c422ca9c65820cd51aca9fcf8b366581936f1dde7ae8ed81046': {
    es: 'Negociación telefónica y cierre de acuerdos de pago bajo metas semanales de recuperación.',
    contexto: 'CV · experiencia · viñeta',
    en: 'Phone negotiation and closing of payment agreements under weekly recovery targets.',
  },
  // experiencia[].puntos[]
  '7cb2172206b5572216595a429300e98591c7e11691685d654c00c15d1f3afd54': {
    es: 'Registro y seguimiento de compromisos de pago; manejo de objeciones y técnicas de cierre.',
    contexto: 'CV · experiencia · viñeta',
    en: 'Recording and tracking of payment commitments; objection handling and closing techniques.',
  },
  // experiencia[].rol
  '70c904b502de9f8087bf2ddc4c65a684d01670814faeaedba7ba4813ddf6d5d2': {
    es: 'Creador de Contenido / Community Manager / Emprendedor',
    contexto: 'CV · experiencia · puesto',
    en: 'Content Creator / Community Manager / Entrepreneur',
  },
  // experiencia[].puntos[]
  d06b61bffc20b91ebe06cbc95f25b1eced307354f3565664022a660c6ccb02ce: {
    es: 'Producción de contenido audiovisual (foto, vídeo, motion graphics) para redes sociales.',
    contexto: 'CV · experiencia · viñeta',
    en: 'Audiovisual content production (photo, video, motion graphics) for social media.',
  },
  // experiencia[].puntos[]
  d9de95533bd602737d125607f59b35578b53120b5a46af4e450b86f406f0055b: {
    es: 'Gestión de comunidades digitales y análisis de métricas de interacción.',
    contexto: 'CV · experiencia · viñeta',
    en: 'Digital community management and analysis of engagement metrics.',
  },
  // experiencia[].puntos[]
  '058739a752bf8ed13c0a2cecbe7f1a49427721372ea15e31317b9fa85e1edbe8': {
    es: 'Estrategias de contenido, campañas de marketing digital e identidades visuales para clientes.',
    contexto: 'CV · experiencia · viñeta',
    en: 'Content strategies, digital marketing campaigns and visual identities for clients.',
  },
  // experiencia[].rol
  '68afc86fe170b2ba53048f50548dcc94fea03aa6f28459a7940809856e77bcd0': {
    es: 'Diseñador Web · Capturista de Datos · Auxiliar de Bodega',
    contexto: 'CV · experiencia · puesto',
    en: 'Web Designer · Data Entry Clerk · Warehouse Assistant',
  },
  // experiencia[].puntos[]
  '6d7fdc77d1b04daea22c9d267ea79d1d5a6829c49969e1e60b12665feab0ba28': {
    es: 'Diseño y mantenimiento del sitio corporativo de una empresa de comercio internacional.',
    contexto: 'CV · experiencia · viñeta',
    en: 'Design and maintenance of the corporate site of an international trading company.',
  },
  // experiencia[].puntos[]
  '6961f4890699e16db30c79d03261e854d01d4eae96d0b976d9b42dbb4270e707': {
    es: 'Captura, validación y organización de datos de inventario en sistemas digitales.',
    contexto: 'CV · experiencia · viñeta',
    en: 'Entry, validation and organization of inventory data in digital systems.',
  },
  // experiencia[].puntos[]
  '8d0e2477919d610f5fc577367c8c3fe4cf08e2cbee918025b460b36795f22182': {
    es: 'Apoyo operativo en bodega: recepción, clasificación y despacho de mercancía.',
    contexto: 'CV · experiencia · viñeta',
    en: 'Operational support in the warehouse: receiving, sorting and dispatching merchandise.',
  },
  // experiencia[].rol
  c8a6b2e8979295ccfcddcc98c994d153eb6de39ada6fabd4f82c5af3f7ecaae9: {
    es: 'Maquilador',
    contexto: 'CV · experiencia · puesto',
    en: 'Manufacturing Operator',
  },
  // experiencia[].puntos[]
  '2741b8d92ac578b5e6e206fb14e59a0347cd094cc89d835675523305834e8a2a': {
    es: 'Materialista de producción (Tri-Con): control y distribución de materiales e inventario físico en planta.',
    contexto: 'CV · experiencia · viñeta',
    en: 'Production materials handler (Tri-Con): control and distribution of materials and physical inventory on the plant floor.',
  },
  // experiencia[].puntos[]
  '0a4c7958faa2a79c2a5ebe9cd813b3f108a53096bd6723367342f8b90aca9261': {
    es: 'Guardia de seguridad privada (Prosegur): custodia, control de acceso y reporte de incidencias.',
    contexto: 'CV · experiencia · viñeta',
    en: 'Private security guard (Prosegur): custody, access control and incident reporting.',
  },
  // habilidades[].titulo
  '055b91c0bb781edac167e5f0e9e28c025060f9315904c8e466e3b300ed04f833': {
    es: 'Desarrollo de software',
    contexto: 'CV · habilidades · nombre de grupo',
    en: 'Software development',
  },
  // habilidades[].titulo
  c6ac7cec26cfdf448026e4b8766802ceb2af3e8eead9ccb05f165e8ded95f92c: {
    es: 'Infraestructura y operación',
    contexto: 'CV · habilidades · nombre de grupo',
    en: 'Infrastructure and operations',
  },
  // habilidades[].titulo
  '53d253e31acb9d9670a2bb40111736b0ac07c1f3f31b44a7c826ce29a0246a45': {
    es: 'Diseño digital',
    contexto: 'CV · habilidades · nombre de grupo',
    en: 'Digital design',
  },
  // habilidades[].titulo
  '6a7e22b250fad666861f9519314a73607d57b558706511da2f5447be24e48cc2': {
    es: 'Sistemas técnicos',
    contexto: 'CV · habilidades · nombre de grupo',
    en: 'Technical systems',
  },
  // blandas[]
  '2605829ea2c70afd1b717f9e33ba9379c3002a634062f2cae040b96de4f1faa9': {
    es: 'Adaptabilidad y aprendizaje rápido',
    contexto: 'CV · habilidades blandas · elemento',
    en: 'Adaptability and fast learning',
  },
  // blandas[]
  '0d5cb64629a606055383b859e0160cd29e71cde2514acd6224cdd1f884d65a55': {
    es: 'Trabajo autónomo y bajo presión',
    contexto: 'CV · habilidades blandas · elemento',
    en: 'Autonomous work under pressure',
  },
  // blandas[]
  a81347e5b7b3dcbeb2800278284dde1ba2e0ee353faf3426821c24feaa176ef2: {
    es: 'Resolución de problemas técnicos',
    contexto: 'CV · habilidades blandas · elemento',
    en: 'Technical problem solving',
  },
  // blandas[]
  '65c30a65dec427579e404ed762b498f533c9a8f74b53d853e83b088b15c5f031': {
    es: 'Atención al detalle y precisión',
    contexto: 'CV · habilidades blandas · elemento',
    en: 'Attention to detail and precision',
  },
  // blandas[]
  fae15493a264bf26fe08ae9f49f75af45f2b6f84655dfbe6bc9cf3e714ea188d: {
    es: 'Comunicación efectiva con clientes',
    contexto: 'CV · habilidades blandas · elemento',
    en: 'Effective communication with clients',
  },
  // blandas[]
  '2e2f339f01c700ffb4d7fe24317e96718acc9b07314244f3af7eab7e2955edf0': {
    es: 'Gestión del tiempo y priorización',
    contexto: 'CV · habilidades blandas · elemento',
    en: 'Time management and prioritization',
  },
  // blandas[]
  '73608bfea2f02245fe00f18047152410cebc729a60080b39e6ff050be0efe546': {
    es: 'Orientación a resultados',
    contexto: 'CV · habilidades blandas · elemento',
    en: 'Results orientation',
  },
  // blandas[]
  '44a746642b3a396fd0b8849d81fb0965c6325491c9f41d64a4831b6d5c4a9430': {
    es: 'Capacidad de negociación',
    contexto: 'CV · habilidades blandas · elemento',
    en: 'Negotiation skills',
  },
  // formacion[].titulo
  '22cbf9525e270871a0339cb0a42e8b6a22381fc9a2b94eeb9c9ffe558aac1ae6': {
    es: 'Licenciatura en Ingeniería en Desarrollo de Software',
    contexto: 'CV · formación · título',
    en: 'Bachelor of Software Development Engineering',
  },
  // formacion[].nota
  '77450b06c4f11add866c81a2078fa2a2fbc0987c289896465a12ddf9923396f1': {
    es: 'En proceso de admisión (convocatoria 2026); pendiente de resultados. Programa con validez oficial (SEP).',
    contexto: 'CV · formación · nota',
    en: 'In the admission process (2026 call); awaiting results. Program with official validity (SEP).',
  },
  // formacion[].titulo
  b6335845d59fcb3acb1f6b38347f82f11d0c0b9d8464022ca307244e4bac53a9: {
    es: 'Técnico Superior en Desarrollo de Negocios Area Mercadotecnia',
    contexto: 'CV · formación · título',
    en: 'Higher Technician in Business Development, Marketing Area',
  },
  // formacion[].nota
  '175d3d49e12f0cc51eb568e48f23e5da906fe5621414881947a7de60198f68e7': {
    es: 'Estudios cursados sin titulación. Materias relevantes: mercadotecnia, publicidad, gestión comercial y emprendimiento.',
    contexto: 'CV · formación · nota',
    en: 'Coursework completed without a degree. Relevant subjects: marketing, advertising, business management and entrepreneurship.',
  },
  // formacion[].titulo
  d4fcf611e6872e6981dcdd9b8311c7a8964485f73e7cfc1ce8af36d537fca3e0: {
    es: 'PTB en Informática — Bachillerato Técnico',
    contexto: 'CV · formación · título',
    en: 'Vocational IT Diploma — Technical High School',
  },
  // formacion[].nota
  c8fd6d659316d40c73063fae7bf736cb29b5c089f0fd67e8179004749e65d8ea: {
    es: 'Concluido. Especialidad en programación, mantenimiento de equipos y redes básicas.',
    contexto: 'CV · formación · nota',
    en: 'Completed. Specialization in programming, equipment maintenance and basic networking.',
  },
  // idiomas[]
  '3a3fc4aeb422284897e3555cc1946ccce2a52b267e739362a66ba1dbaef915f8': {
    es: 'Español — nativo.',
    contexto: 'CV · idiomas · elemento',
    en: 'Spanish — native.',
  },
  // idiomas[]
  '69ce2e086e5422efeb036520404dcd116c330c84b6f5515fbe94f3c3ac49621c': {
    es: 'Inglés — lectura técnica avanzada, conversación en desarrollo.',
    contexto: 'CV · idiomas · elemento',
    en: 'English — advanced technical reading, conversation in progress.',
  },
  // adicional[].k
  '68a1a19e69d61728a42ebe1ae91fdd063a732893ad8b144fdaaf50d446b5ba71': {
    es: 'Disponibilidad',
    contexto: 'CV · información adicional · clave',
    en: 'Availability',
  },
  // adicional[].v
  f250345010246ca7394e55bce799523e8322bb074aae913a2846ceb690523df0: {
    es: 'Inmediata',
    contexto: 'CV · información adicional · valor',
    en: 'Immediate',
  },
  // adicional[].k
  '2279b9d9a00e8f0352536290d29ee5bba715fe74021e86575ba45537348f4cd8': {
    es: 'Modalidad',
    contexto: 'CV · información adicional · clave',
    en: 'Work mode',
  },
  // adicional[].v
  '435c27c7163906ef9dc9384f60ed6f97449c35f757e9ef281215fa7fdeaa2f72': {
    es: 'Remoto o presencial en Nuevo Laredo',
    contexto: 'CV · información adicional · valor',
    en: 'Remote or on-site in Nuevo Laredo',
  },
  // adicional[].k
  e1e28ace45a5c9df830624c83539e566253b44dd5a647a50d1d2b9090cb51987: {
    es: 'Esquemas',
    contexto: 'CV · información adicional · clave',
    en: 'Arrangements',
  },
  // adicional[].v
  ed12b8d7116805f9233766fb7cbfe0276e3572454ab9a7d91638095d679a4adb: {
    es: 'Tiempo completo · Por proyectos',
    contexto: 'CV · información adicional · valor',
    en: 'Full time · Project-based',
  },
  // etiquetas.perfil
  cb18dd14a46dca0894bba8482ab3ee1ced705f35835fd22cf993a586e20e78ac: {
    es: 'Perfil profesional',
    contexto: 'CV · rótulo de sección',
    en: 'Professional profile',
  },
  // etiquetas.destacados
  dbf9c32811c41f97dc1369dc10b38b7b7b4afcf84c20c28becca5003fa71d869: {
    es: 'Proyectos destacados',
    contexto: 'CV · rótulo de sección',
    en: 'Featured projects',
  },
  // etiquetas.experiencia
  bad8ccf2bf8253a68c8a73acaf5ed8e125526f4f9e8519bcb6e2c915e9d32be9: {
    es: 'Experiencia laboral',
    contexto: 'CV · rótulo de sección',
    en: 'Work experience',
  },
  // etiquetas.habilidades
  '5c0a2c588b8570e9af35bcb5b18b987431491a060e7354d4a5d36e7f5d91ccf2': {
    es: 'Habilidades técnicas',
    contexto: 'CV · rótulo de sección',
    en: 'Technical skills',
  },
  // etiquetas.blandas
  c811042aae63edb2237abe7801188b7abb7ee7b0bac5f9a491b41fe4f7c3f01d: {
    es: 'Habilidades blandas',
    contexto: 'CV · rótulo de sección',
    en: 'Soft skills',
  },
  // etiquetas.formacion
  '7a3e8abee7623028417858b5f027ff8143cec5ee1ec744cf58fa7c32310499b6': {
    es: 'Formación académica',
    contexto: 'CV · rótulo de sección',
    en: 'Academic background',
  },
  // etiquetas.idiomas
  '3e0b044e6758f9a83bc8410db7867fa6cacff6c7063293fb2b609a2136058bb3': {
    es: 'Idiomas',
    contexto: 'CV · rótulo de sección',
    en: 'Languages',
  },
  // etiquetas.adicional
  '2cea0d03d21e63c4dcb1f86612bc17d3ac414b5b033a28af6dfb0f79b0da882a': {
    es: 'Información adicional',
    contexto: 'CV · rótulo de sección',
    en: 'Additional information',
  },
  // etiquetas.descargar
  e959d1ac82fbb9d92e0e64256b2928c4f13a3d6913383c8bbfa5bdcc5523a2f9: {
    es: 'Descargar PDF',
    contexto: 'CV · navegación · texto',
    en: 'Download PDF',
  },
  // etiquetas.volver
  '105805715dc375b9b3b793f2b1c8f69013ca18b2a97b085a1f0ae136451eed77': {
    es: 'volver al portafolio',
    contexto: 'CV · navegación · texto',
    en: 'back to portfolio',
  },
  // etiquetas.verboVolver
  '6acd7849b0e4188a00cd5ea85d02bf981ce84e436032232c1efcd3938c64da96': {
    es: 'volver',
    contexto: 'CV · navegación · texto',
    en: 'back',
  },
  // etiquetas.nombresVolver.proyecto
  '1d92c78b91340d128769c29b96a1b46d4925522e354ac4453b74e8ba0654e312': {
    es: 'al proyecto',
    contexto: 'CV · navegación · texto',
    en: 'to the project',
  },
  // etiquetas.nombresVolver.cv
  '470c43e23fbf4fd6f3620648d66ee8d42ee5b45318dd6b1c996ca631a25a4dd3': {
    es: 'al CV',
    contexto: 'CV · navegación · texto',
    en: 'to the CV',
  },
  // etiquetas.nombresVolver./
  df49f1c1e054a55b93555e31cf736c2ebf99cdd7446564ea9bcd82f18c32af82: {
    es: 'al inicio',
    contexto: 'CV · navegación · texto',
    en: 'to the home page',
  },
  // etiquetas.nombresVolver./portafolio
  b9a134ad0dbd1e3e890fdca2cbee89981852d114918f12a5fb47449a7ca33ad6: {
    es: 'al portafolio',
    contexto: 'CV · navegación · texto',
    en: 'to the portfolio',
  },
  // etiquetas.nombresVolver./contratame
  '43508ab8d89c6f9c935faf9fa7c8379bd6606f0720296e39ccfb980341163fa0': {
    es: 'a contrátame',
    contexto: 'CV · navegación · texto',
    en: 'to hire me',
  },
  // etiquetas.nombresVolver./servicios
  '03fd4f6ae760289a29e4f8e582d92840521981ad1a73af13ece1f7c880728146': {
    es: 'a servicios',
    contexto: 'CV · navegación · texto',
    en: 'to services',
  },
  // etiquetas.nombresVolver./recursos
  '8128ff432e2f40b040bc3e3986efdde11de81029fba84c577b59a67b048bc7ba': {
    es: 'a recursos',
    contexto: 'CV · navegación · texto',
    en: 'to resources',
  },
  // etiquetas.cursos
  a773032bc477c25490fd23745b127afa3dc6ddfc313e724623066322213e5496: {
    es: 'Cursos y certificaciones',
    contexto: 'CV · rótulo de sección',
    en: 'Courses and certifications',
  },
  // etiquetas.categorias.software
  '9e98b43278127059008a420099e247e16f4fcc0b9a699e62faf07fd75fae7fe1': {
    es: 'Desarrollo de software',
    contexto: 'CV · rótulo de categoría',
    en: 'Software development',
  },
  // etiquetas.categorias.web
  '068ef4aa25dd558653f9a6345fd1ddd367e1bd47e57678cd5cd2034ea8a7dcf2': {
    es: 'Desarrollo web',
    contexto: 'CV · rótulo de categoría',
    en: 'Web development',
  },
}
