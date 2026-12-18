# SEGUIMIENTO · Campaña CV LaTeX v1

Tabla forense de los 22 issues. Una fila por issue; no se borran, se actualizan.

- **Rama de integración:** `feature/cv-latex` · **QA:** `develop` · **Release:** `main`
- **Namespace de issues:** `cv/CV-XX-<slug>` (ver `G0-GOBIERNO.md`)
- **Modelo dev/eval:** `subq/subq-savant-1.4` (SubQ Savant 1.4)

## Estados

| Estado | Significado |
|---|---|
| `PENDIENTE` | No abierto o sin trabajo registrado |
| `EN_DESARROLLO` | El desarrollador trabaja en su worktree |
| `EN_EVALUACION` | Entregado un HEAD; el evaluador lo reproduce en limpio |
| `RECHAZADO` | El evaluador encontró hallazgos bloqueantes |
| `APROBADO` | Evaluador APPROVE sobre un HEAD concreto |
| `INTEGRADO` | Fusionado en `feature/cv-latex` |
| `EN_QA` | En la fase de QA de `develop` (CV-21) |
| `LIBERADO` | En `main` tras CV-22 |
| `BLOQUEADO` | Espera una dependencia o una decisión humana |

## Tabla

| Issue | Título | Estado | Rama | Worktree | Base SHA | Dev HEAD | Eval HEAD | Veredicto | PR | Evidencia |
|---|---|---|---|---|---|---|---|---|---|---|
| CV-01 | Gobierno de ramas, CI y congelación | **INTEGRADO** | `cv/CV-01-…` | eliminado tras integrar | `072f844` | `98ebc07 / a124071` | `a124071` | APPROVE | #59 · merge `924bad2`; #61 · merge `b86151d` | G0-GOBIERNO.md |
| CV-02 | Toolchain Tectonic/Nix y fuentes | **INTEGRADO** | `cv/CV-02-…` | eliminado tras integrar | `2949f5c` | `c16746a` | `c16746a` | APPROVE | #63 · merge `a586521` | CV-02-TOOLCHAIN.md |
| CV-03 | Contrato CV v2 y migración | **INTEGRADO** | `cv/CV-03-…` | eliminado tras integrar | `b86151d` | `6375843` | `6375843` | APPROVE | #62 · merge `2949f5c` | CV-03-CONTRATO.md |
| CV-04 | Migración de consumidores | **INTEGRADO** | `cv/CV-04-…` | eliminado tras integrar | `20b210f` | `6192898` | `6192898` | APPROVE | #66 · merge `a3f4299` | CV-04-CONSUMIDORES.md |
| CV-05 | Panel concurrente y destino develop | **INTEGRADO** | `cv/CV-05-…` | eliminado tras integrar | `a3f4299` | `4eecd48` | `4eecd48` | APPROVE | #69 · merge `c378ed1` | sin documento propio |
| CV-06 | Modelo y generador TeX ES | **INTEGRADO** | `cv/CV-06-…` | eliminado tras integrar | `a586521` | `ed16516` | `ed16516` | APPROVE | #64 · merge `5222cf7` | CV-06-MODELO-TEX.md |
| CV-07 | Plantilla LaTeX y sistema visual | **INTEGRADO** | `cv/CV-07-…` | eliminado tras integrar | `ec4893a` | `996ff96` | `996ff96` | APPROVE | #67 · merge `20b210f` | CV-07-PLANTILLA.md |
| CV-08 | Seguridad TeX, Unicode y URLs | **INTEGRADO** | `cv/CV-08-…` | eliminado tras integrar | `c378ed1` | `e956ac7` | `e956ac7` | APPROVE | #70 · merge `a92e0f9` | CV-08-SEGURIDAD-TEX.md |
| CV-09 | Generador EN y paridad estructural | **INTEGRADO** | `cv/CV-09-…` | eliminado tras integrar | `9cbd770` | `004b317` | `004b317` | APPROVE | #72 · merge `7ee8ec3` | CV-09-PARIDAD.md |
| CV-10 | Compilación hermética y lock | **INTEGRADO** | `cv/CV-10-…` | eliminado tras integrar | `86eca82` | `eaa980e` | `eaa980e` | APPROVE | #73 · merge `c6887e0` | CV-10-LOCK.md |
| CV-11 | Verificador PDF/ATS y paridad | **INTEGRADO** | `cv/CV-11-…` | eliminado tras integrar | `c6887e0` | `ca56c5d` | `ca56c5d` | APPROVE | #75 · merge `315b443` | CV-11-ATS.md |
| CV-12 | Workflow de artefactos sin escritura en main | **INTEGRADO** | `cv/CV-12-…` | eliminado tras integrar | `315b443` | `ac0476c` | `ac0476c` | APPROVE | #76 · merge `b05be4a` | CV-12-WORKFLOW.md |
| CV-13 | Interfaz de traducción y mock | **INTEGRADO** | `cv/CV-13-…` | eliminado tras integrar | `a92e0f9` | `e2b2d85` | `e2b2d85` | APPROVE | #68 · merge `52109ef` | CV-13-TRADUCCION.md |
| CV-14 | Adaptador OpenAI-compatible | **INTEGRADO** | `cv/CV-14-…` | eliminado tras integrar | `7ee8ec3` | `3fd0518` | `3fd0518` | APPROVE | #74 · merge `86eca82` | CV-14-PROVEEDOR.md |
| CV-15 | Pipeline incremental, glosario y lock | **INTEGRADO** | `cv/CV-15-…` | eliminado tras integrar | `b05be4a` | `f4d3c33` | `f4d3c33` | APPROVE | #77 · merge `53d1b58` | CV-15-PIPELINE.md |
| CV-16 | Panel EN de solo lectura | **INTEGRADO** | `cv/CV-16-…` | eliminado tras integrar | `53d1b58` | `6af6418` | `6af6418` | APPROVE | #78 · merge `db7f389` | CV-16-PANEL-EN.md |
| CV-17 | Sustitución de Playwright y URLs | **INTEGRADO** | `cv/CV-17-…` | eliminado tras integrar | `db7f389` | `561a0c0` | `561a0c0` | APPROVE | #79 · merge `d46b81d` | CV-17-SUSTITUCION.md |
| CV-18 | Gates completos y mutaciones | **INTEGRADO** | `cv/CV-18-…` | eliminado tras integrar | `d46b81d` | `be1d043` | `be1d043` | APPROVE | #80 · merge `f2a2aea` | GATES.md |
| CV-19 | Auditoría adversarial | **INTEGRADO** | `cv/CV-19-…` | eliminado tras integrar | `f2a2aea` | `02fdce9` | `02fdce9` | APPROVE | #81 · merge `fce8e92` | AUDITORIA.md |
| CV-20 | Documentación, runbook y rollback | **INTEGRADO** | `cv/CV-20-runbook` | eliminado tras integrar | `fce8e92` | `c335da7` | `c335da7` | APPROVE | #82 · merge `ae387ff` | `RUNBOOK.md` |
| CV-21 | QA funcional en `develop` | **INTEGRADO** | `cv/CV-21-qa-doc` | eliminado tras integrar | `0bb6a2a` | `1cc4f35` | `1cc4f35` | APPROVE | #84 · merge `2bfc6a6` | `QA-DEVELOP.md` |
| CV-22 | Release a `main` y limpieza | **LIBERADO** | `develop → main` | — | `2bfc6a6` | `3368d01` | `3368d01` | APROBADO POR RENE | #85 · merge `3368d01` · tag `cv-latex-v1` | producción verificada |

