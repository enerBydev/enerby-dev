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
| CV-01 | Gobierno de ramas, CI y congelación | **INTEGRADO** | `cv/CV-01-gobierno` | `.../cv-latex/CV-01` | `072f8440e51b0b3e995a4a3fe479d13228ec9dca` | `98ebc07cdf926107755712181d5a4ea9003bedd5` | `98ebc07cdf926107755712181d5a4ea9003bedd5` | APPROVE | [#59](https://github.com/enerBydev/enerby-dev/pull/59) · merge `924bad2` | `G0-GOBIERNO.md` · run [49795443297](https://github.com/enerBydev/enerby-dev/actions/runs/49795443297) |
| CV-02 | Toolchain Tectonic/Nix y fuentes | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-03 | Contrato CV v2 y migración | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-04 | Migración de consumidores | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-05 | Panel concurrente y destino develop | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-06 | Modelo y generador TeX ES | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-07 | Plantilla LaTeX y sistema visual | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-08 | Seguridad TeX, Unicode y URLs | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-09 | Generador EN y paridad estructural | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-10 | Compilación hermética y lock | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-11 | Verificador PDF/ATS y paridad | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-12 | Workflow de artefactos sin escritura en main | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-13 | Interfaz de traducción y mock | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-14 | Adaptador OpenAI-compatible | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-15 | Pipeline incremental, glosario y lock | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-16 | Panel EN de solo lectura | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-17 | Sustitución de Playwright y URLs | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-18 | Gates completos y mutaciones | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-19 | Auditoría adversarial | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-20 | Documentación, runbook y rollback | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-21 | QA funcional en develop | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |
| CV-22 | Release a main y limpieza | PENDIENTE | PENDIENTE | PENDIENTE | por asignar | — | — | PENDIENTE | — | — |

Notas:

- Las filas `PENDIENTE` **no afirman** que la rama o el worktree existan; se rellenan al abrir el issue.
- `Dev HEAD` y `Eval HEAD` deben coincidir antes de integrar (`testedHead == mergeHead`).
- El `Veredicto` lo escribe el evaluador, nunca el desarrollador.
- CV-21 no se abre sin G4 aprobado; CV-22 no se abre sin la aprobación explícita del QA de CV-21.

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
