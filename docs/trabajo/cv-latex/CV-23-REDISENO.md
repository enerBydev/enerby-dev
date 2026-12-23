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
