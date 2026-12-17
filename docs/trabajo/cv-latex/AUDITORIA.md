# AUDITORÍA · la feature cv-latex contra sus propios gates

- **Issue:** #55 (CV-19) · **Rama:** `cv/CV-19-auditoria` · **Modelo:** SubQ Savant 1.4
- **Worktree:** `enerby.dev-worktrees/cv-latex/CV-19` (único árbol tocado)
- **Base auditada:** `f2a2aeac0ce2a01bb1b3ca54fee5a8cd7e93c741` (CV-18 integrado en `feature/cv-latex`)
- **HEAD final:** el commit de esta rama que contiene este informe (un commit sobre la base)
- **Fecha:** 17/12/2026 · **Alcance:** auditoría adversarial de `origin/main...feature/cv-latex`
- **Regla:** nada se declara verde si no se midió. Lo que no se pudo reproducir
  está en §8 como **NO VERIFICADO**, no como pasado.

## 1 · Metodología

1. **Gates desde limpio** en este worktree (`git status` vacío al empezar):
   `just ci`, `just cv-verificar`, `just cv-mutaciones`, `just build`,
   `just recorrido-servido`, `actionlint` sobre todos los YAML, `gitleaks` con
   `bin/gitleaks.toml` y `git diff --check`.
2. **Determinismo**: dos compilaciones limpias en directorios distintos con
   `TZ` distinta y comparación de la salida semántica; segunda regeneración sin
   diff; manipulación del lock; PDF ausente; `SOURCE_DATE_EPOCH`.
3. **Auditoría estática de los workflows**: permisos por job, escritura en PR,
   disparadores frente a salidas generadas, secretos, acciones fijadas,
   restore/save, timeouts.
4. **Riesgos residuales**: cada uno se intentó reproducir; si se pudo cerrar,
   se cerró con su mutación; si no, queda documentado con la prueba.
5. **Inyección de defectos por clase en COPIAS** (`/tmp/opencode/cv19/*`):
   contenido, ocultación, lock, workflow, traducción y secreto; se comprueba
   qué gate específico lo caza y no se toca el árbol real.

**Entorno.** La caché de Tectonic de este worktree se sembró desde la caché de
la máquina (`~/.cache/tectonic`, bundle `6ffe0558…`); en esta sesión no se
descargó bundle. El `nix develop` de este flake avisa «mkdir: cannot create
directory /workspace» en esta máquina (el `shellHook` asume `/workspace`); no
afecta al gate y se midió corriendo igualmente.

## 2 · Gates desde limpio

Mediciones iniciales en la base `f2a2aea`, worktree sin cambios antes de la
primera corrida.

| Comando | Exit | Duración | Evidencia |
| --- | --- | --- | --- |
| `nix develop -c just ci` | 0 | 245,4 s | 593 pruebas, 0 fallos · `estilos: sin sintaxis obsoleta` · gitleaks `no leaks found` · `audit` advisory (ver H5) |
| `nix develop -c just cv-verificar` | 0 | 113,9 s | 346 pruebas, 0 fallos (63 suites) |
| `nix develop -c just cv-mutaciones --json build/cv-mutaciones.json` | 0 | 180,6 s | **17/17 DETECTADAS · 0 NO EJECUTADAS · 0 NO DETECTADAS** |
| `nix develop -c just build` | 0 | 102,7 s | `✨ Build complete!` · `dist/_headers`, `_redirects` |
| `nix develop -c just recorrido-servido` | 0 | 320,0 s | `RECORRIDO: TODO OK` · puerto 8099 liberado |
| `nix develop -c actionlint .github/workflows/*.yml` | 0 | 19,3 s | sin salida |
| `gitleaks git . --config bin/gitleaks.toml --no-banner --redact` | 0 | 3,4 s | 159 commits · `no leaks found` |
| `git diff --check` | 0 | 0,01 s | sin salida |

Re-corrida final sobre el HEAD de la rama (el commit que contiene este
informe):

