# CV-12 · Workflow de artefactos sin escritura en `main`

- **Issue:** #48
- **Rama:** `cv/CV-12-workflow` → `feature/cv-latex`
- **Base:** `315b443cc17f7dede03e50cdf6b6b6dd4ce61a31` (CV-11 integrado)
- **Modelo:** SubQ Savant 1.4
- **Depende de:** CV-11 (verificador PDF/ATS y paridad web)

## 1 · Qué se construyó

`.github/workflows/cv.yml` deja de ser el verificador congelado de CV-01 y pasa a
ser el pipeline de artefactos del CV: **verifica en cada PR y regenera a mano**,
sin escribir nunca en `main`.

| Archivo | Qué es |
| --- | --- |
| `.github/workflows/cv.yml` | Los cinco jobs: tres de verificación en PR y dos de regeneración manual. |
| `pruebas/cv-workflow.test.ts` | 23 pruebas: analizador YAML estricto, guardas sobre el árbol parseado y mutaciones en memoria. |
| `docs/trabajo/cv-latex/CV-12-WORKFLOW.md` | Este documento. |

No se toca `justfile` (no existe `cv-verificar`: la consolidación de recetas es
CV-18), ni `app/cv/traduccion/*` (CV-15 en desarrollo), ni `content/cv/*`, ni el
panel, ni `server`, ni `recorrido.mjs`, ni `SEGUIMIENTO.md`.

## 2 · Disparadores y `paths`

`on` tiene exactamente dos claves: `pull_request` y `workflow_dispatch`. No hay
`push`: integrar ya lo hace la PR, y un push a `main` no debe despertar este
workflow.

`pull_request` cubre las ramas BASE de la campaña, `feature/cv-latex` y
`develop`. `main` no está: durante la campaña solo se mueve con el release
aprobado (CV-22) y una PR de trabajo no aterriza ahí.

La lista de `paths` se deriva de las fuentes reales del lock
(`modules/cv-lock/frescura.ts`) y de lo que el pipeline ejecuta:

| Path | Por qué |
| --- | --- |
| `content/cv/es.json` | entrada del lock: el contenido ES que origina el documento. |
| `content/cv/fuentes/**` | entrada del lock: las fuentes TTF vendorizadas se hashean una a una. |
| `content/cv/glosario.json` | entrada OPCIONAL del lock (`ENTRADAS_OPCIONALES`): hoy no existe; cuando CV-15 la cree, el lock se invalida y esto lo verifica. |
| `content/proyectos.json` | la proyección `proyeccion:proyectos.json` sale de aquí. |
| `app/data/perfil.ts` | la proyección `proyeccion:perfil.ts` sale de aquí (cabecera y contacto). |
| `app/data/cv-esquema.ts` | validación que importan `cv-pdf.mjs` y `cv-traducir.mjs`. |
| `app/data/contrato-proyecto.ts` | contrato con el que el CV filtra las fichas de proyectos. |
| `app/cv/**` | el generador TeX (`ENTRADAS_GENERADOR`) y el pipeline de traducción. |
| `modules/cv-lock.ts` | hook de build que verifica el lock; si cambia, cambia la verificación. |
| `modules/cv-lock/**` | hashes, proyecciones y comparación del lock. |
| `verificacion/cv-*` | compilación (`cv-pdf.mjs`), TeX (`cv-tex.mjs`), ATS (`cv-ats.mjs`), traducción (`cv-traducir.mjs`), toolchain (`cv-hola.sh`) y mantenimiento de datos (`cv-datos.ts`). |
| `pruebas/cv-*.test.ts` | las pruebas del pipeline. |
| `pruebas/cv-tex-pdf.mjs` | el gate del PDF compilado. |
| `pruebas/fixtures/cv/**` | golden y fixtures del CV. |
| `.github/workflows/cv.yml` | el propio workflow. |
| `justfile` | las recetas que invoca. |
| `flake.nix`, `flake.lock` | el toolchain (Tectonic, poppler, mupdf, qpdf, actionlint…) y el bundle. |
| `package.json`, `pnpm-lock.yaml` | dependencias del build de paridad (Nuxt). |
| `nuxt.config.ts` | registro del módulo del lock en el build. |

