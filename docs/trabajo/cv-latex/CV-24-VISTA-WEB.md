# CV-24 · La vista web /cv y /cv/en alineadas con el diseño del PDF

Issue: #89 · Rama: `cv/CV-24-vista-web-monocroma` · PR: #90

## 1 · El síntoma

El PDF descargado de `/cv/enerby-cv-es.pdf` y `/cv/enerby-cv-en.pdf` es el
documento LaTeX nuevo (monocromático, sin glifo, 3 páginas A4), pero la página
`/cv/` y `/cv/en/` seguía pintando el CV antiguo: azul `#0F7FB5`, glifo SVG
«[X]», viñetas de guion azul y filetes azules.

## 2 · Lo medido (2026-12-23)

| Comprobación | Resultado |
|---|---|
| HTML de `enerby.dev/cv/` vs `enerbydev.pages.dev/cv/` | **byte-idénticos** · sha256 `63fc1a8f1304c2febb156a416fbf651d0304d0f0b9b9a1c34b2fa1ddd4730332` |
| HTML de `enerby.dev/cv/en/` vs `enerbydev.pages.dev/cv/en/` | **byte-idénticos** · sha256 `fe0468adc1e0eaa16a526aacb26ed328108285f07b81dde25bba208c90ae9bed` |
| `pages.dev/cv/enerby-cv-es.pdf` | sha256 `c9bccfd8…45e60` = `content/cv/lock.json` (LaTeX/Tectonic, monocromo) |
| `pages.dev/cv/enerby-cv-en.pdf` | sha256 `c57f0e42…a85` = `content/cv/lock.json` |
| Contenido del HTML | **nuevo**: perfil completo, sin `[...]` (lee `content/cv/{es,en}.json`) |
| Diseño del HTML | **antiguo**: `hoja-glifo` + SVG `viewBox="0 0 132 132"`, 4 usos de `#0f7fb5` en `HojaCV.DpZ1pyS6.css`, `rgba(46,127,184,0.35)`, `background:#0f7fb5` en las viñetas |
| Botón «Descargar PDF» | apunta a `/cv/enerby-cv-es.pdf` (el nuevo) |
| Gate `cv-ats` paridad web/PDF | verde: compara **texto** (secciones y hojas), no estilos |

## 3 · Diagnóstico

### Causa 1 · dos implementaciones distintas de la misma hoja

La página `/cv/` la pinta `app/components/HojaCV.vue` (un componente Vue con su
propio CSS), independiente del documento LaTeX. CV-17 sustituyó la generación
del PDF (Playwright → LaTeX) pero conservó la vista web; CV-23 rediseñó
`app/cv/{diseno,plantilla,tex}.ts` y no tocó `HojaCV.vue`. El contenido sí se
actualizó porque los dos leen `content/cv/{es,en}.json`.

### Causa 2 · el build local heredaba `.output/public` de un build `node-server`

El prerenderer de Nitro se crea con el preset `node` por defecto (su
`output.publicDir` es `.output/public`) y solo **después** se le cambia
`output.dir` a `dist`. Si el árbol de trabajo tiene un `.output/` de un build
local `NITRO_PRESET=node-server pnpm build` (el comando documentado en
`nuxt.config.ts` para correr el servidor en local), el prerenderer sirve el
HTML viejo de `.output/public` en vez de renderizar.
Medido: con `.output/` presente, `just build` escribía `dist/cv/index.html` con
`hoja-glifo: 2`, `0f7fb5: 1`, `--cv-acento: 0` y referencias a
`HojaCV.DpZ1pyS6.css`, mientras generaba assets nuevos (los chunks JS daban
404 en el recorrido); con `.output/` apartado, el mismo build produce
`hoja-glifo: 0`, `0f7fb5: 0`, `--cv-acento: 2`.

## 4 · Decisiones con classify (`openrouter/typesafe/jev-1.16`)

### Lote 1 · diagnóstico

| Pregunta | Respuesta |
|---|---|
| Causa principal | `componente-vue-antiguo` (0.9997); caché CDN 0.0001, deploy viejo 0.0001, datos viejos 0.0001, PDF desactualizado 0.0001 |
| ¿Contenido HTML nuevo? | sí (0.9998) |
| ¿Diseño HTML antiguo (azul + glifo)? | sí (0.9998) |
| ¿PDF servido en pages.dev = nuevo? | sí (0.9998) |
| ¿El HTML enlaza el PDF nuevo? | sí (0.9961) |
| ¿El gate de paridad no cubre estilos? | sí (0.9997) |
| ¿Es un defecto a corregir? | sí (0.9984) |

### Lote 2 · solución