| Comando | Exit | Evidencia |
| --- | --- | --- |
| `just cv-verificar` | 0 | 346 pruebas, 0 fallos (64,3 s) |
| `just cv-mutaciones` | 0 | 17/17 DETECTADAS · 0 NO EJECUTADAS · 0 NO DETECTADAS (102,8 s) |
| `actionlint .github/workflows/*.yml` | 0 | sin salida |
| `git diff --check` | 0 | sin salida |
| `just ci` | **1** | todo verde (595 pruebas, 0 fallos) hasta `secretos`, que sale 1: ver abajo |

**`just ci` no puede quedar verde TOTAL en este worktree compartido mientras
exista el commit rechazado.** El escaneo por defecto (`gitleaks git .`, alcance
`--all`) ve **161 commits y 1 fuga**: el commit RECHAZADO `02133bb`, que sigue
vivo porque el worktree de evaluación `CV-19-eval` lo tiene como HEAD detached.
Ese commit no es alcanzable desde la rama:

- `gitleaks git . --log-opts="cv/CV-19-auditoria" …` → **154 commits, 0 fugas**;
- en un **clon limpio** del repositorio → **156 commits, 0 fugas**.

No toqué `CV-19-eval`: está fuera del worktree asignado. Cuando su HEAD se mueva
al commit corregido (o se elimine ese worktree), el escaneo por defecto queda sin
fugas; el contenido del HEAD actual ya no contiene ninguna. Las duraciones son
de esta máquina y de esta sesión; GATES.md ya dice que son orden de magnitud, no
promesa.

## 3 · Determinismo

### 3.1 Dos compilaciones limpias en directorios distintos con TZ distinta

Copia del árbol `git archive HEAD` a `/tmp/opencode/cv19/det-a` y `det-b`, con la
caché copiada. En cada copia `just cv-lock` (fuerza reescritura del lock) bajo
una TZ distinta:

| Directorio | TZ | Exit | Compilación interna |
| --- | --- | --- | --- |
| det-a | `UTC` | 0 (40,7 s) | es/en: dos directorios distintos → bytes idénticos |
| det-b | `Pacific/Kiritimati` | 0 (40,2 s) | es/en: dos directorios distintos → bytes idénticos |

Comparación de los lock resultantes:

| Idioma | Hash semántico | Hash del PDF |
| --- | --- | --- |
| es | `7c4753fb095e249c…` en A y en B → **IGUAL** | `c733cc74478bca66…` → **IGUAL** |
| en | `83425ae2389b761b…` en A y en B → **IGUAL** | `8f7bebeb9cf7b216…` → **IGUAL** |

`pdf.entradas`, las entradas de traducción, páginas (3) y epoch (1735689600)
coinciden también. El `TZ: 'UTC'` que `compilar()` fija para Tectonic y el
`SOURCE_DATE_EPOCH` explícito hacen que la TZ del proceso exterior no se filtre.

### 3.2 Segunda regeneración sin diff

`TZ=Asia/Tokyo just cv-pdf` en det-a (ya con lock): exit 0,
`cv-pdf: sin cambios · no se toca public/cv ni el lock`; `sha256sum -c` del lock
y de los dos PDF: las tres sumas coinciden.

### 3.3 Manipulación del lock y PDF ausente

En det-a, con el lock bueno respaldado (cada caso se restaura y el control final
vuelve a verde):

| Inyección | Exit | Mensaje |
| --- | --- | --- |
| `pdf.salidas.es.pdf` cambiado | 1 | `cv-lock-verificar: pdf: el PDF de «es» no corresponde al del lock (public/cv/enerby-cv-es.pdf)` |
| una entrada de `pdf.entradas` cambiada | 1 | `cv-lock-verificar: pdf: la entrada «app/cv/modelo.ts» no corresponde (fuentes 7753e760bcc8…, lock 0753e760bcc8…)` |
| `public/cv/enerby-cv-es.pdf` ausente | 1 | `cv-lock-verificar: pdf: falta el PDF de «es» (public/cv/enerby-cv-es.pdf)` |
| `SOURCE_DATE_EPOCH=1234567890` | 1 | `pdf: SOURCE_DATE_EPOCH=1234567890 no coincide con el epoch del lock (1735689600)` |
| `SOURCE_DATE_EPOCH=1735689600` | 0 | `OK · 17 entradas · epoch 1735689600` |
| control final sin manipular | 0 | `OK · 17 entradas` |

