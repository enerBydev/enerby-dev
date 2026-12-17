# INFRA-01 · El flake NUXT_E7002 del recorrido

- **Issue:** #60
- **Rama:** `cv/INFRA-01-recorrido` · **Base:** `b86151d3b3e72df5a526b35e6e2b056535d96908`
- **Fecha:** 2026-12-16
- **Alcance:** `verificacion/recorrido.mjs` y pruebas relacionadas. Sin cambios de producto:
  la causa raíz es del arnés, no del sitio.

## 1. El síntoma medido

El recorrido fallaba de vez en cuando en la parte móvil con `NUXT_E7002`
(`Cannot load payload`), sin un solo 404 ni 500 en el servidor estático. Es un rojo
intermitente: el gate no puede decir si el sitio está roto o si lo está el arnés.

## 2. Reproducción

### 2.1 Natural (arnés sin tocar, Firefox, dist en :8099)

Diez recorridos completos:

| run | exit | MAL | detalle |
|-----|------|-----|---------|
| 1 | 0 | 0 | |
| 2 | 0 | 0 | |
| 3 | 0 | 0 | |
| 4 | 1 | 2 | móvil NUXT_E7002 ×2 · miniaturas `oc-diagdoc.webp` |
| 5 | 1 | 1 | miniaturas `oc-diagdoc.webp` |
| 6 | 0 | 0 | |
| 7 | 0 | 0 | |
| 8 | 1 | 1 | móvil NUXT_E7002 ×2 |
| 9 | 0 | 0 | |
| 10 | 1 | 1 | miniaturas `oc-diagdoc.webp` |

**4 rojos de 10**, con `NUXT_E7002` en 2 de 10. El servidor no devolvió ni un
404/500 en todo el lote (`grep -c ' 404 \| 500 ' server.log` → 0). La tasa depende
de la carga de la máquina; en una máquina ociosa puede no salir ninguna.

### 2.2 Controlada (retraso del payload)

Como la carrera dura milisegundos, se retrasó la respuesta de `_payload.json`
1,5 s con un servidor de control (un `http.server` que demora solo esos ficheros).
Con eso el defecto deja de ser suerte. Línea de tiempo medida:

```text
[11.48s] REQ  fetch /cv/_payload.json
[12.12s] FALLÓ NS_BINDING_ABORTED /cv/_payload.json
[12.16s] console.error "[NUXT_E7002]"
[12.16s] NAV  /cv/?imprimir=1            ← el goto que la abortó
```

Con `fetch` instrumentado dentro de la página, la causa exacta del error:

```text
[FETCH-FALLO] TypeError: NetworkError when attempting to fetch resource. /portafolio/_payload.json
[NUXT_E7002]
[FETCH-FALLO] TypeError: NetworkError when attempting to fetch resource. /cv/en/_payload.json
[NUXT_E7002]
```

También aparece `NUXT_E5002` (`Could not fetch the app manifest`) por el mismo
mecanismo con `/_nuxt/builds/meta/<buildId>.json`.

### 2.3 Qué NO era

- **No un payload ausente:** los ficheros existen y el servidor responde 200;
  no hay 404 en el registro.
- **No una carrera de hidratación:** el error llega en navegaciones posteriores,
  con la página ya montada, y el `fetch` que falla es de datos de ruta.
