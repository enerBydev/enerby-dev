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

`antes-de-subir` es `ci cableado cv-verificar`: el gate barato primero y el
completo después. `cv-verificar` **no** está dentro de `ci` a propósito: compila
TeX dos veces y lee los PDF con dos motores (minutos), y meterlo en cada commit
haría que se saltara el barato.

En el workflow `.github/workflows/cv.yml`, el job de PR `verificar` ejecuta
`just cv-verificar` (un solo verbo, la misma receta que en local) y el job
`paridad` construye `dist/` y corre `just cv-ats` con la comparación web/PDF.
El job `tex` conserva el corpus adversarial (CV-08) y los PNG por página.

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

La caché del bundle de Tectonic se sembró en `.cache/tectonic` desde la caché de
la máquina (`~/.cache/tectonic`), **sin red**: no se descargó el bundle en esta
sesión. Tectonic corre con `--only-cached`; si la caché falta, el gate falla y
lo dice, no se declara verde.

Los tiempos son de pared e incluyen el arranque de `nix develop` (~2–3 s)
donde se usó; la primera invocación de una sesión es más lenta (arranque en
frío), por eso `cv-tex` se repitió en caliente. Son de esta máquina: sirven de
orden de magnitud, no de promesa.

| Comando | Resultado | Duración |
| --- | --- | --- |
| `just ci` | exit 0 (audit advisory: CVEs avisan, no tumban) | 4m12s |
| `just cv-verificar` | exit 0 · 332 pruebas, 0 fallos | 2m57s en frío · 1m37s repetido |
| `just cv-tex` | exit 0 · golden OK | 5,1s |
| `just cv-tex-en` | exit 0 · golden OK | 4,0s |
| `just cv-pdf` | exit 0 · dos compilaciones idénticas · sin cambios | 44,4s |
| `just cv-ats --sin-html` | exit 0 · `CV-ATS: todo en orden` | 7,5s |
| `just cv-lock-verificar` | exit 0 · 17 entradas · bundle `6ffe0558…` | 4,8s |
| `just cv-mutaciones` | exit 0 · 17/17 DETECTADAS · 0 NO EJECUTADAS | 1m54s |
| `actionlint .github/workflows/cv.yml` | exit 0 | 13,2s |
| `git diff --check` | exit 0 | 0,01s |

El desglose interno de `cv-verificar` (332 pruebas) lo resume el runner:
73,6 s de pruebas, más TeX (15 s), PDF (44 s), ATS (7 s) y lock (5 s).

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

La matriz mínima del alcance está declarada en `OBLIGATORIAS` y
`pruebas/cv-mutaciones.test.ts` la protege: si una mutación se borra, la prueba
estructural se pone roja en `just ci` en vez de que la cobertura encoja en
silencio. La misma prueba exige que el texto de cada mutación exista hoy una
sola vez.

Resultado real del 17/12/2026 (informe completo en
`build/cv-mutaciones.json`, no versionado):

