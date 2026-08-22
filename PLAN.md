# enerby.dev v2 · Antología

Reconstrucción completa del sitio sobre el brand kit `enerBydev/enerby-brand`,
con la gramática de antología de *Love, Death & Robots* — la estructura, no los glifos.

- **Rama:** `feat/v2-anthology`
- **Tablero vivo:** https://claude.ai/code/artifact/64dd0789-0f4c-41b3-bb0a-ead2e94df2dd
- **Dirección de diseño:** https://claude.ai/code/artifact/aef8ee5d-ff24-4495-8946-0c045fa0b171
- **Producción (`main`) no se toca** hasta la fase 06. `enerby.dev` sigue sirviendo el deploy del 2026-06-05.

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

## FASE 00 · Desbloqueo y visibilidad

Objetivo: que el repo compile y que exista una URL donde mirar. Nada de diseño todavía.

- [ ] **F00-T1 · Devshell reproducible** ⬜
  El repo no tiene `flake.nix` ni `.envrc`, así que `dx` no existe en el PATH. Copiar la
  plantilla `/workspace/templates/dioxus`, fijar el toolchain y `git add` (los flakes sólo
  ven archivos trackeados).
  *Acepta:* `nix develop -c dx --version` responde sin error.

- [ ] **F00-T2 · Alinear wasm-bindgen** ⬜
  `Cargo.lock` fija `wasm-bindgen 0.2.122`; el `dx` de nixpkgs trae otra. Si no coinciden,
  el build del cliente muere *después* de compilar el servidor. Detectar la versión del CLI
  y alinear el lock con `cargo update -p wasm-bindgen --precise`.
  *Acepta:* `dx build` no reporta *«Incorrect wasm-bindgen-cli version»*.

- [ ] **F00-T3 · Arreglar `markdown_loader.rs`** ⬜
  Seis errores E0609: `gray_matter 0.3.2` cambió `Matter::parse()` a devolver
  `Result<ParsedEntity, Error>`. Hay que manejarlo en **las dos** funciones que parsean
  (`load_markdown_posts` y `load_processed_markdown_posts`), no sólo en la primera.
  *Acepta:* `cargo test` pasa.

- [ ] **F00-T4 · Clippy limpio** ⬜
  Quitar el import no usado (`ProjectStatus`) y lo que salga.
  *Acepta:* `cargo clippy --all-features -- -D warnings` sale 0.

- [ ] **F00-T5 · CI que de verdad bloquea** ⬜
  Quitar `continue-on-error: true` de los jobs clippy y fmt.
  *Acepta:* el workflow falla si clippy falla.

- [ ] **F00-T6 · Desactivar previews git-conectados** ⬜
  `preview_deployment_setting: none` en el proyecto Pages, para no lanzar builds de 20
  minutos condenados en cada push. Producción sigue en `main` sin tocar.
  *Acepta:* la API devuelve `preview_deployment_setting: "none"`.

- [ ] **F00-T7 · Primer preview por direct upload** ⬜
  `wrangler pages deploy <out> --project-name enerby --branch feat/v2-anthology` con
  `cf-admin`. Esto crea el alias de rama y es el mecanismo que se usará el resto del plan.
  *Acepta:* `feat-v2-anthology.enerbydev.pages.dev` sirve el sitio v1 con HTTP 200.

- [ ] **F00-T8 · Spike de SSG (timebox 2 h)** ⬜ ← *riesgo técnico principal*
  Verificar cómo prerenderiza dx 0.7 las **rutas dinámicas** (`/:mode/:slug`), que es lo
  único que no está resuelto de antemano. Dos caminos:
  - **Plan A:** `dx build --release --ssg` nativo, enumerando rutas estáticas desde el
    enum `Routable`.
  - **Plan B (respaldo):** un binario propio que use `dioxus-ssr` para renderizar cada
    ruta a HTML y escribirla en el directorio de salida. Más código, control total,
    sin depender de lo que dx soporte.
  *Acepta:* existe un `dist/` con al menos una ruta dinámica prerenderizada, y una
  decisión escrita de A o B.

**Puerta de fase:** `cargo test` verde · preview URL viva · camino de SSG decidido.

---

## FASE 01 · Demolición y cimientos

Objetivo: que no quede un solo color, fuente o efecto fuera de la marca. Fea pero correcta.

- [ ] **F01-T1 · Borrar el código muerto** ⬜
  `src/theme/`, `src/data.rs`, `src/utils/github_cache.rs`, `assets/main.css`,
  `tailwind.config.js`, `postcss.config.js`. Ninguno tiene referencias vivas; verificado.
  *Acepta:* `cargo build` pasa y `rg 'theme::|crate::data|github_cache'` no devuelve nada.