## 4 · Auditoría estática de los workflows

| Aspecto | Resultado medido |
| --- | --- |
| Permisos por job (cv.yml) | global `contents: read`; `tex`, `verificar`, `paridad`, `traduccion` declaran `contents: read`; `regenerar` es el ÚNICO con `contents: write` + `pull-requests: write` y corre solo por `workflow_dispatch` en `cv-regeneracion` |
| Escritura en PR | ninguna: los jobs de PR son read y la guarda `permisos-pr` lo exige (mutación incluida) |
| Disparadores sin salidas generadas | `pull_request` solo en `feature/cv-latex` y `develop`; los paths excluyen `content/cv/en.json`, `content/cv/*lock*.json` y `public/cv/**` (la guarda deriva las entradas del lock real) |
| Secretos | `CV_TRADUCCION_API_KEY` solo en el job `traduccion`, dentro del Environment `cv-traduccion`, que no compila; `env:` global sin secretos; `CLICKUP_TOKEN`/`METHODOS_REVISOR_*` solo en los workflows a los que sirven |
| Acciones fijadas | **cv.yml: 100 % por SHA** (la guarda lo comprueba). **Otros workflows: NO** (H1) |
| restore/save | clave exacta `tectonic-<os>-<hash flake.lock>-<digest del lock>-b2`; **ningún workflow DECLARA `restore-keys`** (el grep solo encuentra los 3 comentarios de cv.yml que lo prohíben); `save` con `if: cache-hit != 'true'` y DESPUÉS de reparar; ver §6.3 |
| Timeouts | `tex` 40 (pasos 25 y 15), `verificar` 45 (paso 40), `paridad` 30, `traduccion` 15, `regenerar` 60 (paso 40). Ningún paso supera a su job (guarda `limites`) |
| Cobertura de permisos por workflow | a nivel de workflow: `ci.yml`, `cv.yml`, `miniaturas.yml`; solo a nivel de job: `release-a-tareas.yml`; en ningún nivel: `sync-cu.yml` y `ci-en-rojo.yml` (H3) |

## 5 · Defectos inyectados por clase (en COPIA)

| Clase | Inyección | Gate que lo caza | Exit | Mensaje |
| --- | --- | --- | --- | --- |
| Contenido | `content/cv/es.json`: `nombre: 12345` | `just cv-tex` | 1 | `CV_TEX_SIN_CLASIFICAR en nombre` (+ aviso de clave desconocida) |
| Ocultación | `cvtinta` de `#14181A` a `#FFFFFF` en `plantilla.ts` | `just cv-tex` (golden) y, forzando promoción con `cv-lock`, `just cv-ats --sin-html` | 1 y 1 | golden difiere; `texto visible MAL 29 caracteres casi blancos (p. ej. #ffffff)` en ES y EN |
| Lock | los tres casos de §3.3 | `just cv-lock-verificar` | 1 | ver §3.3 |
| Workflow | `restore-keys` en la caché de Tectonic | `pruebas/cv-workflow.test.ts` | 4 fallos | `la caché de Tectonic tiene restore-keys…` |
| Workflow | `contents: write` en el job de PR `verificar` | `pruebas/cv-workflow.test.ts` | 3 fallos | regla `permisos-pr`: «el job «verificar» pide escritura y no es la regeneración manual» |
| Traducción | desactivar el rechazo del ES idéntico (`if (false)`) | `pruebas/cv-traduccion-pipeline.test.ts` | 1 fallo | `rechaza el ES idéntico, aunque cambie espacios y mayúsculas` |
| Secreto | una clave `AKIA` sintética (16 caracteres aleatorios; el valor no se transcribe) en un directorio suelto | `gitleaks dir … --config bin/gitleaks.toml` | 1 | `leaks found: 1` |
| Secreto | lo anterior + `sb_secret_` + 32 caracteres | `gitleaks dir … --config bin/gitleaks.toml` | 1 | `leaks found: 2` |

