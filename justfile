# enerby.dev — LA COSTURA
#
# ESTE ARCHIVO ES EL PIPELINE. `just ci` es exactamente lo que ejecuta el CI: el
# workflow delega en la acción `gate` de methodOS, que corre `nix develop -c just ci`.
# No hay una segunda lista de comandos que pueda desincronizarse (LOOP-4).
#
# El toolchain sale del flake de ESTE repo, no del runner: biome, gitleaks, node y
# pnpm son los mismos bytes en local y en GitHub.

# Lista los verbos disponibles
default:
    @just --list --unsorted

# ── El gate ──────────────────────────────────────────────────────────────────────
ci: instalar lint estilos typecheck probar secretos build telefono metadatos audit

# ── Los verbos del gate ──────────────────────────────────────────────────────────

# Dependencias exactas del lockfile. --frozen-lockfile convierte un package.json
# desincronizado en un fallo, no en una instalación silenciosamente distinta.
instalar:
    pnpm install --frozen-lockfile

# Formato y reglas, con biome (viene del flake). No mira CSS: la sintaxis de
# Tailwind v4 (@theme, @layer) no la parsea, y un parser que no entiende el
# archivo solo produce falsos rojos.
lint:
    biome check .

# Guarda contra una sintaxis de Tailwind que la v4 ya no resuelve.
#
# En la v3, `border-[--color-x]` funcionaba. En la v4 NO: el borde cae a
# `currentColor` y el fondo a transparente, SIN NINGÚN ERROR — ni de build, ni de
# lint, ni de tipos. Medido el 2026-08-27: 42 ocurrencias pintaban bordes blancos
# donde debían ser filetes azules casi invisibles, y solo se vio preguntándole al
# navegador por el valor computado.
#
# Como estos tokens viven en @theme, Tailwind ya genera `border-filete-suave` y
# `bg-panel`. La forma correcta no es arreglar el corchete: es no escribirlo.
estilos:
    #!/usr/bin/env bash
    set -euo pipefail
    if grep -rn -- '-\[--color-' app/ 2>/dev/null; then
      echo "^^ sintaxis de Tailwind v3: usa la utilidad del tema (border-filete-suave), no -[--color-x]" >&2
      exit 1
    fi
    echo "estilos: sin sintaxis obsoleta"

# Tipos. `nuxt prepare` es lo que genera .nuxt/tsconfig.json y los tipos de los
# auto-imports; sin él vue-tsc no encuentra ni `useSeoMeta`.
typecheck:
    # `--build`, no `--noEmit`.
    #
    # Con `--noEmit` este gate NO COMPROBABA NADA: `tsconfig.json` tiene `files: []`
    # y solo `references`, así que compilaba un programa vacío. Medido inyectando
    # `const x: number = "texto"` en `server/utils/turnstile.ts` y en
    # `app/data/perfil.ts`: exit 0, cero errores. Llevaba así desde el principio.
    #
    # `--force` porque la caché incremental de `--build` se salta los proyectos que
    # cree ya compilados, y en CI eso sería otro verde por no mirar.
    pnpm exec nuxt prepare
    pnpm exec vue-tsc --build --force

