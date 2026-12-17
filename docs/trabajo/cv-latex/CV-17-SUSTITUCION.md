# CV-17 · Sustitución del pipeline Playwright por LaTeX y conservación de URLs

- **Issue:** #53 · CV-17 · **Gate:** G4
- **Rama:** `cv/CV-17-playwright` (worktree `cv-latex/CV-17`) · **PR →** `feature/cv-latex`
- **Worktree:** `/home/enerby/Github_Proyectos/MyCode/Rust_Proyects/enerby.dev-worktrees/cv-latex/CV-17`
- **Base:** `db7f3896c0ff8c719c868088f5f398f6eb0e9291` (CV-16 integrado)
- **Modelo:** `subq/subq-savant-1.4` (SubQ Savant 1.4)

Este documento registra lo construido y lo medido. El commit de entrega es local
(no se hizo push). Los comandos y sus códigos de salida están abajo; lo que no se
pudo poner verde se dice en «Límites» en vez de afirmarse.

---

## 1 · El reparto, antes y después

| | Antes (Playwright) | Ahora (LaTeX) |
|---|---|---|
| Qué genera el PDF | Un navegador imprime `/cv/?imprimir=1` | Tectonic compila `content/cv/{es,en}.json` |
| Quién lo promueve | `verificacion/cv.mjs` escribía `public/cv/` | `verificacion/cv-pdf.mjs` promueve solo tras verificar |
| Dónde está el teléfono | En la página con `?imprimir=1` | En el `.tex` y en el PDF compilado |
| Qué mide el teléfono | `cv.mjs` antes de imprimir + HTML post-build | TeX/PDF extraído + HTML post-build |
| Qué lo reproduce | Navegador del flake + servidor local | Caché del bundle de Tectonic + lock |

El PDF ya no es «la página impresa»: es el documento tipografiado por la plantilla
LaTeX de CV-07. La web (`/cv/`, `/cv/en/`) sigue siendo la vista navegable.

## 2 · Qué se construyó

| Archivo | Papel |
|---|---|
| `justfile` | `just cv` pasa a componer `cv-tex`, `cv-tex-en`, `cv-pdf` y `cv-lock-verificar`; se va el servidor local + Playwright |
| `verificacion/cv.mjs` | **Borrado** (103 líneas) |
| `pruebas/telefono.test.ts` | Reescrito: el teléfono se mide en el TeX/PDF y la puerta del HTML, no en un guion borrado |
| `pruebas/gobierno.test.ts` | La guarda de navegadores exigía 3 obtenciones; ahora exige las de las recetas que abren navegador (recorrido, miniaturas) y que `cv` no obtenga ninguno |
| `app/components/HojaCV.vue`, `app/pages/cv/index.vue` | Solo comentarios: dejan de nombrar `cv.mjs` y de decir que el PDF sale de la página |
| `public/cv/enerby-cv-{es,en}.pdf` | Verificados con la promoción LaTeX; **sin reescritura** porque el lock ya correspondía |
| `docs/trabajo/cv-latex/CV-17-SUSTITUCION.md` | Este documento |

No se tocó `app/cv/traduccion/*`, `content/cv/{es,en}.json`, el panel, `server`,
`docs/contenido-antiguo/`, `docs/notas.md` ni `SEGUIMIENTO.md`.

## 3 · La decisión sobre `?imprimir=1`: se conserva

La query se queda **solo para la impresión web desde el navegador**:

- El teléfono sigue sin estar en el HTML prerrenderizado: solo se pinta tras la
  hidratación y solo con `?imprimir=1` (`HojaCV.vue`). La página indexable no lo
  lleva, y eso no cambia con este issue.
- Ya no alimenta ningún generador de PDF: el PDF canónico es LaTeX y no imprime la
  web. La query es una comodidad para quien haga Ctrl+P y quiera el número.
- Retirarla obligaría a tocar el recorrido (que la mide en las dos direcciones:
  fuera sin query, dentro con query) y dejaría descoordinados comentarios de
  archivos ajenos a este issue (`payload-reps.mjs`, mensaje de `cv-ats.mjs`,
  ejemplo de `traducir.test.ts`). Conservarla acota el cambio a la sustitución
  del pipeline, que es el objeto del issue.

Lo que **sí** se corrigió son los comentarios que nombraban al guion borrado o
afirmaban que el PDF salía de la página: una referencia a un archivo que ya no
existe es una limpieza que se pudre en silencio. El mecanismo (`paraImprimir`,
`v-if`, medición del recorrido) queda intacto y el recorrido lo sigue midiendo:
`CV: teléfono solo al imprimir  OK  en la página no · al imprimir sí` en Firefox y
Chromium.

