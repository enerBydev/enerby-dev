# CV-15 · Pipeline incremental, glosario, lock y revisión humana

- **Issue:** #51 · CV-15 · **Gate:** G3
- **Rama:** `cv/CV-15-pipeline` · **PR →** `feature/cv-latex`
- **Worktree:** `/home/enerby/Github_Proyectos/MyCode/Rust_Proyects/enerby.dev-worktrees/cv-latex/CV-15`
- **Base:** `86eca823caf91ed90e4fc08c52d8b90aab6a8389` (CV-14 integrado)
- **Modelo dev/eval:** `subq/subq-savant-1.4` (SubQ Savant 1.4)

Este documento registra lo construido y lo medido. El commit de entrega es local
(no se hizo push). Los comandos y sus códigos de salida están abajo; lo que no se
pudo ejecutar se dice en «Límites y coordinación» en vez de afirmarse.

---

## 1 · Qué se construyó

| Archivo | Papel |
|---|---|
| `app/cv/traduccion/politica.ts` | Política por HOJA con cuatro clases (traducible/intacta/estructura/revisar), derivada de la de CV-13 con cambios explícitos |
| `app/cv/traduccion/glosario.ts` | Glosario: lectura estricta, hash canónico, términos presentes/perdidos con límites de palabra |
| `app/cv/traduccion/pipeline.ts` | El pipeline: emparejado por hash, plan, ejecución, validación, revisión, siembra y escritura atómica |
| `content/cv/glosario.json` | 33 términos de marca/tecnología que no se traducen |
| `content/cv/traduccion.lock.json` | Sección `pipeline` sembrada (119 entradas humanas) junto a la vista heredada de CV-03 |
| `verificacion/cv-traducir.mjs` | CLI: modo pipeline (`--dry-run`, `--check`, `--presupuesto`, `--revisar`) y modo borrador de CV-13 intacto |
| `pruebas/cv-traduccion-pipeline.test.ts` | 72 pruebas del pipeline, del lock, de la política y del CLI |
| `pruebas/cv-traduccion-proveedor.test.ts` | +6 URLs: los rangos IPv4 que faltaban (0/8, 100.64/10, 192.0.0/24) |
| `app/cv/traduccion/tipos.ts` | Siete códigos de error nuevos del pipeline |
| `app/cv/traduccion/unidades.ts` | `coincide` pasa a exportada (la política la reutiliza) |
| `docs/trabajo/cv-latex/CV-15-PIPELINE.md` | Este documento |

No se tocó `justfile`, `flake.nix`, `content/cv/es.json`, `content/cv/en.json`,
`content/cv/lock.json`, `content/cv.json`, el panel, el servidor, `app/data`,
`verificacion/recorrido.mjs`, `docs/contenido-antiguo/`, `docs/notas.md` ni
`SEGUIMIENTO.md`.

## 2 · La política por hoja

Cada hoja de texto del ES se clasifica UNA vez:

| Clase | Qué hace el pipeline | Dónde está hoy |
|---|---|---|
| `traducible` | Es la ÚNICA que puede ir al proveedor cuando la unidad es nueva o cambió | titular, resumen, viñetas, puestos, títulos de grupo, rótulos, navegación |
| `intacta` | Nunca va a máquina: el texto es el mismo en los dos idiomas y se copia del ES | `destacados[].slug`, `experiencia[].tecnologias`, `etiquetas.stack` |
| `revisar` | Nunca va a máquina. Si el ES cambió o falta el EN → `pendiente` | fechas/periodos, organización, lugar, centro, emisor/credencial de cursos, líneas de habilidades, nombres del otro idioma |
| `estructura` | No es texto: el pipeline fija el idioma destino | `codigo` |

La tabla se DERIVA de `POLITICA_UNIDADES` de CV-13 y cada cambio vive en un mapa
`CAMBIOS` con su motivo. Así no hay dos listas de rutas que se desincronicen al
añadir un campo, y el `contexto` de cada texto (que entra en el hash de la
unidad) es exactamente el mismo que ya usaba el mock.

Reglas:

- El `intacta` de CV-13 se convierte en `revisar` por defecto: una fecha o un
  nombre propio no se toca a máquina, y el EN actual ya está localizado a mano
  («Jan 2025 – Present», «Remote / On-site»).
