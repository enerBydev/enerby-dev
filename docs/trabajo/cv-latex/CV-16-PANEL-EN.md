# CV-16 · Panel EN de solo lectura y doctrina de traducción coherente

- **Issue:** #52 · CV-16 · **Gate:** G3
- **Rama:** `cv/CV-16-panel-en` · **PR →** `feature/cv-latex`
- **Worktree:** `/home/enerby/Github_Proyectos/MyCode/Rust_Proyects/enerby.dev-worktrees/cv-latex/CV-16`
- **Base:** `53d1b58` (CV-15 integrado)
- **Modelo:** `subq/subq-savant-1.4` (SubQ Savant 1.4)

Este documento registra lo construido y lo medido. El commit de entrega es local
(no se hizo push). Los comandos y sus códigos de salida están abajo; lo que no se
pudo ejecutar se dice en «Límites» en vez de afirmarse.

---

## 1 · El reparto, antes y después

Hasta CV-15 había DOS escritores del CV inglés: el pipeline de traducción y el
panel (que editaba `cv[idioma]` y al publicar escribía `en.json`). Y la doctrina
de la traducción de cortesía decía que el EN estaba «escrito a mano», como si
ninguna máquina hubiera puesto un texto ahí.

Ahora:

| Quién | Qué escribe | Qué no puede escribir |
|---|---|---|
| El pipeline (`verificacion/cv-traducir.mjs`) | `content/cv/en.json` + `content/cv/traduccion.lock.json` | `es.json` |
| El panel | `content/cv/es.json` + `content/cv.json` (agregado) + `content/proyectos.json` | `en.json` |

El panel **enseña** el EN: con estado por unidad, procedencia y qué bloquea un
release. No lo edita.

## 2 · Qué se construyó

| Archivo | Papel |
|---|---|
| `app/pages/panel.vue` | Pestaña EN de solo lectura (bloque marcado `panel-en:solo-lectura`); el editor queda atado al ES; el resumen y los bloqueos se enseñan antes de un release |
| `server/routes/panel/api/contenido.get.ts` | Sigue sirviendo `cv: cvCrudo` y añade `traduccion`: el plan real de CV-15 proyectado |
| `server/utils/publicacion.ts` | `archivosDelCv` (ES + agregado exacto, nunca EN), `mismoCV`, `proyectarTraduccion` (estado + procedencia + diff) y la comprobación del EN como dependencia al publicar |
| `server/routes/panel/api/publicar.post.ts` | 400 si el EN del cuerpo difiere del vigente; escribe ES + agregado; exige la huella del EN |
| `app/utils/traducir.ts`, `app/components/Cortesia.vue`, `pruebas/traducir.test.ts` | La doctrina deja de decir «EN escrito a mano» y dice la verdad: base humana + borradores de máquina revisados |
| `pruebas/panel-en.test.ts` | Pruebas de esta entrega |
| `docs/trabajo/cv-latex/CV-16-PANEL-EN.md` | Este documento |

No se tocó `app/cv/traduccion/*`, `content/cv/{es,en}.json`, `flake.nix`,
`justfile`, `verificacion/recorrido.mjs`, `docs/contenido-antiguo/`,
`docs/notas.md` ni `SEGUIMIENTO.md`.

## 3 · La pestaña EN

El bloque de solo lectura:

- **Aviso de que no se edita a mano**: «El CV inglés no se edita a mano aquí.
  Parte de un texto escrito a mano y se mantiene con borradores de máquina que
  una persona revisa».
- **Comando de revisión**: el mismo CLI de CV-15, con `--revisar`.
- **Resumen por estado**: humano · máquina · revisado · pendiente.
- **Antes de un release**: los `bloqueos` que calcula el pipeline (unidades por
  traducir, pendientes, de máquina sin revisar, correcciones humanas sin
  registrar, huérfanas) y cuántas unidades esperan revisión.
- **Una unidad por hoja**: ruta con índices, estado o acción, proveedor/modelo,
  si es revisable, el motivo y el diff por unidad (`- ES` / `+ EN`) o el EN
  vigente.

