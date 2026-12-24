# INFRA-03 · CI sin acciones privadas de methodOS para el repo público temporal

Issue: #91 · Rama: `chore/ci-repo-publico`

## 1 · Por qué

Sobre el repo llovía un bloqueo de GitHub Actions:

> The job was not started because recent account payments have failed or your
> spending limit needs to be increased. Please check the 'Billing & plans'
> section in your settings

Medido el 2026-12-24T01:01:14Z relanzando el run `51295992746` del PR #90: los jobs
`gate`, `cableado`, `recorrido` y `veredicto` fallan en ~7 s sin pasos; el job
`bloquear` del workflow «CI en rojo» de `main` (run `51478468637`) falla igual.

La solución elegida por el autor (temporal, hasta el 1–2 de enero, después se vuelve
a privado) es hacer el repositorio **público**: los repos públicos tienen minutos
gratuitos ilimitados en runners estándar de GitHub Actions. Pero un repositorio
público **no puede resolver acciones de un repositorio privado** (GitHub: «To grant
access to other private repositories…»), y este repo usaba acciones privadas de
`enerBydev/methodOS`, que está sin mantenimiento y ya no se usa.

## 2 · Lo que se auditó antes de publicar (2026-12-24)

| Comprobación | Resultado |
|---|---|
| `gitleaks git` con `bin/gitleaks.toml` (todas las ramas) | 179 commits · `no leaks found` · exit 0 |
| `gitleaks git` con config por defecto | `no leaks found` · exit 0 |
| Escaneo manual de 1075 blobs de texto (246 commits, 12 ramas, 2 tags) | sin secretos reales; único hallazgo tipo clave: `sk-prueba-NO-ES-REAL-1234567890` (fixture falsa) |
| Issues/PRs/comentarios (90 items, 170 comentarios) | 0 tokens · 0 teléfono · 0 gmail · 0 correos internos |
| Datos personales | Teléfono en `app/data/perfil.ts`, PDFs versionados (ya públicos en `https://enerby.dev/cv/`), fixtures/tests/docs. Gmail personal solo en historia antigua y como autor de 161 commits. Nombre y ciudad ya públicos en el sitio |
| Infraestructura | `wrangler.toml`: D1 prod/preview IDs; `nuxt.config.ts`: Access domain/aud (ya visibles en HTML público). Sin credenciales |

`classify` (`openrouter/typesafe/jev-1.16`): `sin_secretos` 0.998 ·
`publicar_es_seguro` 0.920 · `gmail_impedimento` 0.341 ·
`telefono_impedimento` 0.018 · `methodos_bloquea` 0.999 ·
`publico_resuelve_actions` 0.999.

## 3 · Decisiones con classify

| Decisión | Respuesta |
|---|---|
| Dónde poner los pasos que sustituyen a `gate` | `inline-ci-yml` (0.971) |
| Qué hacer con el job `veredicto` | `eliminar` (0.992) |
| Qué hacer con `sync-cu.yml`, `ci-en-rojo.yml`, `release-a-tareas.yml` | `eliminar` (0.813) |
| Paso de gitleaks aparte además de `just ci` | no (0.029): `just ci` ya corre `just secretos` |
| Reducir `permissions` a `contents: read` | sí (0.996) |
| Dejar el teléfono en los textos (el PDF versionado ya lo contiene) | sí (0.998) |
| Rama nueva desde `main` para el arreglo de workflows | sí (0.998) |
| Orden: workflows → público → CI verde → merge → rebase CV-24 → merge CV-24 | sí (0.970) |
| Documentar el cambio y cómo revertirlo | sí (0.924) |
| Actualizar `pruebas/gobierno.test.ts` | sí (0.985) |

## 4 · Cambios

### `.github/workflows/ci.yml`
- `gate`: ya no usa `enerBydev/methodOS/.github/actions/gate@main`. Pasos locales:
  `actions/checkout@v4` con `fetch-depth: 0` (gitleaks recorre el historial),
  `DeterminateSystems/nix-installer-action@main` y
  `nix develop -c just ci` (instalar, lint, estilos, typecheck, probar,
  secretos, build, telefono, metadatos, audit).
- `veredicto`: eliminado (usaba `enerBydev/methodOS/.github/actions/veredicto@main`
  y los secretos `METHODOS_REVISOR_*`).
- `permissions`: solo `contents: read` (se quitó `pull-requests: write`).

### Workflows eliminados
- `.github/workflows/sync-cu.yml`
- `.github/workflows/ci-en-rojo.yml`
- `.github/workflows/release-a-tareas.yml`

Los tres usaban `enerBydev/methodOS/.github/actions/sync-cu@main` y secretos
`CLICKUP_*`. Quedan en el historial de git.

### `pruebas/gobierno.test.ts`
- Exige los jobs `gate`, `cableado` y `recorrido`, y la ausencia de `veredicto`.
- Niega cualquier `uses:` de `enerBydev/methodOS` o secreto `METHODOS_*`/`CLICKUP_*`
  en `.github/workflows/`.
- Exige que `gate` corra `nix develop -c just ci` con `fetch-depth: 0` y sin
  `pull-requests: write`.

## 5 · Lo que se pierde

- La medición de `methodos-doctor` dentro del CI (el reporte de métricas de methodOS).
- El veredicto automático del App revisor (`METHODOS_REVISOR_*`) y los puentes a ClickUp.

Ninguno de los dos bloquea el gate del producto: `just ci`, `cableado` y `recorrido`
siguen corriendo.

## 6 · Cómo revertir cuando el repo vuelva a privado

Los archivos y pasos eliminados están en el commit anterior de `main`
(`git show <commit>^:.github/workflows/sync-cu.yml`, etc.). Basta
`git revert` del commit de este cambio (o restaurar los 3 workflows y el job
`veredicto`) y volver a poner el repo en privado en GitHub Settings →
Visibility. Los secretos `METHODOS_REVISOR_*` y `CLICKUP_*` siguen en el repo.

## 7 · Evidencia

### Local (`chore/ci-repo-publico`)
```
just probar: # tests 602 · # pass 602 · # fail 0
just lint:   Checked 138 files in 680ms. No fixes applied. · exit 0
actionlint .github/workflows/ci.yml: sin salida (OK)
just cv-pruebas (en la rama CV-24): 362 tests · 362 pass · 0 fail
```

### Repositorio público
- `gh repo edit enerBydev/enerby-dev --visibility public --accept-visibility-change-consequences`
  → `{"isPrivate":false,"visibility":"PUBLIC"}`
- `curl -s -o /dev/null -w '%{http_code}' https://api.github.com/repos/enerBydev/enerby-dev`
  → `200` sin autenticación.

### CI del PR #92 (run 51485999614, head `7ca0ca5`)
- `gate`: pass · 1m27s
- `cableado`: pass · 1m40s
- `recorrido`: pass · 4m26s
- `Cloudflare Pages`: pass
- `CodeRabbit`: pass