- Una hoja sin clasificar LANZA `CV_TRAD_POLITICA_SIN_CLASIFICAR`; un patrón que
  case con dos entradas lanza `CV_TRAD_POLITICA_AMBIGUA`.
- Los cambios declarados que no existan en la tabla heredada rompen al importar
  el módulo: un cambio sobre un patrón inexistente es un error, no se ignora.

**Fechas y periodos:** todos los `periodo` son `revisar`. Cambiar una fecha en ES
deja el EN anterior, marca `pendiente` y **no** llama al proveedor (probado).

## 3 · El glosario

`content/cv/glosario.json`:

```json
{ "version": 1, "conservar": ["Rust", "Cloudflare", "NVIDIA NIM", "SSE"] }
```

- No es un diccionario: declara qué NO se toca, no cómo traducir.
- La comparación respeta límites de palabra: `API` casa en «API traffic» pero no
  en «APIs»; `Git` no casa en «GitHub».
- Una traducción de máquina que pierda un término del ES se RECHAZA
  (`CV_TRAD_GLOSARIO_PERDIDO`): el glosario es una post-condición, no un consejo.
- El hash canónico del glosario entra en cada entrada del lock: cambiarlo
  invalida las entradas de MÁQUINA (no las humanas ni las revisadas).
- Con el proveedor real, el glosario viaja como `contexto` de la unidad
  (`conGlosario`), sin tocar la interfaz de CV-14. Con el mock no se añade: su
  fixture está indexado por el hash del contexto base.
- La lista real se comprobó contra las 79 traducciones del mock y el EN actual:
  ningún término del ES se pierde en su EN.

## 4 · El lock incremental

`content/cv/traduccion.lock.json` conserva la vista heredada de CV-03
(`entradas`, por secciones de primer nivel) y añade:

```json
"pipeline": {
  "version": 1,
  "unidades": {
    "experiencia[].puntos[]::<sha256 ES>": {
      "ruta": "experiencia[].puntos[]",
      "hashEs": "<sha256 de [versión, contexto, texto]>",
      "hashEn": "<sha256 del EN vigente>",
      "estado": "humano | maquina | revisado | pendiente",
      "proveedor": null,
      "modelo": null,
      "versionPrompt": 1,
      "hashGlosario": "<sha256 del glosario>"
    }
  }
}
```

**La clave es estable:** `ruta lógica + hash del contenido`. La ruta pierde los
índices (`[]`) y el hash es el de CV-13 (contexto + texto, sin ruta). Reordenar
una viñeta no cambia ninguna clave; cambiar su texto crea una clave nueva y deja
la vieja como huérfana, que se poda al escribir. La clave se VALIDA: tiene que
terminar en `::${hashEs}` y ser exactamente `ruta + hash`.

**Estados:**

| Estado | Significado | ¿Bloquea release? |
|---|---|---|
| `humano` | Lo escribió (o lo corrigió) una persona | No |
| `maquina` | Lo generó el proveedor y nadie lo revisó | **Sí** |
| `revisado` | Una persona lo aprobó después del último cambio | No |
| `pendiente` | Campo de persona sin EN o con el ES cambiado | **Sí** |

**Siembra:** el EN actual se registró como `humano` (119 entradas). El EN lo
escribió una persona y el pipeline no lo va a retraducir sin que alguien cambie
el ES.

**Invalidación por configuración** (solo entradas de máquina o pendientes):
cambiar proveedor, modelo, `VERSION_PROMPT` o el glosario las devuelve a
`traducir`, con el motivo en el plan («la configuración ... cambió»). Las
entradas `humano` y `revisado` son decisiones de una persona y sobreviven: la
invalidación es acotada y se explica.

## 5 · El flujo

```
planificar(es, en, lock, glosario, identidad)   ← decide, no llama, no escribe
        │
        ├── --dry-run → imprime el plan y termina
        ├── --check   → falla si hay algo que hacer o algo sin revisar
        └── ejecutarPlan(plan, traductor, presupuesto)
                 │ 1. comprueba el presupuesto ANTES de llamar
                 │ 2. traduce solo las unidades «traducir»
                 │ 3. valida cada salida
                 │ 4. monta el EN desde la estructura del ES
                 └── escribirArchivosAtomicos(en.json, lock)
```

