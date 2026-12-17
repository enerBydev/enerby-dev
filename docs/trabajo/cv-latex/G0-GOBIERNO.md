# G0 · Gobierno de ramas, CI y congelación del pipeline anterior

- **Issue:** CV-01
- **Fecha:** 2026-12-16
- **Rama de trabajo:** `cv/CV-01-gobierno`
- **Worktree:** `/home/enerby/Github_Proyectos/MyCode/Rust_Proyects/enerby.dev-worktrees/cv-latex/CV-01`
- **Base:** `feature/cv-latex` @ `072f8440e51b0b3e995a4a3fe479d13228ec9dca`
- **Repositorio:** `enerBydev/enerby-dev` (privado, rama por defecto `main`)
- **Modelo de desarrollo y evaluación:** `subq/subq-savant-1.4` (SubQ Savant 1.4)

Este documento registra la evidencia de G0. No afirma que exista protección de ramas: al contrario, documenta el intento, el rechazo de GitHub y los controles que sustituyen a esa protección mientras el repositorio siga siendo privado.

## 1. SHAs de partida

| Ref | SHA | Nota |
|---|---|---|
| `origin/main` | `072f8440e51b0b3e995a4a3fe479d13228ec9dca` | Rama de producción |
| `origin/develop` | `072f8440e51b0b3e995a4a3fe479d13228ec9dca` | Integración de release |
| `origin/feature/cv-latex` | `072f8440e51b0b3e995a4a3fe479d13228ec9dca` | Integración de issues |
| `cv/CV-01-gobierno` (base) | `072f8440e51b0b3e995a4a3fe479d13228ec9dca` | Este worktree |
| `main` local (worktree raíz) | `06c6398d570872e926e07245619b9a4823ec1478` | Una entrada por detrás de `origin/main`; **no se toca** |

Evidencia: `git ls-remote origin refs/heads/main refs/heads/develop refs/heads/feature/cv-latex` y `git rev-parse`.

Las tres ramas remotas apuntan al mismo commit al iniciar la campaña. El `main` local del worktree raíz está desactualizado y no se usa para desarrollar; toda integración va por PR.

## 2. Worktrees

```text
$ git worktree list
/home/enerby/Github_Proyectos/MyCode/Rust_Proyects/enerby.dev                          06c6398 [main]
/home/enerby/Github_Proyectos/MyCode/Rust_Proyects/enerby.dev-worktrees/cv-latex/CV-01 072f844 [cv/CV-01-gobierno]
```

Al inicio de la campaña solo existe el worktree de CV-01. Cada issue abrirá su propio worktree de desarrollo y el evaluador usará un worktree limpio y detached (`CV-XX-eval`) sobre el mismo SHA entregado.

## 3. Workflows congelados

Evidencia: `gh workflow list --all`.

| Workflow | ID | Estado | Decisión |
|---|---:|---|---|
| CV | `343502054` | `disabled_manually` | Congelado: era el que hacía `git commit` + `git push` de PDFs en `main` |
| Miniaturas | `348551917` | `disabled_manually` | Congelado durante la campaña: también escribe commits en `main` |
| CI | `230254030` | `active` | Se mantiene: es el gate |
| CI en rojo | `351572590` | `active` | Se mantiene |
| release a tareas | `351572591` | `active` | Se mantiene |
| sync-cu | `351570896` | `active` | Se mantiene |

Además del estado de GitHub, `.github/workflows/cv.yml` queda congelado **en código**:

- solo `workflow_dispatch`;
- `permissions: contents: read`;
- sin `git add`, `git commit`, `git push` ni apertura de PRs;
- los PDF se suben como artefacto, no al repositorio.

La reescritura completa del workflow es CV-12. `miniaturas.yml` no se modifica en CV-01.

## 4. Protección de ramas: intento y limitación real

**Intento (G0, orquestador):** configurar protección en `main` y `develop` mediante la API de GitHub (`PUT /repos/enerBydev/enerby-dev/branches/{rama}/protection`). No se reejecuta aquí: sería una mutación externa.

