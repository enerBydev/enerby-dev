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
#   1. dx se compila SIN OPTIMIZAR. No hay atajo: los releases 0.7.8/0.7.9/0.7.10
#      exigen GLIBC_2.39 y esta imagen es Ubuntu 22.04 con 2.35, asi que ningun
#      binario preconstruido arranca aqui. Ver el bloque de dioxus-cli abajo.
#   2. El comando vive AQUÍ, versionado y revisable, no en un campo web. Un
#      pipeline que sólo existe en un dashboard no se puede revisar en un PR.
#
# El campo del dashboard queda reducido a:  bash scripts/cf-build.sh
# =============================================================================
set -euo pipefail

DX_VERSION="0.7.10"
RUST_VERSION="1.97.1"   # la misma que fija flake.lock en local y el workflow en CI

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
    | sh -s -- -y --profile minimal --default-toolchain "$RUST_VERSION"
fi
# shellcheck source=/dev/null
[ -f "$HOME/.cargo/env" ] && . "$HOME/.cargo/env"

echo "  rustc   : $(rustc --version)"
rustup target add wasm32-unknown-unknown

# ── dioxus-cli ───────────────────────────────────────────────────────────────
# Este es el paso que causaba el timeout, y hay que compilarlo: NO existe binario
# preconstruido utilizable aqui. Medido el 2026-08-22 sobre los releases 0.7.8,
# 0.7.9 y 0.7.10: los tres exigen GLIBC_2.39 y esta imagen trae 2.35, asi que
# `cargo binstall` baja un binario que no arranca ("version GLIBC_2.39 not
# found"). Tampoco hay build musl: el release solo publica -gnu.
#
# La salida es compilar SIN OPTIMIZAR. dx solo orquesta —invoca cargo y
# wasm-bindgen— asi que su propia velocidad no afecta al resultado, mientras que
# compilarlo en release es lo que no cabe en los 20 minutos de Pages.
#
# Medido en la maquina de desarrollo (8 vCPU), compilacion limpia:
#   release                       > 20 min  (timeout, el fallo original)
#   --debug                          212 s  ·  766 MB
#   --debug + sin debuginfo          185 s  ·  122 MB   <- esto
if ! command -v dx >/dev/null 2>&1; then
  echo "══════════ compilando dx $DX_VERSION ══════════"
  T0=$(date +%s)
  CARGO_PROFILE_DEV_DEBUG=0 \
  CARGO_PROFILE_DEV_STRIP=symbols \
    cargo install dioxus-cli --version "$DX_VERSION" --locked --debug
  echo "  dx compilado en $(( $(date +%s) - T0 ))s"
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
# FEATURES se fija por ENTORNO en el proyecto de Pages, no aqui:
#   produccion -> FEATURES=construction   (la portada de obra que ve el publico)
#   preview    -> sin definir             (el sitio real, para ver el avance)
# Asi la misma rama sirve las dos cosas sin tocar Cargo.toml ni el codigo.
FEATURES="${FEATURES:-}"
if [ -n "$FEATURES" ]; then
  echo "══════════ dx build --release --features $FEATURES ══════════"
else
  echo "══════════ dx build --release ══════════"
fi
T0=$(date +%s)
if [ -n "$FEATURES" ]; then
  dx build --release --features "$FEATURES"
else
  dx build --release
fi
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
