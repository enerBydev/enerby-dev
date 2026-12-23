# RUNBOOK · CV LaTeX v1

Procedimientos operativos del CV de enerby.dev: cómo traducir, regenerar, verificar,
publicar, reparar y **revertir** la campaña. Escrito para que otra persona lo ejecute
sin contexto de esta conversación.

- **Issue:** #56 (CV-20) · **Rama:** `cv/CV-20-runbook` · **Base:** `fce8e92` (CV-19 integrado)
- **Modelo que lo escribió:** SubQ Savant 1.4
- **Gate de este documento:** reproducir sus comandos desde un checkout limpio; si se
  quita un paso que importa, la reproducción tiene que fallar (no basta con que «suene bien»).

Los detalles medidos de cada pieza están en los documentos de `docs/trabajo/cv-latex/`
(CV-02, CV-10, CV-11, CV-12, CV-14, CV-15, CV-16, CV-17, GATES, AUDITORIA). Este runbook
solo reúne **lo que hay que hacer**, con los comandos exactos.

---

## 0 · El mapa, en una tabla

| Pieza | Dónde vive | Quién la escribe |
|---|---|---|
| CV ES (canónico) | `content/cv/es.json` | una persona, desde el panel |
| CV EN (derivado, revisado) | `content/cv/en.json` | solo el pipeline de traducción |
| Agregado de compatibilidad | `content/cv.json` = `{es, en}` exacto | el panel al publicar; `cv-datos.ts agregar` a mano |
| Lock del PDF | `content/cv/lock.json` (sección `pdf`) | `just cv-pdf` / `just cv-lock` |
| Lock de traducción | `content/cv/traduccion.lock.json` (sección `pipeline`) | el pipeline / `just cv-revisar` |
| Glosario | `content/cv/glosario.json` | una persona (revisado) |
| Fuentes | `content/cv/fuentes/*.ttf` + licencias OFL | no se tocan sin rehacer el lock |
| PDF publicados | `public/cv/enerby-cv-{es,en}.pdf` | solo una promoción verificada |
| URLs públicas | `/cv`, `/cv/en`, `/cv/enerby-cv-es.pdf`, `/cv/enerby-cv-en.pdf` | no cambian nunca |
| Generador TeX | `app/cv/*` | código, con golden en `pruebas/fixtures/cv/` |
| Scripts | `verificacion/cv-*.mjs`, `verificacion/cv-hola.sh`, `verificacion/cv-datos.ts` | código |
| Caché de Tectonic | `.cache/tectonic/` (ignorada por git) | `just cv-prefetch` |
| Workflow de artefactos | `.github/workflows/cv.yml` | código; se ejecuta en GitHub |

Regla de oro: **el PDF es un artefacto compilado por Tectonic, no la página impresa**. La
web (`/cv`, `/cv/en`) es la vista navegable; el PDF sale de `content/cv/{es,en}.json` con
la plantilla de `app/cv/`. El generador Playwright anterior (`verificacion/cv.mjs`) se
eliminó en CV-17 y no vuelve.

---

## 1 · Entorno y caché de Tectonic

```bash
cd <worktree>
direnv allow                 # o entrar a mano: nix develop
nix develop -c just cv-toolchain
```

`cv-toolchain` imprime las versiones exactas del devShell (node, pnpm, Tectonic, poppler,
qpdf, mupdf, actionlint, biome) y comprueba las fuentes vendorizadas. Sin `nix develop` no
hay Tectonic: el toolchain sale del flake del repo, no de la máquina.

La caché del bundle **no se versiona**. En un checkout limpio:

```bash
just cv-cache            # PREGUNTA: exit 1 = «falta prefetchear», no es un gate del producto
just cv-prefetch         # la primera vez necesita RED; escribe .cache/tectonic/COMPLETO
just cv-cache            # ahora: «completa y compila (<digest>)»
```

Si la marca existe pero no coincide con el lock, o la caché restaurada está corrupta:

```bash
just cv-cache-reparar    # PURGA .cache/tectonic y prefetchea; al final exige la marca
```

