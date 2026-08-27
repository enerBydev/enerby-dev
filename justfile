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
ci: instalar lint typecheck secretos build audit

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

# Tipos. `nuxt prepare` es lo que genera .nuxt/tsconfig.json y los tipos de los
# auto-imports; sin él vue-tsc no encuentra ni `useSeoMeta`.
typecheck:
    pnpm exec nuxt prepare
    pnpm exec vue-tsc --noEmit

# Escaneo de secretos. BLOQUEANTE, a diferencia de `audit` (methodOS ADR-0009: un
# secreto filtrado no se arregla revocándolo después; una CVE nueva sí puede esperar).
secretos:
    gitleaks git --no-banner --redact

# Que el sitio compile de verdad, no solo que tipe. Un portafolio que no construye
# no es un portafolio.
build:
    pnpm run build

# Vulnerabilidades de dependencias. Advisory a propósito: el '-' ignora el exit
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
