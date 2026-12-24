/**
 * Frescura del CV: qué entró, qué salió y si el PDF servido corresponde.
 *
 * ═══ QUÉ PROBLEMA RESUELVE ═══
 *
 * El pipeline Playwright anterior no podía saber si un PDF era viejo: la única
 * señal era la fecha del commit, y una fecha no dice nada del contenido. Un
 * teléfono cambiado, una fuente sustituida en silencio o un destacado cuyo stack
 * ya no existe en el catálogo dejaban los PDF intactos y el gate verde.
 *
 * Aquí la frescura se mide por CONTENIDO: se hashea lo que alimenta el documento
 * (los dos idiomas, el lock de traducción, las proyecciones de proyectos y
 * perfil, el generador, las fuentes y el binario/bundle de Tectonic) y lo que
 * produce (el PDF normalizado y su salida semántica: texto extraído, número de
 * páginas y cajas normalizadas). Si una entrada cambia, el lock deja de
 * corresponder y el mensaje NOMBRA la unidad.
 *
 * ═══ POR QUÉ EL LOCK VIVE DENTRO DE content/cv/lock.json ═══
 *
 * Es el acuerdo de esta campaña: un solo archivo de locks del CV, con la
 * sección «pdf» añadida junto a las entradas de traducción. Este módulo solo
 * reemplaza su propia sección; las entradas de traducción se escriben y se leen
 * con su propio contrato y no se tocan desde aquí.
 *
 * ═══ LO QUE ESTE MÓDULO NO HACE ═══
 *
 * No compila: eso es `verificacion/cv-pdf.mjs`. Aquí solo hay hashes, lectura y
 * comparación, para que el build de Nuxt pueda verificar el lock sin Tectonic y
 * las pruebas puedan mutarlo sin compilar nada.
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { perfil } from '../../app/data/perfil.ts'

/**
 * Epoch fijado para SOURCE_DATE_EPOCH: 2025-01-01T00:00:00Z.
 *
 * Tectonic lo usa como fecha del documento, así que dos compilaciones del mismo
 * contenido dan los MISMOS bytes. Un epoch que cambiara con cada commit haría
 * que el PDF cambiara sin que cambiara nada suyo.
 */
export const EPOCH_CV = 1735689600

/**
 * `nix develop` fija SOURCE_DATE_EPOCH=315532800 (1980-01-01) para sus builds.
 * No es una decisión sobre este documento: se ignora. Cualquier OTRO valor sí es
 * una declaración del proceso que llama, y se compara con el epoch del lock.
 */
export const EPOCH_DE_NIX = 315532800

/** El SOURCE_DATE_EPOCH del proceso, si de verdad declara uno. */
export function epochDeclarado(
  entorno: Record<string, string | undefined> = process.env,
): number | null {
  const bruto = entorno.SOURCE_DATE_EPOCH
  if (bruto === undefined) return null
  const valor = Number(bruto)
  return !Number.isFinite(valor) || valor === EPOCH_DE_NIX ? null : valor
}

export const VERSION_LOCK_PDF = 1
export const ALGORITMO_LOCK = 'sha256'
export const LOCK_CV = 'content/cv/lock.json'
export const DIR_FUENTES = 'content/cv/fuentes'

export const IDIOMAS = ['es', 'en'] as const
export type IdiomaCV = (typeof IDIOMAS)[number]

/** Los PDF que sirve el sitio. Son la única escritura permitida fuera de build/. */
export const PDF_PUBLICO: Record<IdiomaCV, string> = {
  es: 'public/cv/enerby-cv-es.pdf',
  en: 'public/cv/enerby-cv-en.pdf',
}

/** JSON del CV y de la traducción: se hashea su forma canónica, no sus bytes. */
export const ENTRADAS_JSON = [
  'content/cv/es.json',
  'content/cv/en.json',
  'content/cv/traduccion.lock.json',
] as const

/** Lo que convierte datos en documento: si cambia, el PDF puede cambiar. */
export const ENTRADAS_GENERADOR = [
  'app/cv/modelo.ts',
  'app/cv/plantilla.ts',
  'app/cv/tex.ts',
  'app/cv/tex-escape.ts',
] as const

/**
 * Política y glosario «si aplica»: hoy no existe ninguno en el repo, así que no
 * entran. Si CV-15 crea uno en estas rutas, cambia el contenido del CV y el lock
 * tiene que regenerarse: ese rojo es la señal, no un estorbo.
 */