- **Emparejado por hash, no por índice:** cada hoja EN se reclama primero por el
  `hashEn` del lock y solo después por su ruta. Reordenar el ES o el EN no
  convierte una traducción vigente en una corrección humana falsa.
- **El plan dice la verdad:** los cambios se miden hoja a hoja contra el EN real
  (`diferenciasEn`), no contra lo que el plan creía. `mismoContenido` compara
  ESTRUCTURALMENTE: en cada lista se compara el multiconjunto de sus subárboles
  canónicos. Un reordenamiento puro DENTRO de la misma lista conserva el EN tal
  cual (y el lock no se reescribe): el CLI imprime «sin escrituras» y de verdad
  no escribe. Pero un intercambio de hojas entre puestos, un movimiento entre
  listas o un cambio de padre NO son «mismo contenido»: se reescriben y se
  listan como cambios. Reordenar no es mover.
- **Un texto EN que nadie reclama** es un error (`CV_TRAD_CONFLICTO`), salvo que
  sea una traducción conocida de la misma ruta lógica: o es el EN viejo de una
  unidad cambiada, o hay que reconciliar los archivos a mano. Nunca se pierde en
  silencio.
- **Presupuesto:** `--presupuesto N` (por defecto 100) es el número de unidades
  únicas a traducir. Si el plan no cabe, `CV_TRAD_PRESUPUESTO`: no se traduce
  nada y no se escribe nada.
- **`--check` es rojo si algo se escribiría:** cualquier unidad por traducir,
  pendiente, de máquina sin revisar, corrección humana sin registrar, entrada
  huérfana o **hoja neutra desfasada** (sin entrada en el lock, con el hash
  viejo o con el EN editado distinto del ES) es un bloqueo. Una red de
  seguridad añade un bloqueo genérico si `requiereEscritura` sigue siendo
  cierto sin ninguno: `--check` no puede salir verde mientras una corrida
  normal fuera a reescribir algo.
- **Escritura atómica:** temporales en el mismo directorio + `rename`. Primero
  se escriben TODOS los temporales y solo entonces se renombran. Un fallo
  mientras se escribe el segundo temporal deja los dos destinos intactos y no
  deja temporales.
- **Si no hay trabajo, no se escribe**: una corrida sin cambios no toca el EN ni
  el lock (probado con md5).
- **El EN se monta desde el ES** (estructura y orden) CUANDO se reescribe, con
  el texto decidido por hoja. Una hoja que exista solo en EN es un error; una
  lista con distinto número de elementos, también: con índices desplazados no
  se sabe qué EN corresponde a qué ES. La excepción es el reordenamiento puro
  dentro de una misma lista: ahí no hay reescritura y el EN conserva su orden
  (puede no seguir al ES dentro de esa lista; es la deriva aceptada).
- **El flujo autorizado de EN:** en modo pipeline el CLI escribe
  `content/cv/en.json` y el lock. `es.json` NO se escribe nunca, y el modo
  borrador (`--salida`) sigue sin poder escribir bajo `content/cv/`.

## 6 · Validación posterior

Toda traducción de MÁQUINA pasa, antes de escribirse, por
`validarTraduccionMaquina`:

- la validación de CV-14: no vacía, no el ES normalizado (espacios, mayúsculas,
  puntuación final), sin controles nuevos, sin saltos nuevos, con números,
  URLs, correos, marcadores, código entre comillas e identificadores intactos;
- sin caracteres bidi (U+061C, U+200E/F, U+202A–E, U+2066–9), sin controles
  C1 (U+0080–U+009F, NEL U+0085 incluido), sin DEL (U+007F), sin ZWSP
  (U+200B), sin word joiner (U+2060), sin guion blando (U+00AD), sin BOM
  (U+FEFF) ni marcadores del prompt (`<<<DATOS…`, `<<<FIN_DATOS…`, NUL);
- longitud acotada: `min(2000, 3·len(ES) + 40)` caracteres;
- todos los términos del glosario que el ES usa, conservados.

