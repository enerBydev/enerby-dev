# ARCHITECTURE

Lo que no se deduce leyendo el código. Todo lo demás se aprende ejecutando `just ci`.

**Qué es.** Portafolio de enerby.dev: Nuxt 4 (Vue 3, TypeScript) prerrenderizado y servido
por Cloudflare Pages. El stack anterior era Rust/Dioxus compilado a WASM; vive en el tag
**`v1-dioxus`** y se abandonó el 2026-08-27 por madurez del ecosistema, no por rendimiento:
Nuxt trae enrutado, SEO, prerender e hidratación resueltos, y el build pasó de **7 min 30 s
en Cloudflare** a **10 segundos en local**.

**El pipeline es el `justfile`.** `just ci` es el gate, y `.github/workflows/ci.yml` lo
*ejecuta* —vía la acción `gate` de methodOS— en vez de copiarlo, así que local y remoto no
pueden divergir. Para cambiar el gate se edita el justfile, nunca el workflow.

**El entorno lo declara el proyecto.** `flake.nix` + `.envrc`. Fuera del devshell no hay
`node`, ni `pnpm`, ni `biome`, ni `gitleaks`: esta máquina no tiene Node instalado a
propósito, para que ningún build dependa del perfil del sistema.

**No hay CLAUDE.md, a propósito.** Existió uno el 2026-08-22 y a las pocas horas ya
afirmaba tres cosas falsas. Un documento enciclopédico no envejece neutro: empieza a
mentirle al agente (methodOS LOOP-5). Lo que hay que saber está aquí y en `docs/estado.md`,
que son cortos y por tanto revisables.

**Híbrido, no estático puro.** El preset es `cloudflare_pages` con `prerender.crawlLinks`:
las seis rutas salen como HTML en el build —un reclutador y un buscador las leen sin
ejecutar nada— pero queda un worker vivo por si algo necesita servidor. `failOnError` está
en `true`: una ruta que no prerrenderiza **tumba el build**. Con `false` se publicaba vacía
y el despliegue salía verde, que es la peor combinación posible.

**El contenido es TypeScript, no un CMS.** `app/data/{perfil,proyectos,stack}.ts`. Con
cuatro proyectos, un CMS es infraestructura que se administra a cambio de nada; un módulo
tipado da autocompletado y lo rompe el `typecheck` si se desincroniza. `server/routes/
sitemap.xml.ts` lee esos mismos datos, así que el sitemap no puede quedarse atrás cuando se
añade un proyecto — que es lo que pasa siempre con un `sitemap.xml` escrito a mano.

**Cuatro colores, y ninguno más.** aqua `#00FFFF`, System Ink `#050809`, light `#E9FFFF`,
muted `#789293`. Cualquier otro valor de `main.css` es uno de esos cuatro con alfa. El kit
prohíbe explícitamente el glitch RGB, el arcoíris, el cyberpunk genérico y —sobre todo—
sustituir aqua por un cian aproximado.

**`@theme static` no es opcional.** Tailwind v4 **poda** toda variable de tema que ninguna
utilidad use, y aquí las consume CSS escrito a mano. Medido el 2026-08-26 en el proyecto
anterior: las variables salían vacías, el `body` sin fondo y los botones en negro, mientras
el sitio *parecía* correcto porque las utilidades generan sus propios valores. Solo se vio
preguntándole al navegador por los valores computados.

**`--color-raise` es opaco a propósito.** Con alfa, los raíles verticales de la retícula se
veían atravesar las tarjetas de lado a lado. Una tarjeta debe leerse como un panel apoyado
sobre el fondo, no como una película. `#050f10` es exactamente ink compuesto con 3 % de
aqua: el mismo color, pero que ocluye.

**El logotipo NUNCA es texto.** El kit compone el wordmark en URW Gothic, una fuente de
sistema que no existe en el navegador de nadie. Los SVG de `public/brand/` están
**convertidos a trazados** con `usvg` (RMSE 0 contra el render de referencia). Por eso da
igual que Jost no sea idéntica: nunca compone la marca, solo el texto que la rodea.

**Las fuentes van en `public/`, no en `assets/`.** Están subseteadas a Latin + Latin-1 +
puntuación (34 KB las tres) y las referencia `@font-face` con URL absoluta. En el stack
anterior esto fue un bug real: `dx` no copiaba los archivos referenciados *desde dentro*
del CSS y las `url()` daban 404 en producción. Vite sí sirve `public/` desde la raíz.

**biome no mira el CSS ni las plantillas Vue.** No entiende la sintaxis de Tailwind v4
(`@theme`, `@layer`) y no parsea el `<template>` de un SFC — de ahí el `override` que apaga
`noUnusedImports`, `noUnusedVariables` y `useVueMultiWordComponentNames` en `*.vue`. Un
linter que no puede ver el archivo solo produce falsos rojos, y un gate con falsos rojos
deja de leerse.

**`public/_headers` es texto plano, no TOML.** Si se escribe con `[[headers]]` (sintaxis de
Netlify), Pages no lo lee y **no se aplica ninguna cabecera**, sin avisar. Nitro le añade
después su propia regla de reserva.

**Verificación: qué prueba cada herramienta.** Está medido, no es opinión.

| Herramienta | Qué prueba de verdad |
|---|---|
| `curl` | que los bytes llegan |
| captura headless de una SPA | casi nada: puede mentir en ambos sentidos |
| `--dump-dom` | que el framework montó |
| Playwright esperando un selector que solo existe si montó | que la página **funciona** |

Un `screenshot --virtual-time-budget` mostró esta misma web «congelada en la pantalla de
carga» en Chromium *y* en Firefox a la vez, y estaba perfecta: `requestAnimationFrame` no
dispara de forma útil bajo presupuesto virtual. Subir el presupuesto no arregla nada porque
el problema no es tiempo.

**Y una captura de página completa también miente aquí.** Firefox redimensiona el viewport
a la altura del documento antes de disparar, y el hero usa `min-h-[88svh]`: con el viewport
inflado a 3400 px, `88svh` pasa a valer ~3000 px y el hero se come la página entera. Las
secciones se verifican con viewport fijo y `scrollIntoView`, o midiendo alturas reales con
`getBoundingClientRect`.