export const ENTRADAS_OPCIONALES = [
  'content/cv/glosario.json',
  'app/cv/glosario.ts',
  'app/cv/traduccion/glosario.ts',
] as const

// ── Errores y utilidades ─────────────────────────────────────────────────────

/** Un fallo de frescura que siempre puede señalar QUÉ unidad lo provocó. */
export class ErrorFrescura extends Error {
  readonly unidad: string

  constructor(unidad: string, mensaje: string) {
    super(`${unidad}: ${mensaje}`)
    this.name = 'ErrorFrescura'
    this.unidad = unidad
  }
}

export function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
}

/** SHA-256 en hexadecimal. Acepta texto (UTF-8) o bytes. */
export function sha256(datos: string | Uint8Array): string {
  const hash = createHash('sha256')
  // update() acepta texto (UTF-8 por defecto) o bytes: no hace falta Buffer.
  hash.update(datos)
  return hash.digest('hex')
}

export function sha256Archivo(ruta: string): string {
  return sha256(readFileSync(ruta))
}

/**
 * JSON canónico: claves ordenadas por punto de código y sin espacios.
 *
 * Es lo que hace que `touch` o un reformateo del mismo JSON no invaliden el
 * lock: el hash mira el VALOR, no cómo está escrito.
 */
export function jsonCanonico(valor: unknown): string {
  if (valor === null || typeof valor !== 'object') return JSON.stringify(valor)
  if (Array.isArray(valor)) return `[${valor.map(jsonCanonico).join(',')}]`
  const objeto = valor as Record<string, unknown>
  const claves = Object.keys(objeto).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  const pares = claves.map((clave) => `${JSON.stringify(clave)}:${jsonCanonico(objeto[clave])}`)
  return `{${pares.join(',')}}`
}

function hashDeArchivo(raiz: string, ruta: string): string {
  try {
    return sha256Archivo(join(raiz, ruta))
  } catch (error) {
    throw new ErrorFrescura(ruta, `no se pudo leer: ${(error as Error).message}`)
  }
}

function leerJSON(raiz: string, ruta: string): unknown {
  try {
    return JSON.parse(readFileSync(join(raiz, ruta), 'utf8'))
  } catch (error) {
    throw new ErrorFrescura(ruta, `no se pudo leer como JSON: ${(error as Error).message}`)
  }
}

// ── Proyecciones ────────────────────────────────────────────────────────────
//
// No se hashea el archivo crudo de proyectos.json ni de perfil.ts: se hashea la
// PARTE QUE EL CV CONSUME. Un proyecto que el CV no menciona puede cambiar su
// resumen sin invalidar el PDF; el teléfono que sí imprime, no.

interface PerfilProyectable {
  nombreCompleto: string
  email: string
  telefono: string
  enlaces: { href: string }[]
  sitio: string
}

interface CVProyectable {
  destacados?: { slug?: unknown }[]
}

interface ProyectoCatalogo {
  slug: string
  nombre: string
  anio: string
  categoria: string
  stack: string[]
  repo?: string
  demo?: string
}

/** Lo que la cabecera del CV toma de perfil.ts, y nada más. */
export function proyectarPerfil(datos: PerfilProyectable): Record<string, unknown> {
  return {
    nombreCompleto: datos.nombreCompleto,
    email: datos.email,
    telefono: datos.telefono,
    enlaces: datos.enlaces.map((enlace) => enlace.href),
    sitio: datos.sitio,
  }
}

/**
 * Las fichas que el CV destaca, en el orden en que aparecen, con los campos que
 * el documento imprime. Un slug que no está en el catálogo se registra como
 * ausente: el generador fallaría, y aquí se ve ANTES de compilar.
 */
export function proyectarProyectos(
  cvEs: unknown,
  cvEn: unknown,
  catalogo: readonly ProyectoCatalogo[],
): Record<string, unknown>[] {
  const slugs: string[] = []
  for (const cv of [cvEs, cvEn] as CVProyectable[]) {
    for (const destacado of cv?.destacados ?? []) {
      const slug = destacado?.slug
      if (typeof slug === 'string' && !slugs.includes(slug)) slugs.push(slug)
    }
  }
  const porSlug = new Map(catalogo.map((proyecto) => [proyecto.slug, proyecto]))
  return slugs.map((slug) => {
    const proyecto = porSlug.get(slug)
    if (!proyecto) return { slug, ausente: true }
    return {
      slug: proyecto.slug,
      nombre: proyecto.nombre,
      anio: proyecto.anio,
      categoria: proyecto.categoria,
      stack: proyecto.stack,
      repo: proyecto.repo ?? null,
      demo: proyecto.demo ?? null,
    }
  })
}