La cifra de fugas depende de qué se siembre: **1** con la clave AKIA sola y
**2** cuando se añade la de Supabase; ambas se midieron con valores fijos. La
clave de ejemplo canónica de AWS no dispara: la allowlist `.+EXAMPLE$` del
catálogo por defecto de gitleaks la silencia (H7).

## 6 · Riesgos residuales: cierre o prueba

### 6.1 Suelo de OBLIGATORIAS (>= 15) · **CERRADO**

- **Reproducción (antes):** en una copia se quitó `panel-acepta-en` de
  `MUTACIONES` **y** de `OBLIGATORIAS`; `pruebas/cv-mutaciones.test.ts` dio
  **5/5 en verde**. El suelo de 15 sobre 17 dejaba retirar dos sin ruido.
- **Cierre:** el suelo pasa a **17** en `pruebas/cv-mutaciones.test.ts` (el
  número actual; añadir mutaciones no lo baja). En la misma copia mutada, con el
  suelo nuevo: **4 pass · 1 fail** con
  `AssertionError: el suelo de mutaciones obligatorias no puede encoger (hoy: 17)`.
- No se toca la matriz de producto: la guarda vive en la prueba barata.

### 6.2 Condición y cortocircuito de `cv-cache-reparar` · **CERRADO**

- La receta consulta `cv-cache` antes de purgar y corta con `exit 0` si está
  completa. Consultar sin cortar no sirve: la receta imprimiría «no se toca» y
  seguiría hasta purgar. Las guardas previas no comprobaban ni una cosa ni la
  otra.
- **Cierre:** `problemasDeReparacion` en `pruebas/gobierno.test.ts` exige (a)
  `if just cv-cache` ANTES de la purga y (b) un `exit 0` entre la condición y la
  purga, con sus mutaciones en memoria.
- **Evidencia:** en copias del árbol real, con el justfile mutado:
  - `if just cv-cache` → `if false`: **2 fallos**,
    `'no consulta cv-cache antes de reparar'`.
  - quitar el `exit 0` del `if`: **2 fallos**,
    `'consulta cv-cache pero no cortocircuita (falta exit 0 antes de purgar)'`.
  - árbol real: `pruebas/gobierno.test.ts` **24/24 en verde**.

### 6.3 Carrera de `save` entre tex/verificar · **DOCUMENTADO (no medible aquí)**

Los jobs `tex`, `verificar` y `regenerar` comparten la MISMA clave. En un run,
varios pueden errarle al restore y tratar de guardar a la vez. Revisado el
código de `actions/cache` **en el SHA fijado**
(`0057852bfaa89a56745cba8c7296529d2fc39830`, `src/saveImpl.ts`): el guardado
envuelve todo en `try/catch` y un fallo se registra con `logWarning`, no tumba
el paso. Además `saveCache` devuelve `-1` si la clave ya existe y solo informa.
Conclusión: la carrera puede duplicar descarga/subida, no pone rojo el job. La
corrida real en un runner queda **NO VERIFICADA** (§8).

### 6.4 Sonda parcial de `cv-cache` · **DOCUMENTADO con prueba**

La sonda es `\documentclass[10pt,a4paper]{article}` + `ok`; la marca la escribe
`cv-prefetch` tras verificar los documentos reales. Si una caché restaurada
pierde un paquete que el CV usa y la sonda no, `cv-cache` miente:

- En una copia con marca válida se borró `fontspec.sty` del bundle:
  `just cv-cache` → **exit 0**, `cv-cache: completa y compila (6ffe0558…)`.
- El mismo árbol: `just cv-pdf` → **exit 1**,
  `! LaTeX Error: File 'fontspec.sty' not found.`

No se cierra: haría falta que la sonda compile los documentos reales (duplica
el gate y acopla `cv-cache` al generador). El control primario sigue siendo la
marca + `cv-prefetch`, que sí verifica los tres documentos con `--only-cached`.

### 6.5 `restore-keys` de otros workflows · **CERRADO (ningún workflow lo declara)**

`grep -n 'restore-keys' .github/workflows/*.yml` devuelve **3 líneas, todas
comentarios en cv.yml** que prohíben usarlo. Ningún workflow lo DECLARA: la
caché de Tectonic solo aparece en cv.yml y no lleva `restore-keys`.