## 4 · `just cv`: composición, no lógica nueva

```make
cv:
    #!/usr/bin/env bash
    set -euo pipefail
    just cv-tex
    just cv-tex-en
    just cv-pdf
    just cv-lock-verificar
```

Cada verbo ya existía (CV-06..CV-12) y conserva su contrato:

1. `cv-tex` / `cv-tex-en`: generan ES/EN, comprueban cobertura del esquema,
   paridad y golden.
2. `cv-pdf`: compila DOS veces en directorios distintos, exige la misma salida
   semántica, verifica el lock candidato y solo entonces promueve a `public/cv/`.
3. `cv-lock-verificar`: recomputa entradas, mide los PDF servidos y el entorno
   (Tectonic, bundle, qpdf, mupdf, poppler) contra `content/cv/lock.json`.

Exige la caché del bundle (`--only-cached`), como el resto de la campaña. En este
worktree no hay `.cache/` propio, así que las corridas usaron
`XDG_CACHE_HOME=/home/enerby/.cache` (el bundle con digest `6ffe0558…`, el del
lock). No es una decisión del documento: es de dónde salió el bundle en esta máquina.

## 5 · Los PDF versionados

`just cv` compiló los dos idiomas dos veces (bytes idénticos en ambas), y la
promoción concluyó:

```text
cv-pdf: sin cambios · no se toca public/cv ni el lock
```

Es decir: los PDF de `public/cv/` ya eran la salida LaTeX que el lock declara
(`c733cc74…` y `8f7bebeb…`), y reescribirlos no cambiaría un byte. No hubo edición
manual de binarios: se usó la promoción verificada, y esta decidió no escribir.

## 6 · El teléfono, dónde se mide ahora

`pruebas/telefono.test.ts` (9 pruebas, todas verdes):

| Mitad | Dónde | Cómo |
|---|---|---|
| **Dentro del PDF** | `.tex` generado, ES y EN | `generarTeX(construirModelo(…))` en proceso, sin compilar |
| **Dentro del PDF** | `public/cv/*.pdf` versionados | `pdftotext` (poppler del devShell) y el patrón del número |
| **Fuera del HTML** | `verificacion/telefono.mjs` | Sigue en `just ci` DESPUÉS de `build`, y sigue leyendo ficheros enteros (no `innerText`) |
| **Fuera del HTML** | `HojaCV.vue` | El número está dentro de `<template v-if="paraImprimir">` y `paraImprimir` exige `query.imprimir === '1'`; una sola aparición |

Por qué no se lee `dist/` desde la prueba unitaria: `just ci` corre `probar`
ANTES de `build`, y leer `dist/` ahí fue exactamente el falso verde que ya
documentaba la cabecera de la prueba vieja. La ausencia en el HTML servido la
mide `telefono` post-build; aquí se mide la puerta del fuente.

Y el pipeline anterior no vuelve: la prueba exige que `verificacion/cv.mjs` no
exista, que el justfile no lo nombre y que la receta `cv` componga los cuatro
verbos LaTeX sin `PLAYWRIGHT_BROWSERS_PATH`, `http.server` ni `cv.mjs`.

## 7 · Las URLs reales

Servido `dist/` en `:8099` (`python3 -m http.server`), con un comprobador que exige
200 y tipo correcto, y además el teléfono dentro del PDF y fuera del HTML:

```text
  /cv/                  OK   HTTP 200 · text/html
  /cv/en/               OK   HTTP 200 · text/html
  /cv/enerby-cv-es.pdf  OK   HTTP 200 · application/pdf
  /cv/enerby-cv-en.pdf  OK   HTTP 200 · application/pdf
  PDF es  OK   el teléfono está
  PDF en  OK   el teléfono está
  HTML /cv/    OK   sin teléfono
  HTML /cv/en/ OK   sin teléfono
URLS-CV: TODO OK
```

Las URLs no cambian: mismos paths, mismos nombres de PDF.

## 8 · Evidencia de gates

Todos dentro del worktree, con el devShell del flake.