// ── Entorno de compilación ───────────────────────────────────────────────────

/**
 * Lo que hace reproducible la compilación: el binario de Tectonic, su bundle y
 * las herramientas con las que se NORMALIZA y se EXTRAE el PDF. Las versiones de
 * las herramientas se registran porque el hash normalizado depende de ellas.
 */
export interface EntornoCV {
  tectonic: string
  bundle: string
  bundleDigest: string
  herramientas?: Record<string, string>
}

export interface EntornoDeclarado {
  tectonic?: unknown
  bundle?: unknown
  bundleDigest?: unknown
  herramientas?: unknown
}

/** Hashes de las entradas sintéticas del entorno, con la misma forma que las de archivo. */
export function hashesDeEntorno(entorno: EntornoDeclarado): Record<string, string> {
  return {
    'tectonic:version': sha256(String(entorno.tectonic ?? '')),
    'tectonic:bundle': sha256(
      `${String(entorno.bundle ?? '')}#${String(entorno.bundleDigest ?? '')}`,
    ),
  }
}

// ── Hashes de entrada ───────────────────────────────────────────────────────

export interface OpcionesEntradas {
  raiz: string
  /** null = no hay Tectonic en este entorno (build de Nuxt): se omiten sus entradas. */
  entorno: EntornoCV | null
  /** Inyectable para probar un cambio de teléfono sin editar el perfil real. */
  perfilCV?: PerfilProyectable
}

/**
 * El mapa unidad → SHA-256 de todo lo que alimenta los PDF.
 *
 * Las unidades son rutas del repo (o `proyeccion:...`, o `tectonic:...`) porque
 * un mensaje de error tiene que decir QUÉ archivo mirar, no «el lock no cuadra».
 */
export function hashesDeEntradas(opciones: OpcionesEntradas): Record<string, string> {
  const { raiz, entorno } = opciones
  const entradas: Record<string, string> = {}

  for (const ruta of ENTRADAS_JSON) {
    entradas[ruta] = sha256(jsonCanonico(leerJSON(raiz, ruta)))
  }

  const cvEs = leerJSON(raiz, 'content/cv/es.json')
  const cvEn = leerJSON(raiz, 'content/cv/en.json')
  const catalogo = leerJSON(raiz, 'content/proyectos.json')
  if (!Array.isArray(catalogo)) {
    throw new ErrorFrescura('content/proyectos.json', 'el catálogo no es un array')
  }
  entradas['proyeccion:proyectos.json'] = sha256(
    jsonCanonico(proyectarProyectos(cvEs, cvEn, catalogo as ProyectoCatalogo[])),
  )
  entradas['proyeccion:perfil.ts'] = sha256(
    jsonCanonico(proyectarPerfil(opciones.perfilCV ?? perfil)),
  )

  for (const ruta of ENTRADAS_GENERADOR) entradas[ruta] = hashDeArchivo(raiz, ruta)

  for (const archivo of fuentesTTF(raiz)) {
    entradas[`${DIR_FUENTES}/${archivo}`] = hashDeArchivo(raiz, `${DIR_FUENTES}/${archivo}`)
  }

  for (const ruta of ENTRADAS_OPCIONALES) {
    if (existsSync(join(raiz, ruta))) entradas[ruta] = hashDeArchivo(raiz, ruta)
  }

  if (entorno) Object.assign(entradas, hashesDeEntorno(entorno))

  return ordenar(entradas)
}

/** Las TTF vendorizadas, ordenadas: cambiar una fuente no puede pasar inadvertido. */
export function fuentesTTF(raiz: string): string[] {
  const dir = join(raiz, DIR_FUENTES)
  if (!existsSync(dir)) throw new ErrorFrescura(DIR_FUENTES, 'no existe el directorio de fuentes')
  return readdirSync(dir)
    .filter((archivo) => archivo.toLowerCase().endsWith('.ttf'))
    .sort()
}

function ordenar(mapa: Record<string, string>): Record<string, string> {
  const pares = Object.entries(mapa).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return Object.fromEntries(pares)
}

// ── Salida semántica ────────────────────────────────────────────────────────

export interface PaginaStext {
  ancho: number
  alto: number
  lineas: { texto: string; caja: [number, number, number, number] }[]
}

