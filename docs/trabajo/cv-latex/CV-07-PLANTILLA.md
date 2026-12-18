# CV-07 · Plantilla LaTeX y sistema visual

- **Issue:** #43 · CV-07
- **Rama:** `cv/CV-07-plantilla` · **PR →** `feature/cv-latex`
- **Worktree:** `/home/enerby/Github_Proyectos/MyCode/Rust_Proyects/enerby.dev-worktrees/cv-latex/CV-07`
- **Base:** `5222cf7eca18d9285368d3426541e4ad0eab9cbe` (`feature/cv-latex` con CV-06 integrado)
- **Modelo dev/eval:** `subq/subq-savant-1.4` (SubQ Savant 1.4)
- **Gate:** G2

Este documento registra lo construido y lo medido. Los comandos y sus códigos de
salida están abajo; lo que no se pudo ejecutar se dice en «Limitaciones» en vez de
afirmarse.

---

## 1 · Qué se construyó

| Archivo | Papel |
|---|---|
| `app/cv/plantilla.ts` | Preámbulo, sistema visual, metadatos y guardas estructurales |
| `app/cv/tex.ts` | Generador: contenido y orden; consume la plantilla |
| `pruebas/cv-tex.test.ts` | 26 pruebas puras (10 nuevas de plantilla y fixture EN) |
| `pruebas/cv-tex-pdf.mjs` | Gate del PDF: compila ES y EN-fixture, mide y muta |
| `pruebas/fixtures/cv/es.tex` | Golden regenerado con `--actualizar-golden` |
| `justfile` | Receta `cv-tex-pdf` (la compilación, separada de `just ci`) |

No se tocó `SEGUIMIENTO.md`, `app/data/cv.ts`, `HojaCV.vue`, el panel, el
servidor, `flake.nix`, `verificacion/recorrido.mjs`, `content/cv*.json`,
`docs/contenido-antiguo/` ni `docs/notas.md`.

## 2 · El sistema visual

El preámbulo completo vive en `preambulo()` (`app/cv/plantilla.ts`) y se
imprime en el `.tex`; el golden lo fija byte a byte.

- **Papel:** `article` 10 pt, A4. `geometry` con
  `top=13mm,bottom=13mm,left=14mm,right=14mm,footskip=7mm` — los márgenes del CV
  que se imprimía desde el navegador (`@page margin: 13mm 14mm` en `HojaCV.vue`).
- **Una columna:** no se carga `multicol` ni se usa `tabular` para el contenido.
  El cuerpo es `\raggedright`, con `\hyphenpenalty`/`\exhyphenpenalty` a 10000
  (sin partición) y `\emergencystretch=3em` como válvula para palabras largas.
- **Tipografía:** `fontspec` con las cuatro fuentes vendorizadas de
  `content/cv/fuentes/` por ruta relativa (`../../content/cv/fuentes/`, porque el
  `.tex` se compila desde `build/cv/` o `build/cv-pdf/`):
  Jost 300/400/500 y JetBrains Mono 400. Jost Book es la principal.
- **Color:** el kit del sitio sobre papel claro — azul `#2E7FB8` para la
  estructura, tinta `#14181A`, gris `#5A686B`, filete `#B7CFDF` y tenue
  `#7C9497`. El aqua no se usa como texto: sobre blanco no se lee.
- **Secciones:** `\section` de verdad (entra en los bookmarks de hyperref),
  `secnumdepth=0` para que no lleven número, estilo con `titlesec` (mono 8.5 pt
  azul, versalitas por `\MakeUppercase`, filete de 0.4 pt) y `\needspace` antes
  de cada una para no dejarla huérfana al pie.
- **Listas:** `enumitem` con viñeta vectorial (una regla corta azul), no guiones
  sueltos. Un grupo de viñetas es UNA lista.
- **Entradas:** `\needspace{3\baselineskip}` antes de cada entrada; título con
  el periodo/año a la derecha con `\hfill`.
- **Página:** `fancyhdr`, número discreto en mono 6.5 pt gris al pie, sin número
  en la primera página.
