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
    titulo: 'Servidor y datos',
    clave: 'api',
    items: ['Nitro', 'UnJS', 'Node', 'Supabase', 'PostgreSQL'],
  },
  {
    titulo: 'Sistemas',
    clave: 'sys',
    items: ['Rust', 'CLI', 'WebAssembly', 'Shell', 'Linux'],
  },
  {
    titulo: 'Infraestructura',
    clave: 'ops',
    items: ['Cloudflare Pages', 'Workers', 'GitHub Actions', 'Nix', 'Docker'],
  },
]
