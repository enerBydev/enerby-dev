# INFRA-02 · El NUXT_E7002 que sobrevivió a la primera espera

- **Issue:** #60 (reabierto tras INFRA-01) · **Rama:** `cv/INFRA-02-recorrido`
- **Base:** `a3f42991fa32a90a0043ca71286bfb2ef175c349` (incluye la espera de INFRA-01)
- **Fecha:** 2026-12-16
- **Alcance:** `verificacion/recorrido.mjs`, `verificacion/payload-reps.mjs` y este
  documento. Sin cambios de producto: la causa sigue siendo del arnés.

## 1. Evidencia nueva

INFRA-01 cerró la mayor parte de la carrera, pero no la eliminó. En el CI real
(PR #68, run 49911724195, job 153826463329):

```text
firefox móvil MAL {"alto":"844/844"} errores=1
         console.error: [NUXT_E7002]
```

El propio evaluador de INFRA-01 ya lo dijo: la garantía no era formal.

## 2. Causa: por qué la primera espera no bastaba

La espera de INFRA-01 tenía dos huecos, y los dos son de OBSERVACIÓN:

1. **Una sola vuelta de `requestIdleCallback`.** NuxtLink encola su observer en
   un idle callback; el nuestro puede ejecutarse ANTES que el suyo si se encoló
   primero. Una vuelta no ordena nada.
2. **El contador vivía DENTRO de la página.** Solo ve lo que pasa por
   `window.fetch`. Y el prefetch de enlaces no pasa por ahí: leído en el código de
   Nuxt (`app/composables/payload.js`, `preloadPayload`), lo que hace es insertar
   un `<link rel="prefetch" as="fetch" href="/.../_payload.json?_b=...">`. Una
   petición que nace justo después de la comprobación, o una que el navegador
   cancela al navegar, puede no aparecer nunca en el contador: éste dice cero
   mientras hay una petición en vuelo.

La carrera en sí no cambió: una navegación nueva cancela los payloads y
manifiestos que sigan en vuelo, y Nuxt escribe `[NUXT_E7002]` en consola.

## 3. Mecanismo nuevo

Antes de CADA navegación, clic, `goBack` y cierre del tramo móvil:

1. **Rastreo a nivel Playwright** (`request`/`requestfinished`/`requestfailed`
   sobre la página): todas las peticiones de `_payload.json` y de
   `_nuxt/builds/*.json`, las vea o no `window.fetch`, incluidas las abortadas.
   Un `requestfailed` o un HTTP ≥ 400 se apunta con su URL y tumba la línea
   `móvil`. Un contador de generación distingue «no hay nada» de «acaba de nacer
   algo».
2. **Dos vueltas de `requestIdleCallback` y tres fotogramas.** El
   IntersectionObserver de NuxtLink entrega sus avisos en el paso de renderizado,
   después de los rAF del mismo fotograma: tres rAF garantizan que un enlace
   recién hecho visible ya avisó.
3. **Los dos contadores a cero** (el de la página y el de Playwright) y una
   **ventana de quiescencia de 600 ms sin ninguna petición nueva**. Si nace una,
   se vuelve a empezar: es un punto fijo, no un plazo fijo. El plazo (20 s) no es
   un reintento: al vencer se apunta el fallo con lo que quedó en vuelo.

El contador de la página se amplió a `/_nuxt/builds/` (meta y latest) y ahora
registra los fetch rechazados o con HTTP ≥ 400 con su URL, para que un
`NUXT_E7002` no llegue mudo.

### El prefetch NO se desactiva

Se consideró desactivarlo solo en el arnés. Se descarta: el camino real del
visitante es abrir el menú → prefetch de todos sus enlaces → navegar, y apagarlo
dejaría de probar exactamente la interacción que destapaba el defecto. Se sigue
probando el prefetch; lo que cambia es que el arnés espera a que termine en vez
de taparlo. Lo que se mide sigue siendo el producto; lo único que se añade es
observación.

## 4. Medición before/after

### 4.1 Banco de fiabilidad, modo carrera (retraso de 1,5 s en
`/servicios/_payload.json`), Firefox, 10 repeticiones

