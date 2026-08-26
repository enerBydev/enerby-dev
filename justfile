# enerby.dev — LA COSTURA (methodOS)
#
# ESTE ARCHIVO ES EL PIPELINE. `just ci` es exactamente lo que ejecuta
# .github/workflows/ci.yml: el CI lo INVOCA, no lo copia, así que local y remoto no
# pueden divergir por descuido (LOOP-4). Para cambiar el gate se edita este archivo.
#
# Derivado de methodos/templates/proyectos/dioxus/justfile, con dos añadidos propios
# de este repo: el paso de CSS (Tailwind v4) y el empaquetado para Cloudflare Pages.

# Lista los verbos disponibles
default:
    @just --list --unsorted

# ── El gate ──────────────────────────────────────────────────────────────────────
ci: fmt-check lint test secretos audit

# ── Los verbos del gate ──────────────────────────────────────────────────────────

# Formatea el código
fmt:
    cargo fmt

# Falla si el formato no es el canónico (CODE-4)
fmt-check:
    cargo fmt --check

# Análisis estático; toda advertencia es un error (CODE-4).
# `dead_code` está exento a nivel de crate mientras dura la demolición de la v1;
# la exención lleva fecha y tarea de retirada en src/main.rs. Ver PLAN.md F06-T8.
lint:
    cargo clippy --all-features --locked -- -D warnings

# Suite de pruebas (BUILD-1)
test:
    cargo test --all-features --locked

# Auditoría de vulnerabilidades (BUILD-4). Advisory a propósito: el '-' ignora el
# exit code, así que una CVE nueva AVISA en el log en vez de tumbarte el gate a las
# 3 AM (methodOS ADR-0009: los secretos bloquean, las vulnerabilidades avisan).
audit:
    -cargo audit

# Escaneo de secretos. BLOQUEANTE, a diferencia de `audit` (methodOS ADR-0009: un
# secreto filtrado no se arregla revocando después; una CVE nueva sí puede esperar).
secretos:
    gitleaks git --no-banner --redact

# Comprobación rápida de tipos
check:
    cargo check --all-features --locked

# ── CSS ──────────────────────────────────────────────────────────────────────────
# Tailwind v4 es CSS-first: toda la configuración vive en @theme dentro de input.css.
# No hay tailwind.config.js — se borró el 2026-08-22 porque la v4 ni lo lee.

# Genera assets/tailwind.css desde input.css
css:
    npm run tailwind:build

# Regenera el CSS en cada cambio
css-watch:
    npm run tailwind:watch

# ── Dioxus ───────────────────────────────────────────────────────────────────────

# Servidor de desarrollo con recarga en caliente
serve: css
    dx serve

# Portada de obra (feature construction), para ver el modo mantenimiento
serve-obra: css
    dx serve --features construction

# Artefactos de producción en target/dx/enerby_dev/release/web/public
build: css
    dx build --release

# ── SSG ──────────────────────────────────────────────────────────────────────────
# Plan B del spike F02-T3: `dx build --ssg` exige un build de servidor fullstack Y
# aun así descartaría las rutas dinámicas, porque la implementación por defecto de
# Routable::static_routes() filtra todo segmento no estático. Aquí se renderiza cada
# ruta con dioxus-ssr y una MemoryHistory, y la lista la controlamos entera.

# Prerenderiza todas las rutas a dist-ssg/ (requiere `just build` antes)
prerender:
    cargo run --features prerender

# Build completo con SSG: cliente + prerenderizado
build-ssg: build prerender
    @echo "salida SSG en dist-ssg/"

# Borra los artefactos de compilación
clean:
    cargo clean

# ── Verificación de que el gate es un gate ───────────────────────────────────────
# Un gate que nunca ha fallado no está probado. Este verbo corrompe el frontmatter
# de un post, comprueba que `just test` se pone ROJO, y lo restaura. Si sale verde
# con el post roto, el gate es decorativo y hay que arreglarlo.
probar-gate:
    #!/usr/bin/env bash
    set -euo pipefail
    trap 'git checkout -- content/blog/post_2.es.md' EXIT
    sed -i 's/^tags:$/tags: "sin cerrar/' content/blog/post_2.es.md
    if cargo test --all-features --locked >/dev/null 2>&1; then
        echo "FALLO: los tests pasan con un post corrupto. El gate no detecta nada."
        exit 1
    fi
    echo "ok: el gate detecta un post corrupto"