| Mutación | Defecto simulado | Gate | Control | Mutada | Veredicto |
| --- | --- | --- | --- | --- | --- |
| `tex-escape` | una llave de dato deja de escaparse | `pruebas/cv-tex.test.ts` | 2,3s | 3,2s | DETECTADA |
| `url-javascript` | `javascript:` entra en la lista blanca de URI | `pruebas/cv-tex.test.ts` | 2,3s | 3,3s | DETECTADA |
| `texto-blanco` | el umbral de casi-blanco se desactiva | `pruebas/cv-ats.test.ts` | 15,3s | 15,7s | DETECTADA |
| `fuente-sin-embeber` | el ATS deja de exigir fuentes embebidas | `pruebas/cv-ats.test.ts` | 15,3s | 6,4s | DETECTADA |
| `seccion-desordenada` | el ATS deja de mirar el orden de secciones | `pruebas/cv-ats.test.ts` | 15,3s | 6,3s | DETECTADA |
| `telefono-html` | el teléfono puede colarse en el HTML indexable | `pruebas/cv-ats.test.ts` | 15,3s | 6,4s | DETECTADA |
| `telefono-ausente-pdf` | el teléfono deja de comprobarse en el PDF | `pruebas/cv-ats.test.ts` | 15,3s | 6,6s | DETECTADA |
| `lock-manipulado` | un hash del lock no corresponde con el EN | `verificacion/cv-datos.ts verificar` | 0,2s | 0,2s | DETECTADA |
| `traduccion-devuelve-es` | se desactiva el rechazo del ES como traducción | `pruebas/cv-traduccion-proveedor.test.ts` | 1,1s | 1,0s | DETECTADA |
| `placeholder-perdido` | los tokens invariantes dejan de compararse | `pruebas/cv-traduccion-pipeline.test.ts` | 13,8s | 19,0s | DETECTADA |
| `politica-sin-clasificar` | una hoja se queda sin entrada en la política | `pruebas/cv-traduccion-pipeline.test.ts` | 13,8s | 7,3s | DETECTADA |
| `workflow-push-main` | el push de la regeneración apunta a `main` | `pruebas/cv-workflow.test.ts` | 0,5s | 0,6s | DETECTADA |
| `workflow-contents-write-pr` | un job de PR pide `contents: write` | `pruebas/cv-workflow.test.ts` | 0,5s | 0,6s | DETECTADA |
| `workflow-path-generado` | los paths vigilan una salida propia | `pruebas/cv-workflow.test.ts` | 0,5s | 0,6s | DETECTADA |
| `workflow-gh-pr-edit-main` | la PR se reapunta a `main` tras crearse | `pruebas/cv-workflow.test.ts` | 0,5s | 0,6s | DETECTADA |
| `workflow-reusable` | un job delega en un workflow reutilizable | `pruebas/cv-workflow.test.ts` | 0,5s | 0,7s | DETECTADA |
| `panel-acepta-en` | la pestaña EN vuelve a tener un control de escritura | `pruebas/panel-en.test.ts` | 0,7s | 0,9s | DETECTADA |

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

## 5 · Límites

- **La caché de Tectonic es de la máquina, no del repositorio.** Un clon limpio
  sin red no puede compilar: hace falta `just cv-hola --prefetch` (o
  `just cv-pdf --prefetch`) una vez con red. En esta sesión la caché existía y
  no se descargó nada.
- **La protección de los Environments es configuración de GitHub**, no del
  YAML: revisores requeridos y `deployment branches` se verifican por API. El
  repositorio no puede demostrarlo.
- **El workflow no se ha ejecutado en GitHub en este issue.** `actionlint`
  valida sintaxis y esquema, y las guardas son análisis estático del YAML; no
  sustituyen una corrida real.
- **Las duraciones son de esta máquina** y varían con la carga; el orden de
  magnitud es lo que se afirma.
- **`audit` es advisory** (`-pnpm audit`): una CVE nueva avisa en el log, no
  tumba `ci`.
- **La matriz mide los gates unitarios de cada verificador**, no el pipeline
  completo: que un control pueda ponerse rojo no promete que el PDF real esté
  bien; eso lo dice `cv-verificar`.

## 6 · Archivos

```
justfile                                  recetas cv-verificar, cv-pruebas, cv-traducir, cv-revisar, cv-mutaciones; antes-de-subir
.github/workflows/cv.yml                  paths web; job de PR ejecuta just cv-verificar
verificacion/cv-mutaciones.mjs             la matriz (declarativa, con control y veredicto)
pruebas/cv-mutaciones.test.ts              la matriz no encoge en silencio
pruebas/cv-workflow.test.ts                guardas: paths web, env global, RAMA, gh pr edit, reusable
pruebas/cv-ats.test.ts                     transparencia (alfa) y límite de solape
pruebas/cv-traduccion-proveedor.test.ts    los 13 bloques IPv4, IPv6 y mapeada
pruebas/fixtures/cv-ats/pdf-sintetico.ts   ExtGState para el alfa
docs/trabajo/cv-latex/GATES.md             este documento
docs/trabajo/cv-latex/CV-11-ATS.md         límites (solape entre textos distintos)
docs/trabajo/cv-latex/CV-12-WORKFLOW.md    deployment branches como requisito
docs/trabajo/cv-latex/CV-14-PROVEEDOR.md   corrección de la cobertura IPv4
```

`SEGUIMIENTO.md` no se toca: lo gestiona el orquestador.