# Las pruebas unitarias de lo que NO se puede ejercitar desde un navegador.
#
# El runner es el de Node 22: sin dependencia nueva, sin configuración. Aquí solo
# entra lógica pura —la clasificación de fallos de Turnstile, por ejemplo— porque
# lo que sí se puede pulsar se prueba con `just recorrido`, que usa motores reales.
# Duplicar esa cobertura en simulacros sería probar el simulacro.
probar:
    #!/usr/bin/env bash
    set -euo pipefail
    shopt -s nullglob globstar
    # `node --test` con un patrón que no casa nada SALE CERO. Un gate que no puede
    # ponerse rojo por ausencia no informa de nada: renombrar la carpeta, mover un
    # archivo o una errata en el patrón dejarían `just ci` verde sin probar nada.
    #
    # `**` y no `*`: con `pruebas/*.test.ts`, un archivo en `pruebas/unidad/` NO se
    # ejecutaba y el resultado seguía siendo verde con exit 0 — una prueba saltada en
    # silencio, que es el mismo falso verde por otra puerta. Medido, no supuesto.
    archivos=(pruebas/**/*.test.ts)
    (( ${#archivos[@]} )) || { echo "probar: cero archivos de prueba; el gate no puede estar verde por vacío" >&2; exit 1; }
    node --test --experimental-strip-types "${archivos[@]}"

# Escaneo de secretos sobre TODO el historial (CODE-5). Bloqueante a propósito: una fuga no se
# integra, punto (ADR-0009).
#
# LOCAL Y CI MIDEN LO MISMO, y esa es la única forma de que este verbo sirva de algo. Hasta el
# 2026-09-06 escaneaba SIN `--config`, y eso tenía dos consecuencias:
#
#   1. Daba un veredicto DISTINTO al del CI sobre el mismo árbol. Medido en el mismo run de
#      ClickUpCLI, con 22 segundos de diferencia: la acción compartida dijo «no leaks found» y
#      `just secretos` dijo «leaks found: 1», tumbando la receta por una discrepancia de
#      configuración, no por una fuga.
#   2. Peor: sin `--config`, gitleaks lee el `.gitleaks.toml` DE ESTE MISMO REPO. Es el agujero
#      que ADR-0009 cerró en la acción —el auditado configurando a su auditor— y que seguía
#      abierto aquí: cuatro líneas bastaban para silenciar el escaneo local.
#
# `bin/gitleaks.toml` es una COPIA de la config del gate compartido, y el medidor comprueba que
# no haya divergido de su fuente (CODE-5). Si diverge, sale ❌ y dice por qué.
secretos:
    gitleaks git . --config bin/gitleaks.toml --no-banner --redact

# Que el sitio compile de verdad, no solo que tipe. Un portafolio que no construye
# no es un portafolio.
build:
    # `nitro.json` se borra en el script `build` de package.json, NO aquí.
    #
    # Aquí no servía de nada: Cloudflare Pages ejecuta `pnpm install && pnpm run
    # build`, no `just`. Medido consultando el proyecto por API. Y la comprobación
    # del cableado salía VERDE igualmente, porque `cableado` depende de esta receta
    # — gate verde, producción sin arreglar. Es la «limpieza que se pudre en
    # silencio» que su propio comentario decía estar previniendo, exactamente.
    pnpm run build

# Que el teléfono no esté en el HTML que se indexa.
#
# DESPUÉS de `build` y no en `probar`, y la diferencia no es de estilo: `ci` corre
# `probar` antes que `build`, así que una prueba que lea `dist/` mira una carpeta
# que aún no existe. En local pasaba —había un `dist/` de antes— y en CI salió
# «solo 0 páginas en dist/. ¿Falta construir?». Ver la cabecera del script.
telefono:
    node verificacion/telefono.mjs

# Vulnerabilidades de dependencias. Advisory a propósito: el '-' ignora el exit
# Los metadatos sociales de cada página, sobre el HTML que se sirve.
#
# Va DESPUÉS de `build` porque lee `dist/`, y DENTRO del gate porque una vista
# previa rota no falla: se ve mal, y solo en el sitio de otro. El enlace se pega en
# LinkedIn o en WhatsApp, la tarjeta sale con el logotipo genérico, y no hay error
# de consola ni 404 que mirar.
#
# Cuando se escribió, medía 68 problemas en 11 páginas.
metadatos:
    node verificacion/metadatos.mjs

# code, así que una CVE nueva AVISA en el log en vez de tumbar el gate a las 3 AM.
audit:
    -pnpm audit --audit-level moderate

# ── Desarrollo ───────────────────────────────────────────────────────────────────

# Servidor de desarrollo con recarga
dev:
    pnpm run dev

# Arregla lo que biome puede arreglar solo
formato:
    biome check --write .

# El recorrido: el sitio entero en dos motores reales, con las comprobaciones que
# ningún compilador puede hacer (bordes que caen a currentColor, iconos cuyo tamaño
# se lo come el componente, contenido que se queda invisible). Ver la cabecera de
# verificacion/recorrido.mjs para los tres defectos que ya ha cazado.
#
# NO está en `just ci` a propósito: levanta dos navegadores y tarda ~25 s. El gate
# tiene que ser barato para que se ejecute antes de cada commit; esto se ejecuta
# antes de cada despliegue. Mezclarlos hace que se salte el barato.
#
#   just recorrido                          contra el build local
#   BASE=https://enerby.dev just recorrido    contra producción
recorrido *ARGS:
    #!/usr/bin/env bash
    set -euo pipefail
    mkdir -p verificacion/capturas
    # --inputs-from .: el navegador sale del flake.lock, no del canal global.
    export PLAYWRIGHT_BROWSERS_PATH="$(nix build --inputs-from . --no-link --print-out-paths nixpkgs#playwright-driver.browsers)"
    export PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1
    node verificacion/recorrido.mjs {{ARGS}}

# Recaptura el home de cada proyecto que tiene demo.
#
# NO está en `just ci` ni en el build de Pages, y las dos ausencias son a
# propósito. En `ci` porque saldría a internet en cada push: el gate dejaría de
# medir el repositorio y pasaría a medir si el demo de un tercero está de pie hoy,
# que es la definición de una prueba inestable. En Pages porque su imagen de build
# no trae navegador — y aunque lo trajera, no puede commitear el resultado.
#
# Corre en su propio workflow (`miniaturas.yml`), como los PDF del CV.
#
#   just miniaturas                    todos los que tengan demo
#   SOLO=oc-diagdoc just miniaturas    uno solo
miniaturas:
    #!/usr/bin/env bash
    set -euo pipefail
    # --inputs-from .: el navegador sale del flake.lock, no del canal global.
    export PLAYWRIGHT_BROWSERS_PATH="$(nix build --inputs-from . --no-link --print-out-paths nixpkgs#playwright-driver.browsers)"
    export PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1
    node verificacion/miniaturas.mjs
    ls -la public/miniaturas/ 2>/dev/null || true

# Genera el CV en LaTeX (ES y EN), lo compila, verifica el lock y promueve el
# PDF a public/cv.
#
# Sustituye al viejo `just cv` de Playwright: el PDF ya no es lo que un navegador
# imprime de /cv, sino el documento LaTeX que sale de content/cv/{es,en}.json. La
# web sigue siendo la vista navegable, pero ya no es la fuente del PDF.
#
# Compone las recetas existentes en vez de repetir su lógica:
#   cv-tex / cv-tex-en  generan ES/EN y comprueban cobertura y golden
#   cv-pdf             compila dos veces, verifica y promueve a public/cv
#   cv-lock-verificar  comprueba lock, PDF servidos y entorno
#
# Exige la caché del bundle (--only-cached): una vez con red, `just cv-pdf
# --prefetch` la llena. Ver docs/trabajo/cv-latex/CV-02-TOOLCHAIN.md.
#
# Los PDF de public/cv SÍ se versionan: son un artefacto reproducible, y tenerlos
# en git evita que una URL que alguien puso en una candidatura deje de existir.
cv:
    #!/usr/bin/env bash
    set -euo pipefail
    just cv-tex
    just cv-tex-en
    just cv-pdf
    just cv-docx
    just cv-lock-verificar

# ── CV LaTeX (CV-02) ─────────────────────────────────────────────────────────────

# Toolchain de la campaña CV LaTeX: versiones EXACTAS del devShell y validación de
# las fuentes vendorizadas. No compila (eso es `just cv-hola`), así que es barato y
# no sale a la red.
#
# Si falta un binario, falla nombrando el que falta y recordando `nix develop`: el
# toolchain sale del flake de este repo, no de lo que haya instalado en la máquina.
cv-toolchain:
    #!/usr/bin/env bash
    set -euo pipefail
    faltan=0
    for cmd in tectonic pdffonts pdfinfo qpdf mutool actionlint shellcheck; do
      if ! command -v "$cmd" >/dev/null 2>&1; then
        echo "cv-toolchain: falta '$cmd' en PATH; entra con 'nix develop' (flake.nix)" >&2
        faltan=1
      fi
    done
    (( faltan == 0 )) || exit 1
    echo "tectonic:   $(tectonic --version)"
    echo "poppler:    $(pdfinfo -v 2>&1 | head -1)"
    echo "qpdf:       $(qpdf --version | head -1)"
    echo "mupdf:      $(mutool -v 2>&1 | head -1)"
    echo "actionlint: $(actionlint --version | head -1)"
    echo "shellcheck: $(shellcheck --version | awk '/^version:/{print $2}')"
    fuentes=content/cv/fuentes
    requeridas=(Jost-300-Light Jost-400-Book Jost-500-Medium JetBrainsMono-Regular)
    for f in "${requeridas[@]}"; do
      archivo="$fuentes/$f.ttf"
      [[ -s "$archivo" ]] || { echo "cv-toolchain: falta $archivo" >&2; exit 1; }
      magia="$(od -An -tx1 -N4 "$archivo" | tr -d ' \n')"
      [[ "$magia" == "00010000" ]] || {
        echo "cv-toolchain: $archivo no es un TTF válido (magic $magia)" >&2
        exit 1
      }
    done
    for licencia in OFL-Jost.txt OFL-JetBrainsMono.txt; do
      [[ -s "$fuentes/$licencia" ]] || {
        echo "cv-toolchain: falta la licencia $fuentes/$licencia" >&2
        exit 1
      }
    done
    echo "fuentes:    OK (${#requeridas[@]} TTF + licencias OFL en $fuentes)"

# Compila el documento mínimo con las fuentes vendorizadas (hola.tex se genera en
# build/cv-hola/, no versionado):
#
#   just cv-hola              # --only-cached: exige la caché ya preparada
#   just cv-hola --prefetch   # una vez con red para llenar la caché del bundle
#
# El bundle de Tectonic está fijado por el binario del flake y se cachea en
# .cache/tectonic/ (ignorado por git). Ver docs/trabajo/cv-latex/CV-02-TOOLCHAIN.md.
cv-hola *ARGS:
    bash verificacion/cv-hola.sh {{ARGS}}

# Genera el .tex del CV en español y comprueba la cobertura del esquema y el golden.
#
# La cobertura recorre content/cv/es.json ENTERO: cada hoja tiene que estar
# clasificada en app/cv/modelo.ts. Un campo nuevo sin clasificar sale rojo en vez
# de desaparecer del documento. El golden vive en pruebas/fixtures/cv/es.tex.
#
# No sirve el sitio ni toca el puerto 8099: eso es `just cv`, que sigue igual.
cv-tex:
    node --experimental-strip-types verificacion/cv-tex.mjs --idioma es --salida build/cv/es.tex --check

# Genera el .tex del CV en inglés y comprueba la cobertura y el golden (CV-09).
#
# Es la misma receta que `cv-tex` con --idioma en: el generador es uno solo, y
# la paridad ES/EN se comprueba al generar cualquiera de los dos idiomas.
cv-tex-en:
    node --experimental-strip-types verificacion/cv-tex.mjs --idioma en --salida build/cv/en.tex --check

# Compila el PDF del CV (ES y fixture EN) y mide lo que un .tex no puede
# prometer: A4, 2–3 páginas, fuentes embebidas, qpdf, orden de secciones, spans
# blancos y las mutaciones de la plantilla. NO es la verificación ATS (CV-11).
#
#   just cv-tex-pdf              # --only-cached: exige la caché preparada
#   just cv-tex-pdf --prefetch   # una vez con red para llenar la caché
cv-tex-pdf *ARGS:
    node --experimental-strip-types pruebas/cv-tex-pdf.mjs {{ARGS}}

# Compila el corpus adversarial del CV (CV-08): cargas maliciosas en todos los
# campos, compiladas de verdad, y comprobación de que no se lee ni se ejecuta nada.
#
# Va aparte de `cv-tex-pdf` porque demuestra otra cosa: el documento real tiene
# que salir limpio; el corpus tiene que salir inerte.
cv-tex-seguridad:
    CV_TEX_SEGURIDAD=1 node --experimental-strip-types --test pruebas/cv-tex-seguridad.test.ts

# Compila los PDF del CV (ES y EN) en build/cv y los promueve a public/cv solo si
# la verificación pasa. Se compila DOS veces en directorios distintos: la salida
# semántica tiene que coincidir (la igualdad de bytes solo se afirma si se mide).
# Si la salida semántica no cambió, conserva el PDF anterior y no reescribe nada.
#
#   just cv-pdf              # --only-cached: exige la caché preparada
#   just cv-pdf --prefetch   # una vez con red para llenar la caché
cv-pdf *ARGS:
    node --experimental-strip-types verificacion/cv-pdf.mjs generar {{ARGS}}

# Regenera la sección «pdf» de content/cv/lock.json y los PDF que declara,
# forzando la reescritura aunque la salida semántica no haya cambiado. Es el verbo
# de mantenimiento: el flujo normal es cv-pdf, que no genera ruido.
cv-lock *ARGS:
    node --experimental-strip-types verificacion/cv-pdf.mjs lock {{ARGS}}

# Compone los DOCX del CV (ES y EN) desde el ModeloCV con pandoc y los promueve a
# public/cv solo si el gate pasa. Lee el pipeline del PDF, no lo toca: el PDF
# sigue siendo el producto y este es el artefacto de Word.
#
#   just cv-docx              # genera si el origen cambió
#   just cv-docx --forzar     # recompone y reescribe el lock igualmente
#
# La sección «docx» del lock guarda el hash del .docx publicado (el contrato) y
# el hash del origen (Markdown + reference.docx + pandoc), que es lo que decide
# si hay que regenerar: un .docx es un ZIP con fechas y nunca da los mismos
# bytes, así que la frescura se mide por el origen, no por los bytes.
cv-docx *ARGS:
    node --experimental-strip-types verificacion/cv-docx.mjs generar {{ARGS}}

# El verbo de mantenimiento del DOCX: compone y reescribe el lock SIEMPRE.
cv-docx-lock *ARGS:
    node --experimental-strip-types verificacion/cv-docx.mjs lock {{ARGS}}

# Comprueba que el lock corresponde con el contenido, con los PDF de public/cv y
# con el entorno (Tectonic, bundle, qpdf, mupdf, poppler). No compila.
cv-lock-verificar:
    #!/usr/bin/env bash
    set -euo pipefail
    # Las DOS secciones del lock: el PDF (con Tectonic y los lectores) y el
    # DOCX (con pandoc). Cada verificador nombra la unidad que falla.
    node --experimental-strip-types verificacion/cv-pdf.mjs verificar
    node --experimental-strip-types verificacion/cv-docx.mjs verificar

# Verificación ATS de los PDF del CV (CV-11): ¿se pueden leer y dicen lo mismo
# que la web?
#
# Sobre public/cv/enerby-cv-{es,en}.pdf mide, con DOS motores independientes:
# A4 y páginas en rango; fuentes embebidas, sin Type 3 y con Unicode; metadatos
# Title/Author/Subject/Lang; secciones esperadas y en orden; contacto y teléfono;
# cobertura campo a campo del JSON; texto blanco, diminuto, fuera de página o
# duplicado; imágenes; URIs; keywords. Si existe dist/, comprueba que el teléfono
# NO está en el HTML indexable y que la web y el PDF cuentan lo mismo.
#
#   just cv-ats            # los dos idiomas, contra dist/ si existe
#   just cv-ats --sin-html # sin paridad (no exige build)
cv-ats *ARGS:
    node --experimental-strip-types verificacion/cv-ats.mjs {{ARGS}}

# El gate VISUAL del CV: renderiza cada página a PNG (build/cv-visual/) para
# revisión y mide la mancha con pdftotext -bbox: márgenes reales por página,
# palabras y texto fuera del papel. Los demás gates son textuales; este es el
# que ve la PÁGINA.
#
#   just cv-visual              # ES y EN, 110 dpi
#   just cv-visual --idioma en  # uno solo
cv-visual *ARGS:
    node --experimental-strip-types verificacion/cv-visual.mjs {{ARGS}}

# Las pruebas del CV que no compilan nada: generador, contrato, lock, ATS sobre
# PDFs sintéticos, traducción, workflow y panel. Node las corre con su runner,
# sin dependencia nueva.
#
# El glob se exige NO VACÍO: con un patrón que no casa nada, node --test sale
# cero y el gate quedaría verde por ausencia. cv-tex-seguridad entra, pero sin
# CV_TEX_SEGURIDAD=1 no compila el corpus adversarial: compilarlo es la receta
# cv-tex-seguridad (Tectonic), que no va en este verbo barato.
cv-pruebas:
    #!/usr/bin/env bash
    set -euo pipefail
    shopt -s nullglob
    archivos=(pruebas/cv-*.test.ts)
    (( ${#archivos[@]} )) || { echo "cv-pruebas: cero archivos; el gate no puede estar verde por vacío" >&2; exit 1; }
    node --test --experimental-strip-types "${archivos[@]}"

# El gate completo del CV en un solo verbo:
#
#   tex ES/EN  → el .tex generado coincide con el golden y la cobertura clasifica
#                cada hoja (no compila: barato)
#   pdf        → compila DOS veces en directorios distintos, verifica y promueve
#                a public/cv solo si la salida semántica cambió
#   ats        → lee el PDF servido con dos motores y, si hay dist/, lo compara
#                con la web
#   lock       → el lock corresponde con el contenido, con los PDF y con el
#                entorno (Tectonic, bundle, qpdf, mupdf, poppler)
#   visual     → renderiza cada página a PNG y mide márgenes y texto fuera del
#                papel (el único gate que mira la PÁGINA)
#   pruebas    → las pruebas puras del CV
#
# Exige la caché del bundle de Tectonic (--only-cached): una vez con red,
# «just cv-pdf --prefetch» o «just cv-hola --prefetch» la llena. Si falta, el
# verbo FALLA y lo dice: no se declara verde sin haber compilado.
#
# NO va dentro de «ci»: compilar y leer PDFs tarda minutos y haría caro el gate
# de cada commit. «ci» corre las pruebas puras; esto se corre antes de subir
# (está en «antes-de-subir») y en el workflow del CV.
cv-verificar: cv-tex cv-tex-en cv-pdf cv-ats cv-lock-verificar cv-visual cv-pruebas

# Prepara la caché del bundle de Tectonic compilando CON RED cada documento
# real que un gate compila, y después exige que TODOS compilen SIN RED.
#
# No basta `cv-hola`: usa article 11pt, mientras el CV usa 10pt/a4paper
# (size10.clo) y el corpus carga más paquetes. Una caché «con índice pero
# incompleta» hacía que `probar` ejecutara el corpus y fallara con un LaTeX
# Error críptico (PR #80). Esto es también el comando de reparación.
cv-prefetch:
    #!/usr/bin/env bash
    set -euo pipefail
    # 0 · Índice del bundle. `cv-pdf --prefetch` exige un .tar en
    #     bundles/hashes ANTES de compilar (entornoReal): con la caché vacía no
    #     hay ninguno y no puede arrancar. cv-hola --prefetch es el único paso
    #     que parte de cero y crea el índice.
    indice=0
    for archivo in .cache/tectonic/bundles/hashes/*.tar; do
      if [[ -e "$archivo" ]]; then
        indice=1
        break
      fi
    done
    if (( indice == 0 )); then
      just cv-hola --prefetch
    fi
    # 1 · Con red: cada documento que un gate compila.
    just cv-pdf --prefetch
    just cv-tex-pdf --prefetch
    CV_TEX_SEGURIDAD=1 CV_TEX_SEGURIDAD_PREFETCH=1 \
      node --experimental-strip-types --test pruebas/cv-tex-seguridad.test.ts
    # 2 · Sin red: los mismos documentos con --only-cached. Un fallo nombra el
    #     documento y el archivo que falta, en vez de dejarlo a `probar`.
    verificar() {
      local documento="$1"
      shift
      if "$@"; then
        return 0
      fi
      local faltan=""
      local encontrado
      while IFS= read -r encontrado; do
        # LaTeX también nombra «#1.#2» desde macros internas: no es un archivo.
        [[ "$encontrado" =~ ^[[:alnum:]._-]+$ ]] || continue
        faltan+="$encontrado "
      done < <(grep -rhoE "File \`[^']+' not found" build 2>/dev/null |
        sed -E "s/^File \`([^']+)' not found$/\1/" | sort -u)
      echo "cv-prefetch: $documento no compila con --only-cached. Falta: ${faltan:-ver el log de la compilación}" >&2
      exit 1
    }
    verificar "CV ES/EN (cv-pdf)" just cv-pdf
    verificar "plantilla TeX (cv-tex-pdf)" just cv-tex-pdf
    verificar "corpus adversarial (CV-08)" env CV_TEX_SEGURIDAD=1 node --experimental-strip-types --test pruebas/cv-tex-seguridad.test.ts
    # 3 · Marca de caché COMPLETA, con el digest que declara el lock. Los
    #     workflows la comparan (cv-cache) y reparan una caché parcial en vez
    #     de dejar que el gate falle. Solo se escribe tras verificar todo.
    node -e 'const l=require("./content/cv/lock.json"); process.stdout.write(l.pdf.entorno.bundleDigest)' \
      > .cache/tectonic/COMPLETO
    echo "cv-prefetch: caché completa ($(cat .cache/tectonic/COMPLETO))"


# ¿La caché de Tectonic está COMPLETA? Compara la marca que escribe cv-prefetch
# con el digest del bundle que declara content/cv/lock.json.
#
# Es una PREGUNTA, no un gate del producto: exit 1 significa «hay que
# prefetchear». Los workflows la usan en un `if` y después corren cv-prefetch.
cv-cache:
    #!/usr/bin/env bash
    set -euo pipefail
    esperado="$(node -e 'const l=require("./content/cv/lock.json"); process.stdout.write(String(l.pdf?.entorno?.bundleDigest ?? ""))')"
    if [[ -z "$esperado" ]]; then
      echo "cv-cache: el lock no declara bundleDigest: ejecuta «just cv-lock»" >&2
      exit 1
    fi
    actual=""
    if [[ -f .cache/tectonic/COMPLETO ]]; then
      actual="$(tr -d '[:space:]' < .cache/tectonic/COMPLETO)"
    fi
    if [[ "$actual" != "$esperado" ]]; then
      echo "cv-cache: incompleta (marca «${actual:-ninguna}», lock «$esperado»): ejecuta «just cv-prefetch»" >&2
      exit 1
    fi
    # La marca dice que cv-prefetch terminó; la sonda dice que la caché
    # RESTAURADA todavía compila. Un formato truncado conserva la marca, y sin
    # esto el fallo aparecería críptico en el gate que compila.
    sonda="$(mktemp -d)"
    trap 'rm -rf "$sonda"' EXIT
    printf '\\documentclass[10pt,a4paper]{article}\n\\begin{document}ok\n\\end{document}\n' > "$sonda/sonda.tex"
    if ! XDG_CACHE_HOME="$PWD/.cache" tectonic --only-cached "$sonda/sonda.tex" >/dev/null 2>&1; then
      echo "cv-cache: la marca coincide pero el bundle no compila (caché corrupta): ejecuta «just cv-prefetch»" >&2
      exit 1
    fi
    echo "cv-cache: completa y compila ($esperado)"
# Repara la caché de Tectonic si la marca no coincide con el lock: PURGA la
# caché entera (una caché corrupta o parcial no se reutiliza: restaurarla otra
# vez es el bucle del PR #80) y prefetcha; al final exige la marca.
#
# Es lo que ejecutan los jobs que compilan, después de actions/cache/restore y
# antes de actions/cache/save: guardar solo lo que esta receta deja completo.
cv-cache-reparar:
    #!/usr/bin/env bash
    set -euo pipefail
    if just cv-cache; then
      echo "cv-cache-reparar: caché completa, no se toca"
      exit 0
    fi
    echo "cv-cache-reparar: caché incompleta o corrupta; se purga y se prefetcha" >&2
    rm -rf .cache/tectonic
    just cv-prefetch
    just cv-cache

# Traduce ES→EN con el pipeline incremental (CV-15) o genera un borrador.
#
# Es el CLI tal cual, sin valores escondidos: un verbo que adivina proveedor y
# modo puede escribir content/cv/en.json sin que se lo pidan. Ejemplos:
#
#   just cv-traducir --proveedor mock --dry-run   # plan en seco, no escribe
#   just cv-traducir --proveedor mock --check     # el EN y el lock están vigentes
#   just cv-traducir --proveedor openai-compatible # traduce de verdad (entorno)
#   just cv-traducir --proveedor mock --salida build/cv/en.json --check
cv-traducir *ARGS:
    node --experimental-strip-types verificacion/cv-traducir.mjs {{ARGS}}

# Revisa lo pendiente del pipeline: marca como «revisado» cada unidad con el
# diff delante y pide confirmación. Con --si acepta todo sin preguntar.
#
#   just cv-revisar           # interactivo
#   just cv-revisar --si      # acepta todo (para que un humano mire el diff)
cv-revisar *ARGS:
    node --experimental-strip-types verificacion/cv-traducir.mjs --proveedor mock --revisar {{ARGS}}

# La matriz de mutaciones: aplica cada mutación en una COPIA temporal y exige
# que el gate específico se ponga rojo. Una mutación que no se puede aplicar se
# declara NO EJECUTADA y la matriz no se declara completa.
#
#   just cv-mutaciones            # todas
#   just cv-mutaciones --solo url-javascript   # una, para depurar
cv-mutaciones *ARGS:
    node --experimental-strip-types verificacion/cv-mutaciones.mjs {{ARGS}}

# El CABLEADO del endpoint de contacto, en workerd real.
#
# Existe porque las pruebas cubren las FUNCIONES y el defecto vive en el CABLE: una
# revisión adversarial borró el `avisarUnaVez` del handler —reintroduciendo el
# silencio que todo ese trabajo existe para matar— y las 44 pruebas siguieron verdes.
# Ya había pasado con la costura de Turnstile. A la tercera vez que un gate se
# declara y no existe, la respuesta es arrancar el runtime de verdad.
#
# No toca nada remoto: base D1 local, doble de Resend, y el secreto de PRUEBA de
# Turnstile, que Cloudflare resuelve sin red.
cableado: build
    #!/usr/bin/env bash
    set -euo pipefail
    fuser -k 8788/tcp 8123/tcp 2>/dev/null || true
    # La base local se crea con el esquema VERSIONADO, no a mano: si el esquema del
    # repo se desincroniza del de producción, esto falla y se nota aquí.
    pnpm exec wrangler d1 execute enerby-contacto --local --file esquema/001-mensajes.sql >/dev/null
    # Y se marca como base de PREVIEW, que es lo que el centinela de
    # `server/utils/entorno.ts` exige para dejar escribir fuera de producción. El
    # valor no puede ir en el esquema: ese fichero lo comparten las dos bases.
    pnpm exec wrangler d1 execute enerby-contacto --local --command \
      "INSERT INTO meta (clave, valor) VALUES ('entorno','preview') ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor" >/dev/null
    trap 'fuser -k 8788/tcp 8123/tcp 2>/dev/null || true' EXIT
    node verificacion/cableado.mjs

# Construye, sirve y recorre en un solo comando. Lo que se ejecuta antes de subir.
# `ci` va DELANTE, y no es cosmético: sin él este verbo construía y recorría sin
# haber pasado lint, tipos ni pruebas. Dos PR salieron con el lint roto y el CI murió
# en su primer verbo, así que typecheck, probar, secretos y build no llegaron a
# correr NUNCA en ellos — y el local había dicho «TODO OK». Un verbo que se llama
# «antes de subir» y no corre el gate es una promesa falsa.
#
# `cv-verificar` va detrás porque compila el CV (LaTeX) y lee los PDFs: es caro
# para cada commit y obligatorio antes de subir un cambio del CV. Si la caché de
# Tectonic falta, FALLA nombrando el comando que la llena; no se salta en
# silencio.
antes-de-subir: ci cableado cv-verificar recorrido-servido

# Sirve dist/ en :8099 y corre el recorrido (dos motores reales).
#
# Separado de `antes-de-subir` para que ci.yml pueda ejecutar SOLO esto: sin
# Tectonic, sin CV y sin el resto del gate, que ya corre en sus propios jobs.
recorrido-servido: instalar build
    #!/usr/bin/env bash
    set -euo pipefail
    liberar() {
      if fuser -k 8099/tcp 2>/dev/null; then
        echo "recorrido-servido: puerto 8099 liberado" >&2
      fi
    }
    liberar
    (cd dist && python3 -m http.server 8099 --bind 127.0.0.1 >/dev/null 2>&1) &
    servidor=$!
    # Se libera el puerto pase lo que pase: un servidor zombi en 8099 hace que el
    # siguiente recorrido mida el build ANTERIOR y dé un verde que no significa nada.
    cerrar() {
      if kill "$servidor" 2>/dev/null; then :; fi
      liberar
    }
    trap cerrar EXIT
    sleep 1
    just recorrido

# Sirve el build de producción en :8099 para verificarlo con un navegador real.
# Se mata por PUERTO, nunca con pkill -f: ese patrón puede matchear el propio shell.
servir: build
    -fuser -k 8099/tcp 2>/dev/null
    cd dist && python3 -m http.server 8099 --bind 127.0.0.1

# Libera el puerto del servidor local
parar:
    -fuser -k 8099/tcp 2>/dev/null

# Borra artefactos de build
limpiar:
    rm -rf .nuxt .output dist node_modules/.cache