**No tiene ni un control de escritura**: ni `v-model`, ni `input`, ni
`textarea`, ni `select`, ni siquiera un `@click`. La prueba lo afirma por
ausencia dentro de los marcadores, no por una lista de campos que hoy existen.

El editor de ES sigue siendo el de antes (destacados, experiencia, cursos,
habilidades, formación), pero las operaciones de ESTRUCTURA tocan solo el ES
(`enEs` en vez de `enAmbosIdiomas`). Si un cambio estructural deja el EN viejo,
publicar lo rechaza con el mensaje de la pareja de idiomas: corre el pipeline.

## 4 · Estado y procedencia sin duplicar el pipeline

`contenido.get.ts` valida la sección `pipeline` del lock y corre
`planificar(...)` con el ES y el EN reales, el glosario real e `identidad: null`
(el panel ENSEÑA el estado guardado; no invalida por una configuración de
proveedor que quizá no sea la de este despliegue). Luego `proyectarTraduccion`
añade la procedencia del lock y el diff de `unidadesRevisables`.

No hay una segunda implementación de las reglas: el emparejado por hash, la
conservación de lo humano, los pendientes y los bloqueos son los de CV-15.

Si `planificar` lanza (p. ej. `CV_TRAD_CONFLICTO` porque el EN se editó por
fuera), el endpoint devuelve `traduccion.ok = false` con el mensaje y SIGUE
sirviendo el contenido: el panel tiene que poder editar el ES y los proyectos
aunque la traducción esté rota. Un diagnóstico que tumba aquello que
diagnostica no sirve.

**Fecha:** el lock no guarda fecha por unidad. La vista enseña «no consta (el
lock no guarda fecha)» en vez de inventarla. Añadirla exigiría cambiar el formato
del lock, que es de CV-15 y no de este issue.

## 5 · Comando de revisión

No se implementó otro: es el CLI existente.

```bash
node --experimental-strip-types verificacion/cv-traducir.mjs --proveedor <mock|openai-compatible> --revisar
```

`--revisar` imprime el diff por unidad y marca `revisado` lo aceptado; no toca
`en.json`, solo el lock. La UI muestra ese comando y la lista de lo pendiente,
que es la integración que faltaba: antes había que saberse el comando o leer
el código.

## 6 · Publicar: ES sí, EN no

`publicar.post.ts`:

- sigue exigiendo exactamente `{ es, en }` (`leerParDeIdiomasCV`): el cuerpo
  lleva el EN para demostrar que no se perdió ninguna clave y para regenerar el
  agregado exacto;
- si el EN del cuerpo NO es el vigente (huella canónica), **400** con qué
  hacer: corregir el ES, correr `--revisar` y recargar. No se escribe nada;
- escribe `content/cv/es.json` y `content/cv.json` = `{es nuevo, en vigente}` con
  `serializarAgregadoCV`, la misma definición que usa `cv-datos`;
- **no** incluye `content/cv/en.json` en el commit;
- exige la huella de `en.json` aunque no se escriba: el agregado depende de él.
  `publicarEnRama` comprueba esa huella contra la rama antes de commitear; si el
  EN cambió en la rama, 409 y no se escribe nada.
- `proyectos` sigue igual: se valida, se publica y el árbol conserva el resto.

## 7 · Overrides humanos (`content/cv/en.overrides.json`)

**No se implementó, y la razón no es pereza:** el único escritor del EN es el
pipeline de CV-15, que vive en `app/cv/traduccion/*` —fuera de la propiedad de
este issue, que no puede tocarlo—. Un override que solo leyera el panel no
cambiaría el EN publicado; uno que lo aplicara al publicar devolvería al panel
como escritor del EN y rompería la procedencia que este issue acaba de
establecer. Sembrarlo en un tercer sitio daría dos verdades sobre la misma
unidad.

Cuando se haga, debe ir DENTRO del pipeline (precedencia explícita: override >
humano > revisado > máquina > pendiente), con `baseHash` contra el hash ES de la
unidad y error nombrado si el override pisa una unidad que ya no existe en ES.
La prueba de «override huérfano → error» queda pendiente de ese cambio.

## 8 · La doctrina de traducción coherente

Se corrigió lo que afirmaba que el EN era 100 % humano:

- `app/utils/traducir.ts`: «El CV inglés parte de un texto escrito a mano y se
  mantiene con borradores de máquina que una persona revisa».
- `app/components/Cortesia.vue`: el mismo texto en la cabecera y el menú dice
  «el CV también existe en inglés» en vez de «está escrito en inglés».
- `pruebas/traducir.test.ts`: la afirmación que más importa se reescribe con la
  verdad nueva.

La REGLA no cambia: si existe versión en el idioma pedido, se navega a ella en
vez de traducirla. Lo que cambia es por qué: no porque sea intocablemente humana,
sino porque ya existe y está revisada.

## 9 · Pruebas

`pruebas/panel-en.test.ts` (nueva) y las ampliaciones de
`pruebas/publicacion.test.ts` y `pruebas/panel-no-borra.test.ts`:

| Bloque | Qué demuestra |
|---|---|
| Pestaña EN | marcadores presentes; aviso; estado/procedencia/diff/bloqueos/comando; CERO `v-model`, inputs, `@click` dentro; editor ES y bloque EN excluyentes |
| Estado del EN | `contenido.get` usa `planificar`, valida el lock y proyecta; sigue sirviendo `cv: cvCrudo` y no reconstruye; un error se enseña sin tumbar el panel; la revisión es el CLI de CV-15 |
| Publicar CV | los archivos son ES + agregado exacto; el agregado es `{es, en}` con la serialización compartida; EN editado o perdido NO es «el mismo CV»; el orden de claves da igual |
| Proyección | una unidad por hoja, sin estructura; resumen coherente; procedencia del lock; una de máquina queda revisable con su diff; fecha `null` (no se inventa) |
| Dependencia EN | si el EN cambió en la rama, publicar el ES da 409 y no crea commit; con el EN vigente, el árbol lleva ES + agregado y `en.json` queda intacto |

## 10 · Evidencia de gates

| Comando | Exit | Resultado |
|---|---|---|
| `nix develop --offline -c just probar` | 0 | 545 pruebas, 545 pasan, 0 fallan |
| `nix develop --offline -c just typecheck` | 0 | `vue-tsc --build --force` sin errores |
| `nix develop --offline -c just lint` | 0 | sin errores (quedan avisos preexistentes) |
| `nix develop --offline -c just build` | 0 | Nuxt/Nitro construye |
| `nix develop --offline -c just ci` | 0 | 545/545 pruebas, lint, typecheck, build, teléfono y metadatos; `audit` es advisory (127 avisos preexistentes) |
| `nix develop --offline -c just cableado` | 1 | **NO verde, y no se declara verde**: `wrangler pages dev` nunca llega a «Ready on http». Clasificado como limitación del sandbox (ver abajo) |
| `git diff --check` | 0 | sin espacios sobrantes |

Después de corregir un comentario (sin cambio de código) se repitieron
`just lint typecheck probar` sobre el árbol final: exit 0, 545/545.

**El cableado, clasificado:** el fallo es `CABLEADO: el worker no arrancó`, con
avisos de empaquetado del wrangler del nix store (`@cloudflare/workers-tsconfig`
ausente, imports `node:process` ignorados por `sideEffects: false`). Para no
atribuirlo al cambio ni descartarlo de palabra, se midió un CONTROL: un worker
trivial (`export default { fetch() { return new Response("ok") } }`) servido con
el mismo `wrangler pages dev` tampoco llega a «Ready on http» (timeout 124 a los
60 s). Es decir: en este sandbox el servidor local de wrangler no arranca para
ningún árbol, así que la receta no puede ponerse verde aquí; el build del que
depende sí pasó (exit 0).

## 11 · Mutaciones

Se aplican sobre una COPIA desechable en `/tmp/opencode/cv16-mut-*` (extraída
con `tar`, sin `node_modules`/`.nuxt`/`dist`/`.git`), nunca sobre el árbol
entregado. Se corre `node --test --experimental-strip-types` sobre las pruebas
del panel.

