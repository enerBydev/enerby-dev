/**
 * El perfil, en un solo sitio.
 *
 * Todo lo que un reclutador necesita para decidir en treinta segundos: quién es,
 * qué hace, con qué, y cómo contactarlo. Sin métricas inventadas — nada de "años
 * de experiencia" ni "líneas de código" que no se puedan comprobar.
 */

export interface Enlace {
  etiqueta: string
  href: string
  /** Se muestra en la interfaz como registro técnico, estilo `github/enerBydev`. */
  handle: string
}

export const perfil = {
  nombre: 'Rene Mendoza',
  /** El nombre legal completo. Solo lo usa el CV; en la web manda el corto. */
  nombreCompleto: 'Rene de Jesus Mendoza Saucedo',
  alias: 'enerby',
  /** Una línea. Lo primero que se lee y a veces lo único. */
  titular: 'Desarrollador full-stack',
  /**
   * El subtítulo hace el trabajo pesado: dice el QUÉ y el CON QUÉ sin adjetivos.
   * Un reclutador filtra por estas palabras.
   */
  resumen:
    'Construyo aplicaciones web y herramientas de sistemas. Nuxt y TypeScript en el frontend, Rust para lo que tiene que ser rápido y no fallar, y Cloudflare, Google Cloud o Railway para servirlo según lo que pida cada pieza.',

  ubicacion: 'Nuevo Laredo, México · remoto',
  disponibilidad: 'abierto a propuestas',

  /**
   * Dos párrafos, no más. El primero dice cómo trabaja; el segundo, qué le
   * importa. Ambos con algo concreto detrás, no declaraciones de intenciones.
   */
  sobre: [
    'Trabajo en los dos extremos: interfaces que tienen que sentirse instantáneas y las herramientas de línea de comandos y automatización que las sostienen. Me interesa el punto donde se tocan — dónde una decisión de arquitectura se nota en la percepción del usuario.',
    'Prefiero medir antes que opinar. Un pipeline que no se puede ejecutar en local no es un pipeline, un gate que nunca ha fallado no está probado, y una captura de pantalla no prueba que una aplicación funcione. Eso condiciona cómo construyo más que cualquier preferencia de framework.',
  ],

  /**
   * OJO: este buzón tiene que EXISTIR. La zona enerby.dev tiene los MX de Google
   * Workspace (smtp.google.com), así que `admin@` funciona en cuanto sea una
   * cuenta o un alias en el Workspace — y hasta entonces, cada correo de un
   * reclutador rebota sin que nadie se entere. Es el único punto del sitio donde
   * un fallo silencioso cuesta una oportunidad.
   */
  email: 'admin@enerby.dev',
  /** Solo el CV. En la web no aparece: un teléfono en una página indexada se
   *  raspa en días. En el PDF, que alguien descarga a propósito, sí tiene sentido. */
  telefono: '+52 867 272 8017',

  enlaces: [
    { etiqueta: 'GitHub', href: 'https://github.com/enerBydev', handle: 'github/enerBydev' },
    { etiqueta: 'LinkedIn', href: 'https://linkedin.com/in/enerbydev', handle: 'in/enerbydev' },
  ] satisfies Enlace[],

  sitio: 'https://enerby.dev',
} as const
