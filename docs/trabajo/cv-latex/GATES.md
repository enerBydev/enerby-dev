# GATES · Qué corre en cada gate del CV y la matriz de mutaciones

- **Issue:** #54 · **Rama:** `cv/CV-18-gates` → `feature/cv-latex`
- **Base:** `d46b81d3e36fdcafb9bd7dc7b7aed9088c30b6dd` (CV-17 integrado)
- **Modelo:** SubQ Savant 1.4
- **Depende de:** CV-17

Este documento es el mapa de los gates consolidados: qué corre en cada verbo,
cuánto tarda medido, qué queda fuera a propósito y la matriz de mutaciones con
su resultado real. El detalle de cada verificador vive en su documento
(CV-02, CV-08, CV-10, CV-11, CV-12, CV-14, CV-15, CV-16).

## 1 · Dos niveles: barato y completo

| Verbo | Qué corre | Qué NO corre | Cuándo |
| --- | --- | --- | --- |
| `just ci` | `instalar`, `lint`, `estilos`, `typecheck`, `probar` (TODAS las pruebas puras, CV incluidas), `secretos`, `build`, `telefono`, `metadatos`, `audit` | compilación LaTeX, ATS sobre los PDF, paridad web/PDF, mutaciones | en cada commit y en el CI de cada PR |
| `just cv-verificar` | `cv-tex`, `cv-tex-en`, `cv-pdf`, `cv-ats`, `cv-lock-verificar`, `cv-pruebas` | lint, tipos y build del sitio, mutaciones, corpus adversarial | antes de subir un cambio del CV y en el job de PR del workflow `cv.yml` |
| `just cv-mutaciones` | la matriz completa, en copias temporales | nada del producto: mide que cada control pueda ponerse rojo | antes de integrar la campaña, a mano |
| `just cv-prefetch` | bootstrap del índice si está vacío, precarga con red los documentos reales (CV, plantilla y corpus), los exige con `--only-cached` y escribe la marca `COMPLETO` | no es un gate del producto: prepara/repara la caché | lo llaman los workflows si `just cv-cache` dice que la marca falta o no coincide; a mano para repararla |
| `just cv-cache-reparar` | si `cv-cache` falla, purga `.cache/tectonic` y prefetchea; al final exige la marca | no decide sobre el producto | lo ejecutan los jobs que compilan, entre el restore y el save |
| `just recorrido-servido` | sirve `dist/` en :8099 y corre el recorrido (dos motores) | no compila el CV ni necesita Tectonic | job `recorrido` de `ci.yml`; local desde `antes-de-subir` |

`antes-de-subir` es `ci cableado cv-verificar`: el gate barato primero y el
completo después. `cv-verificar` **no** está dentro de `ci` a propósito: compila
TeX dos veces y lee los PDF con dos motores (minutos), y meterlo en cada commit
haría que se saltara el barato.

En el workflow `.github/workflows/cv.yml`, el job de PR `verificar` ejecuta
`just cv-verificar` (un solo verbo, la misma receta que en local) y el job
`paridad` construye `dist/` y corre `just cv-ats` con la comparación web/PDF.
El job `tex` conserva el corpus adversarial (CV-08) y los PNG por página.
El job `recorrido` de `ci.yml` ejecuta `just antes-de-subir`, así que también
compila el CV y también necesita la caché de Tectonic (ver §5).

Dos matices que se ven en la tabla de duraciones:

- `cv-ats` compara con la web **solo si existe `dist/`**. En `cv-verificar`
  aislado (sin build) se salta la paridad y lo dice; en `antes-de-subir` sí corre
  porque `ci` acaba de construir `dist/`. La paridad del workflow tiene su
  propio job porque necesita el build de Nuxt.
- `cv-pruebas` corre los `pruebas/cv-*.test.ts` con el runner de Node y un glob
  que se exige NO vacío. `cv-tex-seguridad.test.ts` entra, pero sin
  `CV_TEX_SEGURIDAD=1` no compila el corpus: el corpus adversarial es la receta
  `cv-tex-seguridad`, que el job `tex` ejecuta.

## 2 · Comandos y duraciones medidas

Máquina: Pop!_OS 22.04 (Linux x86_64), `nix develop` del flake, 17/12/2026.
Toolchain del flake: node 22.23.2, Tectonic 0.17.0, qpdf 12.3.2, mupdf 1.27.2,
poppler 26.06.0, actionlint 1.7.12, biome 2.5.9.

