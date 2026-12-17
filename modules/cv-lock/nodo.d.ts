/**
 * Lo mínimo de Node que usa el módulo de build del CV.
 *
 * El proyecto no instala @types/node: `app/` es código que también corre en el
 * navegador y los tipos del runtime entero no pertenecen a su programa. Pero
 * este módulo SÍ corre en el proceso de build de Nuxt (Node), y sin una sola
 * declaración `node:fs` no compila en `vue-tsc`.
 *
 * Se declara exactamente lo que se usa, no un runtime: si el código empieza a
 * usar otra función, tendrá que declararla aquí y alguien pensará si de verdad
 * hace falta. No sustituye a @types/node; acota el problema.
 */
declare module 'node:crypto' {
  export function createHash(algoritmo: string): {
    update(datos: string | Uint8Array): void
    digest(codificacion: 'hex'): string
  }
}

declare module 'node:fs' {
  export function existsSync(ruta: string): boolean
  export function readFileSync(ruta: string): Uint8Array
  export function readFileSync(ruta: string, codificacion: 'utf8'): string
  export function readdirSync(ruta: string): string[]
  export function writeFileSync(ruta: string, datos: string | Uint8Array): void
}

declare module 'node:path' {
  export function join(...partes: string[]): string
}

declare const process: { env: Record<string, string | undefined> }