Notas:

- `CV-01`..`CV-19` están **INTEGRADOS** en `feature/cv-latex` (HEAD `fce8e92`). Los SHAs son prefijos de 7 caracteres: el completo se obtiene con `git rev-parse <corto>`.
- Las ramas de issue y sus worktrees se eliminaron tras integrar: de la campaña solo queda `origin/feature/cv-latex` (las demás ramas remotas son `main`, `develop` y cuatro líneas de trabajo ajenas a la campaña). La evidencia es el PR, el merge y el HEAD revisado.
- `Dev HEAD` = `Eval HEAD` = HEAD aprobado por el evaluador (`testedHead == mergeHead`). `CV-01` tuvo dos rondas: #59 (HEAD `98ebc07`) y #61 (HEAD `a124071`).
- Las filas `PENDIENTE` **no afirman** que la rama o el worktree existan; se rellenan al abrir el issue.
- `CV-21` no se abre sin G4 aprobado; `CV-22` no se abre sin la aprobación explícita del QA de CV-21.
- No hay protección de ramas en GitHub (HTTP 403 en el plan actual, ver `G0-GOBIERNO.md` §4): el gobierno se sostiene con CI, revisión independiente y workflows congelados, no con una protección que no existe.

## Bitácora

### 2026-12-16 · G0 / CV-01

