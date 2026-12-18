/**
 * El traductor mock: determinista, sin red y sin inventar.
 *
 * ═══ INDEXADO POR HASH, NO POR RUTA ═══
 *
 * La clave es `hashUnidad` = SHA-256 de [versión, contexto, texto]. Así dos
 * viñetas distintas de la misma ruta no se pisan, reordenar una lista no cambia
 * nada, y un cambio de contexto (o de versión) invalida la traducción en vez de
 * reutilizarla en silencio.
 *
 * ═══ NUNCA DEVUELVE EL ES COMO TRADUCCIÓN ═══
 *
 * Si la unidad no está en los fixtures, LANZA `CV_TRAD_UNIDAD_DESCONOCIDA`. Es
 * la decisión que más importa: un EN que en realidad es ES se ve correcto y
 * nadie lo revisa. Mejor un fallo ruidoso que un documento bilingüe a medias.
 * Por la misma razón una entrada cuya traducción sea igual al origen o esté
 * vacía también es un error, no un valor aceptable.
 *
 * ═══ PROHIBIDO DONDE EL MOCK NO TIENE SENTIDO ═══
 *
 * En producción (NODE_ENV=production, o su alias defensivo prod en cualquier
 * grafía: mayúsculas y espacios incluidos) o cuando se pide publicar, el mock no
 * se construye: un build de release con traducciones de juguete sería peor que no
 * tener traducción. NODE_ENV lo controla quien lanza el proceso, así que la
 * guarda avisa pero no aísla; `publicar` es la segunda barrera, y la que no
 * depende del entorno. El proveedor real es CV-14.
 */
import { enProduccion, entornoActual, normalizarEntorno } from './entorno.ts'
import { FIXTURES_MOCK } from './fixtures/mock.ts'
import { hashUnidad } from './hash.ts'

// Se reexportan con los mismos nombres de siempre: el mock es donde nacieron y
// otros módulos (y sus pruebas) las importan de aquí.
export { ENTORNOS_PROHIBIDOS, entornoActual, normalizarEntorno } from './entorno.ts'

import {
  ErrorTraduccion,
  type FixtureMock,
  type ResultadoTraduccion,
  type Traductor,
  type Unidad,
} from './tipos.ts'

export const PROVEEDOR_MOCK = 'mock'
export const MODELO_MOCK = 'mock-sha256'

export interface OpcionesMock {
  /** Los fixtures a usar. Por defecto, los versionados. Se inyectan en las pruebas. */
  fixtures?: Record<string, FixtureMock>
  /** Entorno a considerar. Por defecto, `NODE_ENV` si existe. */
  entorno?: string | undefined
  /** Si la corrida pide publicar el resultado. El mock nunca publica. */
  publicar?: boolean
}

/** Construye el mock, o falla si el entorno lo prohíbe. */
export function crearTraductorMock(opciones: OpcionesMock = {}): Traductor {
  const entorno = normalizarEntorno(opciones.entorno ?? entornoActual())
  if (enProduccion(entorno)) {
    throw new ErrorTraduccion(
      'CV_TRAD_MOCK_EN_PRODUCCION',
      `el mock no se usa en producción (NODE_ENV=${entorno}); configura un proveedor real (CV-14)`,
    )
  }
  if (opciones.publicar === true) {
    throw new ErrorTraduccion(
      'CV_TRAD_MOCK_NO_PUBLICA',
      'el mock no puede publicar: sus traducciones son de prueba',
    )
  }

  const fixtures = opciones.fixtures ?? FIXTURES_MOCK
  return {
    proveedor: PROVEEDOR_MOCK,
    modelo: MODELO_MOCK,
    async traducir(unidad: Unidad): Promise<ResultadoTraduccion> {
      const hash = await hashUnidad(unidad)
      const fixture = fixtures[hash]
      if (!fixture) {
        throw new ErrorTraduccion(
          'CV_TRAD_UNIDAD_DESCONOCIDA',
          `no hay fixture para «${unidad.ruta}» (hash ${hash}); ` +
            'el mock se niega a devolver el ES como traducción',
        )
      }
      if (fixture.es !== unidad.texto || fixture.contexto !== unidad.contexto) {
        throw new ErrorTraduccion(
          'CV_TRAD_FIXTURE_INCOHERENTE',
          `el fixture de «${unidad.ruta}» no coincide con la unidad: ` +
            'el hash colisionó o el fixture se editó a mano',
        )
      }
      if (fixture.en.trim() === '') {
        throw new ErrorTraduccion(
          'CV_TRAD_TRADUCCION_VACIA',
          `el fixture de «${unidad.ruta}» no tiene traducción`,
        )
      }
      if (fixture.en === fixture.es) {
        throw new ErrorTraduccion(
          'CV_TRAD_TRADUCCION_ES',
          `el fixture de «${unidad.ruta}» devuelve el ES como traducción`,
        )
      }
      return {
        unidad,
        hash,
        texto: fixture.en,
        proveedor: PROVEEDOR_MOCK,
        modelo: MODELO_MOCK,
      }
    },
  }
}
