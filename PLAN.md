# enerby.dev v2 · Antología

Reconstrucción completa del sitio sobre el brand kit `enerBydev/enerby-brand`,
con la gramática de antología de *Love, Death & Robots* — la estructura, no los glifos.

- **Rama:** `feat/v2-anthology`
- **Tablero vivo:** https://claude.ai/code/artifact/64dd0789-0f4c-41b3-bb0a-ead2e94df2dd
- **Dirección de diseño:** https://claude.ai/code/artifact/aef8ee5d-ff24-4495-8946-0c045fa0b171
- **Producción (`main`) no se toca** hasta la fase 08. `enerby.dev` sigue sirviendo el deploy del 2026-06-05.

---

## Cómo se trabaja: methodOS

Este proyecto se ejecuta bajo [methodOS](../methodos/README.md) — doctrina de Bob,
ceremonia de Cherny. Las reglas que gobiernan cada tarea de este plan:

| Capacidad | Qué obliga aquí |
|---|---|
| **LOOP-1** | El gate humano va en la especificación. Este documento **es** ese gate; Rene aprobó las cinco decisiones antes de la primera línea de código |
| **LOOP-2** | La superficie de ejecución se declara en git. Nada de comodines de ejecución arbitraria en `.claude/settings.json` |
| **LOOP-3** | El estado vive fuera del contexto: un commit por tarea, `docs/v2-estado.md` en disco, `git status` limpio al cerrar |
| **LOOP-4** | **La máquina juzga, no el agente.** `just ci` es el gate, el CI lo *ejecuta* en vez de copiarlo, y ningún «hecho» vale sin un comando que salga 0 |
| **LOOP-5** | Cada pieza del harness lleva fecha y fallo. **Ningún CLAUDE.md nuevo** — el `justfile` no puede mentir |

Las cinco fases del Loop por unidad de trabajo: **cola → plan → ejecuta → verifica →
cierra → aprende**. La verificación es adversarial y en contexto separado, y **repite
mientras cada ronda encuentre una CLASE nueva de defecto**, no un número fijo de veces.

---

## Decisiones cerradas

| # | Decisión | Resolución |
|---|---|---|
| 1 | SSG o SPA | **SSG** |
| 2 | Bilingüe EN/ES | **Sí, sólo en UI.** El contenido declara su idioma; no se duplica cada pieza |
| 3 | Assets de marca | **Copia curada** en `assets/brand/`, no submódulo |
| 4 | Portada durante la obra | **Feature `construction`**, rediseñada con la marca |
| 5 | Geométrica que sustituye a URW Gothic | **Ver abajo** |

### Decisión 5 — resuelta: el logotipo nunca es texto

**El wordmark y los lockups se renderizan con el SVG del kit, no con una fuente web.**
El kit ya entrega `enerby-wordmark-*.svg` y `enerby-lockup-*.svg`. Componer el logo con
una fuente introduce el único problema real (que no se parezca, y que parpadee mientras
carga); usar el SVG lo elimina por construcción: exacto en todos los navegadores, sin FOUT,
sin licencia.

Con el logo fuera de la ecuación, la fuente sólo compone interfaz y prosa:

- **Display / UI → Jost** (SIL OFL, variable 300–600). Es la geométrica libre más cercana
  a URW Gothic / Avant Garde, tiene Latin Extended completo para el español, y un solo
  archivo variable cubre todos los pesos.
- **Técnica / etiquetas → JetBrains Mono** (SIL OFL). Ocupa el papel de DejaVu Sans Mono
  en el kit.

Ambas **autoalojadas y subsetadas**, no por `@import` remoto. Coste de licencias: cero.
Se descarta licenciar ITC Avant Garde Gothic: cuesta dinero y no resuelve nada que el SVG
no resuelva ya.

---

## Hallazgo que cambia el plan: el build de Pages está roto por diseño

El proyecto Pages `enerby` está git-conectado a este repo, y su build command instala
rustup con su script de instalación y después ejecuta `cargo install dioxus-cli --locked`
antes de `dx build --release`. Es decir, **compila el CLI de Dioxus entero desde fuente en
cada build**.

Los logs del último deployment de producción (2026-06-06) terminan a mitad de
`Compiling …` sin mensaje de error: es un **timeout del límite de 20 minutos de Pages**.
Desde entonces `enerby.dev` sirve el deployment anterior, del 2026-06-05.