La caché del bundle de Tectonic del árbol de trabajo se sembró desde la caché
de la máquina (`~/.cache/tectonic`), sin red. En el rediseño de esta ronda sí se
midió con red real (una copia descargó el bundle para demostrar la recuperación
de una caché corrupta) y sin red simulada (proxy sin salida). Tectonic corre con
`--only-cached`; si la caché falta, el gate falla y lo dice, no se declara
verde.

Los tiempos son de pared e incluyen el arranque de `nix develop` (~2–3 s)
donde se usó; la primera invocación de una sesión es más lenta (arranque en
frío), por eso `cv-tex` se repitió en caliente. Son de esta máquina: sirven de
orden de magnitud, no de promesa.

| Comando | Resultado | Duración |
| --- | --- | --- |
| `just ci` | exit 0 (audit advisory: CVEs avisan, no tumban) | 3m29s–4m12s (cinco corridas) |
| `just cv-verificar` | exit 0 · 346 pruebas, 0 fallos | 2m22s (caliente) · 2m57s (primer run) |
| `just cv-tex` | exit 0 · golden OK | 5,1s |
| `just cv-tex-en` | exit 0 · golden OK | 4,0s |
| `just cv-pdf` | exit 0 · dos compilaciones idénticas · sin cambios | 44,4s |
| `just cv-ats --sin-html` | exit 0 · `CV-ATS: todo en orden` | 7,5s |
| `just cv-lock-verificar` | exit 0 · 17 entradas · bundle `6ffe0558…` | 4,8s |
| `just cv-mutaciones` | exit 0 · 17/17 DETECTADAS · 0 NO EJECUTADAS | 1m24s–3m25s según carga |
| `actionlint .github/workflows/cv.yml .github/workflows/ci.yml` | exit 0 | 20,4s |
| `just cv-prefetch` (caché ya completa, sin red) | exit 0 · los tres documentos compilan con `--only-cached` | 4m04s |
| `just cv-prefetch` (copia SIN `.cache`, con red) | exit 0 · bootstrap + prefetch + verificación; después `cv-cache` dice completa | 2m52s |
| `just cv-cache-reparar` (copia con caché corrupta, con red) | exit 0 · purga + prefetch + marca; `cv-cache` queda completa | 4m58s |
| `just cv-cache-reparar` (sin red, proxy sin salida) | 101 · «this bundle isn't cached, and we couldn't get it from the internet» | rápido |
| `just recorrido-servido` (incluye instalar y build) | exit 0 · `RECORRIDO: TODO OK` | 4m57s |
| `git diff --check` | exit 0 | 0,01s |

El desglose interno de `cv-verificar` (346 pruebas) lo resume el runner:
63,1 s de pruebas, más la compilación TeX/PDF, ATS y lock.

## 3 · La matriz de mutaciones

`just cv-mutaciones` ejecuta `verificacion/cv-mutaciones.mjs`. Por cada
mutación, en una **copia temporal** del repositorio (nunca el árbol real):

1. corre el gate **sin mutar** y exige que esté verde (control);
2. aplica la mutación: el texto a cambiar tiene que aparecer **exactamente una
   vez**;
3. vuelve a correr el gate y exige que se ponga **rojo nombrando la prueba
   concreta** que se esperaba.

El veredicto solo puede ser `DETECTADA`. `NO EJECUTADA` (no se pudo aplicar, o
el control no estaba verde) y `NO DETECTADA` (siguió verde, o se puso rojo por
otro motivo) hacen que la matriz salga con exit 1: no se cuentan como verdes.
No hay `|| true` ni `continue-on-error`.

Las 17 mutaciones están declaradas en `OBLIGATORIAS` y
`pruebas/cv-mutaciones.test.ts` lo protege en las dos direcciones: una
obligatoria que falte en la matriz pone rojo, y una mutación declarada que no
esté en `OBLIGATORIAS` también (borrarla no puede pasar inadvertido). La misma
prueba exige que el texto de cada mutación exista hoy una sola vez.

Resultado real del 17/12/2026 (informe completo en
`build/cv-mutaciones.json`, no versionado):

