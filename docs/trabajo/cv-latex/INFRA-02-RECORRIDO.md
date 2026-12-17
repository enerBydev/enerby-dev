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

Y el recorrido imprime una marca propia, `móvil: esperas OK/MAL vencidas=N`, que
el banco de fiabilidad EXIGE. Hacía falta porque un timeout de `esperarPayloads`
imprime MAL pero puede no dejar ni E7002 ni payload roto: sin la marca, el banco
daba la repetición por buena (falso verde demostrado por el evaluador).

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
  OK  repetición 1/10  · exit 1 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · firefox  móvil OK  {"desborde":0,"opaco":true,"cubre":true,"alto":"844/844"} errores=0
  OK  repetición 2/10  · exit 0 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...
  OK  repetición 3/10  · exit 0 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...
  OK  repetición 4/10  · exit 1 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...  ← rojo ajeno
  OK  repetición 5/10  · exit 0 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...
  OK  repetición 6/10  · exit 0 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...
  OK  repetición 7/10  · exit 0 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...
  OK  repetición 8/10  · exit 1 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...  ← rojo ajeno
  OK  repetición 9/10  · exit 0 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...
  OK  repetición 10/10 · exit 1 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...  ← rojo ajeno
PAYLOAD-REPS: TODO OK (10/10)
```

Las 10 con `móvil OK`, `E7002=0`, cero payloads rotos y cero esperas vencidas.
Cuatro (1, 4, 8 y 10) tuvieron exit 1 por comprobaciones ajenas que miden esperas
fijas de 600 ms bajo el retraso artificial; ninguna fue la línea `móvil` ni un
payload. Eso no se oculta: el banco exige el VEREDICTO AFECTADO, y el recorrido
entero sin retraso es otro gate (`just recorrido`).

### 4.2 Modo natural (sin retraso), Firefox, 10 repeticiones

```text
payload-reps: http://127.0.0.1:8188 · natural (sin retraso) · 10 repetición(es) · firefox
  OK  repetición 1/10  · exit 0 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · firefox  móvil OK  {...} errores=0
  OK  repetición 2/10  · exit 0 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...
  OK  repetición 3/10  · exit 0 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...
  OK  repetición 4/10  · exit 0 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...
  OK  repetición 5/10  · exit 0 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...
  OK  repetición 6/10  · exit 0 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...
  OK  repetición 7/10  · exit 0 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...
  OK  repetición 8/10  · exit 0 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...
  OK  repetición 9/10  · exit 0 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...
  OK  repetición 10/10 · exit 1 · E7002=0 · payloads rotos=0 · esperas vencidas=0 · ...  ← rojo ajeno
PAYLOAD-REPS: TODO OK (10/10)
```

Otra vez 10 de 10 con el tramo afectado en verde: cero E7002, cero payloads rotos,
cero esperas vencidas. La repetición 10 salió con exit 1 por comprobaciones ajenas
al tramo móvil, sin E7002 ni payload roto. No se oculta: el banco mide el
veredicto afectado, y el recorrido completo es el otro gate.

### 4.3 Sensibilidad: la mutación que quita la espera TIENE que ponerse roja

Sobre una COPIA de `recorrido.mjs` con `esperarPayloads` neutralizada
(`MUTAR=sin-espera`). Esta parte también se calibró midiendo, y el primer diseño
NO funcionaba:

- Retrasando `/servicios/_payload.json` 4 s (una ruta que solo se precarga):
  **0/3 cazas**. El aborto se difería al cierre final, después del veredicto, y
  la copia sin espera salía verde. Un «cazada a la primera» anterior era una
  afirmación no medida: con una sola repetición no se puede decir nada de la tasa.
- Retrasando `/cv/_payload.json` 3 s (una ruta que se navega y se abandona
  enseguida): **3/3 cazas**, con E7002=3 y cuatro abortos
  `NS_BINDING_ABORTED` del mismo payload:

```text
  OK  mutación sin-espera cazada · repetición 1/3 · exit 1 · E7002=3 · payloads rotos=4 · esperas vencidas=0 · firefox  móvil MAL {...} errores=3
      payload: abortada (NS_BINDING_ABORTED): http://127.0.0.1:8188/cv/_payload.json?_b=...
  OK  mutación sin-espera cazada · repetición 2/3 · ...
  OK  mutación sin-espera cazada · repetición 3/3 · ...
