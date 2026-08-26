# Estado de la reconstrucción v2

La cola vive aquí, fuera del contexto de cualquier sesión (methodOS LOOP-3).
El detalle de cada tarea está en [`PLAN.md`](../PLAN.md); esto es sólo el estado.

**Rama:** `feat/v2-anthology` · **Actualizado:** 2026-08-26 · **Producción:** portada de obra en vivo

---

## Unidad en curso

`F04` — tipografía y ritual de apertura: autoalojar las fuentes y sacar el wordmark del
hero a SVG. **La fase 03 está cerrada entera.**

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
| F03-T5 · Purgar el RSX cyberpunk | `559397e` · `fe8a1cf` | sin restos en RSX **ni en index.html** |
| F03-T3 · Favicon e iconos | `fe8a1cf` | glifo aqua sobre ink en 32/180/512 + .ico |
| F03-T6 · Rediseñar la portada de obra | `fe8a1cf` | MONTADO y 0 errores en Chromium y Firefox |
| F03-T7 · Publicar la portada en producción | `805aace` | enerby.dev sirve la obra; cabeceras aplicándose |

## Pendiente de decisión humana

*(nada abierto)*
- **F08-T4 · retirada.** Rene confirmó que `enerby-dev` no necesita `cf-deploy`: el proyecto está git-conectado y el build propio de Pages ya funciona (7m30s). El despliegue no pasa por Actions, así que no hace falta ningún token en secretos de repo.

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

## Qué necesito de Rene

**Nada pendiente.** El único punto abierto era el token `cf-deploy`, y Rene confirmó que
no hace falta: `enerby-dev` está git-conectado y el build propio de Pages funciona. El
segundo, el beacon de Web Analytics, resultó no ser un defecto.

Sigue en pie una sola autorización, ya concedida: **F03-T7**, publicar la portada de obra
en producción cuando F03-T6 la haya rediseñado.

---

## Tiempos medidos (2026-08-22)

| Etapa | Antes | Ahora |
|---|---|---|
| `just ci` local, caché caliente | — | **3,1 s** (fmt 1,3 · lint 1,7 · test 1,7 · secretos 1,5) |
| GitHub Actions, caché fría | *nunca se ejecutó* | **2 min 06 s** |
| GitHub Actions, caché caliente | — | **~60 s** |
| Cloudflare Pages | **timeout a los 20 min** | **7 min 30 s** |
| `dx build --release` local | — | 96 s en frío · 34 s con deps calientes |

El umbral de methodOS para el gate son 3 minutos: por encima de eso, un gate acaba
desactivándose. `just ci` está en 3,1 **segundos**.

## Por qué el build de Pages tardaba más de 20 minutos

Compilaba `dioxus-cli` entero **en release** en cada deploy. Y no había atajo:

- **No existe binario preconstruido utilizable.** Comprobado sobre los releases 0.7.8,
  0.7.9 y 0.7.10: los tres exigen `GLIBC_2.39`, y la imagen v3 de Pages es **Ubuntu
  22.04.4 con glibc 2.35**. Tampoco hay build musl; sólo se publica `-gnu`.
- La documentación que decía «Ubuntu 24.04» era la de **Workers Builds**, no la de Pages.
  Lo definitivo fue hacer que el propio script imprimiera el entorno.
- `dioxus-cli` tiene `default = []`, así que recortar features no ahorraba nada.

**La salida: compilar `dx` sin optimizar.** Sólo orquesta —invoca cargo y wasm-bindgen—
así que su velocidad no afecta al resultado. Medido en compilación limpia:

| Perfil | Tiempo | Tamaño |
|---|---|---|
| release | > 20 min (el timeout original) | — |
| `--debug` | 212 s | 766 MB |
| `--debug` + sin debuginfo | **185 s** | **122 MB** |

Y se verificó que **funciona**, no sólo que compila: ese `dx` construyó la app entera en 34 s.

## Errores encontrados y corregidos en esta ronda

**El workflow de CI habría fallado en su primer paso.** `taiki-e/install-action` **no
tiene manifest para gitleaks** (comprobado contra su repo). Se baja el release fijado por
versión, la misma que trae el devshell. Añadido además `fetch-depth: 0`: sin él, gitleaks
sólo habría visto el último commit en vez del historial.

