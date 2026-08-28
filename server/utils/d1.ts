/**
 * El tipo de D1 que usa este proyecto, declarado a mano y EXPORTADO.
 *
 * ═══ POR QUÉ NO SE INSTALA `@cloudflare/workers-types` ═══
 *
 * Porque de ese paquete solo hace falta UN tipo, y de ese tipo solo cuatro métodos.
 * Traer una dependencia que redefine medio entorno global —y que choca con los tipos
 * DOM que necesita Vue— para eso es cambiar un problema pequeño por uno grande.
 *
 * ═══ POR QUÉ SE IMPORTA Y NO SE DECLARA GLOBAL ═══
 *
 * Se probó con un `declare global` en `types/` y en `server/types/`, y NINGUNO de
 * los dos proyectos de TypeScript lo recogía: seguían los cuatro «Cannot find name
 * 'D1Database'». Un tipo global que depende de que alguien lo incluya bien es otra
 * cosa que se rompe en silencio. Importado, o está o no compila.
 *
 * Sin esto, `vue-tsc --build` daba cuatro errores de ruido, y ese ruido era la
 * excusa para dejar la comprobación de tipos apagada. Un gate apagado por ruido
 * acaba apagado del todo — y éste llevaba desde el principio sin comprobar nada.
 */

export interface D1Result<T = Record<string, unknown>> {
  results: T[]
  success: boolean
  meta: Record<string, unknown>
}

export interface D1PreparedStatement {
  bind(...valores: unknown[]): D1PreparedStatement
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>
  first<T = unknown>(columna?: string): Promise<T | null>
}

export interface D1Database {
  prepare(consulta: string): D1PreparedStatement
}