- `origin/main` = `origin/develop` = `origin/feature/cv-latex` = `072f8440e51b0b3e995a4a3fe479d13228ec9dca`.
- Workflow `CV` (`343502054`) y `Miniaturas` (`348551917`) deshabilitados manualmente.
- Intento de protección de ramas rechazado por GitHub con HTTP 403 (`Upgrade to GitHub Pro or make this repository public to enable this feature.`); los endpoints de lectura de protección responden el mismo 403. El repositorio es privado y no se hará público. Se documentan controles compensatorios; **no se afirma que exista protección**.
- `ci.yml` cubre `main`, `develop` y `feature/cv-latex` en push y PR.
- `cv.yml` congelado a `workflow_dispatch`, `contents: read`, sin commit/push/PR.
- `CODEOWNERS`, `BACKLOG.md`, `G0-GOBIERNO.md` y este `SEGUIMIENTO.md` creados en `cv/CV-01-gobierno`.
- CV-01 queda `EN_DESARROLLO` hasta el veredicto del evaluador.

### 2026-12-16 · Incidente CI · PR #59

- `recorrido` **ROJO** en la PR #59 (3m18s): `browserType.launch ... firefox-1532 ... doesn't exist`. `gate`, `cableado`, `veredicto` y Cloudflare Pages verdes.
- Causa de infraestructura: el justfile resolvía el navegador con el nixpkgs global (`playwright-driver` 1.64.1, `firefox-1555`) mientras el npm `playwright` 1.61.1 espera `firefox-1532` (`flake.lock`: 1.61.1).
- Corrección: `--inputs-from .` en las tres recetas (`recorrido`, `miniaturas`, `cv`) y guarda estática en `pruebas/gobierno.test.ts`.
- No es un fallo de implementación CV y **no** se clasifica como verde: el job remoto estaba rojo.
- Verificación local: sirviendo `dist` en 8099, `nix develop -c just recorrido` → `RECORRIDO: TODO OK` (exit 0). Una primera ejecución falló por un `NUXT_E7002` transitorio (payload, Firefox móvil); la segunda pasó completa.

### 2026-12-16 · Integración CV-01 · PR #59