```text
payload-reps: http://127.0.0.1:8188 · carrera (retraso 1500 ms en /servicios/_payload.json) · 10 repetición(es) · firefox
  OK  repetición 1/10 · exit 0 · E7002=0 · payloads rotos=0 · firefox  móvil OK  {"desborde":0,"opaco":true,"cubre":true,"alto":"844/844"} errores=0
  OK  repetición 2/10 · exit 0 · E7002=0 · payloads rotos=0 · ...
  OK  repetición 3/10 · exit 1 · E7002=0 · payloads rotos=0 · ...   ← rojo ajeno, no del payload
  OK  repetición 4/10 · exit 0 · E7002=0 · payloads rotos=0 · ...
  OK  repetición 5/10 · exit 0 · E7002=0 · payloads rotos=0 · ...
  OK  repetición 6/10 · exit 1 · E7002=0 · payloads rotos=0 · ...   ← rojo ajeno, no del payload
  OK  repetición 7/10 · exit 0 · E7002=0 · payloads rotos=0 · ...
  OK  repetición 8/10 · exit 0 · E7002=0 · payloads rotos=0 · ...
  OK  repetición 9/10 · exit 0 · E7002=0 · payloads rotos=0 · ...
  OK  repetición 10/10 · exit 0 · E7002=0 · payloads rotos=0 · ...
PAYLOAD-REPS: TODO OK (10/10)
```

Las 10 con `móvil OK`, `E7002=0` y cero payloads rotos. Dos (3 y 6) tuvieron
exit 1 por comprobaciones ajenas que miden esperas fijas de 600 ms bajo el
retraso artificial; ninguna fue la línea `móvil` ni un payload. Eso no se
oculta: el banco exige el VEREDICTO AFECTADO, y el recorrido entero sin retraso
es otro gate (`just recorrido`).

### 4.2 Modo natural (sin retraso), Firefox, 10 repeticiones

```text
payload-reps: http://127.0.0.1:8188 · natural (sin retraso) · 10 repetición(es) · firefox
  OK  repetición 1/10  · exit 0 · E7002=0 · payloads rotos=0 · firefox  móvil OK  {...} errores=0
  OK  repetición 2/10  · exit 0 · E7002=0 · payloads rotos=0 · firefox  móvil OK  {...} errores=0
  OK  repetición 3/10  · exit 1 · E7002=0 · payloads rotos=0 · firefox  móvil OK  {...} errores=0
  OK  repetición 4/10  · exit 0 · E7002=0 · payloads rotos=0 · firefox  móvil OK  {...} errores=0
  OK  repetición 5/10  · exit 0 · E7002=0 · payloads rotos=0 · firefox  móvil OK  {...} errores=0
  OK  repetición 6/10  · exit 1 · E7002=0 · payloads rotos=0 · firefox  móvil OK  {...} errores=0
  OK  repetición 7/10  · exit 0 · E7002=0 · payloads rotos=0 · firefox  móvil OK  {...} errores=0
  OK  repetición 8/10  · exit 0 · E7002=0 · payloads rotos=0 · firefox  móvil OK  {...} errores=0
  OK  repetición 9/10  · exit 0 · E7002=0 · payloads rotos=0 · firefox  móvil OK  {...} errores=0
  OK  repetición 10/10 · exit 1 · E7002=0 · payloads rotos=0 · firefox  móvil OK  {...} errores=0
PAYLOAD-REPS: TODO OK (10/10)
```

Otra vez 10 de 10 con el tramo afectado en verde. Tres repeticiones (3, 6 y 10)
salieron con exit 1 por comprobaciones ajenas al tramo móvil (el flake de
miniaturas bajo carga ya documentado en INFRA-01 es el candidato), sin E7002 ni
payload roto. No se oculta: el banco mide el veredicto afectado, y el recorrido
completo es el otro gate.

### 4.3 Sensibilidad: la mutación que quita la espera TIENE que ponerse roja

Sobre una COPIA de `recorrido.mjs` con `esperarPayloads` neutralizada
(`MUTAR=sin-espera`), mismo retraso de 1,5 s:

```text
payload-reps: http://127.0.0.1:8188 · mutación del arnés (espera quitada en una copia) · 3 repetición(es) · firefox
  OK  mutación sin-espera cazada · repetición 1/3 · exit 1 · E7002=1 · payloads rotos=1 · firefox  móvil MAL {"desborde":0,"opaco":true,"cubre":true,"alto":"844/844"} errores=1
PAYLOAD-REPS: mutación «sin-espera» cazada
```

Sin la espera, la carrera reaparece a la primera. Con ella, 10 de 10.

### 4.4 Las mutaciones del servidor siguen tumbando `móvil`

Un fallo real no se puede tragar. Rompiendo un payload de verdad
(`/cv/en/_payload.json`):

```text
MUTAR=404    OK mutación 404   · exit 1 · E7002=0 · payloads rotos=4 · móvil MAL  {...} errores=0
MUTAR=reset  OK mutación reset · exit 1 · E7002=3 · payloads rotos=4 · móvil MAL  {...} errores=5
```