- [ ] **F01-T2 · Vendorizar la marca** ⬜
  `assets/brand/` con el subconjunto curado: `symbol-aqua.svg`, `symbol-ink.svg`,
  `token-aqua.svg`, `wordmark-duotone.svg`, `lockup-horizontal-duotone.svg`,
  `lockup-stacked-duotone.svg`, y los tres banners OG (`protocol`, `signal`, `archive`).
  Copia, no submódulo: el build no debe depender de clonar un repo privado.
  *Acepta:* los nueve archivos existen y no aparece ningún color fuera de los cuatro del kit.

- [ ] **F01-T3 · Favicon e iconos** ⬜
  Derivar de `symbol`: `favicon.ico`, `icon-32`, `icon-180` (apple-touch), `icon-512`,
  `manifest.webmanifest` con `theme_color: #050809`.
  *Acepta:* la pestaña muestra `[x]` en aqua sobre ink.

- [ ] **F01-T4 · Reescribir `input.css`** ⬜
  Vaciarlo y reconstruirlo: `@theme` con **sólo** los cuatro colores del kit, la retícula
  de 38px, la escala tipográfica, y tokens por modo. Fuera Orbitron, fuera la paleta
  rosa/morado/naranja.
  *Acepta:* extraer los hex de `input.css` devuelve exactamente cuatro valores.

- [ ] **F01-T5 · Purgar el RSX cyberpunk** ⬜
  Quitar `scanlines`, `grain`, `cyber-grid` y las clases de glitch de `layouts/root.rs` y
  de los componentes. Son exactamente lo que el kit prohíbe — y hoy además `.scanlines` y
  `.grain` ni siquiera tienen estilo, porque el CSS que las definía no lo carga nadie.
  *Acepta:* `rg 'glitch|scanline|grain' src/` no devuelve nada.

- [ ] **F01-T6 · Rediseñar `construction.rs`** ⬜
  Title card de marca: glifo `[x]`, wordmark SVG, `la incógnita encapsulada.`, y una línea
  honesta de estado. Sin las animaciones de glitch actuales.
  *Acepta:* `dx serve --features construction` muestra la portada nueva.

- [ ] **F01-T7 · Publicar la portada de obra** 👤
  Deploy a **producción**. Requiere tu visto bueno explícito: cambia lo que ve el público
  en `enerby.dev`. Se hace por direct upload, no por el build roto.
  *Acepta:* `curl https://enerby.dev` devuelve la portada nueva.

**Puerta de fase:** cuatro colores, cero efectos prohibidos, portada de obra en vivo.

---

## FASE 02 · Tipografía y ritual de apertura

- [ ] **F02-T1 · Autoalojar y subsetear las fuentes** ⬜
  Descargar Jost variable y JetBrains Mono, subsetear con `pyftsubset` a Latin + Latin-1
  + puntuación (conservando el eje `wght` en la variable), salida woff2 en `assets/fonts/`.
  *Acepta:* los woff2 pesan menos de 40 KB en total.

- [ ] **F02-T2 · Cortar la dependencia de Google Fonts** ⬜
  Sustituir el `@import` remoto de `input.css` por `@font-face` locales con
  `font-display: swap` y stack de respaldo real.
  *Acepta:* el network log de una carga no contiene ninguna petición a `googleapis.com`.

- [ ] **F02-T3 · Componente `Glyph`** ⬜
  SVG inline del símbolo (`currentColor`, proporciones intactas: corchetes stroke 5,
  X stroke 13). Props de tamaño.
  *Acepta:* renderiza idéntico al `enerby-symbol-aqua.svg` del kit.

- [ ] **F02-T4 · Componente `TitleCard`** ⬜
  El ritual: corchetes que se trazan → X que golpea → wordmark que resuelve → **corte duro**.
  Bajo `prefers-reduced-motion: reduce`, estado final directo, sin animación.
  *Acepta:* con reduced-motion activo no hay ni una transición.

- [ ] **F02-T5 · Header y Footer** ⬜
  Lockup SVG, navegación en mono, selector de idioma como token `[es] / [en]`.
  *Acepta:* la cabecera no usa ni un emoji ni un color fuera de la paleta.

- [ ] **F02-T6 · Escala tipográfica y prosa** ⬜
  Reemplazar los estilos `prose` actuales: medida ~66 caracteres, jerarquía de titulares,
  bloques de código en mono sobre `ink-raised`.
  *Acepta:* un post de `archive` se lee sin que ninguna línea pase de 75 caracteres.

**Puerta de fase:** la portada abre con el ritual y no pide una sola fuente remota.

---

## FASE 03 · El sistema de tres modos

