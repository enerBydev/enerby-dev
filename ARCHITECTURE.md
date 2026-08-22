# ARCHITECTURE

Lo que no se deduce leyendo el código. Todo lo demás se aprende ejecutando `just ci`.

**Qué es.** Portafolio y blog de enerby.dev: SPA en Rust/Dioxus 0.7 compilada a WASM,
desplegada en Cloudflare Pages. En reconstrucción hacia la v2 — ver `PLAN.md`.

**El pipeline es el `justfile`.** `just ci` es el gate, y `.github/workflows/ci.yml` lo
*ejecuta* en vez de copiarlo, así que local y remoto no pueden divergir. Para cambiar el
gate se edita el justfile, nunca el workflow.

**El entorno lo declara el proyecto.** `flake.nix` + `.envrc`: fuera del devshell no hay
`dx`, ni `node`, ni un `rustc` con target `wasm32`. Todo comando va dentro de
`nix develop` o de `direnv exec`.

**No hay CLAUDE.md, a propósito.** Existió uno el 2026-08-22 y a las pocas horas ya
afirmaba tres cosas falsas: que el proyecto no compilaba, que no había devshell, y que
existían cinco archivos recién borrados. Un documento enciclopédico no envejece neutro,
empieza a mentirle al agente (methodOS LOOP-5).

**El contenido va embebido en el binario.** `rust-embed` mete `content/blog/*.md` dentro
del WASM en tiempo de compilación; no hay fetch en runtime ni CMS. Un archivo con
frontmatter inválido **se descarta en silencio** para que un post roto no tumbe el índice
— por eso existe `just probar-gate`, que corrompe un post a propósito y exige que la
suite se ponga roja. Sin él, una regresión de parseo vaciaría el blog sin que nada fallara.

**El slug de una pieza no sale del nombre del archivo.** Sale del campo `slug` del
frontmatter de la variante `.en.md`, que es la fuente de verdad; la `.es.md` se agrupa
bajo ese mismo slug canónico y hace de traducción.

**`#![allow(dead_code)]` es temporal y tiene fecha.** La v1 se demuele por fases y ~120
avisos viven en archivos que se reescriben enteros. Es la única categoría exenta; el resto
sigue en `-D warnings`. Se retira en F06-T8.

**Dos trampas de plataforma que ya se pagaron.** `wasm-bindgen` (crate) y
`wasm-bindgen-cli` deben coincidir *exactamente* o el empaquetado del cliente muere
después de compilar el servidor; el `shellHook` avisa. Y `RUSTFLAGS` va vacío: aquí se
compila a dos targets y un `-fuse-ld` llegaría también a `wasm32`, que no lo entiende.

**Cloudflare Pages: el build git-conectado hace timeout.** Compila `dioxus-cli` desde
fuente en cada deploy y supera el límite de 20 minutos; el último build de producción que
pasó es del 2026-06-05. Mientras dure, se despliega por direct upload. Se arregla en F08.