### 6.6 Límites de CV-11 (solape/transparencia) · **DOCUMENTADOS con prueba**

- Transparencia: `pruebas/cv-ats.test.ts` · `texto semitransparente: el alfa de
  stext lo delata` (el fixture escribe un `ExtGState` real).
- Solape: `pruebas/cv-ats.test.ts` · `límite: dos textos DISTINTOS solapados no
  se marcan (solo el duplicado exacto)` fija el límite que CV-11-ATS.md §6
  declara. Ambas pasan dentro de los 346 de `cv-verificar`.

### 6.7 Límites de CV-14 (DNS/NODE_ENV) · **DOCUMENTADOS con prueba**

Medido con el módulo real (`app/cv/traduccion/red.ts`):

| Caso | Resultado |
| --- | --- |
| `validarBaseUrl('https://localhost', 'production')` | RECHAZA `CV_TRAD_PROVEEDOR_URL` |
| `validarBaseUrl('https://localhost', 'test')` | ACEPTA |
| `validarBaseUrl('https://localhost', undefined)` | ACEPTA (sin NODE_ENV no hay frontera) |
| `localtest.me` (resuelve a `::1` según `getent hosts`) en `production` | ACEPTA: no se hace DNS |
| `esIpPrivada('127.0.0.1')` / `esIpPrivada('localtest.me')` | `true` / `false` |

Confirma lo que CV-14-PROVEEDOR.md §11 dice: la lista es de IP literales y
`NODE_ENV` es un aviso, no una frontera.

### 6.8 Límites de CV-15 (deriva de orden / atomicidad) · **DOCUMENTADOS con prueba**

- Deriva de orden: `pruebas/cv-traduccion-pipeline.test.ts` ·
  `intercambiar viñetas DENTRO de la misma lista no reescribe (deriva de orden)`.
- Atomicidad por archivo, no en pareja: con un `fs` inyectado que falla en el
  SEGUNDO `rename`, tras el fallo quedó `en.json = "nuevo EN"` y
  `lock.json = "viejo LOCK"` (par inconsistente). Es exactamente el hueco que
  CV-15-PIPELINE.md §11 declara; ningún orden lo evita sin diario.
- La detección posterior existe: la prueba `con el EN editado (textoFinal ≠
  textoEn)` exige que el plan bloquee con `hojas neutras desfasadas`.

### 6.9 Límites de CV-16 (interfaz duplicada / estado al cargar) · **DOCUMENTADOS**

- Interfaz no duplicada: `pruebas/panel-en.test.ts` · `sin un solo control de
  escritura dentro del bloque` y `el editor ES y el bloque EN son excluyentes`;
  `contenido.get calcula el plan real y sirve el EN crudo aparte`. La mutación
  `panel-acepta-en` se detecta en la matriz.
- Estado al cargar: el límite declarado (si el lock cambia con el panel abierto,
  la vista queda vieja hasta recargar) no se puede medir sin navegador:
  **NO VERIFICADO** (§8).

## 7 · Hallazgos por severidad

### Media

- **H1 · Acciones sin fijar por SHA fuera de cv.yml.** `ci.yml`
  (`actions/checkout@v4`, `…/gate@main`, `nix-installer-action@main`,
  `magic-nix-cache-action@main`, `…/veredicto@main`), `miniaturas.yml`
  (`checkout@v4`, `pnpm/action-setup@v4`, `setup-node@v4`), `sync-cu.yml`,
  `release-a-tareas.yml` y `ci-en-rojo.yml` (`sync-cu@main`). Una etiqueta o
  rama se puede mover: es riesgo de suministro. `cv.yml` sí está 100 % fijado y
  con guarda. Fuera de la propiedad de CV-19: se reporta, no se toca.
- **H2 · `ci.yml` concede `pull-requests: write` a nivel de workflow.** Está
  justificado para la acción `veredicto` (ADR-0013), pero lo hereda también el
  job `recorrido`, que solo sirve `dist/` y recorre. El mínimo sería por job.
  No se toca.

### Baja