const redondear = (n: number): number => {
  if (!Number.isFinite(n)) return 0
  const v = Math.round(n * 10) / 10
  return Object.is(v, -0) ? 0 : v
}

function decodificarXml(texto: string): string {
  return texto.replace(/&(#x?[0-9a-fA-F]+|amp|lt|gt|quot|apos);/g, (original, codigo: string) => {
    if (codigo === 'amp') return '&'
    if (codigo === 'lt') return '<'
    if (codigo === 'gt') return '>'
    if (codigo === 'quot') return '"'
    if (codigo === 'apos') return "'"
    if (codigo.startsWith('#x')) return String.fromCodePoint(Number.parseInt(codigo.slice(2), 16))
    if (codigo.startsWith('#')) return String.fromCodePoint(Number.parseInt(codigo.slice(1), 10))
    return original
  })
}

function atributos(cadena: string): Record<string, string> {
  const salida: Record<string, string> = {}
  for (const m of cadena.matchAll(/([\w-]+)="([^"]*)"/g)) {
    const clave = m[1]
    const valor = m[2]
    if (clave !== undefined && valor !== undefined) salida[clave] = valor
  }
  return salida
}

/**
 * Normaliza la salida de `mutool draw -F stext` a páginas, líneas y cajas.
 *
 * Se descarta todo lo que no sea geometría y texto —la ruta del archivo, los
 * colores, los ids internos—: mutool imprime el nombre del PDF dentro del XML, y
 * comparar el XML crudo haría que dos compilaciones idénticas en carpetas
 * distintas parecieran distintas.
 */
export function normalizarStext(xml: string): PaginaStext[] {
  const paginas: PaginaStext[] = []
  let pagina: PaginaStext | null = null
  for (const m of xml.matchAll(/<(page|line)\b([^>]*)>/g)) {
    const attrs = atributos(m[2] ?? '')
    if (m[1] === 'page') {
      pagina = {
        ancho: redondear(Number(attrs.width)),
        alto: redondear(Number(attrs.height)),
        lineas: [],
      }
      paginas.push(pagina)
    } else if (pagina && attrs.bbox) {
      const caja = attrs.bbox.trim().split(/\s+/).map(Number)
      if (caja.length === 4 && caja.every(Number.isFinite)) {
        pagina.lineas.push({
          texto: decodificarXml(attrs.text ?? ''),
          caja: caja.map(redondear) as [number, number, number, number],
        })
      }
    }
  }
  return paginas
}

