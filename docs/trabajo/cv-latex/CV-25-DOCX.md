# CV-25 · DOCX ES/EN en public/cv con pandoc desde el ModeloCV

Issue: #93 · Rama: `cv/CV-25-docx`

## 1 · La pregunta

«¿Se puede hacer que el mismo compilador que compila los 2 PDF devuelva
igualmente otros 2 .docx EN|ES, que no estarían en ningún otro lado más que en
/public/cv?»

**No con el mismo compilador; sí con el mismo pipeline.** Tectonic es un motor
TeX (XeTeX → XDV → xdvipdfmx → PDF) y no puede escribir OOXML. Pero el contenido
tiene una sola fuente de verdad, `app/cv/modelo.ts` (`ModeloCV`), y de ahí se
deriva un segundo backend: `app/cv/docx.ts` emite Markdown neutral y pandoc lo
compone como DOCX. Los dos documentos no pueden contar cosas distintas.

## 2 · Prototipo medido antes de implementar

| Medición | Resultado |
|---|---|
| Estructura OOXML | estándar: `word/document.xml`, `numbering.xml` (viñetas reales), `styles.xml` |
| Estilos | `Heading1`–`Heading4`, `BodyText`, `Compact`, `FirstParagraph` |
| Cajas de texto (`w:txbxContent`) | 0 |
| Texto oculto (`w:vanish`) | 0 |
| Campos (`w:instrText`) | 0 |
| Palabras extraídas | ES 1013 (PDF: 1059) · EN 901 (PDF: 947) |
| Determinismo | dos corridas → hashes distintos (fechas del ZIP) |
| `core.xml` | título y autor vacíos; `created/modified` = hora de la corrida |

Eso decidió el diseño: el hash del lock no puede ser el de los bytes.

## 3 · Decisiones con classify (`openrouter/typesafe/jev-1.16`)

| Decisión | Respuesta |
|---|---|
| ¿Tectonic produce DOCX? | no (0.002) |
| ¿El renderer consume el mismo ModeloCV? | sí (0.998) |
| Ruta | `renderer-propio-pandoc` (0.600) frente a OOXML a mano (0.240) y pandoc desde el .tex (0.134) |
| Tamaño del cuerpo (10.2pt no es representable: medios puntos) | 10pt (0.804) |
| reference.docx | generado en build y parcheado (0.679) |
| Sustitución de fuente declarada (`w:altName`) | sí (0.547) |
| Embeber la fuente | no (0.014): no se puede comprobar que Word la respete |
| Extracción del gate | `pandoc -t plain` (0.982) |
| Hash del origen | Markdown + reference.docx (+ pandoc) (0.932) |
| Enlace en /cv/ | enlace de texto «Word · .docx» (0.992) |
| `just cv` incluye el DOCX | sí (0.998) |
| Carga del CV compartida | extraer `verificacion/apoyo/cv-cargar.mjs` (0.988) |
| ¿El build de Nuxt verifica el DOCX? | no (0.345): lo hace `cv-lock-verificar` |
| Nombre como Heading 1 | sí (0.976) |
| Gate del enlace en el recorrido | sí (0.998) |
| `lock.version` en 1 + sección `docx` | sí (0.999) |
| Espaciado del DOCX | apretar hacia el del PDF (0.972) |
| ¿Objetivo de 3 páginas? | indiferente (0.524) |

## 4 · Arquitectura

```
content/cv/{es,en}.json
        │
        ├─ app/cv/modelo.ts ── ModeloCV ──┬─ app/cv/tex.ts ─→ .tex ─→ Tectonic ─→ PDF
        │                                └─ app/cv/docx.ts ─→ Markdown ─→ pandoc ─→ DOCX
        │                                                                  │
        │                                          reference.docx parcheado (build)
```

- **`app/cv/docx.ts`**: `bloquesDOCX(modelo)` (tipado: h1–h4, p, li),
  `escaparMarkdown` (dato → Markdown literal), `markdownDe(bloques)` y
  `generarMarkdown(modelo)`. Una columna, sin tablas, sin LaTeX ni HTML.