| Mutación | Defecto simulado | Gate | Control | Mutada | Veredicto |
| --- | --- | --- | --- | --- | --- |
| `tex-escape` | una llave de dato deja de escaparse | `pruebas/cv-tex.test.ts` | 6.3s | 4.3s | DETECTADA |
| `url-javascript` | `javascript:` entra en la lista blanca de URI | `pruebas/cv-tex.test.ts` | 6.3s | 5.0s | DETECTADA |
| `texto-blanco` | el umbral de casi-blanco se desactiva | `pruebas/cv-ats.test.ts` | 18.7s | 15.6s | DETECTADA |
| `fuente-sin-embeber` | el ATS deja de exigir fuentes embebidas | `pruebas/cv-ats.test.ts` | 18.7s | 22.5s | DETECTADA |
| `seccion-desordenada` | el ATS deja de mirar el orden de secciones | `pruebas/cv-ats.test.ts` | 18.7s | 15.3s | DETECTADA |
| `telefono-html` | el teléfono puede colarse en el HTML indexable | `pruebas/cv-ats.test.ts` | 18.7s | 8.0s | DETECTADA |
| `telefono-ausente-pdf` | el teléfono deja de comprobarse en el PDF | `pruebas/cv-ats.test.ts` | 18.7s | 6.3s | DETECTADA |
| `lock-manipulado` | un hash del lock no corresponde con el EN | `verificacion/cv-datos.ts verificar` | 0.2s | 0.3s | DETECTADA |
| `traduccion-devuelve-es` | se desactiva el rechazo del ES como traducción | `pruebas/cv-traduccion-proveedor.test.ts` | 1.4s | 1.1s | DETECTADA |
| `placeholder-perdido` | los tokens invariantes dejan de compararse | `pruebas/cv-traduccion-pipeline.test.ts` | 17.0s | 15.2s | DETECTADA |
| `politica-sin-clasificar` | una hoja se queda sin entrada en la política | `pruebas/cv-traduccion-pipeline.test.ts` | 17.0s | 11.7s | DETECTADA |
| `workflow-push-main` | el push de la regeneración apunta a `main` | `pruebas/cv-workflow.test.ts` | 2.4s | 3.8s | DETECTADA |
| `workflow-contents-write-pr` | un job de PR pide `contents: write` | `pruebas/cv-workflow.test.ts` | 2.4s | 3.4s | DETECTADA |
| `workflow-path-generado` | los paths vigilan una salida propia | `pruebas/cv-workflow.test.ts` | 2.4s | 1.6s | DETECTADA |
| `workflow-gh-pr-edit-main` | la PR se reapunta a `main` tras crearse | `pruebas/cv-workflow.test.ts` | 2.4s | 2.0s | DETECTADA |
| `workflow-reusable` | un job delega en un workflow reutilizable | `pruebas/cv-workflow.test.ts` | 2.4s | 1.7s | DETECTADA |
| `panel-acepta-en` | la pestaña EN vuelve a tener un control de escritura | `pruebas/panel-en.test.ts` | 2.8s | 3.2s | DETECTADA |

**DETECTADAS 17/17 · NO EJECUTADAS 0 · NO DETECTADAS 0.**

El control se mide una vez por gate y se reutiliza: las cinco mutaciones del ATS
comparten el mismo control de `cv-ats.test.ts`.

### Qué NO demuestra la matriz

- **Muta el control o el artefacto, no el PDF real compilado.** Las mutaciones
  del ATS corren sobre los PDF sintéticos de `pruebas/cv-ats.test.ts`; inyectar
  el defecto en el PDF de verdad exigiría recompilar en cada mutación. La
  compilación real la mide `cv-verificar`, no esta matriz.
- **Un gate que cuelga no cuenta como rojo válido.** Hay timeout de 180 s por
  gate, pero además se exige que el rojo nombre la prueba esperada: un cuelgue
  sin ese nombre se informa `NO DETECTADA`.
- **No hay mutaciones del corpus adversarial** (`cv-tex-seguridad`): compilar
  el corpus por mutación multiplicaría el tiempo. Su gate es la receta, y el
  job `tex` del workflow la corre.

## 4 · Hallazgos acumulados, cerrados

### CV-12 · Workflow

