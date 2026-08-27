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
| Build en Cloudflare | 7 min 30 s | pendiente de medir |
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

Pendiente:

- [ ] Fusionar `v3-nuxt` en `main` y medir el primer build git-conectado en Cloudflare.
- [ ] Verificar producción con motor real (`enerby.dev`, `www.enerby.dev`, una ficha y el
      404) y comprobar las cabeceras de seguridad ya publicadas.
- [ ] Revisar la página en viewport móvil: hasta ahora solo se ha verificado a 1280 px.
- [ ] Actualizar los dos artefactos publicados (dirección y tablero) al concepto v3.
- [ ] Decidir si el enlace de LinkedIn (`in/enerbydev`) es el correcto antes de publicarlo.

## Reglas que este repo no negocia

- **El gate es el `justfile`.** El CI lo invoca; no lo copia.
- **Secretos bloquean, vulnerabilidades avisan** (ADR-0009).
- **Ningún CLAUDE.md** (LOOP-5). Lo que hay que saber está en `ARCHITECTURE.md` y aquí.
- **Nada se declara verificado sin haberlo medido.** Una captura headless no cuenta.
