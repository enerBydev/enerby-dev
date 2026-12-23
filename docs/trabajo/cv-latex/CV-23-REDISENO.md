# CV-23 · Rediseño visual híbrido y paridad de contenido

Issue: #87 · Rama: `cv/CV-23-rediseno` · PR: #88

## 1 · Qué se comparó y cómo

| PDF | SHA-256 |
|---|---|
| Antiguo ES (Chromium, `072f844:public/cv/enerby-cv-es.pdf`) | `c214993511194bd2e2f32f908d0b2bef500fbe903010267b07d7e475d9004bd8` |
| Antiguo EN | `2ba29df8f57d690b511e8e54977700322927dd9b67b55c485522a6a4ddd5e803` |
| Nuevo ES (pages.dev = producción = lock) | `c733cc74478bca66f70c2129dbdeec7b023e3ed05298b2ad794c910c6830e23b` |
| Nuevo EN | `8f7bebeb9cf7b216b8e095a8a7c6babf0bc3b6745f629ed178f0775805cc3c82` |

El original completo del perfil se recuperó de `CV_enerby-es.pdf` / `CV_enerby-en.pdf`
(GoogleDrive). El PDF intermedio guardado en git ya lo tenía truncado con `[...]`.

## 2 · Hallazgos y triage con classify

Modelo: `openrouter/typesafe/jev-1.16`. Probabilidad de la etiqueta elegida entre paréntesis.

| # | Hallazgo | Etiqueta |
|---|---|---|
| F1 | Perfil truncado con `[...]` | **regresión** (0.60) |
| F3 | Línea de infraestructura EN distinta del ES | intencional (0.62) |
| F4 | Habilidades blandas en su sección (antes al final) | intencional (0.49) |
| F5 | Número de página en el pie | intencional (0.38) |
| F6 | Encabezado primero en el orden de extracción | **mejora** (0.95) |
| F7 | Densidad de página | **mejora** (0.63) |
| F8 | Viñeta pegada al texto | cosmético (0.84) |
| F9 | Jost Type 3 → TrueType real | **mejora** (0.97) |
| F10 | Enlaces clicables eliminados | **regresión** (0.99) |
| F11 | Metadatos + `/Lang` | **mejora** (0.89) |
| F12 | Glifo de marca | cosmético (0.61) |

## 3 · Decisiones de diseño con classify

| Decisión | Respuesta |
|---|---|
| Estrategia de rediseño | híbrido (1.0) |
| Densidad actual | densa (0.68) |
| Aumentar interlineado | sí (0.76) |
| Estilo de viñeta | punto con espacio (0.74) |
| Restaurar perfil completo | sí (0.77) |
| Enlaces clicables | sí (0.88) |
| Quitar número de página | sí (0.65) |
| La cabecera actual funciona | no (solo 0.32) |
| Elemento a reforzar | listas (0.62) |
| Gate visual | sí (0.80) |

Estas respuestas se usaron como triage: las de baja confianza (página, cabecera)
se contrastaron con la medición antes de tocar nada.

## 4 · Cambios

### Contenido
- Perfil completo en ES y EN (texto del original; la traducción EN es la del
  `CV_enerby-en.pdf` original).
- Locks (`lock.json`, `traduccion.lock.json`), agregado `content/cv.json` y
  fixtures del mock regenerados.

### Sistema visual (`app/cv/plantilla.ts`, `app/cv/tex.ts`)
- Cuerpo **10pt/14.4pt** (el CV web original era 10.2pt con `line-height 1.5`),
  `parskip` 4pt, secciones 10pt/4pt, `\raggedbottom`.
- Viñetas `•` con `labelsep=1.8mm` (antes un guion pegado: `\labelsep=0pt`).
- Sin número de página (el ATS lo mezclaba con el texto: «2 IDIOMAS»).
- Enlaces clicables en cabecera y proyectos con `\href`, solo si la URI no
  necesita escapes de TeX (regex de caracteres seguros).
