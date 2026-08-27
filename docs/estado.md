# Estado — enerby.dev v3 (Nuxt)

Actualizado: **2026-08-27**. Rama: `v3-nuxt`. El estado vive aquí y no en el contexto de
una conversación (methodOS LOOP-3): si mañana se abre una sesión limpia, esto es lo que hay
que leer.

## Qué cambió y por qué

El 2026-08-27 se abandonó Rust/Dioxus. No por rendimiento — por **madurez del ecosistema**.
Dioxus obligaba a reimplementar lo que Nuxt ya trae resuelto (enrutado, SEO, prerender,
hidratación) y su build en Cloudflare Pages compilaba `dioxus-cli` desde fuente en cada
despliegue, rozando el límite de 20 minutos.

| | v2 (Dioxus) | v3 (Nuxt) |
|---|---|---|
| Build local | 96 s en frío / 34 s en caliente | **10 s** |
| Build en Cloudflare | 7 min 30 s | **58 s** |
| Gate completo (`just ci`) | 3.1 s | **15.4 s** |
| Peso publicado | — | 1.3 MB (224 KB gzip) |

Todo el trabajo anterior es recuperable desde el tag **`v1-dioxus`**.

También cambió el concepto. Se descartó la antología de tres modos: era un CMS disfrazado
de portafolio. Se conserva la **estética** —System Ink de fondo, aqua como único acento, el
glifo `[x]`, geométrica + mono, separación por filete, retícula de 38 px, precisión fría— y
se reformula el propósito: una sola columna que responde en un scroll la única pregunta que
hace quien contrata.

```
quién  →  qué has hecho  →  con qué  →  quién eres  →  cómo te escriben
```

El trabajo va **antes** que la biografía a propósito: la biografía la lee quien ya decidió
que le interesas; el trabajo es lo que provoca esa decisión.

## Dónde está

Hecho:

- Nuxt 4.5.2 + Vue 3.5.41 + Tailwind v4.3.3, preset `cloudflare_pages`, 6 rutas
  prerrenderizadas con `failOnError: true`.
- Contenido real en `app/data/`: 4 proyectos verificables, sin métricas inventadas y sin
  barras de porcentaje.
- Sistema de diseño en `app/assets/css/main.css` con los 4 colores del kit y `@theme static`.
- Marca convertida a trazados, fuentes subseteadas (34 KB), `_headers`, `robots.txt`,
  `sitemap.xml` generado de los mismos datos que la página.
- Gate completo en verde: `instalar · lint · typecheck · secretos · build · audit`.
- Repositorio en **privado**; proyecto de Pages reconfigurado para Nuxt (comando, `dist`,
  `NODE_VERSION`, `PNPM_VERSION`; retiradas las variables `FEATURES` y `RUSTUP_TOOLCHAIN`
  del stack anterior — esta última tenía un tabulador en el nombre y nunca se aplicó).
- `wrangler.toml` versionado con `nodejs_compat`: la configuración de Cloudflare deja de
  vivir solo en un panel que nadie revisa en un diff (LOOP-2).
- Canonical, `og:url` y `sitemap.xml` centralizados en `app/data/rutas.ts` y apuntando a la
  URL que de verdad se sirve — Pages responde 308 a la forma sin barra final.
- **Desplegado y verificado en producción** con dos motores reales, y los dos tableros
  publicados reescritos para v3.

Pendiente, y por qué no está:

- [ ] **Confirmar el enlace de LinkedIn.** La sección de contacto publica
      `in/enerbydev`. Hay que confirmar que es el perfil correcto antes de que lo lea
      alguien que contrata.
- [ ] **Errata en el nombre del repo de VideoGeniusAI.** En GitHub se llama
      `VideoGIniusAI`, así que el enlace funciona pero la errata se ve en la URL.
      Renombrarlo es decisión de Rene; no se toca un repo ajeno en silencio.
- [ ] **Proyecto propio en ClickUp.** El trabajo se registró en el inbox de `enerbydev`
      (tarea `86bbn9wua`) porque no existe `enerbydev/enerby-dev`, y crear proyectos no
      se hace sin pedirlo.
- [ ] **Una segunda tanda de contenido.** Cuatro piezas es un mínimo digno, no un techo.
      Se añaden al módulo de datos y el sitemap se actualiza solo.

## Medido en producción el 2026-08-27

| | |
|---|---|
| Build en Cloudflare | 58,3 s (cola 72,8 s · despliegue 11,1 s) |
| Push → producción | 2 min 25 s |
| Firefox y Chromium contra `enerby.dev` | montado · 0 errores de consola |
| Móvil a 390 px | 0 px de desbordamiento horizontal |
| Rutas en el edge | portada 200 · fichas 200 · sitemap 200 · inexistente 404 |
| Cabeceras de seguridad | las cinco aplicadas |
| Canonical, `og:url` y sitemap | apuntan a la URL servida, con barra final |

## Reglas que este repo no negocia

- **El gate es el `justfile`.** El CI lo invoca; no lo copia.
- **Secretos bloquean, vulnerabilidades avisan** (ADR-0009).
- **Ningún CLAUDE.md** (LOOP-5). Lo que hay que saber está en `ARCHITECTURE.md` y aquí.
- **Nada se declara verificado sin haberlo medido.** Una captura headless no cuenta.

## Los dos tableros publicados

- Dirección — https://claude.ai/code/artifact/aef8ee5d-ff24-4495-8946-0c045fa0b171
- Tablero de obra — https://claude.ai/code/artifact/64dd0789-0f4c-41b3-bb0a-ead2e94df2dd

Sus fuentes son `docs/direccion.html` y `docs/tablero.html`, versionadas: se perdieron una
vez con una preempción por vivir solo en disco efímero.