**NO hacer:** usar `restore-keys` ni reutilizar una caché vieja a mano; borrar
`.cache/tectonic` a medias (la reparación hace la purga completa); dar por verde un gate
que no compiló porque «la caché ya estaba». `--only-cached` es lo que convierte la caché
en una condición, no en una excusa: si falta, el gate FALLA y lo nombra.

---

## 2 · Topología de ramas y quién escribe dónde

```text
main                         producción: solo release aprobado (CV-22)
  ▲ PR develop → main
develop                      QA funcional (CV-21) · el panel publica AQUÍ
  ▲ PR feature/cv-latex → develop
feature/cv-latex             integración de issues de la campaña
  ▲ PRs cv/CV-XX-<slug> → feature/cv-latex
```

| Quién | Escribe | No puede escribir |
|---|---|---|
| Panel (`/panel`) | `content/cv/es.json`, `content/cv.json` (agregado), `content/proyectos.json` en `develop` | `content/cv/en.json`, locks, `main` |
| Pipeline de traducción | `content/cv/en.json`, `content/cv/traduccion.lock.json` | `content/cv/es.json`, `main` |
| `cv-pdf` / `cv-lock` | `public/cv/*.pdf`, sección `pdf` de `content/cv/lock.json` | `content/cv/en.json` |
| Workflow `CV` (dispatch) | una rama NUEVA `cv/regeneracion-<run>-<attempt>` + PR a `develop` | `main`, `develop` |
| `cv.yml` en PR | nada (artefactos): `contents: read` | el repositorio |

**No hay protección de ramas en GitHub**: el plan actual responde HTTP 403
(`Upgrade to GitHub Pro…`). No se afirma que exista. Los controles son el CI, la revisión
independiente y el proceso (ver `G0-GOBIERNO.md` §4).

---

## 3 · Reproducción mínima desde un checkout limpio

Este bloque es el gate del runbook. Se ejecuta tal cual, sin `dist/` al principio:

```bash
set -euo pipefail
cd <checkout-limpio-del-SHA>
nix develop -c just cv-toolchain
nix develop -c pnpm install --frozen-lockfile
nix develop -c just cv-tex
nix develop -c just cv-tex-en
# solo si no hay caché del bundle (necesita red la primera vez):
nix develop -c just cv-cache || nix develop -c just cv-prefetch
nix develop -c just cv-pdf
nix develop -c just cv-lock-verificar
nix develop -c just cv-ats --sin-html
nix develop -c pnpm run build
nix develop -c just cv-ats
nix develop -c just cv-pruebas
git diff --check
```

Salidas esperadas (las cadenas que hay que ver, no aproximaciones):

| Comando | Salida esperada |
|---|---|
| `cv-tex` / `cv-tex-en` | `cv-tex: golden OK · pruebas/fixtures/cv/<idioma>.tex` y `paridad ES/EN OK` |
| `cv-pdf` | dos compilaciones con la misma salida semántica; `sin cambios · no se toca public/cv ni el lock` o promoción verificada |
| `cv-lock-verificar` | exit 0 · lock contra contenido, PDF servidos y entorno |
| `cv-ats --sin-html` | `CV-ATS: todo en orden` (sin paridad: no hay `dist/`) |
| `pnpm run build` | `✨ Build complete!` |
| `cv-ats` | `CV-ATS: todo en orden` con paridad web/PDF |
| `cv-pruebas` | `# fail 0` sobre los `pruebas/cv-*.test.ts` (hoy 346 pruebas en `cv-verificar`) |
| `git diff --check` | exit 0, sin salida |

`just cv-verificar` es exactamente la composición
`cv-tex cv-tex-en cv-pdf cv-ats cv-lock-verificar cv-pruebas`: si una parte del bloque de
arriba se cae, el verbo único también.

---

## 4 · Traducir ES → EN

El español es la fuente. El inglés se **deriva** y una persona lo **revisa**. El pipeline
empareja por hash de contenido y contexto (no por índice): reordenar una viñeta no la
retraduce.