- **H3 · Permisos no declarados en todos los workflows.** Sin bloque
  `permissions` en ningún nivel: `sync-cu.yml` y `ci-en-rojo.yml`. Solo a nivel
  de job (no de workflow): `release-a-tareas.yml` (el job `avisar` declara
  `contents: read` e `issues: write`). Quedan al default del repositorio lo que
  no declaran. Fuera de alcance.
- **H4 · La sonda de `cv-cache` no es completa** (§6.4): marca sí, sonda es
  segunda línea. Documentado, no cerrado.

### Informativa

- **H5 · `pnpm audit` (advisory por diseño):** 127 vulnerabilidades en
  dependencias transitivas de desarrollo (16 low, 49 moderate, 57 high,
  5 critical). No tumba `ci`, como GATES.md declara.
- **H6 · Saves duplicados de la caché de Tectonic:** no fallan (§6.3), pero
  cuestan una descarga/subida de más.
- **H7 · gitleaks y las claves de ejemplo de AWS.** La allowlist del catálogo
  por defecto de gitleaks 8.30.1 contiene `.+EXAMPLE$`, que silencia cualquier
  secreto cuyo valor acabe en `EXAMPLE` (la clave canónica de AWS incluida).
  Comprobado así: `strings $(which gitleaks) | grep -F EXAMPLE` imprime
  `'''.+EXAMPLE$'''`, y una `AKIA` aleatoria SÍ se detecta mientras que la de
  ejemplo no. No es un defecto de este repositorio; se documenta para que nadie
  confunda «no saltó» con «no es un secreto».

## 8 · NO VERIFICADOS

- **El workflow en un runner real de GitHub.** No se ejecutó en GitHub; se
  validó con `actionlint` y guardas estáticas. La corrida real (caché, restore,
  save) no se midió.
- **La carrera restore/save en un runner real** (§6.3 se apoya en el código del
  SHA fijado, no en una corrida).
- **El smoke del proveedor real de traducción.** Sin credenciales ni red al
  proveedor: solo pruebas contra el servidor local que imita el protocolo.
- **La protección de los Environments** (revisores, `deployment branches`) y
  **Cloudflare Access**: configuración de GitHub/Cloudflare, no del árbol.
- **El estado del panel EN tras cambiar el lock con el panel abierto** (§6.9):
  necesita navegador.
- **`miniaturas.yml`**: no se ejecutó en esta auditoría (necesita navegador y
  `dist/`); las capturas Playwright son un flake conocido que se omite aquí, no
  se declara verde.
- **`just ci` en verde TOTAL en este worktree compartido:** sale 1 en
  `secretos` por el commit rechazado que `CV-19-eval` mantiene en HEAD (§2);
  acotado a la rama (154 commits) y en un clon limpio (156) el escaneo da
  0 fugas.
- **gitleaks sobre el historial remoto completo:** se escaneó este clon, no el
  remoto.
- **La caché de Tectonic tal como la tendrá el runner:** aquí se sembró de la
  máquina.

## 9 · Cambios hechos por esta auditoría

| Archivo | Cambio | Prueba |
| --- | --- | --- |
| `pruebas/cv-mutaciones.test.ts` | suelo de OBLIGATORIAS 15 → 17 (§6.1) | quitar de ambas listas → rojo |
| `pruebas/gobierno.test.ts` | guarda de la condición y del cortocircuito de `cv-cache-reparar` (§6.2) | `if false` y quitar `exit 0` → rojo |
| `docs/trabajo/cv-latex/AUDITORIA.md` | este informe | — |

No se tocó ningún archivo de producto (`app/cv/**`, `content/cv/**`,
`verificacion/**`, `server/**`, panel, justfile, workflow). Después de los
cambios, las pruebas afectadas se volvieron a correr: `just cv-pruebas` (346,
0 fallos) y `just probar` (595, 0 fallos).

**Incidente de esta misma auditoría (B1).** La primera versión de este informe
incluía, como ejemplo de la prueba de secretos, una clave AKIA completa. El
gate de secretos la cazó en el commit: era una fuga real en el historial, no un
falso positivo. Se sustituyó por texto redactado (`AKIA…REDACTADA`) y el commit
local se rehízo para que la cadena no quede en el historial; no se hizo push. La
lección queda escrita: un ejemplo de la prueba de secretos también es un
secreto.