Consecuencias directas sobre este plan:

1. **No se puede confiar en los previews git-conectados** para ver avances: cada push
   lanzaría un build de 20 minutos condenado a fallar.
2. La visibilidad en tiempo real se hace con **direct upload desde esta VM** con
   `wrangler pages deploy`, que ya funciona con el token `cf-admin` (tiene `Pages:Edit`).
3. El build git-conectado se **desactiva** en la fase 00 y se sustituye por un workflow
   de GitHub Actions en la fase 06 (runner Ubuntu 24.04, caché de cargo, `dx` prebuilt).

---

## Cómo vas a ver los cambios en tiempo real

Cuatro capas, de más lenta a más inmediata:

| Capa | Qué es | Latencia | Cómo se accede |
|---|---|---|---|
| **Tablero** | Artifact con el estado de cada tarea, republicado en la misma URL | por tarea | [tablero](https://claude.ai/code/artifact/64dd0789-0f4c-41b3-bb0a-ead2e94df2dd) |
| **Plan** | Este archivo, versionado en la rama | por tarea | `PLAN.md` |
| **Preview** | Deployment de preview de la rama en Pages, subido desde la VM | ~1 min por tarea | `feat-v2-anthology.enerbydev.pages.dev` |
| **En vivo** | `dx serve` con hot reload, expuesto por túnel bajo demanda | segundos | URL `*.trycloudflare.com` cuando la pidas |

Reglas de trabajo que hacen esto legible:

- **Un commit por tarea**, con prefijo `F0X-T0Y:`. El diff de cada paso se lee solo.
- Cada tarea tiene un **criterio de aceptación verificable con un comando**, no una opinión.
- Se despliega preview al cerrar cada tarea que cambie algo visible.
- Nada se marca hecho sin que su comando de aceptación pase.

---

## Estados

`⬜ pendiente` · `🔵 en curso` · `✅ hecho` · `🔴 bloqueado` · `👤 requiere a Rene`

---

## FASE 00 · Actualización total del stack

Objetivo: **nada empieza sobre dependencias viejas.** Lenguaje, framework, CLI, crates y
tooling de CSS al día, y el repo compilando y con tests verdes al terminar.

Inventario del 2026-08-22 (declarado vs. último publicado): **7 crates desactivados**,
`dx` ausente en la máquina, y sin `rust-toolchain.toml` que fije el compilador.

| Pieza | Antes | Objetivo |
|---|---|---|
| dioxus | 0.7.9 | 0.7.10 |
| wasm-bindgen | 0.2.122 | la que exija el `dx` instalado |
| web-sys / js-sys | 0.3.99 | 0.3.104 |
| rust-embed | 8.11.0 | 8.12.0 |
| serde / serde_json | 1.0.228 / 1.0.150 | 1.0.229 / 1.0.151 |
| toml | 1.1.2 | 1.1.4 |
| dioxus-cli (`dx`) | ausente | 0.7.10 (nixpkgs) |
| rustc | 1.97.1 (rustup, sin fijar) | fijado en `rust-toolchain.toml` |

- [ ] **F00-T1 · Inventario de versiones** ✅
  Declarado, resuelto en lockfile, instalado en la máquina y último publicado, en una
  sola tabla. Hecho el 2026-08-22; es la línea base contra la que se mide el resto.
  *Acepta:* la tabla de arriba existe y cuadra con `Cargo.lock`.

- [ ] **F00-T2 · Fijar el compilador** ⬜
  Crear `rust-toolchain.toml`. Hoy el compilador es «lo que tenga rustup ese día», que es
  exactamente la clase de deriva que methodOS llama BUILD-1: el entorno lo declara el
  proyecto, no la máquina.
  *Acepta:* `rustc --version` dentro del repo coincide con el archivo.

- [ ] **F00-T3 · Actualizar las dependencias Rust** ⬜
  `cargo update` completo y subir los pines de `Cargo.toml` que bloquean minor
  (`web-sys = "0.3.99"`).
  *Acepta:* `cargo update --dry-run` no propone más cambios.

- [ ] **F00-T4 · Alinear wasm-bindgen con el `dx` real** ⬜
  El crate y el CLI deben coincidir **exactamente** o el empaquetado del cliente muere
  después de compilar el servidor. Se resuelve contra la versión que traiga el `dx` del
  devshell, no contra la última publicada.
  *Acepta:* el aviso del `shellHook` no salta y `dx build` empaqueta.

- [ ] **F00-T5 · Reparar lo que la actualización rompa** ⬜
  Hoy ya hay seis errores E0609 en `markdown_loader.rs` por el cambio de API de
  `gray_matter` 0.3.2 (`Matter::parse()` devuelve `Result`). Se arregla **después** de
  actualizar, no antes: arreglarlo contra la versión vieja sería trabajo tirado.
  *Acepta:* `cargo test` pasa.

- [ ] **F00-T6 · Tooling de CSS al día** ⬜
  Tailwind v4 y sus acompañantes. Revisar si `autoprefixer`, `postcss` y
  `@tailwindcss/line-clamp` siguen teniendo sentido: en v4 el line-clamp es nativo y
  postcss/autoprefixer sobran si el CLI hace el trabajo.
  *Acepta:* `npm run tailwind:build` genera CSS y no quedan dependencias sin uso.

- [ ] **F00-T7 · Auditoría de seguridad de dependencias** ⬜
  `cargo audit` sobre el árbol ya actualizado.
  *Acepta:* cero vulnerabilidades, o cada una con su razón escrita.

**Puerta de fase:** todo al día · `cargo test` verde · `dx build` empaqueta cliente y servidor.

---

## FASE 01 · Instrumentación methodOS

Objetivo: que este repo **cumpla el estándar** antes de que empiece el trabajo de producto.
No se inventa nada: methodOS ya tiene plantilla `dioxus` con el flake, el justfile y el CI
extraídos de `calc-dioxus`. Se instancia.

- [ ] **F01-T1 · Devshell reproducible** ⬜
  Copiar `templates/proyectos/dioxus/{flake.nix,flake.lock,.envrc}`. Trae los arreglos ya
  pagados: `wasm-ld` como linker de wasm32, `RUSTFLAGS` vacío, `CARGO_TARGET_DIR` sin
  fijar y el aviso de wasm-bindgen. Sin `git add`, el flake no ve los archivos.
  *Acepta:* `nix develop -c dx --version` responde.

- [ ] **F01-T2 · La costura: `justfile`** ⬜
  `just ci` = fmt-check + lint + test + audit. **El pipeline ES el justfile.**
  *Acepta:* `just ci` sale 0 en local.

- [ ] **F01-T3 · El CI ejecuta `just ci`** ⬜
  Sustituir el workflow actual, que repite los comandos a mano y además tiene clippy y fmt
  en `continue-on-error` — es decir, hoy no protege de nada. El CI **invoca** el gate, no
  lo copia: así local y remoto no pueden divergir (LOOP-4).
  *Acepta:* el workflow contiene `run: just ci` y falla si el gate falla.

- [ ] **F01-T4 · `ARCHITECTURE.md`** ⬜
  Veinte líneas con lo que no se deduce leyendo el código. **No un CLAUDE.md nuevo**: el
  método lo prohíbe explícitamente, y con razón medida — el de `nexus-ai-gateway`
  documenta un módulo inexistente y manda usar un binario no instalado.
  *Acepta:* existe, cabe en una pantalla, y no afirma nada que el repo no cumpla.

- [ ] **F01-T5 · Harness `.claude/` mínimo** ⬜
  `settings.json` con permisos acotados (`direnv exec`, sin comodines de ejecución
  arbitraria) y `PostToolUse` con rustfmt. Cada entrada con **su fecha y el fallo que la
  justifica** (LOOP-5). Nada «por si acaso».
  *Acepta:* `methodos-permisos.py` sale 0.

- [ ] **F01-T6 · La cola fuera del contexto** ⬜
  `docs/v2-estado.md`: el estado de la unidad en curso, en disco y en git. El agente
  **sólo cambia el campo de estado** (LOOP-3).
  *Acepta:* `git status --porcelain` vacío al cerrar cada unidad.

- [ ] **F01-T7 · Medirse contra el kernel** ⬜
  `methodos-doctor.py` sobre este repo. Es el juez, no yo.
  *Acepta:* gate verde, o cada ❌ bloqueante con su tarea asociada en este plan.

**Puerta de fase:** `just ci` verde en local y en CI · doctor sin bloqueantes.

---

## FASE 02 · Visibilidad y decisión de SSG

- [ ] **F02-T1 · Desactivar previews git-conectados** ⬜
  `preview_deployment_setting: none` en el proyecto Pages, para no lanzar builds de 20
  minutos condenados en cada push. Producción sigue en `main` sin tocar.
  *Acepta:* la API devuelve `preview_deployment_setting: "none"`.

- [ ] **F02-T2 · Primer preview por direct upload** ⬜
  `wrangler pages deploy <out> --project-name enerby --branch feat/v2-anthology` con
  `cf-admin`. Esto crea el alias de rama y es el mecanismo que se usará el resto del plan.
  *Acepta:* `feat-v2-anthology.enerbydev.pages.dev` responde 200.

- [x] **F02-T3 · Spike de SSG** ✅ — **resuelto: PLAN B**
  `dx build --ssg` queda descartado por dos razones independientes, ambas medidas:
  1. Pre-renderiza «las rutas que devuelva el endpoint `/static_routes` de la app», lo
     que **exige un build de servidor fullstack**. Este sitio no necesita servidor para
     nada más; meter axum sólo para exponer un endpoint que enumera rutas es caro.
  2. Aunque lo tuviera, la implementación por defecto de `Routable::static_routes()`
     **descarta toda ruta con segmento dinámico** — dioxus-router 0.7.10,
     `routable.rs:847`: `_ => return None`. `/blog/:slug` nunca entraría. Y el enum
     `Route` lo genera el derive, así que no hay dónde sobreescribir el método.

  **Plan B, implementado y verificado:** `src/prerender.rs` monta la app en un
  `VirtualDom` nativo una vez por ruta, inyectando `MemoryHistory` por contexto — que es
  como `dioxus_history::history()` la resuelve (`try_consume_context`). La lista de rutas
  la controlamos entera: las estáticas del enum, las dinámicas del contenido embebido.

  *Medido:* 8 rutas generadas, **incluidas las tres dinámicas**. El post prerenderizado
  pesa 17,8 KB de HTML con el contenido dentro, contra 5,5 KB del cascarón SPA.
  Verbos: `just prerender` y `just build-ssg`.

**Puerta de fase:** ✅ preview URL viva · camino de SSG decidido, implementado y medido.

---
## FASE 03 · Demolición y cimientos

Objetivo: que no quede un solo color, fuente o efecto fuera de la marca. Fea pero correcta.

- [ ] **F03-T1 · Borrar el código muerto** ⬜
  `src/theme/`, `src/data.rs`, `src/utils/github_cache.rs`, `assets/main.css`,
  `tailwind.config.js`, `postcss.config.js`. Ninguno tiene referencias vivas; verificado.
  *Acepta:* `cargo build` pasa y `rg 'theme::|crate::data|github_cache'` no devuelve nada.

- [ ] **F03-T2 · Vendorizar la marca** ⬜
  `assets/brand/` con el subconjunto curado: `symbol-aqua.svg`, `symbol-ink.svg`,
  `token-aqua.svg`, `wordmark-duotone.svg`, `lockup-horizontal-duotone.svg`,
  `lockup-stacked-duotone.svg`, y los tres banners OG (`protocol`, `signal`, `archive`).
  Copia, no submódulo: el build no debe depender de clonar un repo privado.
  *Acepta:* los nueve archivos existen y no aparece ningún color fuera de los cuatro del kit.

- [ ] **F03-T3 · Favicon e iconos** ⬜
  Derivar de `symbol`: `favicon.ico`, `icon-32`, `icon-180` (apple-touch), `icon-512`,
  `manifest.webmanifest` con `theme_color: #050809`.
  *Acepta:* la pestaña muestra `[x]` en aqua sobre ink.

- [ ] **F03-T4 · Reescribir `input.css`** ⬜
  Vaciarlo y reconstruirlo: `@theme` con **sólo** los cuatro colores del kit, la retícula
  de 38px, la escala tipográfica, y tokens por modo. Fuera Orbitron, fuera la paleta
  rosa/morado/naranja.
  *Acepta:* extraer los hex de `input.css` devuelve exactamente cuatro valores.

- [ ] **F03-T5 · Purgar el RSX cyberpunk** ⬜
  Quitar `scanlines`, `grain`, `cyber-grid` y las clases de glitch de `layouts/root.rs` y
  de los componentes. Son exactamente lo que el kit prohíbe — y hoy además `.scanlines` y
  `.grain` ni siquiera tienen estilo, porque el CSS que las definía no lo carga nadie.
  *Acepta:* `rg 'glitch|scanline|grain' src/` no devuelve nada.

- [ ] **F03-T6 · Rediseñar `construction.rs`** ⬜
  Title card de marca: glifo `[x]`, wordmark SVG, `la incógnita encapsulada.`, y una línea
  honesta de estado. Sin las animaciones de glitch actuales.
  *Acepta:* `dx serve --features construction` muestra la portada nueva.

- [ ] **F03-T7 · Publicar la portada de obra** 👤
  Deploy a **producción**. Requiere tu visto bueno explícito: cambia lo que ve el público
  en `enerby.dev`. Se hace por direct upload, no por el build roto.
  *Acepta:* `curl https://enerby.dev` devuelve la portada nueva.

**Puerta de fase:** cuatro colores, cero efectos prohibidos, portada de obra en vivo.

---

## FASE 04 · Tipografía y ritual de apertura

- [ ] **F04-T1 · Autoalojar y subsetear las fuentes** ⬜
  Descargar Jost variable y JetBrains Mono, subsetear con `pyftsubset` a Latin + Latin-1
  + puntuación (conservando el eje `wght` en la variable), salida woff2 en `assets/fonts/`.
  *Acepta:* los woff2 pesan menos de 40 KB en total.

- [ ] **F04-T2 · Cortar la dependencia de Google Fonts** ⬜
  Sustituir el `@import` remoto de `input.css` por `@font-face` locales con
  `font-display: swap` y stack de respaldo real.
  *Acepta:* el network log de una carga no contiene ninguna petición a `googleapis.com`.

- [ ] **F04-T3 · Componente `Glyph`** ⬜
  SVG inline del símbolo (`currentColor`, proporciones intactas: corchetes stroke 5,
  X stroke 13). Props de tamaño.
  *Acepta:* renderiza idéntico al `enerby-symbol-aqua.svg` del kit.

- [ ] **F04-T4 · Componente `TitleCard`** ⬜
  El ritual: corchetes que se trazan → X que golpea → wordmark que resuelve → **corte duro**.
  Bajo `prefers-reduced-motion: reduce`, estado final directo, sin animación.
  *Acepta:* con reduced-motion activo no hay ni una transición.

- [ ] **F04-T5 · Header y Footer** ⬜
  Lockup SVG, navegación en mono, selector de idioma como token `[es] / [en]`.
  *Acepta:* la cabecera no usa ni un emoji ni un color fuera de la paleta.

- [ ] **F04-T6 · Escala tipográfica y prosa** ⬜
  Reemplazar los estilos `prose` actuales: medida ~66 caracteres, jerarquía de titulares,
  bloques de código en mono sobre `ink-raised`.
  *Acepta:* un post de `archive` se lee sin que ninguna línea pase de 75 caracteres.

**Puerta de fase:** la portada abre con el ritual y no pide una sola fuente remota.

---

## FASE 05 · El sistema de tres modos

- [ ] **F05-T1 · `src/modes.rs`** ⬜
  `enum Mode { Protocol, Signal, Archive }` con slug, etiqueta, descripción bilingüe,
  motivo de fondo y tokens de color. Punto único de verdad del sistema.
  *Acepta:* añadir un modo no obliga a tocar más de un archivo.

- [ ] **F05-T2 · `ModeCanvas`** ⬜
  El fondo de cada modo, derivado de los banners del kit: retícula de 38px (`protocol`),
  glow radial + círculos concéntricos + onda (`signal`), mosaico de glifos `[x] / x`
  (`archive`). SVG, sin librerías.
  *Acepta:* los tres se distinguen a simple vista en una captura.

- [ ] **F05-T3 · Rutas nuevas** ⬜
  `/` · `/protocol` · `/signal` · `/archive` · `/:mode/:slug` · `/x`.
  *Acepta:* las seis renderizan sin 404.

- [ ] **F05-T4 · Redirecciones de compatibilidad** ⬜
  `/projects`, `/projects/:slug`, `/blog`, `/blog/:slug`, `/about`, `/contact` → destino
  nuevo, con 301. Los tres posts publicados tienen URLs que ya pueden estar enlazadas.
  *Acepta:* una petición a `/blog/building-portfolio-rust-dioxus` devuelve 301 al nuevo destino.

- [ ] **F05-T5 · Plantilla de índice de modo** ⬜
  Listado de piezas del modo, con su registro visual.
  *Acepta:* `/archive` lista los tres posts migrados.

- [ ] **F05-T6 · Plantilla de ficha** ⬜
  Una sola plantilla, tres pieles. La ficha hereda el registro de su modo.
  *Acepta:* la misma pieza cambiada de modo cambia de aspecto sin tocar la plantilla.

**Puerta de fase:** seis rutas vivas, enlaces viejos redirigidos, tres registros distinguibles.

---

## FASE 06 · Contenido unificado y voz

- [ ] **F06-T1 · Modelo `Piece` único** ⬜
  Un solo tipo sustituye a `components::projects::Project` y `components::blog::BlogPost`,
  que hoy son estructuras paralelas con los mismos campos. Frontmatter:
  `slug, title, mode, lang, date, excerpt, tags, featured, repo?, demo?`.
  *Acepta:* `rg 'struct Project|struct BlogPost' src/` no devuelve nada.

- [ ] **F06-T2 · Loader de piezas** ⬜
  `content/pieces/**.md` con rust-embed. Validar `mode` al cargar. **Permitir piezas sólo
  en español**: hoy el loader descarta una pieza sin variante EN, y con la decisión 2 eso
  deja de tener sentido.
  *Acepta:* una pieza `.es.md` sin par en inglés aparece publicada.

- [ ] **F06-T3 · Migrar los tres posts** ⬜ → `mode: archive`.
  *Acepta:* los slugs canónicos actuales se conservan (los cubre la redirección de F05-T4).

- [ ] **F06-T4 · Migrar los proyectos a markdown** ⬜
  Hoy viven hardcodeados en `get_projects()` dentro de `components/projects.rs`, con las
  descripciones bilingües embebidas en Rust. Pasan a markdown y se clasifican por modo.
  *Acepta:* `components/projects.rs` no contiene ni un dato de contenido.

- [ ] **F06-T5 · Reescribir el diccionario i18n** ⬜
  Con la voz del kit: minúscula, precisa, sin adjetivos de venta. El kit ya fijó el
  registro — `identity://enerby`, `la incógnita encapsulada.`,
  `software · systems · ai · internet culture`.
  *Acepta:* ningún string de la v1 sobrevive sin revisar.

- [ ] **F06-T6 · Quitar los emojis de la interfaz** ⬜
  Hoy el índice del blog rotula con ⭐ y 📝.
  *Acepta:* una búsqueda de emojis sobre `src/` no devuelve nada.

- [ ] **F06-T7 · Página `/x`** ⬜
  Quién es la incógnita. El titular ya lo escribió el kit: `x = { rene, xlean, enerby }`.
  Absorbe el contacto; `/contact` deja de ser ruta y pasa al pie.
  *Acepta:* `/x` responde y `/contact` redirige.

**Puerta de fase:** cero contenido en `.rs`, cero emojis, cero texto sin revisar.

---

## FASE 07 · SSG, SEO y cabeceras

- [ ] **F07-T1 · Implementar el camino del spike** ⬜ (Plan A o B según F02-T8)
  *Acepta:* la salida contiene un `.html` por ruta, incluidas las dinámicas.

- [ ] **F07-T2 · SEO por pieza** ⬜
  `title`, `description`, `canonical`, Open Graph, Twitter Card y JSON-LD por pieza,
  emitidos en el HTML prerenderizado — no inyectados por WASM.
  *Acepta:* descargar la URL de una pieza y buscar `og:title` encuentra su título.

- [ ] **F07-T3 · Imágenes OG por modo** ⬜
  Usar los banners `og-social-{protocol,signal,archive}-dark-1200x630` del kit.
  *Acepta:* el validador de LinkedIn muestra la tarjeta con el banner del modo.

- [ ] **F07-T4 · `sitemap.xml` y `robots.txt`** ⬜ generados en build.
  *Acepta:* el sitemap lista todas las rutas prerenderizadas.

- [ ] **F07-T5 · Arreglar `_headers`** ⬜
  Está escrito en **sintaxis TOML de Netlify** (`[[headers]]`), que Cloudflare Pages no
  lee — y además vive en la raíz del repo, no en el directorio de salida, así que hoy
  no se aplica ninguna cabecera. Reescribir al formato de texto plano de Pages **y
  copiarlo al output** en el build.
  *Acepta:* las cabeceras de respuesta del preview incluyen `X-Frame-Options` y el
  `Cache-Control` de assets.

- [ ] **F07-T6 · Reescribir `_redirects`** ⬜
  Con SSG el catch-all `/* /index.html 200` deja de hacer falta y estorba: enmascararía
  404 reales. Se sustituye por los 301 de compatibilidad de F05-T4.
  *Acepta:* una ruta inexistente devuelve 404, no 200.

**Puerta de fase:** descargar tres rutas devuelve el contenido dentro del HTML.

---

## FASE 08 · Calidad, despliegue y retirada de la obra

- [ ] **F08-T1 · E2E en dos motores** ⬜
  Con el arnés de `/workspace/proyectos/enerbydev/e2e`: Chromium y Firefox, cero errores
  de consola, capturas de las seis rutas. Los dos motores porque ya cazaron un bug real
  de glifo que sólo aparecía en Gecko.
  *Acepta:* `just capturar` de las seis rutas sin errores de consola. En dominios de
  preview hay que pasar `IGNORAR='cloudflareinsights|ERR_FAILED'`: Web Analytics sólo
  acepta el host registrado y su beacon se rechaza siempre fuera de él. En producción no
  hace falta filtro — sale limpio.

- [ ] **F08-T2 · Presupuesto de rendimiento** ⬜
  `wasm-opt -Oz` sobre el binario final; medir y fijar un techo.
  *Acepta:* el `.wasm` comprimido queda por debajo del presupuesto acordado.

- [ ] **F08-T3 · Accesibilidad** ⬜
  Foco visible, contraste del aqua sobre ink en textos pequeños, `prefers-reduced-motion`,
  landmarks y `alt` en los SVG de marca.
  *Acepta:* ningún texto de cuerpo por debajo de 4.5:1.

- [x] **F08-T4 · Crear el token `cf-deploy`** — **RETIRADA (2026-08-22)**
  `enerby-dev` está git-conectado y su build propio de Pages funciona en 7m30s tras
  arreglarlo, así que el despliegue no pasa por Actions y no hace falta ningún token en
  los secretos del repo. El CI queda como gate puro, que es el modelo estándar de methodOS.

- [x] **F08-T5 · Arreglar el despliegue** — **HECHO ANTES DE TIEMPO (2026-08-22)**
  No hizo falta mover el build a Actions: se arregló el git-conectado, que es lo que Rene
  quiere conservar. `scripts/cf-build.sh` compila `dx` **sin optimizar** porque ningún
  binario preconstruido sirve — los releases 0.7.8/0.7.9/0.7.10 exigen `GLIBC_2.39` y la
  imagen v3 de Pages es Ubuntu 22.04 con 2.35.
  *Medido:* **7m30s**, frente al timeout de 20 min. Cabeceras aplicándose por fin.

- [x] **F08-T6 · Desactivar el build git-conectado** — **RETIRADA.** Ya no aplica: el
  git-conectado es el mecanismo elegido, no el que se sustituye.

- [ ] **F08-T7 · Salida** 👤
  PR → revisión → merge a `main` → deploy de producción → **quitar la feature
  `construction`**.
  *Acepta:* `enerby.dev` sirve el sitio v2 y las URLs viejas de `/blog/...` redirigen.

---

## Riesgos, con su mitigación

| Riesgo | Probabilidad | Mitigación |
|---|---|---|
| dx 0.7 no prerenderiza rutas dinámicas de forma limpia | media | Spike F02-T8 con timebox; Plan B con `dioxus-ssr` bajo nuestro control |
| Preempción de la VM a mitad de una fase | alta (es spot) | Un commit por tarea; todo el trabajo en `/data`; nada largo fuera de tmux |
| Desajuste de `wasm-bindgen` tras cualquier `cargo update` | media | F02-T2 lo fija; el shellHook de la plantilla avisa al entrar |
| El wasm crece al añadir SSG | media | Presupuesto en F08-T2, `wasm-opt -Oz`, `opt-level="z"` ya activo |
| Perder posiciones de SEO al cambiar las URLs | media | 301 de compatibilidad en F05-T4 + sitemap nuevo en F07-T4 |
| El aqua puro sobre ink no da contraste suficiente en texto pequeño | media | F08-T3; el aqua se reserva a acentos y etiquetas, la prosa va en `#E9FFFF` |