**Excluidos a propósito** (si estuvieran, el workflow se mordería la cola: la
regeneración los escribe y volvería a dispararse):

| Salida | Quién la escribe |
| --- | --- |
| `content/cv/en.json` | el pipeline de traducción (CV-15) y el panel (CV-16). |
| `content/cv/traduccion.lock.json` | el lock de traducción. |
| `content/cv/lock.json` | la sección `pdf` del lock de frescura. |
| `public/cv/**` | los PDF compilados. |

`content/cv/en.json` es además ENTRADA del lock; queda fuera por ser salida, y
su frescura la comprueban el propio lock (`modules/cv-lock.ts`, en cada build) y
la receta `cv-lock-verificar`, no un trigger que se dispararía a sí mismo.

## 3 · Los jobs

| Job | Evento | Permisos | Qué hace | Artefactos |
| --- | --- | --- | --- | --- |
| `tex` | PR | `contents: read` | toolchain, genera ES/EN (`cv-tex`, `cv-tex-en`), compila el PDF con `cv-tex-pdf --prefetch` (`--untrusted` siempre), corpus adversarial (CV-08) y renderiza PNG por página. | PDF, logs, `.tex`, PNG |
| `verificar` | PR | `contents: read` | `cv-lock-verificar` (contenido, PDF y entorno) y `cv-ats --sin-html`. | informes de texto |
| `paridad` | PR | `contents: read` | `pnpm install`, build de Nuxt (`dist/`) y `cv-ats` con paridad web/PDF. | informe de texto |
| `traduccion` | dispatch (opcional) | `contents: read` | Environment `cv-traduccion`: traduce ES→EN a `build/cv/en.json`. **No compila nada.** | borrador EN |
| `regenerar` | dispatch | `contents: write`, `pull-requests: write` | Environment `cv-regeneracion`: compila, verifica, actualiza el lock y, si hay cambios, commitea en una rama nueva, la empuja y abre la PR hacia `develop`. | PDF, `.tex`, logs, informes |

Detalles deliberados:

- **La compilación no recibe la clave.** `tex` (PR) y `regenerar` (dispatch) no
  tienen ningún `secrets.`; la clave solo aparece en `traduccion`, en otro job,
  otro runner y otro Environment.
- **`--untrusted`.** El YAML no invoca Tectonic directamente: invoca
  `just cv-tex-pdf`, y `pruebas/cv-tex-pdf.mjs` compila **siempre** con
  `--untrusted`. La prueba de workflow exige esa cadena (YAML → receta →
  `--untrusted`), no una palabra suelta.
- **Límites.** Cada job tiene `timeout-minutes`; la compilación de PR tiene 40,
  con 25 para el PDF y 15 para el corpus adversarial, y la regeneración 60 (40
  para compilar).
- **Persistencia de credenciales.** Todos los `checkout` llevan
  `persist-credentials: false`. El push de la rama se autentica en su propio paso
  con `gh auth setup-git` y el token efímero.
- **Acciones fijadas por SHA.** `actions/checkout`, `actions/cache`,
  `actions/upload-artifact`, `actions/download-artifact` y
  `DeterminateSystems/nix-installer-action`, cada una con su versión en
  comentario. Un tag se puede mover; un SHA no.

## 4 · Secretos y Environments

| Environment | Quién lo usa | Qué guarda |
| --- | --- | --- |
| `cv-traduccion` | solo el job `traduccion` | el secret `CV_TRADUCCION_API_KEY` y las variables `CV_TRADUCCION_BASE_URL`, `CV_TRADUCCION_MODEL` y `CV_TRADUCCION_PROVEEDOR`. |
| `cv-regeneracion` | solo el job `regenerar` | nada: existe para exigir revisores antes de escribir. |

Son dos Environments a propósito: el job que tiene la clave no comparte entorno
ni runner con el que compila y escribe.

**La protección es configuración del repositorio, no del YAML.** Hay que
configurarla (o verificarla) en GitHub:

