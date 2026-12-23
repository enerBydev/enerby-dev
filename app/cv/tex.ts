/**
 * El generador TeX: del modelo a un .tex completo, determinista y escapado.
 *
 * ═══ NADA DEL CV SE INTERPOLA COMO TeX ═══
 *
 * Todo dato del documento entra por la etiqueta `tex` de `tex-escape.ts`, que
 * valida (Unicode, controles, longitudes) y escapa por defecto; las líneas se
 * componen como `MarcadoTeX`, no como cadenas sueltas. No hay una sola
 * interpolación cruda: si un campo del JSON trae `\input`, `%`, llaves o `$`,
 * sale como texto. `just cv-tex-pdf` compila además un corpus adversarial.
 *
 * ═══ DETERMINISTA ═══
 *
 * Sin fechas, sin entorno, sin orden de objetos dependiente de la máquina: el
 * mismo modelo produce el mismo texto, byte a byte. El golden lo comprueba.
 *
 * ═══ LAS FUENTES, POR RUTA RELATIVA A build/cv/ ═══
 *
 * El .tex se genera en `build/cv/`, así que `../../content/cv/fuentes/` resuelve
 * a la raíz del repo. Se compila desde esa carpeta (`cd build/cv && tectonic
 * --only-cached es.tex`). Una ruta absoluta haría el documento dependiente de la
 * máquina y rompería el determinismo.
 *
 * ═══ EL SISTEMA VISUAL VIVE EN plantilla.ts ═══
 *
 * Aquí solo se decide QUÉ se pinta y en qué orden; CÓMO se pinta (geometría,
 * fuentes, colores, listas, metadatos) está en `app/cv/plantilla.ts`. Así la
 * guarda estructural (`revisarEstructura`) y el preámbulo son la misma fuente
 * de verdad para las pruebas y para el documento.
 */

import { DISENO } from './diseno.ts'
import type { ModeloCV, SeccionCV } from './modelo.ts'
import { cierre, type IdiomaCV, type MetadatosCV, preambulo } from './plantilla.ts'
import { exigirURI, type MarcadoTeX, tex } from './tex-escape.ts'

// ── Piezas del documento ────────────────────────────────────────────────────

/** Tamaños en un solo sitio: el cuerpo y sus dos voces auxiliares. */
const CUERPO = tex`\fontsize{${DISENO.tipo.cuerpo.tamano}}{${DISENO.tipo.cuerpo.interlineado}}\selectfont`
const META = tex`\cvmono\fontsize{${DISENO.tipo.meta.tamano}}{${DISENO.tipo.meta.interlineado}}\selectfont\color{cvgris}`
const MONO = tex`\cvmono\fontsize{${DISENO.tipo.meta.tamano}}{${DISENO.tipo.meta.interlineado}}\selectfont`

/** Una sección de verdad: título, filete (titlesec) y salto de página digno. */
function tituloSeccion(texto: MarcadoTeX): MarcadoTeX[] {
  // Cuatro líneas: el encabezado no se queda solo al pie de página. El
  // `\needspace` de cada entrada protege la entrada; este, la sección.
  return [tex`\needspace{4\baselineskip}`, tex`\section{${texto}}`]
}

/** Título de una entrada con su metadato (periodo, año) alineado a la derecha. */
function entrada(titulo: MarcadoTeX, meta?: MarcadoTeX): MarcadoTeX[] {
  const derecha = meta ? tex`\hfill{${META} ${meta}}` : tex.vacio()
  return [
    // Media entrada arriba y media abajo es el defecto más común de un CV.
    tex`\needspace{3\baselineskip}`,
    tex`{\cvmedium\fontsize{${DISENO.tipo.entrada.tamano}}{${DISENO.tipo.entrada.interlineado}}\selectfont\color{cvacento} ${titulo}}${derecha}\par`,
  ]
}

/** La segunda línea de una entrada: organización, centro, emisor. */
function sub(texto: MarcadoTeX): MarcadoTeX {
  return tex`{\cvbook\fontsize{${DISENO.tipo.sub.tamano}}{${DISENO.tipo.sub.interlineado}}\selectfont\color{cvgris} ${texto}}\par`
}

/** La línea técnica: stack, tecnologías, enlaces en mono. */
function mono(texto: MarcadoTeX): MarcadoTeX {
  return tex`{${MONO}\color{cvgris} ${texto}}\par`
}