- **Metadatos:** `hyperref` con `hidelinks,unicode` y
  `pdftitle`/`pdfauthor`/`pdfsubject`/`pdflang`/`pdfkeywords`. El idioma es
  `es-MX` o `en-US`. Los tres campos que vienen del modelo pasan por
  `escaparTeX` antes de entrar.
- **Babel:** `spanish,es-noindentfirst` para ES y `english` para EN.
- **microtype:** protrusión (XeTeX no hace expansión de fuente).
- **Glifo:** el corchete con aspa de la marca, dibujado con TikZ (vectorial,
  decorativo, `aria-hidden` por naturaleza). Nunca una imagen de texto.
- **Cabecera centrada** como la hoja web; es la única excepción al
  `\raggedright`, y es deliberada: el glifo y el nombre son un membrete, no un
  párrafo.

## 3 · Extracción de texto: `\XeTeXgenerateactualtext` (desviación medida)

El encargo pedía `\XeTeXgenerateactualtext=1`. **No se activa**, y no es una
preferencia:

```text
$ # con.tex: \XeTeXgenerateactualtext=1, fuente Jost
$ pdftotext con.pdf -
                      (NULs y espacios, no el texto)

$ qpdf --qdf --object-streams=disable con.pdf con-qdf.pdf
$ grep -a -o '/ActualText[^]]*' con-qdf.pdf | head -3
/ActualText <00000000>
/ActualText <000000000000>
/ActualText <00000000000000000000>
```

Con el Tectonic 0.17.0 del flake, el primitivo escribe `/ActualText` lleno de
ceros (NUL) en cada span, en vez del texto. Cualquier extractor que respete
ActualText —pdftotext, pdf.js, los que usan los ATS— devuelve basura. Se probó
también con la fuente por defecto (Latin Modern) y con los valores 1, 2 y 3: en
todos, lo mismo. Con `0` la extracción es limpia y ordenada.

El `.tex` deja `\XeTeXgenerateactualtext=0` con un comentario que apunta aquí.
Se reactivará cuando CV-10 fije un bundle/motor donde el primitivo funcione; la
comprobación de orden del gate del PDF detectaría la regresión.

## 4 · Golden

`pruebas/fixtures/cv/es.tex` se regeneró **solo** con:

```bash
node --experimental-strip-types verificacion/cv-tex.mjs \
  --idioma es --salida build/cv/es.tex --actualizar-golden
# cv-tex: golden actualizado · pruebas/fixtures/cv/es.tex   # exit 0
```

El motivo es el del issue: la plantilla mínima de CV-06 se sustituye por la
completa. El diff es preámbulo y marcado (`\section`, listas, `\needspace`,
metadatos), no contenido: todas las secciones del modelo siguen impresas y en su
orden, que es lo que comprueba el extractor de texto del gate.

## 5 · Fixture EN (sin implementar CV-09)

No se versiona un golden EN ni se toca el CLI: `--idioma en` sigue fallando a
propósito con `CV_TEX_IDIOMA_NO_SOPORTADO` (el generador EN completo es CV-09).
El fixture es `content/cv/en.json`, y `pruebas/cv-tex-pdf.mjs` construye su
modelo con la biblioteca, genera `build/cv-pdf/en.tex`, lo compila y lo mide
igual que ES. Las pruebas puras verifican que usa `babel english`, `pdflang
en-US` y las mismas secciones en el mismo orden.

## 6 · Gate del PDF (`pruebas/cv-tex-pdf.mjs`)

```bash
nix develop -c just cv-tex-pdf              # --only-cached
nix develop -c just cv-tex-pdf --prefetch   # una vez con red, en un clon limpio
```

Mide sobre el PDF real, no sobre el fuente:

| Comprobación | ES | EN-fixture |
|---|---|---|
| A4 (`595.28 x 841.89 pts`) | ✓ | ✓ |
| Páginas 2–3 | 3 | 3 |
| Fuentes embebidas (pdffonts, todas `emb yes`) | ✓ | ✓ |
| Jost y JetBrains Mono presentes | ✓ | ✓ |
| Ninguna fuente base 14 | ✓ | ✓ |
| `qpdf --check` | ✓ | ✓ |
| Sin `Missing character` | ✓ | ✓ |
| Sin `Overfull` | ✓ | ✓ |
| Ningún span blanco ni transparente (mutool stext) | 6246 spans | 5904 spans |
| Todo el texto dentro de la página | ✓ | ✓ |
| Ninguna sección huérfana al pie | ✓ | ✓ |
| Orden de las 8 secciones del modelo en el texto extraído | ✓ | ✓ |
| Metadatos Title/Author/Subject/Keywords y `/Lang` | ✓ | ✓ |

El orden de encabezados se comprueba buscando cada título en el texto de
`pdftotext` de forma secuencial (tras el nombre), no por posición aproximada.

## 7 · Mutaciones (en copia, nunca sobre el golden)

| Mutación | Dónde se detecta | Resultado medido |
|---|---|---|
| `\begin{multicols}{2}` alrededor del contenido | guarda `revisarEstructura` | **rechazada** · `CV_TEX_MULTICOLUMNA` |
| `\textcolor{white}{TEXTO INVISIBLE}` | guarda + spans del PDF | **rechazada** · `CV_TEX_TEXTO_BLANCO` · 15 spans blancos en el PDF |
| Emoji `🚀` (sin glifo en Jost) | log de TeX | **detectado** · `Missing character` |
| `\hspace*{20cm}` | log de TeX | **detectado** · `Overfull \hbox` |
| Helvetica base 14 sin embeber | `pdffonts` sobre un PDF sintético | **detectada** · `emb no` |

La última no se puede producir desde Tectonic/XeTeX: el motor embebe todas las
fuentes que usa (medido con Latin Modern y con las del CV). Se prueba el
detector contra un PDF sintético con `/BaseFont /Helvetica` y sin `FontFile`, y
`pdffonts` lo marca `emb no`; se documenta la diferencia en vez de fingir que se
mutó el documento.

## 8 · Gates ejecutados

| Gate | Comando | Exit |
|---|---|---|
| Pruebas del issue | `node --test --experimental-strip-types pruebas/cv-tex.test.ts` | 0 (26 pruebas) |
| Receta TeX | `nix develop -c just cv-tex` | 0 |
| PDF + mutaciones | `nix develop -c just cv-tex-pdf` (`--only-cached`) | 0 |
| Gate completo | `nix develop -c just ci` | 0 |
| Diff limpio | `git diff --check` | 0 |

`just ci` sale 0. Su verbo `audit` es advisory por diseño y reporta **127
vulnerabilidades preexistentes** de pnpm (16 low, 49 moderate, 57 high, 5
critical): no son de este issue y no se ocultan aquí.

## 9 · Limitaciones

- **`\XeTeXgenerateactualtext=1` no está activo** por el defecto medido del
  Tectonic 0.17.0 del flake (§3). Es una desviación explícita del encargo.
- **La verificación ATS profunda es CV-11**: extractor por posición, texto
  oculto (más allá del color blanco mínimo que aquí se mide), imágenes, paridad
  web/PDF y el resto de la matriz. Aquí solo está lo que hoy se puede medir.
- **La fuente base 14 sin embeber no se pudo producir con este motor**; se probó
  el detector con un PDF sintético (§7).
- **La caché de Tectonic no se versiona**: un clon limpio necesita
  `just cv-tex-pdf --prefetch` una vez con red (el bundle y su lock son CV-10).
- **La revisión visual de PNGs no se hizo**: el gate mide geometría, fuentes,
  texto dentro de página, spans y orden; una apreciación estética del render no
  es algo que este agente pueda afirmar haber visto.
- **El glifo TikZ es decoración**: no aporta texto al documento y no se somete a
  la extracción (no hay texto dentro de él).
- **El endurecimiento de URLs y Unicode es CV-08**: los enlaces del CV se pintan
  como texto, no como `\href`, hasta que exista esa lista blanca.