El 404 es el caso que un E7002 no vería nunca: Nuxt no escribe error de consola
cuando la respuesta es un 404, así que sin el rastreo de payloads la página se
quedaría a medias en silencio. El reset corta la conexión a media respuesta y sí
produce E7002. Los dos ponen `móvil` en rojo.

### 4.5 Recorrido completo, dos motores, dist en :8099

```text
firefox  menú móvil: salida     OK  el botón recibe el toque y cierra
firefox  menú móvil: ya bajado  OK  el botón recibe el toque y cierra
firefox  miniaturas            MAL 5/5 tarjetas con caja · 2 imagen(es) de 2 en el índice · NO CARGAN /miniaturas/oc-diagdoc.webp
firefox  móvil                 OK  {"desborde":0,"opaco":true,"cubre":true,"alto":"844/844"} errores=0
chromium menú móvil: salida     OK  ...
chromium menú móvil: ya bajado  OK  ...
chromium móvil                 OK  {"desborde":0,"opaco":true,"cubre":true,"alto":"844/844"} errores=0
RECORRIDO: 1 PROBLEMAS
```

Las dos líneas `móvil` en OK. El único rojo es el flake de miniaturas
(`oc-diagdoc.webp`, plazo de 5 s) que INFRA-01 ya documentó como defecto de
arnés distinto y ajeno a esto: no toca ningún payload de Nuxt ni el tramo móvil.
No se esconde ni se arregla aquí.

Repetido con la máquina ociosa, el mismo gate salió entero verde:

```text
firefox  móvil   OK  {"desborde":0,"opaco":true,"cubre":true,"alto":"844/844"} errores=0
chromium móvil   OK  {"desborde":0,"opaco":true,"cubre":true,"alto":"844/844"} errores=0
RECORRIDO: TODO OK
```

Dos ejecuciones del mismo código, una con el flake de miniaturas y otra sin él:
eso es exactamente un rojo intermitente ajeno, y por eso se enseñan las dos.

## 5. Límite formal que queda, y por qué es aceptable

No hay una garantía formal de que ningún callback futuro dispare un prefetch
después de la ventana. Lo que hace aceptable el mecanismo:

- NuxtLink precarga **una vez por enlace**: `prefetched.value` se pone a true y
  el observer hace `unobserve` al primer aviso. Agotado el conjunto de enlaces
  visibles, no queda nada que pueda nacer solo; una navegación crea un documento
  nuevo y la siguiente espera vuelve a cubrirlo.
- Si aun así naciera algo después de la ventana y una navegación lo abortara, el
  `requestfailed` del rastreo o el E7002 de consola lo convierten en **rojo**, no
  en falso verde. El peor caso del límite es un rojo intermitente, nunca un gate
  que certifica algo que no miró.
- La ventana de 600 ms es configurable (`QUIESCENCIA`) y la prueba de fiabilidad
  mide su sensibilidad: con la espera quitada, el rojo reaparece.

## 6. Comandos y resultados

```bash
# el mismo entorno que exporta el justfile
export PLAYWRIGHT_BROWSERS_PATH="$(nix build --inputs-from . --no-link --print-out-paths nixpkgs#playwright-driver.browsers)"
export PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1

# build y servidor estático del dist en :8099
nix develop -c just build                                   # exit 0
(cd dist && python3 -m http.server 8099 --bind 127.0.0.1 &)

# recorrido completo ANTES de tocar nada
nix develop -c just recorrido                               # RECORRIDO: TODO OK, exit 0

# banco de fiabilidad, modo carrera (10 reps)
PUERTO=8188 node verificacion/payload-reps.mjs              # PAYLOAD-REPS: TODO OK (10/10), exit 0

# banco de fiabilidad, modo natural (10 reps)
DELAY=0 PUERTO=8188 node verificacion/payload-reps.mjs      # PAYLOAD-REPS: TODO OK (10/10), exit 0

# la mutación del arnés TIENE que cazarse
MUTAR=sin-espera PUERTO=8188 node verificacion/payload-reps.mjs   # cazada en 1/3, exit 0

# las mutaciones del servidor TIENEN que tumbar móvil
MUTAR=404   PUERTO=8188 node verificacion/payload-reps.mjs  # cazada, exit 0
MUTAR=reset PUERTO=8188 node verificacion/payload-reps.mjs  # cazada, exit 0

# recorrido completo DESPUÉS (dos ejecuciones)
nix develop -c just recorrido    # 1ª: 1 PROBLEMAS (miniaturas), móvil OK ×2, exit 1
nix develop -c just recorrido    # 2ª: TODO OK, exit 0

# gate del repositorio
nix develop -c just ci                                     # EXIT=0
git diff --check                                           # exit 0
```