- `Ligatures=Common` y `'\` → `\textquotesingle{}`: con Jost, el glifo de U+0027
  comparte dibujo con U+2019 y el ToUnicode de xdvipdfmx extraía `’`; el gate ATS
  dejaba de encontrar «I've» del JSON en el PDF.
- Geometría 13/13/14/14 mm.

### Gate visual nuevo
- `verificacion/cv-visual.mjs` + `just cv-visual`: renderiza cada página a PNG en
  `build/cv-visual/` y mide márgenes reales, palabras y texto fuera del papel con
  `pdftotext -bbox`. Con prueba unitaria (`pruebas/cv-visual.test.ts`).
  Los demás gates son textuales; este es el que mira la PÁGINA.

## 5 · Evidencia final

```
cv-tex: golden OK · pruebas/fixtures/cv/es.tex
cv-tex: golden OK · pruebas/fixtures/cv/en.tex
CV-ATS: todo en orden
cv-lock-verificar: OK · 17 entradas · epoch 1735689600 · tectonic 0.17.0 · bundle 6ffe055852f8…
# tests 351
# pass 351
# fail 0
```

- PDFs de **3 páginas A4** en ambos idiomas (límite del gate: 2–3).
- Márgenes medidos por página: `L13.9 R13.3–14.0 T12.6–20.1 B12.2–23.5 mm`
  (la T20.1 de la página 1 es el glifo centrado; el texto empieza más abajo).
- Dos compilaciones independientes → bytes idénticos.

## 6 · Límites conocidos

- La página 3 queda con espacio libre al final (es la última).
- Sin Tagged PDF ni bookmarks (igual que antes; no es objetivo del ATS).
- El rediseño es una iteración híbrida: el objetivo estético final necesita la
  aprobación del autor sobre el PNG renderizado.

## 7 · Iteración 2 · el azul y la tipografía del original

Petición del autor: quitar el glifo «[X]» de la cabecera, reusar el azul del CV
antiguo, tipografía «más parecida a la del original» (que tenía más cuerpo) y
nitidez con alto contraste.

### Valores medidos del original (operadores rg/RG + `HojaCV.vue`)

| Rol | Original | Anterior en LaTeX |
|---|---|---|
| azul | `#0F7FB5` | `#2E7FB8` |
| tinta (titulares) | `#0B0E10` | `#14181A` |
| cuerpo | `#14181A` | `#14181A` |
| gris secundario | `#3D4A4D` | `#5A686B` |
| filete de sección | `rgba(46,127,184,0.5)` ≈ `#96BFDB` | `#B7CFDF` |
| cuerpo tipográfico | Jost 10.2pt / 15.3pt (line-height 1.5) | 10pt / 14.4pt |
| nombre | 20pt azul, tracking −0.02em | 20pt tinta |
| sección | mono 8pt azul, tracking 0.14em | mono 8.5pt azul |
| etiqueta de categoría | mono 7.6pt, tracking 0.12em | Jost medium 7.8pt |
| entradas | 10.4pt azul | Jost medium 10.4pt tinta |

### Decisiones con classify (misma familia, `openrouter/typesafe/jev-1.16`)

| Decisión | Respuesta |
|---|---|
| Nombre en azul | sí (0.96) |
| Cuerpo exacto del original (10.2/15.3) | sí (0.99) |
| Títulos de entrada en azul | sí (0.98) |
| Tracking en títulos de sección | sí (0.70) |
| Justificar el perfil | sí (0.85) |
| Gris a `#3D4A4D` | sí (0.81) |
| Filete azul translúcido | sí (0.94) |
| Sistema de diseño como módulo de tokens | sí (0.90) |
| Categorías en mono con tracking | sí (0.72) |

### Arquitectura

- `app/cv/diseno.ts`: tokens con ROL (color, tipo, espacio) y la procedencia de
  cada valor en el comentario. `plantilla.ts` y `tex.ts` los consumen; no queda
  un tamaño o color suelto en el cuerpo.