| Pregunta | Respuesta |
|---|---|
| Solución | `adaptar-HojaCV` (0.997); incrustar PDF 0.0004, generar del modelo 0.0018, no tocar 0.0007 |
| ¿Tokens compartidos desde `app/cv/diseno.ts`? | sí (0.9864) |
| ¿Quitar el glifo web? | sí (0.9956) |
| ¿Una sola columna en la web (quitar columnas solo-pantalla)? | **no** (0.0046) → se conservan |
| ¿Enlaces heredan color (sin azul)? | sí (0.9904) |
| ¿Mantener teléfono solo con `?imprimir=1`? | sí (0.9905) |
| ¿Prueba estática anti-divergencia? | sí (0.9813) |
| ¿Comprobación de estilos computados con Playwright? | sí (0.8141) |

### Lote 3 · implementación

| Pregunta | Respuesta |
|---|---|
| Mecanismo de tokens | `css-vars-inline` en `<article id="hoja" :style="variablesDiseno">` (0.9991) |
| Viñeta web | punto `•` (0.9996) |
| ¿Tamaños tipográficos también desde `DISENO.tipo`? | sí (0.9983) |
| Prefijo `--cv-` | sí (0.9953) |
| Borde neutro de la hoja | sí (0.9982) |
| ¿Justificar el perfil? | sí (0.9848) |
| ¿Prueba en `pruebas/cv-vista.test.ts`? | sí (0.9979) |
| ¿Subrama aislada? | sí (0.9921) |
| ¿Pedir aprobación humana antes de merge? | sí (0.9966) |

## 5 · Lo implementado

### `app/components/HojaCV.vue`
- Importa `DISENO` de `~/cv/diseno` y enlaza las variables `--cv-acento`,
  `--cv-cuerpo`, `--cv-secundario`, `--cv-filete` y la escala `--cv-tipo-*` en
  el `<article id="hoja">`. El CSS solo usa `var(--cv-*)` (el único hex literal
  es el blanco del papel).
- Fuera el bloque `.hoja-glifo` y su SVG (también de la vista web).
- Secciones en negro `#000000` con filete `#8A9497` de 0.5pt; entradas en
  negro; metas y contacto en `#3D4A4D`; viñeta `•` negra con espacio.
- Enlaces de contacto heredan el gris secundario (ya no azul).
- Borde de la hoja en pantalla neutro `rgba(20,24,26,0.15)`; perfil justificado;
  se conservan las columnas solo-pantalla de Idiomas/Adicional y Habilidades
  blandas y el teléfono solo con `?imprimir=1`.
- Modo impresión: ya no reduce a 9.8pt; hereda 10.2pt/15.3pt del sistema.

### `package.json` · script `build`
```
rm -rf .output dist && nuxt build && rm -f dist/nitro.json && test ! -f dist/nitro.json
```
Limpia el `.output/` heredado (y `dist/`) antes de compilar, de modo que un
build local `NITRO_PRESET=node-server` no contamine el siguiente build.

### `pruebas/cv-vista.test.ts` (11 pruebas)
- Importa los tokens y enlaza las 4 variables de color desde `DISENO.color`.
- Toda la escala tipográfica sale de `DISENO.tipo`; no hay `font-size` literales.
- No quedan colores antiguos (`#0f7fb5`, `#2e7fb8`, `46, 127, 184`, `#5a686b`, `#0b0e10`).
- No queda el glifo (`hoja-glifo`, `viewBox="0 0 132 132"`).
- El único hex literal del CSS es `#ffffff`.
- Viñeta `•` en acento; enlaces heredan color; columnas solo-pantalla y
  `?imprimir=1` conservados.
- Paleta monocromática (canales con diferencia ≤ 16) y contraste AAA (≥7:1) en
  acento, cuerpo y secundario.
- El script `build` limpia `.output` y `dist` antes de `nuxt build`.

### `verificacion/recorrido.mjs`
Comprobación `CV: diseño = PDF` en Firefox y Chromium: sin glifo, variables
`--cv-*` correctas, `h1/h2` en `rgb(0,0,0)`, filete `rgb(138,148,151)`,
cuerpo 13.6px (10.2pt), contacto y meta `rgb(61,74,77)`, viñeta `•`
`rgb(0,0,0)`, borde `rgba(20,24,26,0.15)`.

## 6 · Evidencia

### Gate del CV (`just cv-verificar`, exit 0)
```
cv-tex: build/cv/es.tex · 257 líneas · cobertura visible=32 estructura=2 i18n=12 excluida=0 · paridad ES/EN OK
cv-tex: golden OK · pruebas/fixtures/cv/es.tex
cv-tex: build/cv/en.tex · 257 líneas · cobertura visible=32 estructura=2 i18n=12 excluida=0 · paridad ES/EN OK
cv-tex: golden OK · pruebas/fixtures/cv/en.tex
cv-pdf: sin cambios · no se toca public/cv ni el lock
CV-ATS: todo en orden
cv-lock-verificar: OK · 17 entradas · epoch 1735689600 · tectonic 0.17.0 · bundle 6ffe055852f8…
cv-visual: 6 páginas renderizadas en …/build/cv-visual · sin problemas
# tests 362
# pass 362
# fail 0
```

