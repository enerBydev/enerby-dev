# QA funcional de `develop` · CV-21

- **Rama base:** `develop` @ `0bb6a2ae61935aa59614d2eb25845f5a7886c701` (feature CV-01..CV-20 integrada por PR #83).
- **Worktree de QA:** limpio, sin cambios locales salvo artefactos ignorados (`node_modules`, `dist`, `.cache`).
- **Ejecutado:** 2026-12-17.
- **Evidencia cruda:** logs de shell de la sesión; se citan las líneas medidas abajo.

## 1 · Gate de repositorio

| Comando | Exit | Medido |
|---|---:|---|
| `nix develop -c just ci` | 0 | lint, estilos, typecheck, pruebas, secretos, build, teléfono, metadatos. `pnpm audit` es advisory (127 vulnerabilidades preexistentes: 16 low, 49 moderate, 57 high, 5 critical), por diseño no tumbla el gate. |

## 2 · Prefetch de Tectonic desde caché vacía

**NO VERIFICADO en esta corrida.** `just cv-prefetch` falló dos veces con `HTTP 429 Too Many Requests` del servidor externo del bundle (`data1.fullyjustified.net`). Se sembró `.cache/tectonic` desde `~/.cache/tectonic` para continuar. La ruta de prefetch en frío sí fue reproducida y documentada en la evaluación de CV-18; aquí queda como límite externo, no como verde.

## 3 · Verificación del CV

| Comando | Exit | Medido |
|---|---:|---|
| `just cv-verificar` | 0 | `cv-tex` ES/EN con golden y paridad; `cv-pdf` con dos compilaciones en directorios distintos byte-idénticas y sin cambios; `cv-ats` con las 15 comprobaciones OK en los dos idiomas; `cv-lock-verificar` 17 entradas, epoch 1735689600, Tectonic 0.17.0, bundle `6ffe0558…`; 346 pruebas de CV. |
| `just cv-mutaciones` | 0 | `DETECTADAS 17/17 · NO EJECUTADAS 0 · NO DETECTADAS 0`. |
| `just build` | 0 | `Build complete!`; 24 rutas prerenderizadas; worker Cloudflare Pages generado y lock vigente. |

## 4 · URLs servidas desde `dist`

| URL | Medido |
|---|---|
| `/cv/` | 200 · `text/html` |
| `/cv/en/` | 200 · `text/html` |
| `/cv/enerby-cv-es.pdf` | 200 · `application/pdf` |
| `/cv/enerby-cv-en.pdf` | 200 · `application/pdf` |

Teléfono `+52 867 272 8017`: presente en los dos PDF (`pdftotext`), **0** apariciones en `dist/cv/index.html` y `dist/cv/en/index.html`.

## 5 · ATS, teléfono y traducción

| Comando | Exit | Medido |
|---|---:|---|
| `just cv-ats` | 0 | A4, 3 páginas, fuentes embebidas, metadatos, 8 secciones en orden, extractores de acuerdo, cobertura 107 visibles, sin texto invisible, sin imágenes, URIs seguras, teléfono fuera del HTML y paridad web/PDF, en ES y EN. |
| `just telefono` | 0 | 12 páginas, sin teléfono en HTML, scripts, sitemap ni headers. |
| `cv-traducir --proveedor mock --check` | 0 | `check OK`; 120 unidades, 114 reutilizadas, 5 intactas, 0 pendientes. |
| `cv-traducir --proveedor mock --dry-run` | 0 | no llama al proveedor ni escribe. |
| `cv-traducir --proveedor mock --salida content/cv/en.json` | 1 | `CV_TRAD_RUTA_PROHIBIDA`: el EN real no lo escribe el mock. |

## 6 · Panel (servidor de desarrollo real, token local)

`GET /panel/api/contenido` → **200**: `cv.es` y `cv.en` presentes, `baseSha: ""` (sin token de GitHub), huellas de `content/proyectos.json`, `content/cv/es.json`, `content/cv/en.json`, `traduccion.ok: true`.

`POST /panel/api/publicar`:

| Caso | Esperado | Medido |
|---|---:|---:|
| EN cambiado | 400 | 400 |
| Sin `baseSha` | 400 | 400 |
| Sin `huellas` | 400 | 400 (el mensaje nombra `baseSha`, también ausente en este entorno) |
| ES con tipo inválido | 400 | 400 |

Nada se escribió. Matiz: sin token de GitHub, `baseSha` es `""`, así que el caso «sin huellas» no aísla su causa; lo cubre `pruebas/publicacion.test.ts`.

## 7 · Lo que este QA NO verifica

- Cloudflare Access real, GitHub Environments (hoy `total_count: 0`) y `deployment branches`.
- El commit real del panel contra GitHub (requiere token y escribiría en el repo); el contrato HTTP se midió con el servidor real y la lógica de commit con el doble de `pruebas/publicacion.test.ts` y el `cableado` remoto de las PR.
- El proveedor de traducción real (no hay credenciales); el adaptador se midió contra servidor local en CV-14.
- El runner de GitHub para el nuevo `cv.yml`; `actionlint` valida el YAML, no su ejecución.
- El flake conocido de miniaturas de Playwright, ajeno y no resuelto.
- El despliegue de producción a `main`, que requiere aprobación explícita (CV-22).

## 8 · Conclusión

En `develop`, la feature compila, verifica su lock, genera PDF LaTeX válidos y legibles por ATS, mantiene el teléfono fuera del HTML indexable, conserva las URLs, es idempotente en traducción y el panel rechaza la escritura del EN. Los únicos rojos fueron externos o de entorno (429 del bundle; `workerd` del sandbox), y quedan declarados arriba.