Los valores que NO son de máquina (humanos, revisados, pendientes) no se
rechazan por tener otra fecha u otro número: se AVISA (`avisosDeValorHumano`:
bidi, marcadores, longitud, glosario, invariantes, EN vacío o igual al ES). Un
control o un bidi nunca son legítimos, pero un «03 FEB 2020» → «Feb 3, 2020» sí.

## 7 · El CLI

```bash
# Pipeline (sin --salida): opera sobre content/cv/ de --raiz (por defecto, este repo)
node --experimental-strip-types verificacion/cv-traducir.mjs --proveedor mock --dry-run
node --experimental-strip-types verificacion/cv-traducir.mjs --proveedor mock --check
node --experimental-strip-types verificacion/cv-traducir.mjs --proveedor openai-compatible --presupuesto 20
node --experimental-strip-types verificacion/cv-traducir.mjs --revisar --si
node --experimental-strip-types verificacion/cv-traducir.mjs --proveedor mock --raiz /tmp/copia

# Borrador de CV-13 (con --salida): intacto
node --experimental-strip-types verificacion/cv-traducir.mjs --proveedor mock --salida build/cv/en.mock.json --check
```

- `--proveedor mock | openai-compatible`: el real lee su configuración del
  entorno (`CV_TRADUCCION_BASE_URL`, `CV_TRADUCCION_MODELO`, `CV_TRADUCCION_API_KEY`).
- **`--check` y `--revisar` no hacen llamadas y no exigen configurar el
  proveedor** (ni URL ni clave): solo se usa el nombre y, si el modelo está en
  el entorno, se comprueba la invalidación por proveedor/modelo; si no, se
  avisa. `--revisar` sí exige `--proveedor` (se aprueba una configuración
  concreta; el mock no requiere configuración).
- `--dry-run`: decide y cuenta, no llama y no escribe.
- `--check`: no escribe; falla si hay unidades por traducir, pendientes,
  traducciones de máquina sin revisar, correcciones humanas sin registrar o
  entradas huérfanas.
- `--presupuesto N`: llamadas máximas.
- `--revisar`: imprime el diff por unidad (`- ES` / `+ EN`) y marca `revisado`
  lo aceptado. Pregunta por terminal; `--si` acepta todo sin preguntar; sin
  terminal no acepta nada. NO toca `en.json`, solo el lock.
- `--raiz <dir>`: para pruebas y staging, opera sobre otra copia del CV.
- `--publicar`/`--entrada` solo aplican al modo borrador (error explícito si se
  usan en el pipeline).

No se añadió ninguna receta al `justfile`: es de CV-10 y el cableado del
pipeline al gate es CV-18.

## 8 · Pruebas

`pruebas/cv-traduccion-pipeline.test.ts` (56 pruebas). Lo que se mide:

| Bloque | Qué demuestra |
|---|---|
| Siembra | 119 entradas humanas, claves sin índices, hoja EN sobrante = error, listas EN más cortas o más largas = error, mismo ES con dos EN = error |
| Sin cambios | 0 llamadas, 0 escrituras, 0 bloqueos; **reordenar** experiencia, destacados, puntos, líneas, blandas, idiomas y habilidades → 0 llamadas y ejecutar devuelve EXACTAMENTE el mismo EN y el mismo lock |
| Una viñeta | Cambiar UNA viñeta → exactamente 1 llamada; solo esa ruta cambia en EN; el lock queda `maquina`; la segunda corrida no pide nada |
| Configuración | Otro modelo/prompt/glosario invalida SOLO la unidad de máquina; lo humano no; lo revisado sobrevive; la corrección humana se conserva |
| Presupuesto | Si no cabe, aborta ANTES de llamar; presupuesto negativo = error; con presupuesto suficiente traduce |
| Validación | cifra, placeholder, URL y glosario perdidos → rechazo; bidi, C1/DEL/ZWSP/BOM, marcadores, vacío, ES disfrazado y longitud → rechazo; humano solo avisa; el **cableado** de `ejecutarPlan` valida la salida del proveedor (no solo la función suelta) |
| Hojas neutras | entrada borrada, hash desfasado o EN editado → `requiereEscritura` y bloqueo de `--check` (los tres casos) |
| Reordenar ≠ mover | intercambiar dos periodos entre puestos o mover una viñeta a otro puesto SÍ reescribe (y lo lista); intercambiar viñetas dentro de la misma lista o invertir blandas/idiomas conserva el EN tal cual |
| Política | cubre el 100% de las hojas del ES (traducible 79 · revisar 39 · intacta 5 · estructura 1), hoja nueva = error, patrones únicos, opcionales clasificados |
| Fechas | todo `periodo` es `revisar`; cambiarlo deja `pendiente` y 0 llamadas |
| Lock | el real valida; clave/versión/estado/campo/hash malos = error nombrado |
| Escritura atómica | escribe los dos; un fallo en el segundo temporal no deja nada a medias ni temporales |
| Glosario | valida el real; repetido/vacío/versión mala = error; el hash cambia; `conGlosario` añade los términos al contexto |
| CLI | sin cambios no escribe y `--check` pasa; `--dry-run` no escribe; reordenar el ES no reescribe EN ni lock y `--check` pasa; `--check` detecta ES desfasado; `--check` detecta una hoja neutra sin entrada; presupuesto insuficiente aborta sin escribir; periodo cambiado → pendiente → `--revisar` → check OK sin tocar `es.json`; `--revisar` con máquina → revisado sin tocar EN; sin `--si` no aprueba; `--check` no exige `--proveedor`; `--revisar` sin `--proveedor` se rechaza; el pipeline SÍ escribe `en.json` y la segunda corrida no; proveedor mal configurado = error; `--publicar` no aplica; `--check` sin sección = error |