PAYLOAD-REPS: mutación «sin-espera» cazada (3/3, mínimo 2)
```

Por eso la mutación usa por defecto `/cv/_payload.json` a 3 s y exige
`MIN_CAZAS=2` (medido 3/3; el umbral se deja en 2 para no convertir la
demostración en otro flake). La sensibilidad es, por tanto, la de la carrera
amplificada: no es una prueba formal de que CUALQUIER eliminación de la espera se
cace, es una demostración con umbral y medición.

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

### 4.6 Control negativo: un timeout del arnés NO puede ser verde

Con `PLAZO_PAYLOADS=500` (menor que el retraso de 1,5 s) la espera vence, el hijo
sale 1 y E7002 sigue a 0:

```text
  OK  control plazo-corto en rojo · exit 1 · E7002=0 · payloads rotos=0 · esperas vencidas=1 · firefox  móvil OK {...} errores=0
PAYLOAD-REPS: la espera vencida se marcó en rojo, como debe
```

Antes de la corrección, ese mismo escenario producía `OK repetición · exit 1 ·
E7002=0 · payloads rotos=0 · móvil OK` y `PAYLOAD-REPS: TODO OK`: el falso verde
que el evaluador demostró. Ahora el banco mira la marca `móvil: esperas`; si la
línea falta (proceso muerto antes de imprimirla), también cuenta como rojo.

### 4.7 Mutaciones del servidor: el criterio también se endureció

Antes bastaba `exit ≠ 0` y «móvil MAL o payload roto», lo que podía contar un
crash sin línea móvil como caza. Ahora se exige la línea `móvil` PRESENTE y en
MAL, con evidencia de payload (roto o E7002). Resultado medido:

```text
MUTAR=404    OK mutación 404   · exit 1 · E7002=0 · payloads rotos=4 · esperas vencidas=0 · móvil MAL  {...} errores=0
MUTAR=reset  OK mutación reset · exit 1 · E7002=3 · payloads rotos=4 · esperas vencidas=0 · móvil MAL  {...} errores=5
```

## 5. Límite formal que queda, y por qué es aceptable

No hay una garantía formal de que ningún callback futuro dispare un prefetch
después de la ventana. Lo que hace aceptable el mecanismo:

- NuxtLink precarga **una vez por enlace**: `prefetched.value` se pone a true y
  el observer hace `unobserve` al primer aviso. Agotado el conjunto de enlaces
  visibles, no queda nada que pueda nacer solo; una navegación crea un documento
  nuevo y la siguiente espera vuelve a cubrirlo.
- La ventana de quiescencia es una HEURÍSTICA: entre la última comprobación y la
  acción (navegar, pulsar, cerrar) hay milisegundos en los que el navegador
  podría iniciar una petición. El bucle se reinicia si ve actividad DURANTE la
  ventana, pero no puede demostrar que no habrá actividad después. Si ocurriera,
  el aborto quedaría registrado (`requestfailed`) y el E7002 contado: el peor
  caso del límite es un **rojo intermitente**, nunca un gate que certifica sin
  mirar.
- La sensibilidad del banco se mide con umbral, no se supone: la copia sin espera
  se cazó 3 de 3 veces con `MIN_CAZAS=2` (y 0 de 3 con la calibración anterior,
  que se descartó por eso).
- La ventana de 600 ms es configurable (`QUIESCENCIA`) y el plazo también
  (`PLAZO_PAYLOADS`); un plazo vencido ya no puede quedar verde (control
  `MUTAR=plazo-corto`).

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

# la mutación del arnés TIENE que cazarse (mínimo 2 de 3)
MUTAR=sin-espera PUERTO=8188 node verificacion/payload-reps.mjs   # 3/3 cazas, exit 0

# control negativo: un timeout de la espera NO puede quedar verde
MUTAR=plazo-corto PUERTO=8188 node verificacion/payload-reps.mjs  # espera vencida marcada roja, exit 0

# las mutaciones del servidor TIENEN que tumbar móvil con evidencia de payload
MUTAR=404   PUERTO=8188 node verificacion/payload-reps.mjs  # cazada, exit 0
MUTAR=reset PUERTO=8188 node verificacion/payload-reps.mjs  # cazada, exit 0

# recorrido completo DESPUÉS (dos ejecuciones)
nix develop -c just recorrido    # 1ª: 1 PROBLEMAS (miniaturas), móvil OK ×2, exit 1
nix develop -c just recorrido    # 2ª: TODO OK, exit 0

# gate del repositorio
nix develop -c just ci                                     # EXIT=0
git diff --check                                           # exit 0
```
