# Estado de la reconstrucción v2

La cola vive aquí, fuera del contexto de cualquier sesión (methodOS LOOP-3).
El detalle de cada tarea está en [`PLAN.md`](../PLAN.md); esto es sólo el estado.

**Rama:** `feat/v2-anthology` · **Actualizado:** 2026-08-22

---

## Unidad en curso

`F03-T6` — rediseñar la portada de obra (`construction.rs`) con la marca. Es lo único de
la fase 03 que sigue arrastrando keyframes de glitch, y lo que habilita F03-T7.

## Hecho

| Tarea | Commit | Verificado con |
|---|---|---|
| F00-T1 · Inventario de versiones | — | tabla en PLAN.md contra `Cargo.lock` |
| F00-T3 · Actualizar dependencias Rust | `376bb66` | `cargo update --dry-run` sin cambios propios |
| F00-T5 · Reparar lo que rompió la actualización | `376bb66` | `cargo test` 107 verde |
| F00-T6 · Tooling de CSS al día | `e8ded22` | `npm run tailwind:build` genera 54 KB |
| F00-T7 · Auditoría de dependencias | `a1093ea` | `cargo audit` limpio, 377 crates |
| F01-T1 · Devshell reproducible | `917d00e` | `nix develop -c dx --version` → 0.7.10 |
| F01-T2 · La costura (`justfile`) | `a1093ea` | `just ci` exit 0 |
| F01-T3 · El CI ejecuta `just ci` | `a1093ea` | el workflow contiene `run: just ci` |
| F01-T4 · `ARCHITECTURE.md` | — | cabe en una pantalla |
| F01-T5 · Harness `.claude/` | `9f1d3c4` | `methodos-permisos.py` exit 0, repo limpio |
| F01-T6 · Cola fuera del contexto | `9f1d3c4` | este archivo, en git |
| F01-T7 · Medirse contra el kernel | `9f1d3c4` | `methodos-doctor` GATE VERDE |
| F00-T4 · Alinear wasm-bindgen | — | resuelto midiendo: `dx build` empaquetó sin quejarse |
| F02-T1 · Desactivar previews git-conectados | — | la API devuelve `preview_deployment_setting: none` |
| F02-T2 · Primer preview por direct upload | — | Firefox real + espera explícita: MONTADO |
| F02-T3 · Spike de SSG → plan B | — | 8 rutas, 3 dinámicas incluidas, contenido en el HTML |
| F03-T1 · Borrar el código muerto | `c12f841` | `clippy -D warnings` exit 0 |
| F03-T2 · Vendorizar la marca | `559397e` | 9 SVG, sólo los 4 colores del kit |
| F03-T4 · Reescribir `input.css` | `559397e` | exactamente 4 hex únicos |
| F03-T5 · Purgar el RSX cyberpunk | `559397e` | sin glitch/scanlines/grain/neon fuera de construction.rs |

## Pendiente de decisión humana

- **F03-T7** · publicar la portada de obra en producción — cambia lo que ve el público.
- **F08-T4** · **el token `cf-deploy` existe, pero su VALOR no es alcanzable desde esta
  máquina.** Cloudflare sólo lo muestra una vez, al crearlo, y la API no lo devuelve. Aquí
  el entorno sólo tiene `CLOUDFLARE_API_TOKEN` (que es `cf-admin`) y `CLOUDFLARE_ACCOUNT_ID`;
  los secretos de repo en GitHub están vacíos. Lo que hace falta es que el valor llegue a
  GitHub Actions — ver «Qué necesito de Rene». **No bloquea nada hasta F08-T5**: los
  despliegues de preview van por direct upload con `cf-admin`, que sí funciona.

---

## Desviaciones del plan, con su razón

Registrarlas es parte del método: un plan que se sigue sin desviarse nunca es un plan que
nadie está midiendo contra la realidad.

**F01-T1 se adelantó a la fase 00.** Sin `dx` no se puede *verificar* ninguna
actualización, así que el devshell es prerrequisito del upgrade, no consecuencia.

**F03-T1 se adelantó dos fases.** Activar `-D warnings` destapó 155 avisos y un gate que
no puede ponerse verde no es un gate. Se borró lo que el plan ya condenaba; el resto se
exime una sola vez, con fecha y tarea de retirada (F06-T8).