- [ ] **F03-T1 · `src/modes.rs`** ⬜
  `enum Mode { Protocol, Signal, Archive }` con slug, etiqueta, descripción bilingüe,
  motivo de fondo y tokens de color. Punto único de verdad del sistema.
  *Acepta:* añadir un modo no obliga a tocar más de un archivo.

- [ ] **F03-T2 · `ModeCanvas`** ⬜
  El fondo de cada modo, derivado de los banners del kit: retícula de 38px (`protocol`),
  glow radial + círculos concéntricos + onda (`signal`), mosaico de glifos `[x] / x`
  (`archive`). SVG, sin librerías.
  *Acepta:* los tres se distinguen a simple vista en una captura.

- [ ] **F03-T3 · Rutas nuevas** ⬜
  `/` · `/protocol` · `/signal` · `/archive` · `/:mode/:slug` · `/x`.
  *Acepta:* las seis renderizan sin 404.

- [ ] **F03-T4 · Redirecciones de compatibilidad** ⬜
  `/projects`, `/projects/:slug`, `/blog`, `/blog/:slug`, `/about`, `/contact` → destino
  nuevo, con 301. Los tres posts publicados tienen URLs que ya pueden estar enlazadas.
  *Acepta:* una petición a `/blog/building-portfolio-rust-dioxus` devuelve 301 al nuevo destino.

- [ ] **F03-T5 · Plantilla de índice de modo** ⬜
  Listado de piezas del modo, con su registro visual.
  *Acepta:* `/archive` lista los tres posts migrados.

- [ ] **F03-T6 · Plantilla de ficha** ⬜
  Una sola plantilla, tres pieles. La ficha hereda el registro de su modo.
  *Acepta:* la misma pieza cambiada de modo cambia de aspecto sin tocar la plantilla.

**Puerta de fase:** seis rutas vivas, enlaces viejos redirigidos, tres registros distinguibles.

---

## FASE 04 · Contenido unificado y voz

- [ ] **F04-T1 · Modelo `Piece` único** ⬜
  Un solo tipo sustituye a `components::projects::Project` y `components::blog::BlogPost`,
  que hoy son estructuras paralelas con los mismos campos. Frontmatter:
  `slug, title, mode, lang, date, excerpt, tags, featured, repo?, demo?`.
  *Acepta:* `rg 'struct Project|struct BlogPost' src/` no devuelve nada.

- [ ] **F04-T2 · Loader de piezas** ⬜
  `content/pieces/**.md` con rust-embed. Validar `mode` al cargar. **Permitir piezas sólo
  en español**: hoy el loader descarta una pieza sin variante EN, y con la decisión 2 eso
  deja de tener sentido.
  *Acepta:* una pieza `.es.md` sin par en inglés aparece publicada.

- [ ] **F04-T3 · Migrar los tres posts** ⬜ → `mode: archive`.
  *Acepta:* los slugs canónicos actuales se conservan (los cubre la redirección de F03-T4).

- [ ] **F04-T4 · Migrar los proyectos a markdown** ⬜
  Hoy viven hardcodeados en `get_projects()` dentro de `components/projects.rs`, con las
  descripciones bilingües embebidas en Rust. Pasan a markdown y se clasifican por modo.
  *Acepta:* `components/projects.rs` no contiene ni un dato de contenido.

- [ ] **F04-T5 · Reescribir el diccionario i18n** ⬜
  Con la voz del kit: minúscula, precisa, sin adjetivos de venta. El kit ya fijó el
  registro — `identity://enerby`, `la incógnita encapsulada.`,
  `software · systems · ai · internet culture`.
  *Acepta:* ningún string de la v1 sobrevive sin revisar.

- [ ] **F04-T6 · Quitar los emojis de la interfaz** ⬜
  Hoy el índice del blog rotula con ⭐ y 📝.
  *Acepta:* una búsqueda de emojis sobre `src/` no devuelve nada.

- [ ] **F04-T7 · Página `/x`** ⬜
  Quién es la incógnita. El titular ya lo escribió el kit: `x = { rene, xlean, enerby }`.
  Absorbe el contacto; `/contact` deja de ser ruta y pasa al pie.
  *Acepta:* `/x` responde y `/contact` redirige.

**Puerta de fase:** cero contenido en `.rs`, cero emojis, cero texto sin revisar.

---

## FASE 05 · SSG, SEO y cabeceras

- [ ] **F05-T1 · Implementar el camino del spike** ⬜ (Plan A o B según F00-T8)
  *Acepta:* la salida contiene un `.html` por ruta, incluidas las dinámicas.

- [ ] **F05-T2 · SEO por pieza** ⬜
  `title`, `description`, `canonical`, Open Graph, Twitter Card y JSON-LD por pieza,
  emitidos en el HTML prerenderizado — no inyectados por WASM.
  *Acepta:* descargar la URL de una pieza y buscar `og:title` encuentra su título.

