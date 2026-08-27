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
  /**
   * Una línea. Lo primero que se lee y a veces lo único.
   *
   * «de Software Fullstack» y no «full-stack» a secas: el segundo se lee como
   * etiqueta de bootcamp y no dice de qué lado está el peso. El rótulo por sí solo
   * tampoco puede decirlo —ningún titular de tres palabras puede—, así que quien
   * hace ese trabajo es el resumen de aquí debajo, que empieza por el backend.
   */
  titular: 'Desarrollador de Software Fullstack',
  /**
   * El subtítulo hace el trabajo pesado: dice el QUÉ y el CON QUÉ sin adjetivos.
   * Un reclutador filtra por estas palabras.
   *
   * El orden es la afirmación: primero dónde está la especialización, después lo
   * que también se hace. Decir «los dos extremos» sin ordenarlos deja al lector
   * eligiendo, y normalmente elige mal.
   */
  resumen:
    'Me especializo en el backend: servicios y herramientas de sistemas en Rust, para lo que tiene que ser rápido y no fallar. El frontend también lo hago —Nuxt y TypeScript— y lo despliego en Cloudflare, Google Cloud o Railway según lo que pida cada pieza.',

  ubicacion: 'Nuevo Laredo, México · remoto',
  disponibilidad: 'abierto a propuestas',

  /**
   * Dos párrafos, no más. El primero dice cómo trabaja; el segundo, qué le
   * importa. Ambos con algo concreto detrás, no declaraciones de intenciones.
   */
  sobre: [
    'Trabajo en los dos extremos, empezando por el de dentro: servicios, herramientas de sistemas y la automatización que los sostiene, y encima las interfaces que tienen que sentirse instantáneas. Me interesa el punto donde se tocan — dónde una decisión de arquitectura se nota en la percepción del usuario.',
    'Prefiero medir antes que opinar. Un pipeline que no se puede ejecutar en local no es un pipeline, un gate que nunca ha fallado no está probado, y una captura de pantalla no prueba que una aplicación funcione. Eso condiciona cómo construyo más que cualquier preferencia de framework.',
  ],

  /**
   * La dirección pública, y la ÚNICA. De aquí sale a la web, al CV, al PDF, al
   * pie, al formulario y a los datos estructurados: cambiarla es cambiar esta
   * línea y nada más.
   *
   * Es `hola@` y no `admin@` a propósito. `admin@` es una dirección de operación
   * —la que se pone en un registrador, en un proveedor de nube, en las alertas— y
   * publicarla tiene tres costes: lee como buzón y no como persona; mezcla dos
   * flujos con vidas distintas, así que el día que se delegue la administración
   * de algo, las conversaciones de trabajo irían dentro; y comparte reputación
   * con el ruido automático.
   *
   * Si algún día hacen falta más direcciones —`contacto@`, `trabajo@`— que sean
   * ALIAS a este mismo buzón, no buzones nuevos: así el campo `Para:` dice de
   * dónde vino cada mensaje sin que haya una bandeja más que revisar. Una bandeja
   * que se olvida hace más daño que no haberla creado.
   */
  email: 'hola@enerby.dev',
  /** Solo el CV. En la web no aparece: un teléfono en una página indexada se
   *  raspa en días. En el PDF, que alguien descarga a propósito, sí tiene sentido. */
  telefono: '+52 867 272 8017',

  enlaces: [
    { etiqueta: 'GitHub', href: 'https://github.com/enerBydev', handle: 'github/enerBydev' },
    { etiqueta: 'LinkedIn', href: 'https://linkedin.com/in/enerbydev', handle: 'in/enerbydev' },
  ] satisfies Enlace[],

  sitio: 'https://enerby.dev',
} as const