```bash
# 1 · Plan en seco, sin proveedor real y sin escribir nada:
just cv-traducir --proveedor mock --dry-run

# 2 · ¿Están EN y lock vigentes y revisados? (no escribe; rojo si falta algo)
just cv-traducir --proveedor mock --check

# 3 · Traducir con el proveedor REAL (la clave va por el entorno, nunca en git):
export CV_TRADUCCION_BASE_URL='https://<host>/v1'
export CV_TRADUCCION_MODELO='<modelo>'        # CV_TRADUCCION_MODEL es el alias antiguo
export CV_TRADUCCION_API_KEY='<clave>'
just cv-traducir --proveedor openai-compatible --presupuesto 20
unset CV_TRADUCCION_API_KEY

# 4 · Revisar el diff de cada unidad y marcarla «revisado»:
just cv-revisar          # interactivo: pregunta unidad a unidad
just cv-revisar --si     # acepta todo: úsalo solo si TÚ ya leíste el diff
```

- El proveedor real exige HTTPS, un host público, sin redirecciones y una configuración
  completa; una URL `http://` o una IP privada se rechazan.
- `--check` y `--revisar` **no llaman** al proveedor: no necesitan clave.
- El mock se niega con `NODE_ENV=production` y con `--publicar`: no puede fingir una
  traducción de release.
- Presupuesto: si el plan no cabe en `--presupuesto N`, **no se traduce nada y no se
  escribe nada**.
- Si cambias proveedor, modelo, prompt o glosario, se invalidan las unidades de máquina y
  pendientes; las humanas y revisadas sobreviven.

Una unidad `maquina` sin revisar (o una `pendiente`) **bloquea el release**: el panel las
enseña y `--check` sale rojo.

---

## 5 · Regenerar y verificar PDF + lock

```bash
just cv-tex && just cv-tex-en     # .tex + cobertura + golden + paridad
just cv-pdf                      # compila DOS veces y promueve solo si verificó
just cv-lock-verificar           # lock ↔ contenido ↔ PDF ↔ entorno
just cv-ats                      # ATS sobre el PDF servido (+ paridad si hay dist/)
just cv-visual                   # render PNG por página + márgenes medidos (revisión)
just cv-verificar                # todo lo anterior + pruebas, en un verbo
```

Qué significa cada resultado:

- `cv-pdf`: si la salida semántica no cambió, **conserva el PDF anterior y no reescribe
  nada**. Si cambió, escribe `public/cv/` y el lock **solo después** de verificar.
- `cv-lock`: es el verbo de mantenimiento que **fuerza** la reescritura. Úsalo solo cuando
  el cambio es intencionado y ya lo entendiste; no para «que pase» un gate.
- `cv-lock-verificar` nombra la unidad que falla (`content/cv/es.json`, `tectonic:bundle`,
  un hash del PDF…). Esa unidad es el diagnóstico.
- `cv-visual` deja cada página como PNG en `build/cv-visual/` (no versionado) y mide la
  mancha real con `pdftotext -bbox`: márgenes por página, palabras y texto fuera del papel.
  Es el único gate que mira la PÁGINA; los demás son textuales o estructurales.
- `SOURCE_DATE_EPOCH` y el `epoch` del lock tienen que corresponder con el PDF; tocarlos a
  mano pone rojo.

**NO hacer:** editar `content/cv/lock.json` a mano; compilar y promover el PDF sin el lock
(el ATS y el build lo delatan); reescribir el PDF para que coincida con un lock viejo.

---

## 6 · Marcar revisado

```bash
just cv-revisar              # pide confirmación por unidad, con el diff delante
just cv-revisar --si         # acepta todas sin preguntar
```

Escribe **solo** `content/cv/traduccion.lock.json`; no toca `en.json`. Sin terminal
(CI, redirección) no acepta nada. Una revisión se aprueba sobre una configuración concreta
de proveedor/modelo: si luego cambias esa configuración, la invalidación acotada solo
alcanza a lo de máquina.

---

## 7 · Publicar desde el panel

`/panel` está detrás de Cloudflare Access. Entras con tu correo; no hay contraseña.

1. El panel carga `develop` y guarda `baseSha` + la huella de cada archivo que leyó.
2. Editas **ES** (y proyectos). La pestaña EN es de **solo lectura**: enseña estado por
   unidad, procedencia, diff y bloqueos. No tiene ni un control de escritura.