**Ninguna cabecera de seguridad se estaba aplicando, por dos razones a la vez.**
`_headers` estaba en sintaxis TOML de Netlify, que Pages no lee; y vivía sólo en la raíz
del repo, cuando Pages únicamente sirve el directorio de salida. Corregidas las dos:
ahora `curl -I` devuelve `X-Frame-Options`, `nosniff`, `Referrer-Policy`,
`Permissions-Policy` y `COOP`, con cache diferenciado — HTML revalida, assets con hash a
un año.

**El build command vivía en un campo del dashboard.** Ahora es `scripts/cf-build.sh`,
versionado y revisable. Un pipeline que sólo existe en una web no se puede revisar en un PR.

**Deriva de versión de rustc.** El script instalaba `stable` (1.98.0) mientras el devshell
y el CI fijan 1.97.1. Fijado.

**`scripts/build.sh` eliminado.** Asumía una salida en `dist/` que dx 0.7 no produce.

## Corrección: el beacon de Web Analytics NO estaba roto

En la ronda anterior se registró aquí que el beacon de Cloudflare Web Analytics fallaba
**en producción** y que probablemente no se estuviera midiendo nada. **Era falso**, y la
corrección importa porque iba a provocar una decisión sobre producción que no hacía falta.

Capturando la red desde un navegador real, en los dos orígenes:

| Origen | `POST /cdn-cgi/rum` |
|---|---|
| `https://enerby.dev` (host registrado) | **204**, con `ACAO: https://enerby.dev` |
| `https://feat-v2-anthology.enerbydev.pages.dev` | `ERR_FAILED`, sin cabecera CORS |

Cloudflare Web Analytics sólo acepta el host registrado del sitio, así que el rechazo en
un dominio de preview es **esperado**. Producción, verificada en Chromium y Firefox **sin
ningún filtro**: `MONTADO`, **0 errores de consola**.

**De dónde salió el error de diagnóstico.** Una sonda con `curl` que enviaba `{}` sin el
payload del beacon devolvía 404 para *todos* los orígenes —incluido `enerby.dev`— y se leyó
como «roto en todas partes». La petición real del navegador desde la página real decía lo
contrario. Es la misma lección de la captura headless, en otra forma: **una sonda sintética
no prueba lo que hace el cliente de verdad.**

**Nada que arreglar en la analítica.** No hizo falta el permiso de RUM, y no se toca la
configuración de producción.

**Sí había algo que arreglar, en el arnés.** Como salía en rojo por errores esperados,
cualquier verificación automatizada de un preview habría fallado siempre — el reverso del
gate que nunca falla. `just capturar` acepta ahora `IGNORAR` (regex), y los errores
ignorados se siguen imprimiendo. Con el filtro puesto: **0 errores reales en los dos
motores**, exit 0.


---

## Preempción del 2026-08-22: qué sobrevivió

La instancia fue reclamada. Balance, verificado archivo por archivo:

**Intacto** — todo lo que vive en `/data`: los tres repos con sus árboles limpios
(`enerby-dev` en `835edfb` y sincronizado con el remoto), la memoria del proyecto, el
`CLAUDE.md` global, `target/` (2,2 GB) y `node_modules`. `salud-entorno.sh`: **0 fallos**.
`just ci` tras reiniciar: **exit 0**, 107 tests.

Que `target/` sobreviviera no es casualidad: el `flake.nix` de methodOS hace `unset
CARGO_TARGET_DIR` a propósito, así que los artefactos van a `./target` dentro del repo —
en `/data`— en vez de al NVMe efímero que usa el `.bashrc` de la máquina. Una decisión
tomada por otra razón (dx espera sus artefactos ahí) que además evitó recompilar 2,2 GB.

**Perdido** — sólo el scratchpad de `/mnt/rapido`, que se borra por diseño: binarios de
prueba, logs y capturas, todos desechables… **excepto uno**: el fuente del tablero.

**La mejora que sale de ahí.** El tablero se republicaba desde un archivo en disco
efímero: un fallo mío de diseño. Se recuperó leyendo el artifact publicado y ahora vive en
`docs/tablero.html`, **versionado**. A partir de ahora se puede reconstruir desde git, y
comparte destino con `PLAN.md` y este archivo. Es la misma regla de LOOP-3 aplicada a un
sitio donde no la había aplicado: el estado que importa va a git, no a un directorio
temporal.

## Pendiente de empujar

`methodos` (1 commit) y `e2e` (2 commits) están commiteados en local pero **sin pushear**,
y ambos en `main`. No los empujo por iniciativa propia porque es la rama por defecto de
esos repos: es decisión de Rene. El trabajo está a salvo en `/data` mientras tanto.

---

## Ronda del 2026-08-26

