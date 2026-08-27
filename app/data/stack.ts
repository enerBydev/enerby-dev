/**
 * El stack, agrupado por para qué sirve.
 *
 * SIN barras de porcentaje. Un "Rust 85 %" no significa nada: nadie sabe contra
 * qué se mide ese 85, y quien contrata lo lee como ruido o como exageración. Lo
 * que sí informa es el agrupamiento —qué usas para qué— y que cada nombre esté
 * respaldado por un proyecto de la lista de arriba.
 */

export interface GrupoStack {
  titulo: string
  /** El registro mono del kit, como los sellos de esquina de sus banners. */
  clave: string
  items: string[]
}

export const stack: GrupoStack[] = [
  {
    titulo: 'Frontend',
    clave: 'ui',
    items: ['Nuxt 4', 'Vue 3', 'TypeScript', 'Tailwind 4', 'Vite'],
  },
  {
    // Rust, Tokio y Axum van AQUÍ, que es donde se usan.
    //
    // Antes «Servidor y datos» era `Nitro · UnJS · Node · Supabase · PostgreSQL` —
    // cero Rust— y Rust vivía en «Sistemas» junto a `CLI · Shell · Linux`. Con el
    // sitio anunciando «el peso en backend», el dato legible por máquina decía lo
    // contrario: el `knowsAbout` del JSON-LD listaba diez elementos de frontend
    // antes de llegar a Rust, y ni Tokio ni Axum aparecían. Un rótulo no cambia el
    // posicionamiento si los datos de debajo siguen ordenados como estaban.
    titulo: 'Servidor y datos',
    clave: 'api',
    items: ['Rust', 'Tokio', 'Axum', 'Nitro', 'Node', 'Supabase', 'PostgreSQL'],
  },
  {
    titulo: 'Sistemas',
    clave: 'sys',
    items: ['CLI', 'WebAssembly', 'Shell', 'Linux', 'UnJS'],
  },
  {
    titulo: 'Infraestructura',
    clave: 'ops',
    // Tres destinos y cada uno por una razón: Cloudflare para lo que vive en el
    // edge, Railway para binarios nativos de Rust/Dioxus que el edge no admite, y
    // Google Cloud para lo que necesita una máquina de verdad — ahí corre el
    // entorno de desarrollo del que sale todo esto.
    items: [
      'Cloudflare Pages',
      'Workers',
      'Google Cloud',
      'Railway',
      'GitHub Actions',
      'Nix',
      'Docker',
    ],
  },
]