3. Publicar escribe en `develop`: `content/cv/es.json` y `content/cv.json`
   (`{es nuevo, en vigente}`), nunca `content/cv/en.json`.
4. El commit se apoya en `baseSha` y mueve la rama **sin force**.

Errores que verás y qué hacer:

| Respuesta | Significado | Acción |
|---|---|---|
| **409** | la rama se movió desde que cargaste el panel | recarga el panel y vuelve a publicar |
| **400** con `cv.en` | el EN del cuerpo no es el vigente (editaste EN o el pipeline cambió) | corrige el ES, corre el pipeline/`--revisar` y recarga |
| 403 / «no puede publicar» | token de GitHub sin permiso | revisa el token del despliegue; no lo pegues en el chat |

Publicar en `develop` **no cambia producción**: el despliegue de la rama es visible para
probar, pero `main` solo se mueve con el release (CV-22). Si el despliegue de `develop`
falla, no sigas publicando: el commit existe aunque el sitio no.

**NO hacer:** intentar editar EN desde el panel; publicar con un `baseSha` viejo
ignorando el 409; forzar la rama; tocar `main` desde el panel.

---

## 8 · El workflow `CV` (`.github/workflows/cv.yml`)

| Evento | Jobs | Permisos |
|---|---|---|
| PR a `feature/cv-latex` o `develop` | `tex` (PDF, corpus adversarial, PNG), `verificar` (`just cv-verificar`), `paridad` (build + `cv-ats`) | `contents: read`, sin secretos |
| `workflow_dispatch` | `traduccion` (opcional, con la clave), `regenerar` (compila, actualiza lock y abre PR) | `regenerar`: `contents: write`, `pull-requests: write` |

```bash
# Lanzar la regeneración (lo normal: sin traducir):
gh workflow run cv.yml --ref develop -f traducir=false

# Ver qué pasó:
gh run list --workflow=cv.yml --limit 5
gh run view <run-id> --log
```

- Si `regenerar` no encuentra cambios: **no commitea y no abre PR**.
- Si los encuentra: empuja `cv/regeneracion-<run>-<attempt>` y abre una PR **a develop**.
- La protección de los Environments `cv-traduccion` y `cv-regeneracion` (revisores,
  ramas permitidas) es configuración del repositorio, no del YAML (hoy no existen: ver
  §10). Si falta, el workflow funciona pero pierde la aprobación humana: verifícalo con
  `gh api repos/enerBydev/enerby-dev/environments`.

**NO hacer:** ejecutarlo desde `main`; darle secretos a los jobs de compilación; esperar un
push a `main` o `develop` del propio workflow.

---

## 9 · Qué hacer si un gate falla

| Síntoma | Causa probable | Acción | NO hacer |
|---|---|---|---|
| `cv-pdf: no hay bundle de Tectonic…` | caché ausente | `just cv-prefetch` (red) o `just cv-cache-reparar` | saltarte la compilación |
| `cv-cache: incompleta…` / «no compila» | marca ausente, caché parcial o corrupta | `just cv-cache-reparar` | restaurar otra caché vieja |
| `LaTeX Error: File 'X' not found` | caché parcial | `just cv-cache-reparar` (purga + prefetch) | añadir paquetes a mano |
| `cv-tex: golden…` distinto | cambió el generador o el contenido | lee el diff de `build/cv/*.tex`; si es intencionado, `node --experimental-strip-types verificacion/cv-tex.mjs --idioma <es\|en> --salida build/cv/<idioma>.tex --actualizar-golden`; si no, corrige el generador | actualizar el golden sin mirar |
| `cv-lock-verificar` rojo nombrando una unidad | contenido, PDF o entorno cambiaron | si el cambio es intencionado: `just cv-pdf` (o `just cv-lock`); si no: restaura el archivo/PDF | editar el lock a mano |
| `cv-ats` rojo | texto blanco/diminuto/fuera de página, sección desordenada, fuente sin embeber, teléfono mal | corrige el contenido o la plantilla y regenera | forzar el ATS |
| `cv-traducir --check` rojo | unidades por traducir, pendientes o de máquina sin revisar | `--dry-run` para ver el plan; traduce y `just cv-revisar` | marcar revisado sin leer |
| `cv-mutaciones`: `NO DETECTADA` | el gate no caza el defecto que dice cazar | arregla el gate o la prueba | quitar la mutación o bajar `OBLIGATORIAS` |
| `secretos` / gitleaks rojo | una clave entró al historial | revoca y rota la clave; reescribe el commit si no se ha empujado; si se empujó, trátalo como fuga | `--no-verify`, allowlist o «es de ejemplo» |
| `pruebas/cv-workflow.test.ts` rojo | el YAML incumplió una guarda (push a main, permisos, paths, timeout) | corrige el workflow | relajar la guarda |
| `audit` con avisos | CVE en dependencias de desarrollo | advisory por diseño (`-pnpm audit`) | declararlo fallo del CV |