- **`verificacion/apoyo/cv-cargar.mjs`**: la carga y validación del CV
  (contrato + paridad) que estaba duplicada en `cv-tex.mjs` y `cv-pdf.mjs`. Ahora
  la usan los tres.
- **`verificacion/cv-docx.mjs`**: `generar|lock|verificar`.
  - Compone el `reference.docx` desde el de pandoc y lo parchea.
  - Compone con pandoc `-f markdown-smart` (sin tipografía «inteligente»:
    con `smart`, `'` se vuelve `’` y el texto deja de coincidir con el JSON).
  - Normaliza el paquete: metadatos en `core.xml`, fechas fijas al epoch, A4
    11906×16838 twips y márgenes 737/794, y recompresión reproducible.
  - Verifica antes de promover.
- **`modules/cv-lock/frescura.ts`**: la sección `docx` del lock
  (`version`, `algoritmo`, `fuente: ModeloCV`, `pandoc`, `salidas.{es,en}:
  {sha256, origen, palabras}`) y su verificación. `escribirLockDOCX` reemplaza
  SOLO esa sección: el lock del PDF queda intacto.
- **`justfile`**: `just cv-docx`, `just cv-docx-lock`; `cv` regenera DOCX y
  `cv-lock-verificar` comprueba las DOS secciones.
- **`cv.yml`**: el job `regenerar` compone el DOCX antes de commitear los
  artefactos.
- **`HojaCV.vue`**: enlace secundario «Word · .docx» junto al PDF, con
  `download` (no se previsualiza).
- **`verificacion/recorrido.mjs`**: gate del enlace (href exacto, atributo
  `download`, HTTP 200 y `wordprocessingml`).

## 5 · El gate del DOCX

Sobre `word/document.xml` y el paquete servido:

- estructura prohibida: tablas, cuadros de texto, texto oculto, campos,
  imágenes/dibujos, símbolos de fuente y contenido incrustado;
- el nombre es `Heading1` y las secciones `Heading2` en el orden del modelo;
- cada bloque del modelo aparece en el texto extraído con `pandoc -t plain`
  (normalizando URL y espacios);
- cada sección está también en el texto del PDF (paridad web/PDF del DOCX);
- `core.xml` con título y autor; idioma `es-MX`/`en-US` declarado.

## 6 · Evidencia

```
just cv-docx: ✓ es · 1074 palabras · ✓ en · 962 palabras · lock actualizado
segunda corrida: · es: sin cambios · en: sin cambios (origen determinista)
just cv-lock-verificar:
  ✓ public/cv/enerby-cv-es.pdf · 3 páginas · pdf c9bccfd8…
  ✓ public/cv/enerby-cv-en.pdf · 3 páginas · pdf c57f0e42…
  cv-docx-verificar: OK · pandoc 3.7.0.2
  ✓ public/cv/enerby-cv-es.docx · 1074 palabras · sha256 …
  ✓ public/cv/enerby-cv-en.docx · 962 palabras · sha256 …
pruebas/cv-docx.test.ts: 20 pruebas · 20 pass · 0 fail
public/cv: enerby-cv-es.pdf, enerby-cv-en.pdf, enerby-cv-es.docx, enerby-cv-en.docx
```

## 7 · Límites conocidos

- **Cuatro páginas A4** con el render de LibreOffice (Jost instalada por
  fontconfig para medirlo), frente a las tres del PDF. El DOCX es editable y el
  número de páginas no es contrato (classify 0.524); el aire de más desaparece
  editando en Word.
- **La fuente no se embebe**: Jost se declara con sustitución a Calibri (Word) y
  Consolas (mono). Si falta Jost, Word usa la sustituta: no hay forma de
  comprobar aquí que Word respete una fuente embebida.
- **El DOCX no lleva enlaces clicables** (el texto sí): el PDF tampoco los lleva
  en el cuerpo, y el ATS lee texto.
- La sección `docx` del lock no la verifica el build de Nuxt (solo
  `cv-lock-verificar`), a propósito: el build no tiene pandoc.