/**
 * Un enlace clicable SOLO si la URI no necesita escapes de TeX.
 *
 * \href recibe la URI cruda: un _, # o % la rompería. Los datos ya pasan por
 * exigirURI (http/https/mailto); aquí se decide además si es seguro como
 * argumento. Si no lo es, el texto se pinta igual, sin anotación: el ATS lee
 * lo mismo y nadie pierde información.
 */
function enlace(uri: string, texto: MarcadoTeX): MarcadoTeX {
  return /^[A-Za-z0-9:/@.-]+$/.test(uri) ? tex`\href{${uri}}{${texto}}` : texto
}

/** Un grupo de viñetas como UNA lista real (enumitem), no guiones sueltos. */
function lista(items: readonly MarcadoTeX[], compacta = false): MarcadoTeX[] {
  if (items.length === 0) return []
  const entorno = compacta ? 'itemize' : 'itemize'
  return [
    tex`\begin{${entorno}}`,
    ...items.map((item) => tex`\item ${item}`),
    tex`\end{${entorno}}`,
  ]
}

// ── Secciones ───────────────────────────────────────────────────────────────

function renderSeccion(seccion: SeccionCV, rotulos: ModeloCV['rotulos']): MarcadoTeX[] {
  const lineas: MarcadoTeX[] = [...tituloSeccion(tex`${seccion.titulo}`)]

  switch (seccion.tipo) {
    case 'perfil':
      // Justificado como el original: el bloque gana cuerpo. Las palabras
      // largas se reparten con \emergencystretch (ya fijado en el preámbulo),
      // sin partir palabras (hyphenpenalty=10000).
      lineas.push(tex`{\rightskip=0pt \parfillskip=0pt plus 1fil ${CUERPO} ${seccion.resumen}}\par`)
      break

    case 'destacados':
      for (const grupo of seccion.grupos) {
        lineas.push(
          tex`{\cvcategoria\fontsize{${DISENO.tipo.categoria.tamano}}{${DISENO.tipo.categoria.interlineado}}\selectfont\color{cvgris}\MakeUppercase{${grupo.titulo}}}\par`,
        )
        for (const d of grupo.destacados) {
          lineas.push(...entrada(tex`${d.nombre}`, d.anio ? tex`${d.anio}` : undefined))
          const enlaces = [d.repo, d.demo].filter((u): u is string => Boolean(u))
          if (enlaces.length > 0) {
            // Un enlace mal formado no entra al documento ni como texto.
            for (const u of enlaces) exigirURI(u)
            lineas.push(
              mono(
                tex.unir(
                  enlaces.map((u) => enlace(u, tex`${u.replace(/^https?:\/\//, '')}`)),
                  ' | ',
                ),
              ),
            )
          }
          lineas.push(...lista(d.lineas.map((l) => tex`${l}`)))
          lineas.push(mono(tex`${rotulos.stack}: ${d.stack.join(' · ')}`))
          lineas.push(tex`\vspace{2pt}`)
        }
      }
      break

    case 'experiencia':
      for (const puesto of seccion.puestos) {
        lineas.push(...entrada(tex`${puesto.rol}`, tex`${puesto.periodo}`))
        lineas.push(
          tex`{\cvbook\fontsize{${DISENO.tipo.sub.tamano}}{${DISENO.tipo.sub.interlineado}}\selectfont\color{cvgris} ${puesto.org}}\hfill{${META} ${puesto.lugar}}\par`,
        )
        lineas.push(...lista(puesto.puntos.map((p) => tex`${p}`)))
        if (puesto.tecnologias) lineas.push(mono(tex`${puesto.tecnologias}`))
        lineas.push(tex`\vspace{2pt}`)
      }
      break

    case 'habilidades':
      for (const grupo of seccion.grupos) {
        lineas.push(tex`\needspace{2\baselineskip}`)
        lineas.push(
          tex`{\cvmedium\fontsize{${DISENO.tipo.sub.tamano}}{${DISENO.tipo.sub.interlineado}}\selectfont\color{cvgris} ${grupo.titulo}}\par`,
        )
        for (const linea of grupo.lineas) lineas.push(tex`{${CUERPO} ${linea}}\par`)
      }
      break

    case 'blandas':
      lineas.push(...lista(seccion.items.map((item) => tex`${item}`)))
      break

    case 'formacion':
      for (const estudio of seccion.estudios) {
        lineas.push(...entrada(tex`${estudio.titulo}`, tex`${estudio.periodo}`))
        lineas.push(sub(tex`${estudio.centro}`))
        lineas.push(tex`{${CUERPO} ${estudio.nota}}\par`)
        lineas.push(tex`\vspace{2pt}`)
      }
      break

    case 'cursos':
      for (const curso of seccion.cursos) {
        lineas.push(...entrada(tex`${curso.titulo}`, tex`${curso.periodo}`))
        const credencial = curso.credencial ? curso.emisor + ' | ' + curso.credencial : curso.emisor
        lineas.push(sub(tex`${credencial}`))
      }
      break

    case 'idiomas':
      lineas.push(...lista(seccion.items.map((item) => tex`${item}`)))
      break

    case 'adicional':
      for (const fila of seccion.filas) {
        lineas.push(tex`{${MONO}\color{cvgris} ${fila.k}}: {${CUERPO} ${fila.v}}\par`)
      }
      break
  }

  return lineas
}

