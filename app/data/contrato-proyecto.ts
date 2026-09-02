/**
 * El contrato de una ficha de proyecto, y su comprobación de verdad.
 *
 * ═══ POR QUÉ ESTÁ EN SU PROPIO MÓDULO ═══
 *
 * Para que se pueda probar. `app/data/proyectos.ts` importa el JSON, y ese import
 * lo resuelve Vite pero no Node, así que una prueba que importara de allí arrastraba
 * el JSON y reventaba. Aquí no hay dependencias: solo el tipo y la función.
 */
import type { Proyecto } from './proyectos'

/**
 * ═══ EL `as` QUE HACÍA FALSO EL COMENTARIO DE ARRIBA ═══
 *
 * Esto era `datos as Proyecto[]`, y un `as` NO comprueba nada: le dice al compilador
 * que se calle. Demostrado por una revisión adversarial metiendo una ficha sin
 * `problema`, sin `aporte`, con `estado` inventado y `anio` numérico: `vue-tsc`
 * salió 0, el build la prerrenderizó, el recorrido dijo OK y la página publicada
 * decía «el problema» y «qué hice» con nada debajo.
 *
 * Y el camino no es hipotético: el panel interno ESCRIBE este JSON.
 *
 * Ahora se valida de verdad, y la validación tiene su prueba en `pruebas/`, que sí
 * está dentro de `just ci` — el recorrido no lo está.
 */
export function esProyecto(x: unknown): x is Proyecto {
  if (!x || typeof x !== 'object') return false
  const p = x as Record<string, unknown>
  const cadenas = ['slug', 'nombre', 'resumen', 'problema', 'anio', 'clave']
  if (!cadenas.every((c) => typeof p[c] === 'string' && (p[c] as string).trim())) return false
  if (!/^[a-z0-9-]+$/.test(p.slug as string)) return false
  if (!Array.isArray(p.aporte) || !p.aporte.length) return false
  if (!Array.isArray(p.stack) || !p.stack.length) return false
  if (!p.aporte.every((a) => typeof a === 'string' && a.trim())) return false
  if (!p.stack.every((t) => typeof t === 'string' && t.trim())) return false
  if (!['activo', 'entregado', 'archivado'].includes(p.estado as string)) return false
  // La categoría es OBLIGATORIA. Hacerla opcional habría evitado tocar los datos,
  // y a cambio dejaría fichas sin agrupar apareciendo en ninguna de las dos
  // secciones del portafolio — invisibles sin que nada fallara, que es la clase de
  // silencio que este contrato existe para romper.
  if (!['software', 'web'].includes(p.categoria as string)) return false
  if (p.repo !== undefined && typeof p.repo !== 'string') return false
  if (p.demo !== undefined && typeof p.demo !== 'string') return false
  return true
}