Además, en `pruebas/cv-traduccion-proveedor.test.ts` se añadieron los rangos
IPv4 que faltaban (`0.0.0.1`, `0.0.0.0`, `100.64.0.1`, `100.127.255.254`,
`192.0.0.1`, `192.0.0.254`): ahora cada bloque de `ipv4NoGlobal` tiene al menos
un caso.

## 9 · Evidencia de gates

| Comando | Exit | Resultado |
|---|---|---|
| `node --test --experimental-strip-types pruebas/**/*.test.ts` | 0 | 469 pruebas, 469 pasan, 0 fallan |
| `nix develop --offline -c just ci` | 0 | 469/469 pruebas; lint, estilos, typecheck, secretos, build, teléfono y metadatos; audit es advisory |
| `nix develop --offline -c pnpm exec vue-tsc --build --force` | 0 | sin errores |
| `nix develop --offline -c biome check .` | 0 | sin errores (quedan avisos preexistentes de otros archivos) |
| `git diff --check` | 0 | sin espacios sobrantes |

`pnpm install --frozen-lockfile` funcionó sin red (store de pnpm ya poblado).

## 10 · Mutaciones

Cada mutación se aplicó a una copia desechable en `/tmp/opencode/cv15-mut-*`
(extraída con `tar`, excluyendo `node_modules`/`.nuxt`/`build`) y se corrió
`pruebas/cv-traduccion-pipeline.test.ts`. El árbol entregado no se mutó.

| Mutación | Qué se cambió | Resultado |
|---|---|---|
| A · clave por posición | se desactiva el emparejado por hash (solo por índice) | **rojo**: «reordenar listas no retraduce» |
| B · sin escritura atómica | se escribe directo al destino en vez de temporal + rename | **rojo**: «escribe los dos archivos juntos» y «un fallo escribiendo el segundo temporal no deja nada a medias» (6 fallos) |
| C · sin presupuesto | se ignora `plan.llamadas > presupuesto` | **rojo**: «si el plan no cabe, aborta ANTES de llamar» (y el CLI) |
| D · sin invariantes | se quita `validarTraduccion` de la validación de máquina | **rojo**: cifra, placeholder y URL cambiados (6 fallos) |
| E · sin política | una hoja desconocida se clasifica como `traducible` en vez de fallar | **rojo**: «una hoja nueva sin clasificar rompe con nombre» |
| F · sin bloqueo de hoja neutra | se desactiva el bloqueo de `intacta` desfasada | **rojo**: los tres casos de hoja neutra y el CLI (4 fallos) |
| G · sin validar al ejecutar | se quita la llamada a `validarTraduccionMaquina` de `ejecutarPlan` | **rojo**: «el cableado valida la salida del proveedor» (solo esa) |
| H · sin rechazo de C1 | `tieneInvisibles` devuelve `false` | **rojo**: «rechaza controles C1, DEL, ZWSP y BOM» y su aviso humano |
| I · sin paridad al sembrar | se quita `exigirParidadEstructural` de `sembrarLock` | **rojo**: hoja EN sobrante, lista más corta y lista más larga |
| J · multiconjunto global | `mismoContenido` vuelve a contar textos en todo el documento | **rojo**: intercambio de periodos y movimiento de viñeta |
| K · sin bloqueo de hoja neutra (regresión) | se desactiva el bloqueo de `intacta` | **rojo**: los tres casos de hoja neutra y el CLI |