| Comando | Exit | Resultado |
|---|---|---|
| `just cv` | 0 | Golden ES/EN OK · dos compilaciones por idioma con bytes idénticos · `sin cambios` · lock 17 entradas verificado |
| `just cv-ats` | 0 | 12 bloques OK por idioma (incluye teléfono fuera del HTML y paridad web/PDF) |
| `just telefono` | 0 | 12 páginas en `dist/`, sin el número en HTML, sitemap ni `_headers` |
| `just build` | 0 | Nuxt/Nitro construye |
| `nix develop -c just ci` | 0 | 551/551 pruebas · lint (2 avisos preexistentes) · typecheck · gitleaks sin fugas · build · teléfono · metadatos 11 páginas · `audit` advisory (127 vulnerabilidades del árbol de dependencias) |
| `nix develop -c just recorrido` | **1** | **Rojo**, en una comprobación ajena: `firefox miniaturas … NO CARGAN /miniaturas/oc-diagdoc.webp`. Ver §9 |
| `git diff --check` | 0 | Sin espacios sobrantes |

`just probar` suelto: 551 pruebas, 551 pasan (el mismo número que dentro de `ci`).

## 9 · El rojo del recorrido, clasificado

Dos corridas del recorrido completo en este árbol salieron rojas por lo mismo:
`firefox miniaturas … NO CARGAN /miniaturas/oc-diagdoc.webp`. En la MISMA corrida,
Chromium dio `OK` en esa línea. El teléfono del CV dio `OK` en las dos corridas y
en los dos motores.

No se declara verde. La investigación:

- La imagen es idéntica a la de la base (`sha256 99d2391d…`) y carga bien suelta
  en Firefox (`{carga: load, ancho: 1068, alto: 668}`).
- Repitiendo el patrón EXACTO del recorrido (scroll al fondo + carrera de 5 s con
  `onload`), 5 repeticiones contra este `dist`: 1 pasa / 4 vencen; contra el
  `dist` de la BASE (`db7f389`, construido en copia): 2 pasan / 3 vencen. Es la
  misma inestabilidad en los dos árboles.
- Una corrida completa del recorrido en la base salió verde, y otra en este árbol
  salió roja: el resultado depende de una carrera (la hidratación de Nuxt puede
  reemplazar el `<img>` al que la comprobación le colgó el `onload`), no de este
  issue. El diff de CV-17 no toca miniaturas, portafolio ni imágenes.

Lo honesto: el gate del recorrido es inestable por una comprobación previa a este
issue; no se atribuye a CV-17 y tampoco se esconde. El arreglo (escuchar sobre el
elemento vivo o esperar la hidratación antes de medir) es de otro issue.

## 10 · Mutaciones (en copia)

Sobre copias desechables en `/tmp/opencode/cv17-mut*`, nunca sobre el árbol
entregado. Primero el control de la copia intacta.

| Mutación | Qué se cambió | Control | Resultado |
|---|---|---|---|
| A · borrar un PDF | `dist/cv/enerby-cv-en.pdf` fuera | exit 0 | **exit 1**: `/cv/enerby-cv-en.pdf MAL HTTP 404` y `PDF en MAL no se pudo descargar` |
| B · teléfono en el HTML | `<p>+52 867 272 8017</p>` inyectado en `dist/cv/index.html` | exit 0 | **exit 1**: `ni en el HTML, ni en un <script> MAL VOLVIÓ EN dist/cv/index.html` |
| C · referencia a cv.mjs | `node verificacion/cv.mjs` de vuelta en la receta `cv` | exit 0 | **exit 1**: `el justfile vuelve a llamar al generador de Playwright` |
| D · cv.mjs recreado | `verificacion/cv.mjs` con una línea | exit 0 | **exit 1**: `reapareció el generador de PDF por navegador` |

## 11 · Límites

- El recorrido no se declara verde (§9). La corrida completa en la base sí salió
  verde una vez; el patrón aislado demuestra que también la base es inestable ahí.
- `pruebas/telefono.test.ts` extrae el PDF con `pdftotext`: poppler viene del
  devShell del flake. Fuera de `nix develop` la prueba falla nombrando la
  herramienta, no se salta en silencio.
- Los PDF de `public/cv/` no cambiaron de bytes: la promoción verificada dijo
  «sin cambios». No se forzó una reescritura artificial (`just cv-lock`) porque
  rebasaría el lock sin motivo y produciría ruido, no frescura.
- `?imprimir=1` se conserva (§3). Sus menciones históricas en archivos fuera de
  la propiedad de este issue no se tocaron.
- La caché del bundle de Tectonic no vive en este worktree: se usó la del usuario
  vía `XDG_CACHE_HOME`. El digest es el que el lock declara.
- `just ci` deja 2 avisos de biome preexistentes (`metadatos.mjs`, `texto.test.ts`)
  y `audit` es advisory por diseño: no son fallos nuevos de este issue.
