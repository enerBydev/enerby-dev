/**
 * El entorno del proceso, normalizado en un solo sitio.
 *
 * `NODE_ENV` lo fija quien lanza el proceso: sirve para AVISAR (el mock no se
 * usa en producción, el proveedor no habla con localhost desplegado), no para
 * aislar. `prod` se acepta como alias DEFENSIVO aunque este repositorio no lo
 * declare: una guarda que solo reconoce la grafía exacta se salta con una
 * mayúscula, y aquí ser amplio no cuesta nada.
 */

/** Las variables de entorno del proceso, sin depender de los tipos de Node. */
export function variablesDeEntorno(): Record<string, string | undefined> {
  const global = globalThis as { process?: { env?: Record<string, string | undefined> } }
  return global.process?.env ?? {}
}

/** `NODE_ENV` del proceso (la app también carga este módulo). */
export function entornoActual(): string | undefined {
  return variablesDeEntorno().NODE_ENV
}

/**
 * Normaliza un entorno: sin espacios y en minúsculas.
 *
 * Una cadena vacía o de espacios significa «no hay entorno declarado», no un
 * entorno llamado «». Devolver `undefined` lo hace explícito.
 */
export function normalizarEntorno(valor: string | undefined): string | undefined {
  const limpio = valor?.trim().toLowerCase()
  return limpio === '' ? undefined : limpio
}

/** Los nombres de entorno que cuentan como producción. */
export const ENTORNOS_PROHIBIDOS: ReadonlySet<string> = new Set(['production', 'prod'])

/** ¿El entorno (en cualquier grafía) es producción? */
export function enProduccion(valor: string | undefined): boolean {
  const entorno = normalizarEntorno(valor)
  return entorno !== undefined && ENTORNOS_PROHIBIDOS.has(entorno)
}