- [ ] **F05-T3 · Imágenes OG por modo** ⬜
  Usar los banners `og-social-{protocol,signal,archive}-dark-1200x630` del kit.
  *Acepta:* el validador de LinkedIn muestra la tarjeta con el banner del modo.

- [ ] **F05-T4 · `sitemap.xml` y `robots.txt`** ⬜ generados en build.
  *Acepta:* el sitemap lista todas las rutas prerenderizadas.

- [ ] **F05-T5 · Arreglar `_headers`** ⬜
  Está escrito en **sintaxis TOML de Netlify** (`[[headers]]`), que Cloudflare Pages no
  lee — y además vive en la raíz del repo, no en el directorio de salida, así que hoy
  no se aplica ninguna cabecera. Reescribir al formato de texto plano de Pages **y
  copiarlo al output** en el build.
  *Acepta:* las cabeceras de respuesta del preview incluyen `X-Frame-Options` y el
  `Cache-Control` de assets.

- [ ] **F05-T6 · Reescribir `_redirects`** ⬜
  Con SSG el catch-all `/* /index.html 200` deja de hacer falta y estorba: enmascararía
  404 reales. Se sustituye por los 301 de compatibilidad de F03-T4.
  *Acepta:* una ruta inexistente devuelve 404, no 200.

**Puerta de fase:** descargar tres rutas devuelve el contenido dentro del HTML.

---

## FASE 06 · Calidad, despliegue y retirada de la obra

- [ ] **F06-T1 · E2E en dos motores** ⬜
  Con el arnés de `/workspace/proyectos/enerbydev/e2e`: Chromium y Firefox, cero errores
  de consola, capturas de las seis rutas. Los dos motores porque ya cazaron un bug real
  de glifo que sólo aparecía en Gecko.
  *Acepta:* `just capturar` de las seis rutas sin errores de consola.

- [ ] **F06-T2 · Presupuesto de rendimiento** ⬜
  `wasm-opt -Oz` sobre el binario final; medir y fijar un techo.
  *Acepta:* el `.wasm` comprimido queda por debajo del presupuesto acordado.

- [ ] **F06-T3 · Accesibilidad** ⬜
  Foco visible, contraste del aqua sobre ink en textos pequeños, `prefers-reduced-motion`,
  landmarks y `alt` en los SVG de marca.
  *Acepta:* ningún texto de cuerpo por debajo de 4.5:1.

- [ ] **F06-T4 · Crear el token `cf-deploy`** 👤
  Sólo se puede desde el dashboard: `cf-admin` no tiene `API Tokens:Write`, a propósito.
  Plantilla «Edit Cloudflare Workers» recortada + `Cloudflare Pages:Edit`, sin filtro de IP.
  *Acepta:* el token existe y está guardado como secreto de repo.

- [ ] **F06-T5 · Workflow de despliegue** ⬜
  GitHub Actions (Ubuntu 24.04, caché de cargo, `dx` prebuilt) + `wrangler pages deploy`.
  Preview por rama, producción en `main`. Esto reemplaza el build git-conectado que hoy
  hace timeout.
  *Acepta:* un push a la rama produce un preview en menos de 6 minutos.

- [ ] **F06-T6 · Desactivar el build git-conectado** ⬜
  Para que no haya doble despliegue.
  *Acepta:* `deployments_enabled: false` en la config de Pages.

- [ ] **F06-T7 · Salida** 👤
  PR → revisión → merge a `main` → deploy de producción → **quitar la feature
  `construction`**.
  *Acepta:* `enerby.dev` sirve el sitio v2 y las URLs viejas de `/blog/...` redirigen.

---

## Riesgos, con su mitigación

| Riesgo | Probabilidad | Mitigación |
|---|---|---|
| dx 0.7 no prerenderiza rutas dinámicas de forma limpia | media | Spike F00-T8 con timebox; Plan B con `dioxus-ssr` bajo nuestro control |
| Preempción de la VM a mitad de una fase | alta (es spot) | Un commit por tarea; todo el trabajo en `/data`; nada largo fuera de tmux |
| Desajuste de `wasm-bindgen` tras cualquier `cargo update` | media | F00-T2 lo fija; el shellHook de la plantilla avisa al entrar |
| El wasm crece al añadir SSG | media | Presupuesto en F06-T2, `wasm-opt -Oz`, `opt-level="z"` ya activo |
| Perder posiciones de SEO al cambiar las URLs | media | 301 de compatibilidad en F03-T4 + sitemap nuevo en F05-T4 |
| El aqua puro sobre ink no da contraste suficiente en texto pequeño | media | F06-T3; el aqua se reserva a acentos y etiquetas, la prosa va en `#E9FFFF` |