| Hallazgo | Cierre |
| --- | --- |
| Los `paths` no cubrían las entradas web que la paridad compara (`app/pages/cv/**`, `HojaCV.vue`, `app/data/cv.ts`, `proyectos.ts`, `og.ts`, `rutas.ts`) | Añadidas al trigger y exigidas por la guarda `paths-web`; mutación `detecta quitar una entrada web de los paths`. |
| Sin guarda para un secreto en el `env:` global | `problemasDeWorkflow` lo marca (`secretos`) y una prueba lo muta: `detecta un secreto en el env global`. |
| Sin guarda para `RAMA: main` | Se recorre el YAML entero: cualquier `RAMA` que valga `main` o `develop` es `escritura-main`; mutación `detecta RAMA: main`. |
| `gh pr edit --base main` no se validaba | Regla nueva en la guarda; mutación `detecta un gh pr edit --base main`. |
| Un workflow reutilizable podía esconder escrituras | Cualquier `uses:` de job se marca (`reusable`); mutación `detecta un job que delega en un workflow reutilizable`. |
| `deployment branches` del Environment sin restringir | No se puede demostrar desde el árbol: se documenta como **requisito** (no opcional) en `CV-12-WORKFLOW.md` §4 y §9, limitado a `develop` (y `feature/cv-latex` durante la campaña). |
| El runner remoto no tenía la caché de Tectonic y `cv-pdf` falló (PR #80) | `actions/cache` + prefetch condicional en cada job que compila (`cv.yml` y `recorrido` de `ci.yml`); guarda `cache` y mutaciones. Ver §5. |
| El prefetch de `cv-hola` dejó una caché parcial y el corpus falló con un `LaTeX Error` críptico | `just cv-prefetch` precarga todos los documentos reales y verifica con `--only-cached`; el corpus distingue ausente/parcial/completa. Ver §5. |
| `cv-prefetch` no arrancaba con la caché vacía (regresión) | Bootstrap con `cv-hola --prefetch` si el índice no tiene `.tar`; marca `COMPLETO` + `cv-cache` para reparar cachés parciales; guarda de dos fases. Ver §5. |
| Una caché restaurada CORRUPTA se reutilizaba (formato truncado) | `cv-cache` sonda con `--only-cached`; `cv-cache-reparar` purga `.cache/tectonic` antes de prefetchear; `restore` exacto sin `restore-keys`; `save` solo tras reparar. Guardas y mutaciones. Ver §5. |
| El job `recorrido` duplicaba el gate del CV y arrastraba Tectonic | `recorrido-servido` (solo sirve `dist/` y recorre); `ci.yml` ejecuta eso y nada más. Guarda `recorrido` con mutaciones. Ver §5. |
| El job `verificar` declaraba 20 min con un paso de 40 | Job a 45 min; guarda `limites` (ningún paso puede superar a su job) y mutación. |

### CV-11 · ATS

| Hallazgo | Cierre |
| --- | --- |
| No había fixture de transparencia (alfa) | El fixture sintético escribe un `ExtGState` real (`/ca`); prueba `texto semitransparente: el alfa de stext lo delata`. |
| El solape solo se medía entre textos idénticos | Es un límite del verificador, no algo que este issue pueda cambiar (no posee `cv-ats.mjs`): se documenta en `CV-11-ATS.md` §6 y una prueba lo fija para que implementarlo obligue a actualizar el documento. |

### CV-14 · Proveedor

| Hallazgo | Cierre |
| --- | --- |
| Faltaban casos de `192.0.0/24`, `100.64/10` y `0.0.0.0/8` | La prueba de política recorre hoy los **13 bloques** de `ipv4NoGlobal` con un valor dentro y el borde vecino fuera, más IPv6 y la IPv4 mapeada. |
| El documento decía «una prueba recorre cada bloque» | Corregido: dice cuántos bloques recorre hoy, que la tabla es manual y que un rango nuevo sin caso se trataría como público. |

## 5 · Incidente · PR #80: el prefetch que el runner no tenía

El PR #80 (HEAD `52b22a3`, job `recorrido` de `ci.yml`) falló de forma
determinista: `antes-de-subir` → `cv-verificar` → `cv-pdf` salió 1 con

```
cv-pdf: no hay bundle de Tectonic en .../.cache/tectonic/bundles/hashes;
ejecuta «just cv-hola --prefetch» o «just cv-pdf --prefetch»
```

No era el flake de miniaturas. `antes-de-subir` pasó a incluir
`cv-verificar`, y el job `recorrido` de `ci.yml` no tenía caché del bundle ni
prefetch. `cv.yml` sí tenía caché, pero su prefetch era incondicional y el job
`verificar` declaraba 20 minutos con un paso de 40: el límite del paso era
inalcanzable.

Lo que se cambió:

- `actions/cache` sobre `.cache/tectonic` en los tres jobs de `cv.yml` que
  compilan y en el job `recorrido` de `ci.yml`, con la MISMA clave
  (`tectonic-<os>-<hash de flake.lock>-b1`) para compartirla en la rama.
  `b1` es la generación del bundle: `flake.lock` cubre el binario de Tectonic,
  no el bundle remoto.
- Prefetch CONDICIONAL (solo si no existe `.cache/tectonic/bundles/hashes`) en
  cada uno de esos jobs. El prefetch solo llena la caché: la compilación
  verificada corre SIN `--prefetch` (`--only-cached`) y sigue siendo la que
  decide. Un prefetch que se comiera el fallo del PDF sería un verde falso.
- Timeouts coherentes: el job `verificar` pasa de 20 a 45 minutos y su paso de
  `cv-verificar` declara 40. El primer run en frío suma instalar (~2 min),
  prefetch (~2–5) y el gate (~15): 45 deja margen, 20 no.
- Guardas estáticas en `pruebas/cv-workflow.test.ts`: todo job que invoque
  `cv-verificar`, `antes-de-subir`, `cv-pdf` o `cv-tex-pdf` sin `--prefetch`
  exige caché y prefetch condicional (se aplica también a `ci.yml`), y ningún
  paso puede declarar más timeout que su job. Cada regla tiene su mutación.

Lo que NO se midió: la corrida remota. `actionlint` valida los dos YAML y las
guardas son estáticas; que el runner de GitHub restaure la caché y pase solo se
verá en el próximo run.

### Segundo incidente · PR #80, la caché parcial

El prefetch mínimo de `cv-hola` creó `bundles/hashes`, pero `cv-hola` compila
`article` 11pt y el CV usa `[10pt,a4paper]`: faltaba `size10.clo` (y paquetes
que el corpus carga). Con el índice presente, `pruebas/cv-tex-seguridad.test.ts`
dejó de saltarse y falló dentro de `just probar` con un `LaTeX Error`
críptico.

Correcciones:

- `just cv-prefetch` precarga los documentos REALES: `cv-pdf --prefetch`,
  `cv-tex-pdf --prefetch` y el corpus con `CV_TEX_SEGURIDAD_PREFETCH=1`; y
  después repite los tres con `--only-cached`, fallando con el documento y el
  archivo que falte (se busca en el log) si la caché no quedó completa.
- El corpus distingue TRES estados: sin `bundles/hashes` → skip visible con el
  motivo; caché completa → corre; caché parcial → error que nombra los
  archivos que faltan y pide `just cv-prefetch` (nunca skip silencioso ni
  `LaTeX Error` críptico).
- La guarda exige `just cv-prefetch` en todo job con caché de Tectonic; volver
  a `cv-hola --prefetch` la pone roja (mutación incluida).

### Tercer incidente · PR #80, `cv-prefetch` no arrancaba con la caché vacía

La reevaluación de `6597fe1` midió que `just cv-prefetch` fallaba con la caché
vacía: `cv-pdf --prefetch` calcula `entornoReal()` antes de compilar y exige un
`.tar` en `bundles/hashes`; los cuatro jobs invocaban `cv-prefetch` justo
cuando no había caché. Era una regresión frente a `cv-hola --prefetch`.

Correcciones:

- `cv-prefetch` hace BOOTSTRAP: si no hay ningún `.tar` en el índice, primero
  `cv-hola --prefetch` (el único paso que parte de cero) y después precarga los
  documentos reales.
- Al terminar escribe `.cache/tectonic/COMPLETO` con el `bundleDigest` que
  declara el lock. `just cv-cache` compara la marca con el lock y los workflows
  deciden con ella (no con `[[ -d bundles/hashes ]]`): una caché parcial se
  repara sola en vez de tumbar el gate.
- La clave de caché pasa a `-b2`: la `-b1` quedó parcial y sin marca, y una
  entrada de caché no se reescribe.
- `pruebas/gobierno.test.ts` protege la estructura en dos fases: bootstrap,
  prefetch real, verificación `--only-cached` y marca posterior. Quitar las
  verificaciones (o hacerlas con red) se pone rojo.

### Cuarto incidente · rediseño: la caché deja de ser un parche

La quinta ronda restauró una caché corrupta: `cv-cache` la vio incompleta,
`cv-prefetch` la reutilizó y `cv-hola --prefetch` murió con «could not open
format file latex». Cuarta corrección de la misma familia, así que se rediseña:

- **El recorrido deja de compilar el CV.** `recorrido-servido` sirve `dist/` y
  corre el recorrido; el job `recorrido` de `ci.yml` ejecuta SOLO eso, sin
  Tectonic y sin `antes-de-subir`: el CV ya tiene `cv.yml` con el job
  `verificar`. `antes-de-subir` conserva el recorrido para uso local.
- **Restore exacto**: `actions/cache/restore` con clave
  `tectonic-<os>-<hash flake.lock>-<bundleDigest del lock>-b2` y **sin**
  `restore-keys`: no se restaura una generación vieja.
- **Purga real**: si `cv-cache` falla, `cv-cache-reparar` borra
  `.cache/tectonic` entero antes de `cv-prefetch`. Nunca se reintenta con la
  caché corrupta.
- **Sonda**: `cv-cache` no se fía solo de la marca: compila un documento mínimo
  con `--only-cached`. Una marca que sobrevive a un formato truncado ya no pasa.
- **Save condicionado**: `actions/cache/save` va después de `cv-cache-reparar`
  y solo en un fallo de restauración (`cache-hit != 'true'`); nunca se guarda
  una caché parcial, aunque el job posterior falle.
- Guardas con mutación: sin `restore-keys`, clave con digest, save con
  `cache-hit`, reparación antes del save, purga antes del prefetch, sonda
  presente, y el job `recorrido` sin Tectonic ni gate del CV.

Medido en COPIA (17/12/2026): con la caché corrupta (sin marca, formato
truncado, `size10.clo` ausente), `cv-cache-reparar` sale 0 en 4m58s y deja
`cv-cache` completa (con red). Sin red (proxy sin salida), sale 101 con «this
bundle isn't cached, and we couldn't get it from the internet»: falla claro y
no se declara verde. La recuperación se midió con la receta anterior a la
sonda; la sonda se mide aparte (`cv-cache` en 7,9 s, exit 0).

## 6 · Límites

- **La caché de Tectonic es de la máquina, no del repositorio.** Un clon limpio
  sin red no puede compilar: hace falta `just cv-hola --prefetch` (o
  `just cv-pdf --prefetch`) una vez con red. En esta sesión la caché existía y
  no se descargó nada.
- **La protección de los Environments es configuración de GitHub**, no del
  YAML: revisores requeridos y `deployment branches` se verifican por API. El
  repositorio no puede demostrarlo.
- **El workflow no se ha ejecutado en GitHub en este issue.** `actionlint`
  valida sintaxis y esquema, y las guardas son análisis estático del YAML; no
  sustituyen una corrida real. El incidente del PR #80 se corrige por análisis
  estático y gates locales: queda pendiente de medir en el runner.
- **Las duraciones son de esta máquina** y varían con la carga; el orden de
  magnitud es lo que se afirma.
- **`audit` es advisory** (`-pnpm audit`): una CVE nueva avisa en el log, no
  tumba `ci`.
- **La matriz mide los gates unitarios de cada verificador**, no el pipeline
  completo: que un control pueda ponerse rojo no promete que el PDF real esté
  bien; eso lo dice `cv-verificar`.

## 7 · Archivos

```
justfile                                  cv-verificar, cv-pruebas, cv-traducir, cv-revisar, cv-mutaciones, cv-prefetch, cv-cache, cv-cache-reparar, recorrido-servido; antes-de-subir
.github/workflows/cv.yml                  paths web; PR ejecuta just cv-verificar; caché restore/save exacta, reparación y timeouts
.github/workflows/ci.yml                  job recorrido: solo recorrido-servido (sin Tectonic ni gate del CV)
verificacion/cv-mutaciones.mjs             la matriz (declarativa, con control y veredicto)
pruebas/cv-mutaciones.test.ts              la matriz no encoge en silencio
pruebas/cv-workflow.test.ts                guardas: paths web, env global, RAMA, gh pr edit, reusable, caché restore/save, recorrido y timeouts
pruebas/cv-ats.test.ts                     transparencia (alfa) y límite de solape
pruebas/cv-traduccion-proveedor.test.ts    los 13 bloques IPv4, IPv6 y mapeada
pruebas/cv-tex-seguridad.test.ts           caché ausente/parcial/completa y modo prefetch del corpus
pruebas/gobierno.test.ts                  cv-prefetch (bootstrap, dos fases, marca), cv-cache (sonda) y cv-cache-reparar
pruebas/fixtures/cv-ats/pdf-sintetico.ts   ExtGState para el alfa
docs/trabajo/cv-latex/GATES.md             este documento
docs/trabajo/cv-latex/CV-11-ATS.md         límites (solape entre textos distintos)
docs/trabajo/cv-latex/CV-12-WORKFLOW.md    deployment branches como requisito
docs/trabajo/cv-latex/CV-14-PROVEEDOR.md   corrección de la cobertura IPv4
```

`SEGUIMIENTO.md` no se toca: lo gestiona el orquestador.