- `Settings → Environments → cv-traduccion` y `cv-regeneracion` con
  **Required reviewers** y `deployment branches` limitado a `develop` (y
  `feature/cv-latex` mientras dure la campaña). La restricción de ramas no es
  opcional: sin ella, un `workflow_dispatch` desde cualquier rama puede pedir el
  Environment y, si un revisor aprueba, escribir desde una rama que no es la de
  integración.
- Con `gh`: `gh api repos/enerBydev/enerby-dev/environments` debe listar los dos,
  y `gh api repos/enerBydev/enerby-dev/environments/cv-traduccion` debe declarar
  los revisores. **Sin esa protección, el YAML sigue funcionando pero pierde la
  aprobación humana**: es un ajuste externo a verificar, no algo que este issue
  pueda demostrar desde el repositorio.

La clave nunca se imprime: va por `env` del paso y el script (`cv-traducir.mjs`)
no la registra. Una ejecución con `traducir: true` y el proveedor `mock` falla
a propósito (el mock se niega a publicar): el pipeline de traducción real es
CV-15. Por eso `traducir` es `false` por defecto y la regeneración de PDF y
lock funciona hoy sin traducir.

## 5 · Escritura: una rama y una PR, nunca `main`

El único job que escribe:

1. Se niega a correr si `GITHUB_REF_NAME` es `main`.
2. Regenera con `just cv-pdf --prefetch` (compila ES/EN dos veces, verifica el
   candidato y solo promueve si algo cambió) y verifica con `just cv-ats`.
3. Mira `git status --porcelain -- content/cv public/cv`: **sin cambios no hay
   commit ni PR**.
4. Si hay cambios: `git checkout -B cv/regeneracion-<run>-<attempt>`, commit de
   los artefactos (`EN`, lock de traducción, lock del PDF y `public/cv`) y
   `git push origin HEAD:refs/heads/<rama>`.
5. Abre la PR con `gh pr create --base develop` (si ya existe una para la rama,
   no duplica).

Lo que este workflow **no** hace: `git push` a `main` (ni a `develop`),
`pull_request_target` ni checkout de código de PR con secretos.

### Concurrencia

`group: cv-${{ github.workflow }}-${{ github.ref }}` y
`cancel-in-progress: false`. Una ejecución nueva de la misma ref **espera** en
vez de cancelar: cancelar un dispatch a medias de empujar la rama dejaría trabajo
parcial. El precio es que las corridas de PR se encolan en vez de cancelarse; se
prefiere la seguridad de la escritura.

## 6 · Artefactos

| Job | Nombre | Contenido | Retención |
| --- | --- | --- | --- |
| `tex` | `cv-tex-<run>` | `build/cv-pdf/*.pdf`, logs, `build/cv/*.tex`, `build/cv-png/*.png` | 14 días |
| `verificar` | `cv-informes-verificar-<run>` | `cv-lock.txt`, `cv-ats.txt` | 14 días |
| `paridad` | `cv-informes-paridad-<run>` | `cv-paridad.txt` | 14 días |
| `traduccion` | `cv-en-borrador` | `build/cv/en.json` | 7 días |
| `regenerar` | `cv-regeneracion-<run>` | `public/cv/*.pdf`, `build/cv/*.tex`, logs, informes | 14 días |

Los PNG se generan con `mutool draw -F png` sobre el PDF compilado: son para
mirar el documento sin descargar el PDF.

## 7 · Pruebas y mutaciones

`pruebas/cv-workflow.test.ts` no hace grep: incluye un **analizador YAML
estricto** (mapas, secuencias, escalares de bloque `|`/`>` y listas de flujo) que
**lanza** ante lo que no entiende, en vez de adivinar. Sobre el árbol parseado,
`problemasDeWorkflow` comprueba: disparadores, paths contra las entradas reales
del lock, permisos, separación de secretos, escritura, checkout, concurrencia,
timeouts y artefactos.

Mutaciones ejecutadas sobre una COPIA (el archivo real nunca se toca); cada una
pone roja la regla que le toca:

