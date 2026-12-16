# CV-02 · Toolchain Tectonic/Nix y fuentes vendorizadas

- **Issue:** #38 · CV-02
- **Rama:** `cv/CV-02-toolchain` · **PR →** `feature/cv-latex`
- **Worktree:** `/home/enerby/Github_Proyectos/MyCode/Rust_Proyects/enerby.dev-worktrees/cv-latex/CV-02`
- **Base:** `b86151d3b3e72df5a526b35e6e2b056535d96908` (`feature/cv-latex` tras integrar CV-01)
- **Modelo dev/eval:** `subq/subq-savant-1.4` (SubQ Savant 1.4)
- **Gate:** G1

Este documento registra el toolchain LaTeX de la campaña, las fuentes
vendorizadas, el bundle/caché de Tectonic y las limitaciones medidas. No afirma
nada que no se haya ejecutado: los comandos y sus códigos de salida están abajo.

## 1. Versiones exactas

Salen del nixpkgs fijado en `flake.lock` (rev `56c02bc00adcf003215cc4bd996d6efaf4cff188`,
nixos-unstable), no del canal global de la máquina.

| Herramienta | Paquete nixpkgs | Versión |
|---|---|---|
| Tectonic | `tectonic` | `0.17.0` |
| Poppler | `poppler-utils` | `26.06.0` (`pdfinfo`/`pdffonts`) |
| qpdf | `qpdf` | `12.3.2` |
| MuPDF | `mupdf` | `1.27.2` (`mutool`) |
| actionlint | `actionlint` | `1.7.12` |
| ShellCheck | `shellcheck` | `0.11.0` |
| Jost | `jost` | `3.5` |
| JetBrains Mono | `jetbrains-mono` | `2.304` |

`flake.lock` **no cambia**: se añaden paquetes al `devShell` del mismo nixpkgs.

Salida real de `nix develop -c just cv-toolchain` (exit 0):

```text
tectonic:   Tectonic 0.17.0
poppler:    pdfinfo version 26.06.0
qpdf:       qpdf version 12.3.2
mupdf:      mutool version 1.27.2
actionlint: 1.7.12
shellcheck: 0.11.0
fuentes:    OK (4 TTF + licencias OFL en content/cv/fuentes)
```

## 2. Fuentes vendorizadas

Directorio: `content/cv/fuentes/`. Son TTF estáticos reales copiados de los
paquetes de nixpkgs (contenido verificado con `file` y con la propia compilación):

| Archivo | Peso | Origen |
|---|---|---|
| `Jost-300-Light.ttf` | 300 Light | `nixpkgs#jost` 3.5 · `share/fonts/truetype/` |
| `Jost-400-Book.ttf` | 400 Book | `nixpkgs#jost` 3.5 · `share/fonts/truetype/` |
| `Jost-500-Medium.ttf` | 500 Medium | `nixpkgs#jost` 3.5 · `share/fonts/truetype/` |
| `JetBrainsMono-Regular.ttf` | 400 Regular | `nixpkgs#jetbrains-mono` 2.304 · `share/fonts/truetype/` |

Licencias: `OFL-Jost.txt` (de `LICENSE.md` del código fuente de Jost) y
`OFL-JetBrainsMono.txt` (del tarball oficial de JetBrains Mono). SHA256 y
procedencia en `content/cv/fuentes/LEEME.md`.

**Por qué no se reutilizan `public/fonts/*.woff2`:** XeTeX/Tectonic no consume
WOFF2. Se comprobó que en `public/fonts/` solo hay WOFF2
(`jost-300/400/500.woff2`, `jbmono-400.woff2`); para LaTeX hacen falta TTF/OTF.

## 3. Bundle y caché de Tectonic

Tectonic no usa un TeX Live instalado: compila con un *bundle* de recursos.

- **Bundle por defecto** de Tectonic 0.17.0 (el que trae el binario del flake):
  `https://data1.fullyjustified.net/tlextras-2022.0r0.tar`
- **Caché:** `$XDG_CACHE_HOME/tectonic/bundles`. En este repo se usa
  `.cache/tectonic/bundles` (`.cache/` ya está en `.gitignore`).
  Verificado con `tectonic -X show user-cache-dir`:
  `/home/enerby/.cache/tectonic/bundles` sin `XDG_CACHE_HOME`, y
  `<repo>/.cache/tectonic/bundles` con `XDG_CACHE_HOME=<repo>/.cache`.
- **La caché es bajo demanda**: guarda los archivos que cada compilación pide,
  no el bundle entero. Medido: una compilación con `\documentclass[11pt]` no deja
  `size10.clo`; un documento con la clase a 10pt falla con `File 'size10.clo' not found`
  hasta que se compila una vez con red. Por eso el prefetch debe hacerse con los
  documentos reales (la plantilla del CV), no con un hola-mundo distinto.

### Preparar la caché (una vez, con red)

```bash
nix develop -c just cv-hola --prefetch
```

### Compilar sin red (con la caché preparada)

```bash
nix develop -c just cv-hola
```

La receta usa `tectonic --only-cached`: prohíbe descargar recursos. En esta
máquina `unshare -n` no está permitido (`unshare: error al dejar de compartir:
Operación no permitida`, exit 1), así que la ausencia de red se demuestra con
`--only-cached` más un proxy muerto (`https_proxy=http://127.0.0.1:9`), que hace
fallar cualquier intento de salida en vez de dejarlo pasar en silencio.

## 4. Documento mínimo y gate reproducible

`verificacion/cv-hola.sh` genera `build/cv-hola/hola.tex` (no versionado;
`build/` está en `.gitignore`) y lo compila. El documento usa `fontspec` con las
cuatro fuentes vendorizadas por ruta y extensión explícitas:

```tex
\newfontfamily\jostlight{Jost-300-Light}[Path=../../content/cv/fuentes/, Extension=.ttf]
\newfontfamily\jostbook{Jost-400-Book}[Path=../../content/cv/fuentes/, Extension=.ttf]
\newfontfamily\jostmedium{Jost-500-Medium}[Path=../../content/cv/fuentes/, Extension=.ttf]
\newfontfamily\jostmono{JetBrainsMono-Regular}[Path=../../content/cv/fuentes/, Extension=.ttf]
```

Tras compilar, el script exige que `pdffonts` liste las cuatro fuentes. Sin esa
comprobación, una sustitución silenciosa de fontspec produciría un PDF “válido”
con otra tipografía.

Evidencia:

```text
$ nix develop -c just cv-hola --prefetch
cv-hola: compilando con red para llenar la caché en <repo>/.cache/tectonic
...
cv-hola: OK · <repo>/build/cv-hola/hola.pdf        # exit 0

$ nix develop -c just cv-hola
cv-hola: compilando con --only-cached (sin red para recursos ya cacheados)
note: using only cached resource files
...
cv-hola: OK · <repo>/build/cv-hola/hola.pdf        # exit 0

$ pdffonts build/cv-hola/hola.pdf
IHAIZV+Jost-Medium                   CID TrueType  Identity-H  emb yes
BZIVMZ+Jost-Book                     CID TrueType  Identity-H  emb yes
IXFAWU+Jost-Light                    CID TrueType  Identity-H  emb yes
TQTHRL+JetBrainsMono-Regular         CID TrueType  Identity-H  emb yes
YEUUOC+LMRoman10-Regular-Identity-H  CID Type 0C   Identity-H  emb yes
```

`LMRoman10` es la fuente base de LaTeX para lo que no lleva familia explícita;
las cuatro fuentes del CV están embebidas y verificadas.

## 5. Mutaciones (pruebas negativas)

| Mutación | Comando | Resultado medido |
|---|---|---|
| Quitar `tectonic` del devShell (copia del flake) | `nix develop /tmp/opencode/cv-mut-tectonic -c bash -c 'just cv-toolchain'` | **exit 1** · `cv-toolchain: falta 'tectonic' en PATH; entra con 'nix develop' (flake.nix)` |
| Caché vacía + sin salida a red | `XDG_CACHE_HOME=<vacía> https_proxy=http://127.0.0.1:9 … bash verificacion/cv-hola.sh` | **exit 101** · `this bundle isn't cached, and we couldn't get it from the internet` · sin PDF |
| Quitar `Jost-500-Medium.ttf` de una copia | `tectonic --only-cached hola.tex` | **exit 1** · `Package fontspec Error: The font "Jost-500-Medium" cannot be found` · sin PDF |

La segunda mutación no descarga nada: el intento de red muere en el proxy
muerto. La tercera demuestra que no hay sustitución silenciosa: sin la fuente,
no hay PDF.

## 6. Gates ejecutados

| Gate | Comando | Exit | Nota |
|---|---|---|---|
| Toolchain | `nix develop -c just cv-toolchain` | 0 | versiones exactas + 4 TTF + licencias |
| Documento | `nix develop -c just cv-hola --prefetch` | 0 | llena la caché del bundle |
| Offline | `nix develop -c just cv-hola` | 0 | `--only-cached` |
| CI completo | `nix develop -c just ci` | 0 | ver nota de audit abajo |
| Flake | `nix flake check` | 0 | x86_64-linux; avisa de que omite aarch64 |
| Diff | `git diff --check` | 0 | sin espacios colgantes |

`just ci` sale 0, pero `audit` es advisory por diseño (prefijo `-` en el
justfile): imprime **126 vulnerabilidades preexistentes** de pnpm (16 low, 49
moderate, 57 high, 4 critical) sin tumbar el gate. No son de CV-02 y no se
ocultan aquí; el resto de verbos del CI pasó.

## 7. Limitaciones

- **`unshare -n` no permitido** en este entorno (EPERM). El “sin red” se prueba
  con `--only-cached` + proxy muerto, no con un namespace de red.
- **Tectonic 0.17 hace panic (exit 101)**, no un error limpio, cuando el bundle
  no está cacheado: el mensaje es explícito y no hay descarga silenciosa, pero no
  es un error de usuario presentable.
- **El bundle no está fijado por hash en este repo**: es el bundle por defecto
  compilado en Tectonic 0.17.0 del nixpkgs del flake. La caché es mutable y bajo
  demanda. CV-10 (compilación hermética y lock de frescura) debe fijar el bundle
  y sus hashes.
- **La caché no se versiona**: un clon limpio necesita un prefetch con red antes
  de poder compilar offline. El workflow de CV-12 tendrá que cachearla o
  prefetchear.
- `just cv-hola` **no** entra en `just ci`: depende de la caché y del bundle. El
  gate barato es `just cv-toolchain`; la compilación es un gate aparte.

## 8. Archivos de este issue

- `flake.nix` · paquetes del devShell (sin tocar `flake.lock`).
- `justfile` · recetas `cv-toolchain` y `cv-hola` (las recetas de navegadores no se tocan).
- `verificacion/cv-hola.sh` · gate reproducible del documento mínimo.
- `content/cv/fuentes/` · 4 TTF + 2 licencias OFL + créditos + `LEEME.md`.
- `.gitignore` · `build/`.
- `docs/trabajo/cv-latex/CV-02-TOOLCHAIN.md` · este documento.

`SEGUIMIENTO.md` no se toca: lo gestiona el orquestador.