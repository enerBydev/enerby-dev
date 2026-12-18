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

interface FilaMensaje {
  id: number
  creado: string
  nombre: string
  correo: string
  empresa: string | null
  tipo: string
  plazo: string | null
  presupuesto: string | null
  mensaje: string
  origen: string | null
  ip_pais: string | null
  leido: number
}

// MOCKED — in-memory D1 fallback used when Cloudflare's CONTACTO binding is absent (data lost on container sleep).
const mensajesMemoria: FilaMensaje[] = []
let siguienteIdMensaje = 1
let avisoMockEmitido = false

function crearBaseEnMemoria(): D1Database {
  return {
    prepare(consulta: string): D1PreparedStatement {
      let parametros: unknown[] = []
      const sql = consulta.replace(/\s+/g, ' ').trim().toUpperCase()
      const sentencia: D1PreparedStatement = {
        bind(...valores: unknown[]) {
          parametros = valores
          return sentencia
        },
        async first<T = unknown>(columna?: string): Promise<T | null> {
          if (sql.includes('FROM META') && sql.includes("'ENTORNO'")) {
            const fila = { valor: 'preview' }
            return (columna ? (fila as Record<string, unknown>)[columna] : fila) as T
          }
          return null
        },
        async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
          if (sql.includes('FROM MENSAJES')) {
            const ordenados = [...mensajesMemoria]
              .sort((a, b) => b.creado.localeCompare(a.creado) || b.id - a.id)
              .slice(0, 200)
              .map(({ origen: _o, ip_pais: _p, ...resto }) => resto)
            return { results: ordenados as unknown as T[], success: true, meta: {} }
          }
          return { results: [], success: true, meta: {} }
        },
        async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
          if (sql.startsWith('INSERT INTO MENSAJES')) {
            const [
              creado,
              nombre,
              correo,
              empresa,
              tipo,
              plazo,
              presupuesto,
              mensaje,
              origen,
              ip_pais,
            ] = parametros
            const id = siguienteIdMensaje++
            mensajesMemoria.push({
              id,
              creado: String(creado ?? new Date().toISOString()),
              nombre: String(nombre ?? ''),
              correo: String(correo ?? ''),
              empresa: empresa == null ? null : String(empresa),
              tipo: String(tipo ?? 'otro'),
              plazo: plazo == null ? null : String(plazo),
              presupuesto: presupuesto == null ? null : String(presupuesto),
              mensaje: String(mensaje ?? ''),
              origen: origen == null ? null : String(origen),
              ip_pais: ip_pais == null ? null : String(ip_pais),
              leido: 0,
            })
            return { results: [], success: true, meta: { changes: 1, last_row_id: id } }
          }
          if (sql.startsWith('UPDATE MENSAJES SET LEIDO')) {
            const [leido, id] = parametros
            const fila = mensajesMemoria.find((m) => m.id === Number(id))
            if (fila) {
              fila.leido = leido ? 1 : 0
              return { results: [], success: true, meta: { changes: 1 } }
            }
            return { results: [], success: true, meta: { changes: 0 } }
          }
          return { results: [], success: true, meta: { changes: 0 } }
        },
      }
      return sentencia
    },
  }
}

const baseMemoria = crearBaseEnMemoria()

/** Devuelve el binding real de Cloudflare D1 o un almacén en memoria en Node.js. */
export function obtenerBaseContacto(evento: import('h3').H3Event): {
  base: D1Database
  esMock: boolean
} {
  const real = (evento.context.cloudflare?.env as { CONTACTO?: D1Database } | undefined)?.CONTACTO
  if (real) return { base: real, esMock: false }
  if (!avisoMockEmitido) {
    avisoMockEmitido = true
    console.warn('[d1] binding CONTACTO ausente — usando almacén en memoria (no persistente)')
  }
  return { base: baseMemoria, esMock: true }
}