- El tracking va en la DEFINICIÓN de cada familia (`\cvnombre`,
  `\cvseccion`, `\cvcategoria`) y no repartido como `\addfontfeatures`
  inline: un rol tipográfico, una familia.
- Se elimina TikZ entero con el glifo: no queda paquete ni macro sin uso.

### Evidencia

```
CV-ATS: todo en orden           (cobertura 107 visibles, extractores de acuerdo)
# tests 351
# pass 351
# fail 0
just typecheck → 0
3 páginas A4 en ES y EN
```

## 8 · Iteración 3 · paleta monocromática de negros

Petición del autor: en lugar de azul, tonos negros monocromáticos para realzar
el contraste y la comodidad de lectura; posteriormente mostrar el CV ES
renderizado.

### Paleta final (contraste WCAG 2.x medido sobre blanco)

| Token | Hex | Contraste | Uso |
|---|---|---|---|
| `acento` | `#000000` | 21.00:1 | nombre, títulos de sección y de entrada, viñetas, regla de cabecera |
| `cuerpo` | `#14181A` | 17.87:1 | texto corrido y línea del rol |
| `secundario` | `#3D4A4D` | 9.19:1 | organización, lugar, periodo, stack, categorías, metadatos |
| `filete` | `#8A9497` | 3.10:1 | reglas finas bajo los títulos de sección |

Los tres niveles de texto superan **AAA (7:1)**; el filete es decoración
estructural, no texto. Desaparecen `cvazul`, `cvtinta` y `cvtenue`; los
colores LaTeX quedan como `cvacento`, `cvcuerpo`, `cvgris` y `cvfilete`.

### Decisiones con classify (`openrouter/typesafe/jev-1.16`)

| Decisión | Respuesta |
|---|---|
| Monocromo estricto (sin rastro de azul) | sí (0.88) |
| Acento (nombre, secciones, entradas) | `#000000` (0.78) |
| Color del cuerpo | `#14181A` (0.95) |
| Color secundario | `#3D4A4D` (0.66) |
| Color de la viñeta | `#000000` (0.93) |
| Objetivo de contraste | AAA (0.78) |
| Secciones diferenciadas algo más que por tamaño | sí (0.77) |
| Cuerpo en Jost Book (regular) | sí (0.78) |
| Regla de cabecera negra | sí (0.64) |
| Reducir grises | sí (0.62) |
| Peso del nombre | Jost Medium (0.80) |
| Color del filete | empate `#8A9497` (0.48) / `#3D4A4D` (0.49) → `#8A9497` por jerarquía visual (el gris oscuro se confundiría con el texto secundario) |
| Grosor del filete | 0.5pt (0.51, empate → se queda) |

### Cambios de código

- `app/cv/diseno.ts`: tokens de color con la procedencia y la tabla de contraste;
  constante de grosor de filete y regla de cabecera.
- `app/cv/plantilla.ts`: `\definecolor` monocromáticos; `\titleformat` y
  viñetas en `cvacento`; regla de sección `\titlerule[0.5pt]` en `cvfilete`.
- `app/cv/tex.ts`: nombre y títulos de entrada en `cvacento`; titular en
  `cvcuerpo`; regla de cabecera `0.8pt` en `cvacento`.
- Golden `pruebas/fixtures/cv/{es,en}.tex`, lock y PDFs regenerados.

### Evidencia

```
cv-tex: golden OK · pruebas/fixtures/cv/es.tex
cv-tex: golden OK · pruebas/fixtures/cv/en.tex
CV-ATS: todo en orden
cv-lock-verificar: OK · 17 entradas · epoch 1735689600 · tectonic 0.17.0 · bundle 6ffe055852f8…
# tests 351
# pass 351
# fail 0
just cv-visual: 6 páginas renderizadas · sin problemas
3 páginas A4 en ES y EN · compilaciones byte-idénticas
```