/** Texto extraído normalizado: espacios colapsados y líneas vacías recortadas. */
export function normalizarTexto(texto: string): string {
  return texto
    .replace(/\r\n?/g, '\n')
    .replace(/\f/g, '\n')
    .split('\n')
    .map((linea) => linea.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * La huella semántica de un PDF: texto, número de páginas y cajas normalizadas.
 *
 * Es la que tiene que coincidir entre dos compilaciones en carpetas distintas
 * aunque los bytes difieran (otra versión de Tectonic, otro bundle). La igualdad
 * byte a byte es más fuerte, pero solo se afirma cuando se mide.
 */
export function salidaSemantica(
  idioma: IdiomaCV,
  texto: string,
  xmlStext: string,
): { paginas: number; semantico: string } {
  const paginas = normalizarStext(xmlStext)
  return {
    paginas: paginas.length,
    semantico: sha256(
      jsonCanonico({
        idioma,
        paginas: paginas.length,
        texto: normalizarTexto(texto),
        cajas: paginas,
      }),
    ),
  }
}

// ── El lock ────────────────────────────────────────────────────────────────

export interface SalidaPDF {
  pdf: string
  semantico: string
  paginas: number
  /**
   * Epoch con el que se compuso el PDF, leído de su CreationDate.
   *
   * Es lo que ata el PDF al `epoch` del lock: SOURCE_DATE_EPOCH es un ajuste del
   * proceso, y el proceso (el devShell de Nix) fija el suyo. El lock manda, y la
   * fecha grabada dentro del PDF demuestra con cuál se compiló.
   */
  fecha: number | null
}

export interface LockPDF {
  version: number
  algoritmo: string
  epoch: number
  entorno: EntornoCV
  entradas: Record<string, string>
  salidas: Record<IdiomaCV, SalidaPDF>
}

export interface DatosLockPDF {
  epoch: number
  entorno: EntornoCV
  entradas: Record<string, string>
  salidas: Record<IdiomaCV, SalidaPDF>
}

export function crearLockPDF(datos: DatosLockPDF): LockPDF {
  return {
    version: VERSION_LOCK_PDF,
    algoritmo: ALGORITMO_LOCK,
    epoch: datos.epoch,
    entorno: datos.entorno,
    entradas: ordenar(datos.entradas),
    salidas: { es: datos.salidas.es, en: datos.salidas.en },
  }
}

/** El documento lock.json entero, o null si no existe. */
export function leerDocumentoLock(raiz: string): Record<string, unknown> | null {
  const ruta = join(raiz, LOCK_CV)
  if (!existsSync(ruta)) return null
  try {
    const valor: unknown = JSON.parse(readFileSync(ruta, 'utf8'))
    if (!esObjeto(valor)) throw new Error('la raíz no es un objeto')
    return valor
  } catch (error) {
    throw new ErrorFrescura(LOCK_CV, `no se pudo leer: ${(error as Error).message}`)
  }
}

export function leerLockPDF(raiz: string): LockPDF | null {
  const documento = leerDocumentoLock(raiz)
  const pdf = documento?.pdf
  return esObjeto(pdf) ? (pdf as unknown as LockPDF) : null
}

export function serializarDocumentoLock(documento: Record<string, unknown>): string {
  return `${JSON.stringify(documento, null, 2)}\n`
}

/**
 * Reemplaza SOLO la sección «pdf» del lock. Las entradas de traducción se
 * conservan tal cual, en su orden: este módulo no es su dueño.
 */
export function escribirLockPDF(raiz: string, lockPDF: LockPDF): void {
  const documento = leerDocumentoLock(raiz)
  if (!documento) {
    throw new ErrorFrescura(
      LOCK_CV,
      'no existe; no se inventa un lock de traducción desde la frescura del PDF',
    )
  }
  documento.pdf = lockPDF
  writeFileSync(join(raiz, LOCK_CV), serializarDocumentoLock(documento))
}

// ── El lock del DOCX ───────────────────────────────────────────────────────
//
// El DOCX es un segundo artefacto del MISMO ModeloCV, no una segunda fuente. Su
// lock no exige byte-identidad porque el .docx es un ZIP con las fechas de la
// corrida dentro; lo que se fija es el HASH del archivo publicado (el contrato
// de lo que hay en public/cv) y el hash del ORIGEN (Markdown + reference.docx),
// que es lo que decide si hay que regenerarlo: si el origen no cambió, no se
// reescribe aunque una compilación nueva diera otros bytes.

export const DOCX_PUBLICO: Record<IdiomaCV, string> = {
  es: 'public/cv/enerby-cv-es.docx',
  en: 'public/cv/enerby-cv-en.docx',
}

export const VERSION_LOCK_DOCX = 1
export const FUENTE_LOCK_DOCX = 'ModeloCV'

export interface SalidaDOCX {
  /** sha256 del .docx publicado: el contrato de lo que hay en public/cv. */
  sha256: string
  /** sha256 del origen (Markdown + reference.docx) con el que se compuso. */
  origen: string
  /** Palabras del texto extraído: un DOCX vacío no pasa por bueno. */
  palabras: number
}

export interface LockDOCX {
  version: number
  algoritmo: string
  fuente: string
  /** Versión de pandoc que compuso los archivos. */
  pandoc: string
  salidas: Record<IdiomaCV, SalidaDOCX>
}

export interface DatosLockDOCX {
  pandoc: string
  salidas: Record<IdiomaCV, SalidaDOCX>
}

export function crearLockDOCX(datos: DatosLockDOCX): LockDOCX {
  return {
    version: VERSION_LOCK_DOCX,
    algoritmo: ALGORITMO_LOCK,
    fuente: FUENTE_LOCK_DOCX,
    pandoc: datos.pandoc,
    salidas: { es: datos.salidas.es, en: datos.salidas.en },
  }
}

/** La sección «docx» del lock, o null si no está. */
export function leerLockDOCX(raiz: string): LockDOCX | null {
  const documento = leerDocumentoLock(raiz)
  const docx = documento?.docx
  return esObjeto(docx) ? (docx as unknown as LockDOCX) : null
}

/** Reemplaza SOLO la sección «docx»: las demás se conservan tal cual. */
export function escribirLockDOCX(raiz: string, lockDOCX: LockDOCX): void {
  const documento = leerDocumentoLock(raiz)
  if (!documento) {
    throw new ErrorFrescura(LOCK_CV, 'no existe; ejecuta «just cv-pdf» antes que «just cv-docx»')
  }
  documento.docx = lockDOCX
  writeFileSync(join(raiz, LOCK_CV), serializarDocumentoLock(documento))
}

export interface EsperadoDOCX {
  /** Versión de pandoc del entorno; null = no comprobable. */
  pandoc: string | null
  /** Origen recomputado del modelo y la plantilla, por idioma. */
  origenes: Record<IdiomaCV, string>
  /** Lo medido en public/cv; null = el archivo no existe. */
  salidas: Record<IdiomaCV, { sha256: string; palabras: number } | null>
}

/**
 * Lo que no cuadra entre la sección docx y lo esperado, en unidades nombradas.
 * Lista vacía = verde.
 */
export function problemasDeLockDOCX(lock: unknown, esperado: EsperadoDOCX): string[] {
  const problemas: string[] = []
  if (!esObjeto(lock)) return ['docx: la sección «docx» del lock no es un objeto']

  if (lock.version !== VERSION_LOCK_DOCX) {
    problemas.push(`docx: version «${String(lock.version)}», se esperaba ${VERSION_LOCK_DOCX}`)
  }
  if (lock.algoritmo !== ALGORITMO_LOCK) {
    problemas.push(`docx: algoritmo «${String(lock.algoritmo)}», se esperaba «${ALGORITMO_LOCK}»`)
  }
  if (lock.fuente !== FUENTE_LOCK_DOCX) {
    problemas.push(`docx: fuente «${String(lock.fuente)}», se esperaba «${FUENTE_LOCK_DOCX}»`)
  }
  if (typeof lock.pandoc !== 'string' || lock.pandoc.length === 0) {
    problemas.push('docx: falta la versión de pandoc')
  } else if (esperado.pandoc !== null && lock.pandoc !== esperado.pandoc) {
    problemas.push(`docx: pandoc «${lock.pandoc}» en el lock, «${esperado.pandoc}» en el entorno`)
  }

  const salidas = esObjeto(lock.salidas) ? lock.salidas : null
  if (!salidas) {
    problemas.push('docx: falta «salidas» en el lock')
    return problemas
  }
  for (const idioma of IDIOMAS) {
    const enLock = esObjeto(salidas[idioma]) ? salidas[idioma] : null
    if (!enLock) {
      problemas.push(`docx: falta la salida de «${idioma}»`)
      continue
    }
    if (!esHash(enLock.sha256)) problemas.push(`docx: la salida de «${idioma}» no es un sha256`)
    if (!esHash(enLock.origen)) problemas.push(`docx: el origen de «${idioma}» no es un sha256`)
    if (!Number.isInteger(enLock.palabras) || (enLock.palabras as number) <= 0) {
      problemas.push(`docx: las palabras de «${idioma}» deben ser un entero positivo`)
    }
    if (enLock.origen !== esperado.origenes[idioma]) {
      problemas.push(
        `docx: «${idioma}» está desfasado (el modelo o la plantilla cambiaron); ejecuta «just cv-docx»`,
      )
    }
    const medida = esperado.salidas[idioma]
    if (medida === null) {
      problemas.push(`docx: no existe ${DOCX_PUBLICO[idioma]}`)
      continue
    }
    if (enLock.sha256 !== medida.sha256) {
      problemas.push(`docx: ${DOCX_PUBLICO[idioma]} no coincide con el hash del lock`)
    }
    if (enLock.palabras !== medida.palabras) {
      problemas.push(
        `docx: ${DOCX_PUBLICO[idioma]} tiene ${medida.palabras} palabras, el lock ${String(enLock.palabras)}`,
      )
    }
  }
  return problemas
}

// ── Verificación ───────────────────────────────────────────────────────────

export interface EsperadoPDF {
  entradas: Record<string, string>
  /** null = no comprobable en este entorno (build de Nuxt). */
  entorno: EntornoCV | null
  /** Valor de SOURCE_DATE_EPOCH del proceso, si está definido. */
  epochEntorno: number | null
  /** null = el PDF no existe. */
  salidas: Record<IdiomaCV, SalidaPDF | null>
  /** false = no se puede recomputar la salida semántica (build de Nuxt). */
  semanticoComprobado?: boolean
}

const HASH = /^[0-9a-f]{64}$/

function esHash(valor: unknown): valor is string {
  return typeof valor === 'string' && HASH.test(valor)
}

/**
 * Todo lo que no cuadra entre el lock y lo esperado, en unidades nombradas.
 *
 * Una lista vacía es un verde; una lista con elementos es un rojo con el motivo
 * escrito. No lanza: el llamador decide si aborta el build o imprime.
 */
export function problemasDeLockPDF(lock: unknown, esperado: EsperadoPDF): string[] {
  const problemas: string[] = []
  if (!esObjeto(lock)) return ['pdf: la sección «pdf» del lock no es un objeto']

  if (lock.version !== VERSION_LOCK_PDF) {
    problemas.push(`pdf: version «${String(lock.version)}», se esperaba ${VERSION_LOCK_PDF}`)
  }
  if (lock.algoritmo !== ALGORITMO_LOCK) {
    problemas.push(`pdf: algoritmo «${String(lock.algoritmo)}», se esperaba «${ALGORITMO_LOCK}»`)
  }
  if (typeof lock.epoch !== 'number' || !Number.isInteger(lock.epoch) || lock.epoch < 0) {
    problemas.push('pdf: falta un «epoch» entero y no negativo')
  } else if (esperado.epochEntorno !== null && lock.epoch !== esperado.epochEntorno) {
    problemas.push(
      `pdf: SOURCE_DATE_EPOCH=${esperado.epochEntorno} no coincide con el epoch del lock (${lock.epoch})`,
    )
  }

  const entradasLock = esObjeto(lock.entradas) ? lock.entradas : null
  if (!entradasLock) {
    problemas.push('pdf: falta «entradas» en el lock')
  } else {
    for (const [unidad, hash] of Object.entries(esperado.entradas)) {
      const enLock = entradasLock[unidad]
      if (!esHash(enLock)) {
        problemas.push(`pdf: falta la entrada «${unidad}» en el lock`)
      } else if (enLock !== hash) {
        problemas.push(
          `pdf: la entrada «${unidad}» no corresponde (fuentes ${hash.slice(0, 12)}…, lock ${enLock.slice(0, 12)}…)`,
        )
      }
    }
    for (const unidad of Object.keys(entradasLock)) {
      if (!(unidad in esperado.entradas)) {
        problemas.push(
          `pdf: el lock tiene una entrada que ya no existe en las fuentes: «${unidad}»`,
        )
      }
    }
  }

  const entornoLock = esObjeto(lock.entorno) ? lock.entorno : null
  if (!entornoLock) {
    problemas.push('pdf: falta «entorno» en el lock')
  } else {
    // Autocoherencia: lo declarado en «entorno» tiene que ser lo hasheado en «entradas».
    // Vale sin Tectonic: es una comprobación interna del lock.
    if (entradasLock) {
      for (const [unidad, hash] of Object.entries(hashesDeEntorno(entornoLock))) {
        if (entradasLock[unidad] !== hash) {
          problemas.push(`pdf: «${unidad}» no corresponde con lo declarado en «entorno» del lock`)
        }
      }
    }
    if (esperado.entorno) {
      for (const campo of ['tectonic', 'bundle', 'bundleDigest'] as const) {
        const actual = esperado.entorno[campo]
        const enLock = entornoLock[campo]
        if (enLock !== actual) {
          problemas.push(
            `pdf: el entorno «${campo}» no corresponde (actual «${actual}», lock «${String(enLock)}»)`,
          )
        }
      }
      const herramientasLock = esObjeto(entornoLock.herramientas) ? entornoLock.herramientas : {}
      for (const [nombre, version] of Object.entries(esperado.entorno.herramientas ?? {})) {
        if (herramientasLock[nombre] !== version) {
          problemas.push(
            `pdf: la herramienta «${nombre}» no corresponde (actual «${version}», lock «${String(herramientasLock[nombre])}»)`,
          )
        }
      }
    }
  }

  const salidasLock = esObjeto(lock.salidas) ? lock.salidas : null
  if (!salidasLock) {
    problemas.push('pdf: falta «salidas» en el lock')
  } else {
    for (const idioma of IDIOMAS) {
      const esperada = esperado.salidas[idioma]
      const enLock = esObjeto(salidasLock[idioma]) ? salidasLock[idioma] : null
      if (!enLock) {
        problemas.push(`pdf: falta la salida «${idioma}» en el lock`)
        continue
      }
      if (esperada === null) {
        problemas.push(`pdf: falta el PDF de «${idioma}» (${PDF_PUBLICO[idioma]})`)
        continue
      }
      if (enLock.pdf !== esperada.pdf) {
        problemas.push(
          `pdf: el PDF de «${idioma}» no corresponde al del lock (${PDF_PUBLICO[idioma]})`,
        )
      }
      if (enLock.paginas !== esperada.paginas) {
        problemas.push(
          `pdf: «${idioma}»: el lock dice «${String(enLock.paginas)}» páginas y el PDF tiene ${esperada.paginas}`,
        )
      }
      if (esperada.fecha === null) {
        problemas.push(`pdf: «${idioma}»: el PDF no declara fecha de creación`)
      } else if (esperada.fecha !== lock.epoch) {
        problemas.push(
          `pdf: «${idioma}»: el PDF se compuso con epoch ${esperada.fecha} y el lock declara ${String(lock.epoch)}`,
        )
      } else if (enLock.fecha !== esperada.fecha) {
        problemas.push(`pdf: «${idioma}»: la fecha de la salida no corresponde a la del PDF`)
      }
      if (esperado.semanticoComprobado !== false && enLock.semantico !== esperada.semantico) {
        problemas.push(`pdf: la salida semántica de «${idioma}» no corresponde`)
      }
    }
  }

  return problemas
}

// ── El hook del build de Nuxt ──────────────────────────────────────────────

export interface OpcionesBuild {
  raiz: string
  dev: boolean
  saltar: boolean
  ci: boolean
  epochEntorno: number | null
}

export interface ResultadoBuild {
  saltado: boolean
  problemas: string[]
  limites: string[]
}

/**
 * La verificación que corre DENTRO del build de Nuxt (Cloudflare Pages ejecuta
 * `pnpm run build`, no `just`).
 *
 * Comprueba lo que se puede comprobar sin Tectonic: las entradas de archivo, la
 * coherencia interna del entorno declarado y los bytes de los PDF servidos. La
 * salida semántica y el binario/bundle de Tectonic necesitan el devShell y los
 * cubre `just cv-lock-verificar`; se declaran como límite, no se finge que se
 * midieron.
 */
export function verificarLockEnBuild(opciones: OpcionesBuild): ResultadoBuild {
  if (opciones.dev && opciones.saltar && !opciones.ci) {
    return { saltado: true, problemas: [], limites: [] }
  }

  const limites = [
    'la salida semántica no se recomputa en el build (necesita mutool/poppler): la verifica «just cv-lock-verificar» en el devShell',
    'la versión y el bundle de Tectonic no se comprueban en el build: los verifica «just cv-lock-verificar» en el devShell',
  ]

  const lock = leerLockPDF(opciones.raiz)
  if (!lock) {
    return {
      saltado: false,
      problemas: [`pdf: ${LOCK_CV} no tiene una sección «pdf»; ejecuta «just cv-pdf»`],
      limites,
    }
  }

  let entradas: Record<string, string>
  try {
    entradas = hashesDeEntradas({ raiz: opciones.raiz, entorno: null })
  } catch (error) {
    const unidad = error instanceof ErrorFrescura ? error.unidad : 'fuentes'
    return {
      saltado: false,
      problemas: [`pdf: no se pudo leer «${unidad}»: ${(error as Error).message}`],
      limites,
    }
  }
  if (esObjeto(lock.entorno)) Object.assign(entradas, hashesDeEntorno(lock.entorno))

  const salidas: Record<IdiomaCV, SalidaPDF | null> = { es: null, en: null }
  for (const idioma of IDIOMAS) {
    const ruta = join(opciones.raiz, PDF_PUBLICO[idioma])
    if (!existsSync(ruta)) continue
    const salidaLock =
      esObjeto(lock.salidas) && esObjeto(lock.salidas[idioma]) ? lock.salidas[idioma] : null
    salidas[idioma] = {
      pdf: sha256Archivo(ruta),
      semantico: typeof salidaLock?.semantico === 'string' ? salidaLock.semantico : '',
      paginas: typeof salidaLock?.paginas === 'number' ? salidaLock.paginas : -1,
      fecha: typeof salidaLock?.fecha === 'number' ? salidaLock.fecha : null,
    }
  }

  const problemas = problemasDeLockPDF(lock, {
    entradas,
    entorno: null,
    epochEntorno: opciones.epochEntorno,
    salidas,
    semanticoComprobado: false,
  })

  return { saltado: false, problemas, limites }
}