**Respuesta exacta de GitHub:**

```text
HTTP 403: Upgrade to GitHub Pro or make this repository public to enable this feature.
```

**Lectura reproducible (solo lectura, 2026-12-16):**

```text
$ gh repo view --json nameWithOwner,visibility
{"nameWithOwner":"enerBydev/enerby-dev","visibility":"PRIVATE"}

$ gh api repos/enerBydev/enerby-dev/branches/main
main 072f8440e51b0b3e995a4a3fe479d13228ec9dca

$ gh api repos/enerBydev/enerby-dev/branches/main/protection
{"message":"Upgrade to GitHub Pro or make this repository public to enable this feature.","documentation_url":"https://docs.github.com/rest/branches/branch-protection#get-branch-protection","status":"403"}
gh: Upgrade to GitHub Pro or make this repository public to enable this feature. (HTTP 403)

$ gh api repos/enerBydev/enerby-dev/branches/main/protection/required_status_checks
{"message":"Upgrade to GitHub Pro or make this repository public to enable this feature.","documentation_url":"https://docs.github.com/rest/branches/branch-protection#get-status-checks-protection","status":"403"}
gh: Upgrade to GitHub Pro or make this repository public to enable this feature. (HTTP 403)

$ gh api repos/enerBydev/enerby-dev/branches/develop/protection
# mismo 403
```

La rama `main` existe (la consulta de rama responde 200). Lo que GitHub no permite es leer ni configurar su protección: el endpoint y sus subendpoints responden 403.

**Motivo:** `enerBydev/enerby-dev` es un repositorio **privado** y la protección de ramas no está disponible en el plan actual. El repositorio **no se hará público** para conseguirla.

**No se afirma que exista protección de ramas.** El 403 no distingue entre “no configurada” y “no configurable”: no hay una lectura que demuestre ni su presencia ni su ausencia. Lo documentado es el rechazo y los controles compensatorios.

### Controles compensatorios

Mientras no haya protección técnica de GitHub:

1. **Proceso:** un issue = una rama = un worktree; nada se desarrolla directamente en `develop` o `main`.
2. **CI:** `.github/workflows/ci.yml` corre en push y PR contra `main`, `develop` y `feature/cv-latex`.
3. **CODEOWNERS:** `.github/CODEOWNERS` declara a `@enerBydev` como propietario. Es un control declarativo: **no se afirma que GitHub lo aplique** en este plan.
4. **Revisión independiente:** el evaluador trabaja sobre un worktree limpio del SHA entregado y no puede autoaprobarse.
5. **Workflows congelados:** el CV y las Miniaturas no pueden escribir en `main`; el CV además no tiene permisos de escritura en código.
6. **Prohibición explícita:** ningún agente hace push a `main` ni modifica `main`/`develop`; el release es CV-22 con aprobación humana.

## 5. Topología real de ramas

```text
main                         producción: solo release aprobado (CV-22)
  ▲ PR develop → main
develop                      QA funcional (CV-21)
  ▲ PR feature/cv-latex → develop
feature/cv-latex             integración de issues
  ▲ PRs cv/CV-XX-<slug> → feature/cv-latex
cv/CV-01-gobierno
cv/CV-02-toolchain
...
cv/CV-22-release
```

Reglas:

- Los PR de issues apuntan a `feature/cv-latex`.
- El PR de la feature apunta a `develop`.
- El PR de release apunta a `main`.
- Los issues se cierran **manualmente** con evidencia: GitHub no los cierra solo cuando el PR no apunta a la rama por defecto.

### Por qué no se usa `feature/cv-latex/CV-XX`

No es una limitación de formato: `git check-ref-format --branch feature/cv-latex/CV-01` acepta el nombre. Es un conflicto del namespace de refs: si existe `refs/heads/feature/cv-latex`, no puede existir `refs/heads/feature/cv-latex/CV-01`, porque un ref no puede ser a la vez hoja y directorio.

Demostrado en un repositorio temporal:

```text
$ git branch feature/cv-latex
$ git branch feature/cv-latex/CV-01
fatal: cannot lock ref 'refs/heads/feature/cv-latex/CV-01':
'refs/heads/feature/cv-latex' exists; cannot create
'refs/heads/feature/cv-latex/CV-01'

$ git branch cv/CV-01-gobierno
cv/CV-01-gobierno: creada
```

Por eso el namespace de issues es `cv/CV-XX-<slug>`.

## 6. Reglas de la campaña

- Un issue = una rama = un worktree de desarrollo.
- El evaluador usa un worktree **limpio y detached** del mismo SHA; `testedHead == mergeHead`.
- No se desarrolla directamente en `develop` ni en `main`.
- No se hace push a `main`; no se modifican `main` ni `develop` desde un issue.
- Desarrollo y evaluación con `subq/subq-savant-1.4` (SubQ Savant 1.4).
- Ninguna rama se integra con hallazgos bloqueantes; si cambia el HEAD, la aprobación anterior se invalida.
- `docs/contenido-antiguo/` y `docs/notas.md` son contenido del usuario: **no se leen para modificar, no se borran y no se sobrescriben**. En el worktree raíz son archivos sin seguimiento; en este worktree no existen y no se crean.
- Nada de secretos en el repositorio ni de `|| true` para ocultar fallos.

## 7. Criterios de cierre de G0

- [x] `develop` y `feature/cv-latex` existen en `origin` al mismo SHA que `main`.
- [x] CI cubre `main`, `develop` y `feature/cv-latex` en push y PR.
- [x] `cv.yml` congelado, manual y de solo lectura; sin write-back.
- [x] `Miniaturas` deshabilitado durante la campaña.
- [x] `CODEOWNERS` con `@enerBydev`.
- [x] Intento de protección documentado; rechazo 403 y limitación real registrados.
- [x] `BACKLOG.md` y `SEGUIMIENTO.md` creados.
- [ ] PR de prueba contra `feature/cv-latex`: se abrirá tras APPROVE; no se declara ejecutada en CV-01.
- [x] `actionlint` y `just ci` verdes: `actionlint` exit 0; `nix develop -c just ci` exit 0 (2026-12-16, ver informe de CV-01).

## 8. Incidente CI · PR #59 (`recorrido`)

- **PR #59** (`cv/CV-01-gobierno` → `feature/cv-latex`), HEAD aprobado `3b2f2a7`.
- **Checks:** `gate` ✔, `cableado` ✔, `veredicto` ✔, Cloudflare Pages ✔, **`recorrido` ✘** (3m18s).
- **Error exacto del job:**
  ```text
  browserType.launch: Executable doesn't exist at .../playwright-browsers/firefox-1532/firefox/firefox
  ```
- **Causa (infraestructura/toolchain):** el justfile obtenía los navegadores con
  `nix build ... nixpkgs#playwright-driver.browsers` **sin** `--inputs-from .`, así que
  resolvía el nixpkgs global:
  - global: `playwright-driver` **1.64.1** → `chromium-1248`, `firefox-1555`, `webkit-2370`;
  - proyecto (`flake.lock`): `playwright-driver` **1.61.1** → `chromium-1228`, `firefox-1532`, `webkit-2311`.
  El paquete npm es `playwright 1.61.1`, que busca exactamente `firefox-1532`.
- **Clasificación:** fallo de **infraestructura**, no de implementación CV. El job estaba **ROJO**:
  no se clasifica como verde.
- **Corrección:** `--inputs-from .` en las tres recetas (`recorrido`, `miniaturas`, `cv`) y
  guarda estática en `pruebas/gobierno.test.ts`.
- **Verificación local:** sirviendo `dist` en 8099, `nix develop -c just recorrido` →
  `RECORRIDO: TODO OK` (exit 0). Una primera ejecución local falló por un `NUXT_E7002`
  transitorio (carga de payload, Firefox móvil); la segunda, idéntica, pasó completa.
  Se registra el flake, no se presenta la primera como verde.
- Sin push: la nueva evaluación se hará sobre el commit local.
