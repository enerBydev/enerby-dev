#!/usr/bin/env bash
# =============================================================================
# Build de enerby.dev para Cloudflare Pages (git-conectado)
# =============================================================================
# POR QUÉ EXISTE ESTE ARCHIVO
#
# El build command vivía en un campo del dashboard de Pages y era:
#
#   curl …sh.rustup.rs | sh -s -- -y && cargo install dioxus-cli --locked && dx build
#
# `cargo install dioxus-cli` compila el CLI ENTERO desde fuente en cada deploy.
# Los logs del último build de producción (2026-06-06) terminan a mitad de
# `Compiling …` sin mensaje de error: es el timeout de 20 minutos de Pages.
# Desde entonces enerby.dev sirvió el deployment del 2026-06-05.
#
# Dos arreglos:
#   1. `cargo binstall` descarga el binario ya compilado (segundos, no minutos).
#      Viable porque la imagen v3 de Pages es Ubuntu 24.04 → glibc 2.39, y el
#      binario oficial de dx exige exactamente ≥ 2.39.
#   2. El comando vive AQUÍ, versionado y revisable, no en un campo web. Un
#      pipeline que sólo existe en un dashboard no se puede revisar en un PR.
#
# El campo del dashboard queda reducido a:  bash scripts/cf-build.sh
# =============================================================================
set -euo pipefail

DX_VERSION="0.7.10"
BINSTALL_VERSION="1.15.10"

echo "══════════ entorno de build ══════════"
# shellcheck disable=SC1091  # /etc/os-release solo existe en el runner
if [ -r /etc/os-release ]; then . /etc/os-release; echo "  SO      : ${PRETTY_NAME:-?}"; fi
echo "  arch    : $(uname -m)"
echo "  glibc   : $(ldd --version 2>/dev/null | head -1 || echo '?')"
echo "  node    : $(command -v node >/dev/null && node --version || echo 'ausente')"
echo "  cargo   : $(command -v cargo >/dev/null && cargo --version || echo 'ausente')"

# ── Rust ─────────────────────────────────────────────────────────────────────
# Se instala sólo si la imagen no lo trae. El perfil mínimo evita descargar
# documentación y componentes que este build no usa.
if ! command -v cargo >/dev/null 2>&1; then
  echo "══════════ instalando rust ══════════"
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \
    | sh -s -- -y --profile minimal --default-toolchain stable
fi
# shellcheck source=/dev/null
[ -f "$HOME/.cargo/env" ] && . "$HOME/.cargo/env"

echo "  rustc   : $(rustc --version)"
rustup target add wasm32-unknown-unknown

# ── dioxus-cli ───────────────────────────────────────────────────────────────
# El paso que causaba el timeout. binstall baja el release ya compilado; si no
# hubiera binario para esta plataforma, cae a compilar para no romper el deploy,
# aunque eso vuelva a arriesgar el límite de 20 min (quedaría en el log).
if ! command -v dx >/dev/null 2>&1; then
  echo "══════════ instalando dx $DX_VERSION ══════════"
  T0=$(date +%s)
  # Se baja el tarball de una version FIJA en vez de canalizar un script de
  # instalacion a un interprete: asi el build es determinista y no ejecuta lo
  # que haya en `main` de un tercero el dia del deploy.
  mkdir -p "$HOME/.local/bin"
  curl -L --proto '=https' --tlsv1.2 -sSf \
    "https://github.com/cargo-bins/cargo-binstall/releases/download/v$BINSTALL_VERSION/cargo-binstall-x86_64-unknown-linux-musl.tgz" \
    | tar -xz -C "$HOME/.local/bin" cargo-binstall
  export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$PATH"
  cargo-binstall "dioxus-cli@$DX_VERSION" --no-confirm --disable-telemetry \
    || { echo "AVISO: binstall fallo, compilando desde fuente (riesgo de timeout)"; \
         cargo install dioxus-cli --version "$DX_VERSION" --locked; }
  echo "  dx listo en $(( $(date +%s) - T0 ))s"
fi
echo "  dx      : $(dx --version)"

# ── CSS ──────────────────────────────────────────────────────────────────────
# assets/tailwind.css está versionado, pero se regenera para que no pueda
# quedar desincronizado de input.css sin que nadie lo note.
echo "══════════ css ══════════"
T0=$(date +%s)
npm ci --no-fund --no-audit --silent
npm run tailwind:build
echo "  css en $(( $(date +%s) - T0 ))s"

# ── Cliente WASM ─────────────────────────────────────────────────────────────
echo "══════════ dx build --release ══════════"
T0=$(date +%s)
dx build --release
echo "  build en $(( $(date +%s) - T0 ))s"

OUT="target/dx/enerby_dev/release/web/public"
[ -d "$OUT" ] || { echo "ERROR: no existe $OUT"; exit 1; }

# ── Cabeceras y redirecciones ────────────────────────────────────────────────
# Viven en la raíz del repo pero Pages sólo lee lo que hay en el directorio de
# salida, así que hasta ahora NO se aplicaba ninguna. Se copian.
for f in _headers _redirects; do
  if [ -f "$f" ]; then cp "$f" "$OUT/"; echo "  copiado $f"; else echo "  AVISO: falta $f"; fi
done

echo "══════════ salida ══════════"
echo "  $OUT — $(du -sh "$OUT" | cut -f1), $(find "$OUT" -type f | wc -l) archivos"
find "$OUT" -name '*.wasm' -exec ls -lh {} \; | awk '{print "  wasm: "$5}'