### Recorrido con navegadores reales (`just recorrido-servido`, exit 0)
```
firefox  CV: diseño = PDF       OK  h1=rgb(0,0,0) h2=rgb(0,0,0) filete=rgb(138,148,151) cuerpo=13.6px glifo=no borde=rgba(20,24,26,0.15)
firefox  CV: teléfono solo al imprimir OK  en la página no · al imprimir sí
firefox  CV: idiomas en paralelo OK  idiomas@290,2680 335px · adicional@655,2680 335px
chromium CV: diseño = PDF       OK  h1=rgb(0,0,0) h2=rgb(0,0,0) filete=rgb(138,148,151) cuerpo=13.6px glifo=no borde=rgba(20,24,26,0.15)
chromium CV: teléfono solo al imprimir OK  en la página no · al imprimir sí
chromium CV: idiomas en paralelo OK  idiomas@290,2680 335px · adicional@655,2680 335px
RECORRIDO: TODO OK
```

### Estilos computados medidos con Playwright sobre `dist/` (`build/captura-web.mjs`)
```
es {"glifo":false,"h1Color":"rgb(0, 0, 0)","h2Color":"rgb(0, 0, 0)","h2Borde":"rgb(138, 148, 151)","hojaColor":"rgb(20, 24, 26)","cuerpoPx":"13.6px","contactoColor":"rgb(61, 74, 77)","vinetaContent":"\"•\"","vinetaColor":"rgb(0, 0, 0)","vars":{"acento":"#000000","cuerpo":"#14181A","filete":"#8A9497"}}
en {"glifo":false,"h1Color":"rgb(0, 0, 0)","h2Color":"rgb(0, 0, 0)","h2Borde":"rgb(138, 148, 151)","hojaColor":"rgb(20, 24, 26)","cuerpoPx":"13.6px","contactoColor":"rgb(61, 74, 77)","vinetaContent":"\"•\"","vinetaColor":"rgb(0, 0, 0)","vars":{"acento":"#000000","cuerpo":"#14181A","filete":"#8A9497"}}
```

## 7 · Estabilización de la subrama (2026-12-23)

### Gate local
- `just cv-verificar` → exit 0: 362 pruebas (362 pass, 0 fail), `CV-ATS: todo en orden`,
  `paridad web/PDF OK`, `teléfono fuera del HTML OK`, `cv-lock-verificar: OK`,
  `cv-visual: 6 páginas · sin problemas`.
- `just recorrido-servido` → exit 0: `RECORRIDO: TODO OK` en Firefox y Chromium;
  en ambos `CV: diseño = PDF OK h1=rgb(0,0,0) h2=rgb(0,0,0) filete=rgb(138,148,151) cuerpo=13.6px glifo=no borde=rgba(20,24,26,0.15)`.
- `just ci` → exit 0: 611 pruebas (611 pass, 0 fail), `TELÉFONO: fuera de lo indexable`,
  `METADATOS: TODO OK · 11 páginas`, biome sobre 139 archivos sin errores.
- Captura Playwright (`build/captura-web.mjs`): `glifo:false`, `h1Color:"rgb(0, 0, 0)"`,
  `h2Color:"rgb(0, 0, 0)"`, `h2Borde:"rgb(138, 148, 151)"`, `hojaColor:"rgb(20, 24, 26)"`,
  `cuerpoPx:"13.6px"`, `contactoColor:"rgb(61, 74, 77)"`, `vinetaContent:"\"•\""`,
  `vinetaColor:"rgb(0, 0, 0)"`, `vars:{acento:"#000000",cuerpo:"#14181A",filete:"#8A9497"}`.

### Preview de Cloudflare Pages del PR #90
- `https://cv-cv-24-vista-web-monocroma.enerbydev.pages.dev/cv/` → HTTP 200;
  `hoja-glifo: 0`, `0f7fb5: 0`, `--cv-acento: 2`.
- PDF ES sha256 `c9bccfd8f3a931a237cbcc77435a5f6eb4817a45b212bf3a400a5b1c5da67e60` = lock;
  PDF EN sha256 `c57f0e42c05787c43c6239bf5d17b7a39dc4c1f0c4c1c6db2a6dd6bd21145a85` = lock.
- Teléfono fuera del HTML (la única aparición de «8017» es un timestamp `1798017496826`).

### Bloqueo del CI de GitHub Actions
- Los jobs `gate`, `cableado`, `recorrido` y `veredicto` del run 51295992746 fallaron en ~7 s sin pasos.
  La anotación de GitHub: «The job was not started because recent account payments have failed or your
  spending limit needs to be increased. Please check the 'Billing & plans' section in your settings».
  El run de `main` (51296053002) falla igual: es un bloqueo de facturación de la cuenta.
- Requiere acción del usuario. No se fusiona a `main` hasta que el CI esté verde.
  `classify`: autoriza_merge 0.952 · bloquear_si_ci_rojo 0.995 · verificar_produccion 0.999 · limpiar_rama 0.998.