Si `just ci` falla antes de llegar al CV, arréglalo primero: `antes-de-subir` corre
`ci` DELANTE a propósito.

---

## 10 · Rotar la clave del proveedor de traducción

En CI la clave va en el GitHub Environment `cv-traduccion` (secret
`CV_TRADUCCION_API_KEY`); en local, en el entorno de quien traduce. Nunca en el repositorio.

**Hoy hay 0 Environments** (`gh api repos/enerBydev/enerby-dev/environments` →
`total_count: 0`): hay que **crearlo si falta** —Settings → Environments, o
`gh api --method PUT repos/enerBydev/enerby-dev/environments/cv-traduccion`— y cargarle la
clave. Su protección (revisores requeridos, ramas permitidas) es **configuración externa**:
el repositorio no la garantiza.

```bash
# 1 · Crear la clave nueva en el proveedor (consola del proveedor).
# 2 · Actualizar el secret del Environment (no del repo):
gh secret set CV_TRADUCCION_API_KEY --env cv-traduccion
#    (las variables de entorno, si cambian de modelo/host)
gh variable set CV_TRADUCCION_MODEL --env cv-traduccion --body '<modelo>'
gh variable set CV_TRADUCCION_BASE_URL --env cv-traduccion --body 'https://<host>/v1'
# 3 · Revocar la clave vieja en el proveedor.
# 4 · Probar con un dispatch pequeño:
gh workflow run cv.yml --ref develop -f traducir=true
# 5 · Comprobar que la clave no aparece en logs ni en errores:
gh run view <run-id> --log | grep -i 'api_key\|bearer' || echo 'sin fugas'
```

Al cambiar la configuración (proveedor/modelo/prompt/glosario) el lock invalida las
unidades de **máquina** y pendientes, no las humanas ni las revisadas. Después: traducir,
revisar y regenerar.

**NO hacer:** pegar la clave en un chat, en un commit, en `.env` versionado o en un
comando que quede en el historial del shell; usar la clave de producción para probar en
local; rotarla sin revocar la anterior.

---

## 11 · Recuperar un PDF malo

Un PDF malo puede serlo por bytes (corrupto), por lock (no coincide) o por contenido
(regenerado con un error). Las URLs `/cv/enerby-cv-{es,en}.pdf` **no cambian nunca**: están
en candidaturas enviadas.

```bash
# Diagnóstico:
just cv-lock-verificar                 # ¿bytes del PDF y entorno contra el lock?
pdftotext public/cv/enerby-cv-es.pdf - | head -40
just cv-ats --sin-html                 # ¿se puede leer y dice lo que debe?

# Si el PDF está corrupto pero el lock es bueno: está versionado en git.
git checkout -- public/cv

# Si el contenido cambió (o el lock se rebasó a propósito):
just cv-pdf        # recompila, verifica y promueve solo si la salida semántica cambió
just cv-lock       # SOLO si el lock debe rebasarse intencionadamente

# Si el PDF malo ya se desplegó: reemplaza el MISMO archivo por uno verificado y
# purga la caché de Cloudflare (operación externa, manual; los assets son inmutables).
```

