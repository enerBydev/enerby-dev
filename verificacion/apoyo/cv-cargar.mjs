/**
 * La carga y validación del CV, compartida por los tres generadores.
 *
 * ═══ POR QUÉ ESTÁ AQUÍ Y NO EN CADA SCRIPT ═══
 *
 * cv-tex.mjs y cv-pdf.mjs repetían la misma secuencia: leer los dos JSON,
 * validarlos con cargarCV (el contrato compartido), filtrar las fichas de
 * proyectos y revisar la paridad ES/EN. Añadir cv-docx.mjs con una tercera
 * copia habría dejado tres sitios donde un cambio del contrato se olvida en
 * uno. Esta es la única copia.
 *
 * NO decide política: devuelve el resultado y cada script imprime con SU
 * prefijo y decide si sale. La cobertura del esquema (revisarCobertura) sigue
 * siendo de cv-tex: es una propiedad del generador de TeX, no de la carga.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { revisarParidad } from '../../app/cv/modelo.ts'
import { esProyecto } from '../../app/data/contrato-proyecto.ts'
import { cargarCV } from '../../app/data/cv-esquema.ts'

/**
 * Lee content/cv/{es,en}.json y content/proyectos.json, valida el contrato y la
 * paridad ES/EN.
 *
 * Devuelve, en éxito:
 *   { ok: true, cv: { es, en }, proyectos, avisos }
 * y en fallo:
 *   { ok: false, motivo: 'contrato', errores }   errores de cargarCV (ruta + código)
 *   { ok: false, motivo: 'proyectos', total, validas }
 *   { ok: false, motivo: 'paridad', problemas }
 */
export function cargarDocumentosCV(raiz) {
  const leerJson = (ruta) => JSON.parse(readFileSync(join(raiz, ruta), 'utf8'))
  const carga = cargarCV({ es: leerJson('content/cv/es.json'), en: leerJson('content/cv/en.json') })
  if (!carga.ok) return { ok: false, motivo: 'contrato', errores: carga.errores }

  const crudos = leerJson('content/proyectos.json')
  const proyectos = crudos.filter(esProyecto)
  if (proyectos.length !== crudos.length) {
    return { ok: false, motivo: 'proyectos', total: crudos.length, validas: proyectos.length }
  }

  const problemas = revisarParidad(carga.es, carga.en, proyectos)
  if (problemas.length > 0) return { ok: false, motivo: 'paridad', problemas }

  return { ok: true, cv: { es: carga.es, en: carga.en }, proyectos, avisos: carga.avisos }
}