| Mutación | Regla roja |
| --- | --- |
| `git push origin main` | `escritura-main` |
| `contents: write` en el job `tex` | `permisos-pr` |
| meter `public/cv/**` en `paths` | `bucle` |
| `pull_request_target` + secreto en `tex` | `seguridad` (y `secretos`) |
| la clave del traductor dentro de `tex` (traducción y compilación unidas) | `secretos` |
| quitar `content/proyectos.json` de `paths` | `paths-lock` |
| control: `retention-days: 14` → `7` | sigue verde |

Además, el analizador se prueba a sí mismo: parsea un fixture con mapa,
secuencia, bloque y flujo, y rechaza tabuladores y claves duplicadas.

`actionlint` se añade al gate local (el flake ya lo trae desde CV-02):

```bash
nix develop -c actionlint .github/workflows/cv.yml
```

## 8 · Comandos y evidencia

Toolchain del flake: node 22, actionlint, biome, Tectonic 0.17, poppler, mupdf, qpdf.

| Comando | Resultado |
| --- | --- |
| `nix develop -c node --test --experimental-strip-types pruebas/cv-workflow.test.ts` | 23/23 |
| `nix develop -c actionlint .github/workflows/cv.yml` | exit 0 |
| `nix develop -c biome check pruebas/cv-workflow.test.ts` | exit 0 |
| `nix develop -c just ci` | exit 0 (457 pruebas, gitleaks, build, metadatos) |
| `git diff --check` | exit 0 |

## 9 · Límites, dichos

- **El workflow no se ha ejecutado en GitHub.** No hay corrida remota en este
  issue; `actionlint` valida sintaxis y esquema, no el comportamiento en un
  runner. Lo que se afirma es lo que se midió: YAML válido, propiedades
  estáticas y mutaciones.
- **La traducción real no existe todavía.** `traducir: true` corre el job con la
  clave, pero el único proveedor de HEAD es el mock, que con `--publicar` se
  niega por diseño. El cableado queda listo para CV-15; no se finge que traduce.
- **`justfile` no tenía `cv-verificar`** (ni `cv-traducir`, `cv-revisar` ni
  `cv-mutaciones`) cuando se hizo CV-12: eso llegó con CV-18. Aquí solo se usan
  recetas existentes en HEAD: `cv-toolchain`, `cv-tex`, `cv-tex-en`,
  `cv-tex-pdf`, `cv-tex-seguridad`, `cv-hola`, `cv-pdf`, `cv-lock-verificar` y
  `cv-ats`.
- **La protección de los Environments es externa.** El YAML declara los nombres;
  que tengan revisores requeridos y `deployment branches` limitado a `develop`
  se configura en GitHub y se verifica con la API (§4). Sin eso, la aprobación
  humana no ocurre y el dispatch puede venir de cualquier rama: es un ajuste del
  repositorio que este issue no puede demostrar desde el árbol.
- **La PR abierta con `GITHUB_TOKEN` no dispara otros workflows** (GitHub
  suprime los eventos generados con ese token). La verificación ya corrió dentro
  del propio dispatch; un push humano a la rama sí disparará el pipeline de PR.
- **La primera corrida puede necesitar red** para el bundle de Tectonic; la caché
  (`.cache/tectonic`, clave por `flake.lock`) la evita después.
- **El bundle no se versiona**: un clon limpio sin caché exige `--prefetch`, que
  los jobs pasan donde compilan.
- **`pruebas/apoyo/gobierno.ts` conserva la guarda de la etapa congelada.** Sus
  reglas (ni push ni PR) describían el `cv.yml` de CV-01 y ya no aplican: el
  nuevo workflow abre una PR a `develop` por diseño. La prueba nueva no la usa;
  `problemasCvWorkflow` queda sin consumidores y sus piezas todavía útiles
  (`ramasDe`) siguen probadas en `pruebas/gobierno.test.ts`. No se toca ese
  archivo en este issue.

## 10 · Archivos

```
.github/workflows/cv.yml        reescrito
pruebas/cv-workflow.test.ts     reescrito (23 pruebas)
docs/trabajo/cv-latex/CV-12-WORKFLOW.md   nuevo
```

`SEGUIMIENTO.md` no se toca: lo gestiona el orquestador.