## 11 · Límites y coordinación

- **La vista heredada del lock sigue viva.** `content/cv/traduccion.lock.json`
  conserva `entradas` por secciones porque `app/data/cv-esquema.ts`,
  `pruebas/cv-contrato.test.ts` y `verificacion/cv-datos.ts` (de CV-03/CV-10) la
  leen y validan. El pipeline escribe la suya en `pipeline` y, cuando el EN
  cambia, recalcula `entradas` desde los archivos. Tras una corrida que cambie el EN,
  `content/cv/lock.json` (de CV-10) queda desfasado y hay que regenerarlo con su
  flujo; ese flujo reescribe este archivo, y si borra la sección `pipeline`, la
  siguiente corrida la vuelve a sembrar desde el EN tratándolo todo como
  humano (conservador: no se retraduce nada, se pierde la procedencia). Está
  dicho aquí para que no sorprenda.
- **El agregado `content/cv.json`** no lo escribe el pipeline: tras una corrida
  que cambie el EN hay que correr `verificacion/cv-datos.ts agregar` (CV-04).
- **La escritura es atómica por archivo, no transaccional en pareja.** POSIX
  renombra uno cada vez: primero el EN y al final el lock. Un fallo mientras se
  escriben los temporales deja los dos destinos intactos (probado); un fallo
  ENTRE los dos renames deja un par inconsistente (EN nuevo con lock viejo),
  que la siguiente corrida detecta por la diferencia de hashes y se recupera
  revisando a mano. Ningún orden lo evita sin un diario; el orden elegido deja
  el lock como último commit lógico.
- **La vista heredada del lock no se recalcula si el EN no cambió.** Si el ES
  se reordena, los hashes de sección de `entradas` quedan viejos a propósito:
  recomputarlos reescribiría el lock sin que el contenido EN cambiara. El
  pipeline no usa esa vista.
- **Reordenar el EN a mano** (no el ES) no es un caso que el pipeline distinga
  perfectamente: empareja por hash antes que por ruta, pero si además se edita el
  texto, la reconciliación es humana (`CV_TRAD_CONFLICTO`).
- **La siembra inicial empareja por ruta con índices**, con paridad
  estructural exigida (listas de la misma longitud, sin claves EN que el ES no
  tenga). Si se siembra después de reordenar a mano, dos hojas iguales con EN
  distinto hacen fallar la siembra en vez de elegir una.
- **El presupuesto cuenta unidades únicas**, no intentos HTTP: los reintentos
  del transporte de CV-14 (429/5xx) pueden multiplicar peticiones dentro de una
  unidad.
- **El glosario no cambia el prompt de CV-14**: viaja como contexto de la
  unidad con el proveedor real, y se aplica como post-condición siempre. La
  calidad de la traducción (no solo sus invariantes) la decide el modelo.
- **`NODE_ENV` es un aviso, no una frontera**, igual que en CV-13/CV-14.
- **La validación es de tokens, no semántica**: una traducción fluida con el
  sentido cambiado y los números intactos no se detecta.
- **La frase del doc de CV-14** («una prueba recorre cada bloque») era inexacta
  cuando se escribió: faltaban 0/8, 100.64/10 y 192.0.0/24. Se añadieron a SU
  prueba (que es de este alcance, `pruebas/cv-traduccion*.test.ts`), pero
  `CV-14-PROVEEDOR.md` no se editó aquí porque el documento no es de este
  issue.
- **El mock solo traduce textos con fixture**: una viñeta cambiada no tiene
  fixture y el mock se niega (a propósito). Las pruebas de incremento usan un
  doble que cuenta llamadas; el mock real se usa para el no-op y el flujo del CLI.