- PR #59 fusionada en `feature/cv-latex`: merge commit `924bad2e3ab6a1f761aca5f885356622df1b8b65`; árbol integrado sin diff frente a `98ebc07`.
- CI run [49795443297](https://github.com/enerBydev/enerby-dev/actions/runs/49795443297): todo verde.
- CV-01: **APPROVE**, Dev HEAD = Eval HEAD = `98ebc07cdf926107755712181d5a4ea9003bedd5`; estado **INTEGRADO**.
- Riesgo separado pendiente antes de CV-21: **INFRA-01** (issue #60), flake `NUXT_E7002` de carga de payload observado en Firefox móvil. No forma parte de CV-01 y no se oculta: queda registrado como riesgo abierto.

### 2026-12-16 → 17 · Integración de la campaña (CV-02..CV-19)

- Cada issue se integró en `feature/cv-latex` por PR con APPROVE y CI verde sobre el HEAD revisado: CV-02 #63, CV-03 #62, CV-06 #64, CV-07 #67, CV-04 #66, CV-05 #69, CV-08 #70, CV-13 #68, CV-09 #72, CV-14 #74, CV-10 #73, CV-11 #75, CV-12 #76, CV-15 #77, CV-16 #78, CV-17 #79, CV-18 #80, CV-19 #81. CV-01 cerró en #61 y los dos issues de infraestructura entraron en #65 y #71.
- La tabla conserva base, HEAD revisado, merge y PR de cada uno. El orden de integración no es el numérico: los carriles corrieron en paralelo (ver `BACKLOG.md`).
- `feature/cv-latex` queda en `fce8e92` (CV-19). `origin/develop` y `origin/main` siguen en `072f844` hasta CV-21/CV-22.

### 2026-12-16 · INFRA-01 · el flake NUXT_E7002 del recorrido (PR #65, merge `ec4893a`)

- El recorrido móvil fallaba de forma intermitente con `NUXT_E7002` (carga de payload): 4 rojos en 10 corridas naturales, 2 de ellos con E7002. Causa: el prefetch de payloads de `NuxtLink` se cancela al navegar y Nuxt lo escribe como error de consola.
- Corrección en `verificacion/recorrido.mjs`: esperar a que el contador de `fetch` en vuelo llegue a cero antes de cada navegación. Banco con retraso artificial: 10/10 con el veredicto móvil en verde; control negativo (espera quitada) reproducía el rojo; las mutaciones 404/reset seguían en rojo.
- Detalle: `INFRA-01-RECORRIDO.md`. No cerró el flake del todo.

### 2026-12-16 · INFRA-02 · el NUXT_E7002 que sobrevivió a la primera espera (PR #71, merge `9cbd770`)

- Evidencia nueva en el CI (run 49911724195): seguía apareciendo un E7002. La espera de INFRA-01 observaba solo `window.fetch`, y el prefetch de `NuxtLink` nace como `<link rel=prefetch>`.
- Corrección: rastreo a nivel Playwright de `_payload.json` y `_nuxt/builds/*.json` (incluye abortadas y HTTP ≥ 400), dos vueltas de idle + tres rAF y una ventana de quiescencia de 600 ms; marca propia `móvil: esperas OK/MAL vencidas=N` que el banco exige. 10/10 en verde; mutaciones 404/reset detectadas.
- Detalle: `INFRA-02-RECORRIDO.md`.

### 2026-12-17 · Caché de Tectonic · cuatro correcciones de la misma familia (PR #80)

- La caché del bundle no se versiona: un runner limpio no compila `--only-cached`. Encadenó cuatro correcciones: (1) caché + prefetch en los jobs; (2) el prefetch de `cv-hola` dejaba caché parcial (`size10.clo` ausente) → `just cv-prefetch` precarga los documentos reales y los exige sin red; (3) con la caché vacía `cv-prefetch` no arrancaba → bootstrap con `cv-hola --prefetch`; (4) una caché restaurada corrupta se reutilizaba → marca `COMPLETO` con el digest del lock, sonda de `cv-cache`, `cv-cache-reparar` PURGA antes de prefetchear, restore exacto sin `restore-keys` y save solo tras reparar.
- Guardas estáticas y mutaciones en `pruebas/gobierno.test.ts` y `pruebas/cv-workflow.test.ts`. Detalle exacto: `GATES.md` §5.

### 2026-12-17 · gitleaks de CV-19 · una fuga real en un commit rechazado

- La primera versión de `AUDITORIA.md` incluía una clave AKIA completa como ejemplo. El gate de secretos la cazó en el commit local `02133bb`: era una fuga real en el historial, no un falso positivo.
- Se sustituyó por texto redactado y el commit se rehízo para que la cadena no quedara en el historial; no se hizo push. Escaneo acotado a la rama (154 commits) y en clon limpio (156): 0 fugas. El escaneo por defecto del worktree compartido sigue viendo el commit rechazado (vive en el HEAD detached de `CV-19-eval`) y sale rojo: se documenta, no se oculta. Detalle: `AUDITORIA.md` §2 y §9.

### 2026-12-17 · CV-20 · documentación, runbook y rollback

- Abierto en `cv/CV-20-runbook` (worktree `cv-latex/CV-20`), base `fce8e92` (CV-19 integrado).
- Alcance: actualizar `ARCHITECTURE.md`, `README.md` y `docs/estado.md`; crear `RUNBOOK.md` con procedimientos reproducibles y ensayo de rollback; ajustar las guardas de gobierno al estado real.
- CV-21 y CV-22 siguen `PENDIENTE`: no se abren sin G4 aprobado y sin la aprobación explícita del QA.

### 2026-12-17 · release CV LaTeX v1 a producción

- Aprobación humana explícita y PR de release #85 (`develop → main`), merge `3368d016bf4fc662273488810528a33f541c2440`.
- Producción verificada tras el despliegue: `/cv/` y `/cv/en/` 200 `text/html`; ambos PDF 200 `application/pdf` con sha256 igual al lock (`c733cc74…`, `8f7bebeb…`); teléfono 1 en cada PDF y 0 en ambos HTML.
- `/panel/api/contenido` sin credenciales → 302 a Cloudflare Access.
- Tag anotado `cv-latex-v1` publicado; workflows `CV` y `Miniaturas` re-habilitados; milestone «CV LaTeX v1» cerrado.
- Límites conocidos: `pnpm audit` advisory preexistente; flake de miniaturas de Playwright; prefetch en frío dependiente de la red del bundle.