**F00-T2 (fijar el compilador con `rust-toolchain.toml`) se retira.** El devshell usa el
`rustc` de nixpkgs, que **ignora** `rust-toolchain.toml` — es un mecanismo de rustup. El
archivo habría sido decoración que no gobierna nada, justo la clase de configuración que
miente. La identidad del compilador la da `flake.lock` en local y la versión explícita
`1.97.1` en el workflow. Si una cambia, hay que cambiar la otra: está dicho en el CI.

**F00-T4 (alinear wasm-bindgen a mano) queda en suspenso hasta el primer `dx build`.**
dx 0.7 gestiona y cachea su propio `wasm-bindgen`, así que el desajuste puede no
producirse. Se comprueba midiendo, no adivinando.

---

## Hallazgos que cambiaron el trabajo

**Los tests del loader eran teatro.** `assert!(posts.len() >= 0)` es una tautología para
un `usize`; los otros dos iteraban la lista o se guardaban con `if !posts.is_empty()`, así
que pasaban con cero posts cargados. Sustituidos por aserciones que cuentan, y
**comprobados en rojo** contra un post corrompido antes de aceptarlos.

**Parte del «código muerto» está vivo en WASM.** `Language::from_str` y `STORAGE_KEY`
sólo se referencian dentro de bloques `#[cfg(target_arch = "wasm32")]`. Clippy corre
sobre el target nativo y los da por muertos; borrarlos habría roto el cliente.

**El CLAUDE.md empezó a mentir en horas.** Se escribió el 2026-08-22 y esa misma tarde ya
afirmaba que el proyecto no compilaba, que no había devshell y que existían cinco archivos
recién borrados. Se retiró y su contenido durable pasó a `ARCHITECTURE.md`.

**El spike de SSG cerró en plan B, y por dos razones independientes.** `dx build --ssg`
exige un build de servidor fullstack para exponer `/static_routes`, y aun teniéndolo la
implementación por defecto de `Routable::static_routes()` descarta toda ruta con segmento
dinámico (`routable.rs:847`). Como el enum lo genera el derive, no hay dónde
sobreescribirla. `dioxus-ssr` + `MemoryHistory` inyectada por contexto da control total y
no arrastra axum al proyecto.

**Una captura headless no prueba que una SPA funciona.** El preview parecía colgado en la
pantalla de carga en Chromium *y* en Firefox, y producción mostraba lo mismo. Con espera
explícita en Playwright (`#loading-screen.hidden`) el resultado fue MONTADO: era
`requestAnimationFrame` bajo tiempo virtual, no un fallo. Los `curl` prueban que los bytes
llegan; sólo un motor real **con espera** prueba que la app funciona.

**El arnés de e2e documenta mal su propia invocación.** `capturar.mjs` dice
`just capturar URL=https://…` pero la receta toma argumentos posicionales; con el prefijo
`URL=` navega a una URL inválida. Corregirlo es trabajo para el repo `e2e`.

---

## Qué necesito de Rene (y sólo esto)

**El valor del token `cf-deploy` en los secretos del repo de GitHub.** No hay forma de que
yo lo obtenga: Cloudflare lo muestra una única vez al crearlo y no lo devuelve por API, y
esta VM sólo tiene lectura sobre los secretos que ya existen en GCP. Dos caminos:

1. **Directo en GitHub** (lo más simple). Repo → Settings → Secrets and variables →
   Actions → New repository secret:
   - `CLOUDFLARE_API_TOKEN` = el token `cf-deploy`
   - `CLOUDFLARE_ACCOUNT_ID` = `ee2b75b8468c64f2baa41200fde47ae8`

2. **Por GCP Secret Manager**, si prefieres una sola fuente de verdad: añadir la clave
   `CLOUDFLARE_DEPLOY_TOKEN` al secreto `devenv-cloudflare` desde la consola o desde tu
   portátil (la SA de la VM es de sólo lectura, a propósito). Con el valor ya en el
   entorno, publicarlo en GitHub se hace canalizando la variable a `gh secret set`, sin
   que aparezca en ninguna transcripción.

Hasta entonces todo sigue: el preview se despliega por direct upload con `cf-admin`.