- **No el pin de navegadores:** ese incidente (PR #59) era un binario que no
  existía, y ya está resuelto.

## 3. Causa raíz

Nuxt, al navegar a una ruta prerrenderizada, pide su `_payload.json` en un guard
(`beforeResolve`). Además, `NuxtLink` **precarga los payloads de los enlaces que
entran en pantalla** desde un `requestIdleCallback`. Abrir el menú móvil hace
visible toda la lista: cinco o seis `fetch` de payload a la vez.

Cuando empieza otra navegación (un `goto` del propio recorrido, un `goBack`, o el
cierre del documento) antes de que esas peticiones acaben, el navegador las cancela
(`NS_BINDING_ABORTED`). Nuxt las recoge y escribe `[NUXT_E7002]` en consola, que el
recorrido cuenta como error. La parte móvil reutiliza una sola página durante todo
el tramo y solo mira `errMov` al final, así que el aborto de un `goto` anterior se
acumula y pinta rojo una comprobación que no tiene nada roto.

Es una carrera del arnés contra el ciclo de vida de la página, no un defecto del
sitio.

## 4. La corrección

En `verificacion/recorrido.mjs`, antes de cada acción que puede dejar datos en
vuelo (clic, `goto`, abrir menú, cerrar menú, atrás, cierre):

1. **Una vuelta por el bucle de inactividad** (`requestIdleCallback`). NuxtLink
   encola sus prefetch ahí: cuando corre el nuestro, los suyos ya han empezado.
2. **Esperar a que el contador de fetch en vuelo sea cero.** El contador se instala
   con `addInitScript` envolviendo `fetch` (sin cambiar su comportamiento) para
   contar `_payload.json` y el manifiesto.

No vale `networkidle`: medido, los payloads servidos de caché no aparecen como
peticiones para Playwright y seguían abortándose. El contador dentro de la página
sí los ve.

Además se vigila el payload con evidencia: un HTTP ≥ 400 o un aborto se apuntan
con su URL y tumban la comprobación `móvil` (antes se veía un `NUXT_E7002` mudo).
No hay reintentos: si la espera vence, es un fallo, no se vuelve a probar.

`SOLO_MOVIL=1` salta lo que no es la parte móvil; solo lo usa la prueba de
repeticiones.

## 5. Evidencia before/after

**Control negativo (la espera quitada, todo lo demás igual).** Con el retraso de
1,5 s en `/servicios/_payload.json`, sustituir `esperarPayloads` por un no-op
reproduce el rojo en la primera repetición:

```text
firefox  móvil  MAL {"desborde":0,"opaco":true,"cubre":true,"alto":"844/844"} errores=2
         console.error: [NUXT_E7002]
         console.error: [NUXT_E7002]
PAYLOAD-REPS: 1 de 1 en rojo
```

**Después del arreglo.** Diez repeticiones con el mismo banco:

```text
PAYLOAD-REPS: TODO OK (10/10)
```

Las diez con `móvil OK` (0 errores de consola), `NUXT_E7002=0` y
`payloads rotos=0`. En 4 de las 10 el exit completo del recorrido fue 1 por
comprobaciones ajenas que miden esperas fijas de 600 ms bajo el retraso
artificial; ninguna fue la línea `móvil` ni un payload. El recorrido entero sin
retraso es otro gate (`just recorrido`).

## 6. Mutaciones

La mitad que importa: una espera que se traga los fallos reales deja el gate
verde para siempre. Con `MUTAR` el servidor de control rompe un payload de verdad
(`/cv/en/_payload.json`) y el recorrido TIENE que ponerse rojo y decir cuál:

```text
MUTAR=404    OK  mutación 404 · exit 1 · E7002=0 · payloads rotos=4 · móvil MAL
MUTAR=reset  OK  mutación reset · exit 1 · E7002=2 · payloads rotos=2 · móvil MAL
```

El 404 es el caso que antes pasaba mudo: Nuxt no escribe `NUXT_E7002` cuando la
respuesta es un 404 (solo cuando el `fetch` rechaza), así que sin el vigilante de
payload el recorrido podría seguir con la página a medias. Ahora un payload
HTTP ≥ 400 apunta su URL y tumba la comprobación. El reset, además, sí produce
`NUXT_E7002`, y también se caza.

## 7. Límites

- El retraso de 1,5 s es un amplificador controlado de una carrera real, no una
  condición de producción. Con él, comprobaciones ajenas que miden a 600 ms de una
  navegación también fallan: la prueba de repeticiones exige el **veredicto
  afectado** (`móvil OK`, cero `NUXT_E7002`, cero payloads rotos), no el exit
  completo; el recorrido entero sin retraso es otro gate.
- La vuelta de inactividad acota la ventana pero no es una garantía formal: un
  `requestIdleCallback` podría encolarse después de la nuestra. Medido: 10 de 10
  repeticiones con el veredicto móvil en verde.
- El flake de miniaturas (`oc-diagdoc.webp`, plazo de 5 s) es otro defecto de
  arnés distinto, observado en 3 de 10 bajo carga. No se toca aquí.
- Los 10 recorridos naturales se hicieron con `MOTORES=firefox` (el motor donde
  se observó el flake); Chromium se comprueba en el recorrido completo final.

## 8. Comandos y resultados

~~~text
# antes: 10 recorridos completos, Firefox, dist en :8099
MOTORES=firefox nix develop -c just recorrido   x10     -> 4 rojos (2 con NUXT_E7002)

# prueba de fiabilidad (retraso 1,5 s en un payload), DESPUÉS
PUERTO=8097 REPS=10 nix develop -c ... node verificacion/payload-reps.mjs
                                                        -> PAYLOAD-REPS: TODO OK (10/10), exit 0

# control negativo: la espera quitada
                                                        -> móvil MAL, NUXT_E7002 x2

# mutaciones (el fallo real tiene que seguir rojo)
PUERTO=8096 MUTAR=404   REPS=1 ...                       -> OK mutación · payloads rotos=4 · móvil MAL
PUERTO=8096 MUTAR=reset REPS=1 ...                       -> OK mutación · E7002=2 · móvil MAL

# recorrido completo, dos motores, sin retraso
nix develop -c just recorrido                            -> 1 PROBLEMA: miniaturas Firefox
                                                           (móvil OK en Firefox y Chromium)

# gate del repositorio
nix develop -c just ci                                  -> EXIT=0 (220 pruebas, gitleaks sin fugas)
git diff --check                                        -> EXIT=0
~~~

El único rojo del recorrido completo es el flake de miniaturas ya descrito, que es
previo y ajeno a este cambio.
