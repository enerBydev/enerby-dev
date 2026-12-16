#!/usr/bin/env bash
# CV-02 · documento mínimo con las fuentes vendorizadas y Tectonic.
#
# Genera build/cv-hola/hola.tex (no versionado) y lo compila. Por defecto usa
# --only-cached: no sale a la red. La primera vez hay que llenar la caché con
# --prefetch (ver docs/trabajo/cv-latex/CV-02-TOOLCHAIN.md).
#
# Uso:
#   verificacion/cv-hola.sh               # compila con --only-cached
#   verificacion/cv-hola.sh --prefetch    # compila con red para cachear el bundle
#
# La caché vive en $XDG_CACHE_HOME/tectonic/bundles (por defecto .cache/ del repo,
# que ya está en .gitignore).
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FUENTES="$RAIZ/content/cv/fuentes"
SALIDA="$RAIZ/build/cv-hola"
export XDG_CACHE_HOME="${XDG_CACHE_HOME:-$RAIZ/.cache}"

modo=cached
case "${1:-}" in
  "")            ;;
  --prefetch)    modo=prefetch ;;
  --only-cached) modo=cached ;;
  -h|--help)
    sed -n '2,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
    exit 0 ;;
  *)
    echo "cv-hola: argumento desconocido: $1 (usa --prefetch o --only-cached)" >&2
    exit 2 ;;
esac

for cmd in tectonic pdffonts; do
  command -v "$cmd" >/dev/null 2>&1 || {
    echo "cv-hola: falta '$cmd' en PATH; entra con 'nix develop' (flake.nix)" >&2
    exit 1
  }
done

requeridas=(Jost-300-Light Jost-400-Book Jost-500-Medium JetBrainsMono-Regular)
for f in "${requeridas[@]}"; do
  [[ -s "$FUENTES/$f.ttf" ]] || {
    echo "cv-hola: falta la fuente $FUENTES/$f.ttf; no se compila con sustitutos" >&2
    exit 1
  }
done

mkdir -p "$SALIDA"
# Heredoc CITADO: el TeX está lleno de barras invertidas y el shell no debe tocarlas.
# La ruta a las fuentes es relativa a build/cv-hola/ (se hace cd justo después).
cat > "$SALIDA/hola.tex" <<'TEX'
\documentclass[11pt]{article}
\usepackage{fontspec}
\setlength{\parindent}{0pt}

\newfontfamily\jostlight{Jost-300-Light}[Path=../../content/cv/fuentes/, Extension=.ttf]
\newfontfamily\jostbook{Jost-400-Book}[Path=../../content/cv/fuentes/, Extension=.ttf]
\newfontfamily\jostmedium{Jost-500-Medium}[Path=../../content/cv/fuentes/, Extension=.ttf]
\newfontfamily\jostmono{JetBrainsMono-Regular}[Path=../../content/cv/fuentes/, Extension=.ttf]

\begin{document}
{\jostmedium Hola desde Tectonic y Jost 500 Medium}\\[0.5em]
{\jostbook El CV usa Jost 400 Book como fuente principal.}\\[0.5em]
{\jostlight Esta línea es Jost 300 Light.}\\[0.5em]
{\jostmono const cv = "JetBrains Mono 400";}
\end{document}
TEX

cd "$SALIDA"
if [[ "$modo" == prefetch ]]; then
  echo "cv-hola: compilando con red para llenar la caché en $XDG_CACHE_HOME/tectonic"
  tectonic --keep-logs hola.tex
else
  echo "cv-hola: compilando con --only-cached (sin red para recursos ya cacheados)"
  tectonic --only-cached hola.tex
fi

# Que el PDF use LAS fuentes fijadas. Sin esta comprobación, fontspec puede
# sustituir en silencio y el PDF saldría "bien" con otra tipografía.
listado="$(pdffonts hola.pdf)"
for f in Jost-Light Jost-Book Jost-Medium JetBrainsMono-Regular; do
  if ! grep -q "$f" <<<"$listado"; then
    echo "cv-hola: '$f' no aparece en hola.pdf (¿sustitución silenciosa?)" >&2
    echo "$listado" >&2
    exit 1
  fi
done
echo "cv-hola: OK · $SALIDA/hola.pdf"