**NO hacer:** borrar `public/cv/*.pdf`, renombrarlos, editarlos a mano (son binarios) ni
subir un PDF sin lock verificado. Un 404 en esa URL es peor que un PDF feo.

---

## 12 · Congelar y descongelar los workflows CV y Miniaturas

Durante la campaña los dos estuvieron **deshabilitados manualmente** en GitHub: el CV
antiguo escribía commits en `main` y Miniaturas también. El estado del YAML no basta; el
estado del workflow en GitHub es aparte.

```bash
gh workflow list --all                 # estado real (active / disabled_manually)
gh workflow disable "CV"               # id 343502054
gh workflow disable "Miniaturas"       # id 348551917
# para descongelar:
gh workflow enable "CV"
gh workflow enable "Miniaturas"
```

Descongelar **solo** cuando CV-22 lo decida (release). El workflow `CV` nuevo ya no escribe
en `main`: la congelación de la campaña protegía del pipeline VIEJO; si se rehabilita
antes del release, revisa que sea el `cv.yml` nuevo y no el antiguo.

**NO hacer:** borrar el workflow para «congelarlo»; deshabilitar solo el YAML y creer que
GitHub dejó de ejecutarlo; habilitar Miniaturas a mitad de campaña (escribe en `main`).

---

## 13 · Límites conocidos (dichos, no escondidos)

- La caché de Tectonic es de la máquina: un clon limpio necesita red una vez.
- La protección de ramas no existe (403 del plan); los Environments son configuración de GitHub que el YAML no demuestra.
- El workflow real no se ha ejecutado en un runner en este issue: `actionlint` y guardas estáticas no son una corrida.
- El smoke del proveedor real no está en este árbol (sin credenciales): se probó contra un servidor local que imita el protocolo.
- La sonda de `cv-cache` no es la marca completa: una caché con la marca válida y un paquete raro perdido puede pasar la sonda y fallar en el gate (documentado en `AUDITORIA.md` §6.4).
- `audit` es advisory por diseño.
- El estado del panel EN queda viejo si el lock cambia con el panel abierto: recarga.
- Las duraciones (`just ci` ~4 min, `cv-verificar` ~2 min) son de esta máquina: orden de magnitud, no promesa.

---

## 14 · ROLLBACK

### 14.1 Cuándo

Hay que revertir cuando la campaña integrada rompe algo que no se arregla delante (un release
fallido, una regresión seria en `develop`, un artefacto envenenado). No se revierte por un
flake conocido: eso se arregla o se documenta.

### 14.2 La regla que evita perder contenido publicado

El panel publica en `develop` y escribe `content/cv/es.json` + `content/cv.json`
(agregado). La app anterior lee **el agregado**. Si se revierte la campaña sin más, el merge
restaura el estado anterior de los archivos que la campaña tocó y el contenido publicado
después **puede desaparecer**. Antes de revertir:

```bash
# 1 · Deja el agregado EXACTO de los dos idiomas actuales (no lo edites a mano):
node --experimental-strip-types verificacion/cv-datos.ts agregar --check
#    si no coincide:
node --experimental-strip-types verificacion/cv-datos.ts agregar

# 2 · Guarda el agregado fuera del árbol (o en un commit propio):
cp content/cv.json /tmp/cv-agregado-publicado.json
```

### 14.3 Procedimiento

```bash
# En una rama de rollback desde la rama que integra (develop o feature/cv-latex):
git switch -c rollback/cv-latex-<fecha> develop

# Revierte el MERGE de la campaña como una unidad (no issue a issue):
#   - si ya está en develop: el merge de feature/cv-latex → develop
#   - si aún no: el merge simulado/el último merge integrado que quieras deshacer
git revert -m 1 --no-edit <merge-de-la-campana>

# Restaura el agregado publicado si el revert lo hubiera tocado (no suele: no es
# un archivo que el merge de la campaña cambie una vez develop avanzó):
git checkout <commit-de-rollback> -- content/cv.json  # o copia el /tmp guardado

# Verificación (con node_modules ya instalados del mismo lock):
nix develop -c pnpm install --frozen-lockfile
nix develop -c pnpm run build
# sirve dist/ en un puerto libre y comprueba las CUATRO URLs:
(cd dist && python3 -m http.server 8097 --bind 127.0.0.1 &) ; sleep 1
for u in /cv/ /cv/en/ /cv/enerby-cv-es.pdf /cv/enerby-cv-en.pdf; do
  curl -s -o /dev/null -w "%{http_code} %{content_type}  $u\n" "http://127.0.0.1:8097$u"
done
pkill -f 'http.server 8097'

# Abre PR de rollback hacia la rama que corresponda y que lo revise otra persona.
```