// ── La cabecera ────────────────────────────────────────────────────────────

function cabecera(modelo: ModeloCV): MarcadoTeX[] {
  // La cabecera se centra como en la hoja web; el CUERPO sigue \raggedright.
  // Es la única excepción y es deliberada: el glifo y el nombre forman el
  // membrete, no un párrafo.
  // Las URIs se validan aunque el papel solo muestre su texto sin esquema:
  // un enlace que no es http(s)/mailto no entra al documento.
  for (const enlace of modelo.contacto.enlaces) exigirURI(enlace.href)
  const lineas = [
    tex`\begin{center}`,
    tex`{\cvnombre\fontsize{${DISENO.tipo.nombre.tamano}}{${DISENO.tipo.nombre.interlineado}}\selectfont\color{cvacento} ${modelo.contacto.nombre}}\par`,
    tex`\vspace{1pt}`,
    tex`{\cvbook\fontsize{${DISENO.tipo.titular.tamano}}{${DISENO.tipo.titular.interlineado}}\selectfont\color{cvcuerpo} ${modelo.titular}}\par`,
    tex`\vspace{2pt}`,
    mono(
      tex.unir(
        [
          tex`${modelo.contacto.ubicacion}`,
          enlace('mailto:' + modelo.contacto.email, tex`${modelo.contacto.email}`),
          tex`${modelo.contacto.telefono}`,
        ],
        ' | ',
      ),
    ),
  ]

  if (modelo.contacto.enlaces.length > 0) {
    lineas.push(
      mono(
        tex.unir(
          modelo.contacto.enlaces.map((e) => enlace(e.href, tex`${e.texto}`)),
          ' | ',
        ),
      ),
    )
  }

  lineas.push(
    tex`\end{center}`,
    tex`{\color{cvacento}\hrule height ${DISENO.espacio.reglaCabecera}}`,
    tex`\vspace{2pt}`,
  )
  return lineas
}

// ── Metadatos del PDF ──────────────────────────────────────────────────────

const PALABRAS_CLAVE: Record<IdiomaCV, string> = {
  es: 'CV, desarrollo de software, Rust, TypeScript, backend',
  en: 'resume, software development, Rust, TypeScript, backend',
}

/**
 * Los metadatos que hyperref escribe en el PDF. Los tres campos que vienen del
 * modelo pasan por la etiqueta `tex`; `pdflang` y las palabras clave los fija la
 * plantilla.
 */
export function metadatosPDF(modelo: ModeloCV): MetadatosCV {
  return {
    idioma: modelo.idioma,
    titulo: tex`CV · ${modelo.contacto.nombre}`,
    autor: tex`${modelo.contacto.nombre}`,
    asunto: tex`${modelo.titular}`,
    palabrasClave: PALABRAS_CLAVE[modelo.idioma],
  }
}

// ── El documento ────────────────────────────────────────────────────────────

/**
 * Genera el .tex completo. El único argumento es el modelo ya construido: la
 * función no lee nada, no mira el reloj y no conoce el entorno.
 */
export function generarTeX(modelo: ModeloCV): string {
  const receta =
    modelo.idioma === 'es'
      ? tex`% Regenerar: nix develop -c just cv-tex`
      : tex`% Regenerar: nix develop -c just cv-tex-en`
  const lineas: MarcadoTeX[] = [
    tex`% Generado por app/cv/tex.ts desde content/cv/${modelo.idioma}.json. NO EDITAR A MANO.`,
    receta,
    ...preambulo(metadatosPDF(modelo)),
    tex.vacio(),
    ...cabecera(modelo),
    tex.vacio(),
  ]

  for (const seccion of modelo.secciones) {
    lineas.push(...renderSeccion(seccion, modelo.rotulos), tex.vacio())
  }

  lineas.push(...cierre())
  return tex.unir(lineas, '\n').texto + '\n'
}