| Mutación | Qué se cambió | Resultado |
|---|---|---|
| A · permitir EN | se quita `await exigirEnSinCambios(cuerpo.cv.en)` del endpoint | **rojo**: «el endpoint rechaza el EN cambiado con 400 y ANTES de commitear» |
| A2 · huella siempre igual | `mismoCV` devuelve siempre `true` | **rojo**: «un EN distinto del vigente NO es el mismo CV; el orden de claves da igual» |
| B · quitar validación de override | — | **no aplica**: no hay overrides que validar (§7) |
| C · dejar de regenerar el agregado | `archivosDelCv` devuelve solo `es.json` | **rojo**: «los archivos son el ES y el agregado, y el agregado es exacto» y «y al publicar escribe el ES y el agregado exacto, NUNCA el EN» |

## 12 · Límites

- Los overrides no existen (ver §7).
- La fecha de procedencia no consta en el lock (ver §4).
- El estado se calcula al cargar el panel; si el lock cambia en la rama mientras
  el panel está abierto, la vista queda vieja hasta recargar. Publicar no la usa
  para escribir: el EN no se escribe.
- La validación del EN es de huella canónica, no de intención: un EN idéntico
  enviado con otro orden de claves es aceptado (es el mismo contenido).
- El panel no edita el lock: marcar `revisado` es el CLI, con terminal.
- `just cableado` no se pudo ejecutar en este sandbox (wrangler no arranca; ver §10): queda sin declarar verde, no como pasado.

## 13 · Incidente del cableado (PR #78) y su corrección

El primer HEAD (`bda776d`) puso rojo el cableado del runner. **No era
infraestructura**: el runner ejecutó workerd, y `verificacion/cableado.mjs`
seguía escrito para el contrato anterior del panel.

**Causa.** El arnés fabricaba un CV con el EN modificado para aislar cada
guardia (`cvSinDestacados`, `cvPar`, `cvCon`) y mandaba huellas inventadas. Con
el EN de solo lectura, el endpoint compara el EN del cuerpo con el vigente y
responde 400 antes de llegar al guardia que cada caso quería medir. Seis casos
fallaron: la ficha sana, el CV entero, los dos controles de destacado y los dos
de `baseSha`/`huellas` (cuyo 400 pasó a hablar del EN, no de lo que faltaba).

**Corrección (sin relajar ninguna aserción y sin cambiar la intención del
contrato):**

- las peticiones válidas mandan el par REAL (`clonar(cvArchivo)`);
- `HUELLAS` son las que sirve el propio panel (`servido.huellas`), no ceros;
- los casos de CV parten del par real y cambian solo el ES (`cvSoloEs`), para
  que el 400 venga del guardia de forma o de pareja que se quiere medir;
- los casos de ficha publican la lista REAL de proyectos + la ficha (o sin CV),
  así `validarDestacados` no intercepta;
- «un destacado sin proyecto» ya no inventa un EN: quita una ficha real de la
  lista publicada, que es el camino de verdad, y el mensaje se comprueba contra
  ese slug;
- `publicar sin baseSha` y `publicar sin huellas` mandan el CV real para llegar
  a `validarLectura`, que es quien da los mensajes que el arnés espera.

`pruebas/panel-en.test.ts` fija las piezas del arnés (huellas servidas, CV real,
casos de CV solo-ES, destacado fantasma por ficha real ausente) para que no se
vuelva a desincronizar en silencio.

**Verificación local.** En este sandbox workerd no arranca (§10), pero el
contrato se ejerció contra el **servidor de desarrollo Nuxt** (`nuxt dev`,
`NUXT_PANEL_TOKEN` de prueba), replicando los casos del arnés con un script
aparte: ficha sana 503 · sin baseSha 400 con «baseSha» · sin huellas 400 con
«huellas» · CV entero 503 · EN editado 400 nombrando `cv.en` · ficha rota 400 ·
destacado sin proyecto 400 con el slug, «Disponibles» y «desaparecerá» ·
destacado real 503, más los casos de CV (solo ES, solo EN, tercer idioma,
destacado sin prosa, sin `lineas`, repetido, idiomas y cursos desparejados) y los
de `destacados` basura. **21/21 OK** (503 = alcanzó la etapa de commit, que sin token
de GitHub es lo máximo que puede lograrse; 200 con el GitHub falso).