Después del despliegue: comprueba las cuatro URLs en el preview, que `/cv` muestra el
contenido publicado (no el viejo), y que el teléfono sigue dentro del PDF y fuera del HTML.

### 14.4 Ensayo real (17/12/2026)

Se hizo en un worktree temporal desechable (`/tmp/opencode/cv20-rollback`), **nunca en
`feature/cv-latex`**, simulando el merge futuro a `develop`:

1. Base `origin/main` (`072f844`) + un commit que simulaba una publicación del panel
   (`[ENSAYO-PUBLICADO]` en `content/cv.json`).
2. Merge `--no-ff` de `feature/cv-latex` (igual que el futuro PR de CV-21).
3. `git revert -m 1 HEAD` — **limpio, sin conflictos**: el árbol revierte al de `main`
   y `git diff main` deja **solo `content/cv.json`** (el contenido publicado).
4. `pnpm install --frozen-lockfile` + `pnpm run build`: **exit 0** (`Build complete!`).
5. Servido en `127.0.0.1:8097`:

   | URL | Resultado |
   |---|---|
   | `/cv/` | 200 · `text/html` |
   | `/cv/en/` | 200 · `text/html` |
   | `/cv/enerby-cv-es.pdf` | 200 · `application/pdf` |
   | `/cv/enerby-cv-en.pdf` | 200 · `application/pdf` |

6. `[ENSAYO-PUBLICADO]` aparece en el HTML de `/cv/` (1 ocurrencia): el contenido
   publicado sobrevivió al rollback.
7. Los PDF son los anteriores del pipeline Playwright (`es c2149935…`, `en 2ba29df8…`,
   los mismos de `main`); el teléfono sigue presente en el PDF ES (`pdftotext`).

**Punto mínimo seguro** (ensayado aparte): revertir solo el último merge (CV-19) es limpio
(3 archivos) y el build y las cuatro URLs siguen en 200, pero **no devuelve el pipeline
anterior**: los PDF siguen siendo los de LaTeX (`es c733cc74…`, `en 8f7bebeb…`) porque
`public/cv` cambió antes de CV-19. Sirve para deshacer un último merge urgente, no para
volver a Playwright.

**Revertir merge a merge**: en orden inverso (del último al primero) **sí es viable**:
medido el 17/12/2026 en una copia desechable, 22/22 reversiones limpias y el árbol final
idéntico a `origin/main`. Pero deja **22 estados intermedios que nadie probó**, y cada
reversión de un merge puede deshacer cambios que ese merge trajo de otros issues (una rama
que fusionó la integración). En **orden de issue** (CV-01 primero) falla en el revert de
CV-01 con conflicto en 5 archivos (`.github/workflows/cv.yml`, `justfile`,
`pruebas/cv-workflow.test.ts`, `docs/trabajo/cv-latex/SEGUIMIENTO.md`,
`pruebas/gobierno.test.ts`). Por eso el runbook revierte **el merge de la campaña como
unidad**: es la operación real, tiene un solo estado intermedio y no tiene esos conflictos.

### 14.5 Qué NO hacer en un rollback

- No revertir issue a issue (conflictos y estados intermedios que nadie probó).
- No borrar `public/cv` ni las URLs: los PDF anteriores ocupan el mismo path.
- No perder `content/cv.json`: es la ventana de compatibilidad que lee la app anterior.
- No revertir en `main` directamente ni con force-push.
- No declarar el rollback bueno sin build y sin las cuatro URLs medidas.
- No revertir la documentación de gobierno si se conserva el proceso: se revierte el pipeline.