**La marca en trazados — corrección a la decisión 5.** Su premisa era que el logotipo sale
del SVG del kit y por eso es exacto. Sólo a medias: `symbol-*.svg` son trazados puros,
pero el wordmark, los lockups y el token son **`<text>` vivo** con `font-family: URW
Gothic`, que en un navegador caería a otra fuente. Convertidos a trazados con `usvg` y la
URW Gothic del propio sistema. Medido, no supuesto: **RMSE 0** entre trazado y texto
renderizados por el mismo motor; el 6,4 % restante frente al PNG del kit es diferencia
entre renderizadores y existe con o sin conversión.

**El cyberpunk seguía vivo en `index.html`.** La purga de F03-T5 no lo alcanzó porque no
es RSX: pantalla de carga con Orbitron traída de Google Fonts —petición remota y
bloqueante—, degradado `#0a0a0f→#1a1a2e`, triple resplandor de neón y un spinner en
`#00f5d4`, un **quinto** color que no estaba ni en la paleta de la v1. Lo destapó el motor
real: la captura mostraba la pantalla vieja **encima** de la portada nueva. Ninguna
revisión de código lo habría visto, porque cada archivo por separado estaba bien.
`index.html` ya no hace ninguna petición externa.

**`ESPERA` en el arnés e2e.** `waitForSelector` considera visible un elemento con
`opacity: 0`, así que en una página cuyo contenido entra con `animation … both` la captura
sale en blanco aunque el montaje sea correcto. Pasó exactamente eso. El selector sigue
siendo la prueba de que montó; `ESPERA` sólo evita fotografiar el fotograma cero.

**`FEATURES` por entorno en Pages.** Producción construye con `FEATURES=construction` —la
portada de obra que ve el público— y los previews sin ella, para seguir viendo el sitio
real. La misma rama sirve las dos cosas sin tocar `Cargo.toml`.

**gcloud no arrancaba en la VM nueva y todos los secretos salían vacíos.** El aviso decía
«falta el secreto», que manda a mirar IAM. No era IAM: la SA estaba bien y el metadata
server entregaba token. gcloud es un snap y aborta si `XDG_RUNTIME_DIR` apunta a un
directorio que el usuario no puede crear — venía con `/run/user/0`, el de root, con OS
Login dando un UID dinámico. Arreglado en dos capas (el `.bashrc` de la máquina y
`cargar-secretos.sh` en methodOS), y el script ahora distingue «no puedo leer el secreto»
de «gcloud no arranca».

---

## F03-T7 — producción, el 2026-08-26

`feat/v2-anthology` fusionada a `main` (21 commits) y desplegada. **Producción no muestra
la v2**: Pages tiene `FEATURES=construction` fijada por entorno, así que `main` construye
la portada de obra para el público mientras los previews de rama siguen mostrando el sitio
real. La v2 a medias viaja en el tronco pero no se ve.

Lo que se arregló en producción de paso, y llevaba roto desde junio:

- **El build volvía a funcionar.** Estaba en timeout desde el 2026-06-06; ahora compila en
  7m30s porque `dx` se compila sin optimizar — ningún binario preconstruido corre sobre la
  glibc 2.35 de la imagen de Pages.
- **Las cabeceras de seguridad se aplican por primera vez.** Verificado contra
  `enerby.dev`: `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` y
  `COOP`, con cache diferenciado.
- **`index.html` ya no pide Orbitron a Google Fonts.** La única petición externa que queda
  es el beacon de analytics de Cloudflare.

Verificado con motor real en los dos motores: `MONTADO`, **0 errores de consola**.

## El origen del fallo de `XDG_RUNTIME_DIR`, resuelto

No estaba arreglado: el shell seguía recibiendo `/run/user/0`. La fuente es
`/etc/systemd/system/tmux-dev.service`, que usa `Environment=XDG_RUNTIME_DIR=/run/user/%U`
con la intención correcta —no fijar el número, porque OS Login puede renumerar—, pero
**systemd expande `%U` al cargar la unidad y cae a 0 cuando el usuario viene de NSS**
(`google_oslogin`). El servidor tmux nace con el valor de root y todos sus paneles lo
heredan.

Arreglado en `/usr/local/bin/tmux-restaurar.sh`, resolviendo el UID en ejecución con
`id -u`. **No se reinició el servicio**: eso mataría la sesión en curso; surte efecto al
próximo arranque. Hasta entonces, y después, los dos guardias de `cargar-secretos.sh` lo
cubren — el mío más el respaldo bajo `TMPDIR` que añadió Rene en `243aa66`.
