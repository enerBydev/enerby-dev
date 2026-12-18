# CV-14 · Adaptador OpenAI-compatible endurecido

- **Issue:** #50 · CV-14 · **Gate:** G3
- **Rama:** `cv/CV-14-proveedor` · **PR →** `feature/cv-latex`
- **Worktree:** `/home/enerby/Github_Proyectos/MyCode/Rust_Proyects/enerby.dev-worktrees/cv-latex/CV-14`
- **Base:** `52109efadb6415905a7e5e6bcee0f75d16769b9e` (CV-13 integrado)
- **Modelo dev/eval:** `subq/subq-savant-1.4` (SubQ Savant 1.4)

Este documento registra lo construido y lo medido. El commit de entrega es local
(no se hizo push). Los comandos y sus códigos de salida están abajo; lo que no se
pudo ejecutar se dice en «Límites» en vez de afirmarse.

---

## 1 · Qué se construyó

| Archivo | Papel |
|---|---|
| `app/cv/traduccion/openai-compatible.ts` | El `Traductor` real: configuración, prompt, sobre de chat, esquema exacto y validación posterior |
| `app/cv/traduccion/red.ts` | Política de URL/host y transporte: timeout, reintentos, tope de bytes, sin redirecciones |
| `app/cv/traduccion/entorno.ts` | `NODE_ENV` normalizado y «¿es producción?», compartido con el mock |
| `app/cv/traduccion/tipos.ts` | Nueve códigos de error del proveedor añadidos a la unión |
| `app/cv/traduccion/mock.ts` | Refactor mínimo: usa `entorno.ts` y reexporta los mismos nombres |
| `pruebas/cv-traduccion-proveedor.test.ts` | 26 pruebas contra un servidor `node:http` local |
| `docs/trabajo/cv-latex/CV-14-PROVEEDOR.md` | Este documento |

No se tocó `content/cv/*`, `app/data/*`, el panel, el servidor, `flake.nix`,
`justfile` (CV-09 puede estar usándolo), `verificacion/recorrido.mjs`,
`docs/contenido-antiguo/`, `docs/notas.md` ni `SEGUIMIENTO.md`.

`verificacion/cv-traducir.mjs` tampoco se tocó: el adaptador implementa la
interfaz `Traductor`, pero el CLI sigue siendo solo del mock. Conectar el
proveedor al pipeline incremental es CV-15 (lock, presupuesto, revisión); hacerlo
aquí habría duplicado ese trabajo y habría puesto una llamada de red en el CLI
antes de tener el pipeline que la controle.

## 2 · El contrato

`crearTraductorOpenAICompatible(opciones)` devuelve un `Traductor` de CV-13:

```ts
interface Traductor {
  readonly proveedor: string   // "openai-compatible"
  readonly modelo: string      // CV_TRADUCCION_MODELO
  traducir(unidad: Unidad): Promise<ResultadoTraduccion>
}
```

Una llamada:

1. Recibe **una** unidad (ruta, texto ES, contexto).
2. Pide al endpoint `${CV_TRADUCCION_BASE_URL}/chat/completions` con
   `{ model, temperature: 0, messages }`.
3. Exige un sobre de chat válido y un contenido que sea **exactamente**
   `{"texto": "<cadena>"}`.
4. Comprueba que el texto es una traducción (no vacío, no el ES, sin controles
   nuevos, con los tokens invariantes intactos) y devuelve
   `{ unidad, hash, texto, proveedor, modelo }`.

El hash es el de CV-13 (`SHA-256[versión, contexto, texto]`): el mismo que
indexa los fixtures del mock.

**El modelo nunca ve el documento del CV.** Recibe una hoja de texto y devuelve
una cadena; la estructura la reconstruye `traducirCV` con la forma del original.
No hay campo donde el modelo pueda cambiar una clave del JSON, y por eso
«estructura» no depende de que el modelo obedezca.

## 3 · Configuración

Todo sale del entorno. **No hay ninguna clave en el repositorio, ni un
`DEFAULT_API_KEY`, ni un archivo de configuración con secretos.**

| Variable | Obligatoria | Qué es |
|---|---|---|
| `CV_TRADUCCION_BASE_URL` | sí | Base del proveedor; el adaptador añade `/chat/completions` |
| `CV_TRADUCCION_MODELO` | sí (canónico) | Modelo fijado en cada petición |
| `CV_TRADUCCION_MODEL` | alias | Nombre antiguo de `BACKLOG.md`; ver precedencia |
| `CV_TRADUCCION_API_KEY` | sí | Clave; viaja solo en `Authorization: Bearer …` |
| `NODE_ENV` | no | Normalizado; `production`/`prod` activa el bloqueo de localhost e IP privadas |

```bash
export CV_TRADUCCION_BASE_URL='https://api.openai.com/v1'
export CV_TRADUCCION_MODELO='<modelo>'
export CV_TRADUCCION_API_KEY='<clave>'   # nunca a git
```

Sin las tres obligatorias, el traductor **no se construye**
(`CV_TRAD_PROVEEDOR_CONFIG`); no hay valores por defecto que puedan apuntar a un
host inesperado.

**Precedencia del modelo:** `CV_TRADUCCION_MODELO` es el canónico y
`CV_TRADUCCION_MODEL` el alias que escribió `BACKLOG.md`. Si solo está el alias,
se usa. Si están los dos con el mismo valor, se usa el canónico. Si están los dos
con valores distintos, el traductor **no se construye**
(`CV_TRAD_PROVEEDOR_CONFIG`): elegir uno en silencio sería una configuración
ambigua. `BACKLOG.md` no se tocó: es un archivo compartido y la reconciliación
vive en el código y en este documento.

### Límites por defecto

Todos se pueden inyectar programáticamente en las pruebas; **ninguno** se lee de
una variable de entorno, para que un entorno comprometido no pueda subirlos.

| Límite | Valor | Por qué |
|---|---|---|
| `timeoutMs` | 30 000 ms | Por intento, cubre respuesta y lectura del cuerpo |
| `maxBytes` | 64 KiB | Una traducción de una viñeta es diminuta |
| `reintentos` | 2 | 3 intentos como máximo |
| `esperaBaseMs` | 250 ms | Espera exponencial |
| `esperaMaxMs` | 2 000 ms | Tope de la espera |

## 4 · Política de URL y host

Antes de cualquier petición, `validarBaseUrl` exige:

- **HTTPS**, salvo `http://localhost` o `http://127.0.0.1` **explícitos**. La
  excepción es para pruebas locales; `http://127.0.0.2` o
  `http://localhost.evil.com` se rechazan.
- **Sin credenciales embebidas** (`usuario:clave@host`), sin query y sin
  fragmento: es una base, no un endpoint.
- **En producción** (`NODE_ENV` normalizado, con `prod` como alias defensivo):
  nada de `localhost`, loopback (`127.0.0.0/8`, `::1`) ni IP privadas o
  reservadas **literales** (RFC 1918, loopback, link-local, CGNAT,
  documentación/benchmark/protocolo, multicast y reservado), aunque sean https.
  La lista es explícita en `ipv4NoGlobal`: la prueba de política recorre HOY
  los 13 bloques con un valor dentro y el borde vecino fuera (IPv4 e IPv6), pero
  es una tabla escrita a mano. Un rango que se añada al código sin su caso en la
  tabla se trata como público y la prueba no lo vería; por eso no se promete
  «todos los no globales», solo los que la lista cubre.
- La URL se parsea con el `URL` de WHATWG, que **normaliza** las formas
  disfrazadas: `http://2130706433` es `127.0.0.1`, y `http://0177.0.0.1`
  también. Comparar el texto crudo no habría bastado.

**No hay lista de hosts en el repositorio.** El único host al que se habla es el
de la URL configurada, que vive en el entorno (GitHub Environment protegido). Un
archivo del repo editable por una PR no puede redirigir el proveedor ni ver la
clave. Además, **no se siguen redirecciones** (`redirect: 'manual'` y un 3xx es
error): la petición no puede acabar en un host distinto del configurado.

## 5 · Transporte y límites

- **Timeout por intento** con `AbortController`: el temporizador cubre el
  `fetch` y la lectura del cuerpo; se limpia siempre en `finally`.
- **Reintentos solo 429/5xx**, acotados, con espera exponencial topada
  (`min(base · 2^n, tope)`). Sin jitter (determinista para las pruebas) y sin
  `Retry-After` (un servidor podría pedir una espera arbitraria). Un 400 u otro
  4xx no se reintenta; un error de red tampoco.
- **Tope de bytes** aplicado **mientras se lee el stream**: se cuenta cada trozo
  y se corta al superar el tope; `content-length` se mira antes solo como atajo
  (puede mentir). El cuerpo enorme nunca se materializa entero.
- **Content-Type JSON** (o `+json`), UTF-8 estricto y `JSON.parse`; el esquema lo
  valida el adaptador.
- **Errores sin cuerpo**: el mensaje lleva el estado HTTP o el código de red
  (`ECONNREFUSED`), nunca el cuerpo, el `statusText` ni la URL.

## 6 · Defensa de inyección de prompt

Capas, en orden:

1. **Instrucciones en el mensaje de sistema**, fuera de los datos.
2. **El texto ES va en un bloque delimitado** del mensaje de usuario. El
   delimitador se elige para que **no aparezca** en el texto
   (`<<<DATOS===>>>` si el texto contiene `<<<DATOS>>>`): no se puede cerrar el
   bloque desde dentro. Es determinista.
3. **Salida mínima**: el modelo solo puede devolver `{"texto": "<cadena>"}`.
   Claves exactas y tipo comprobados; un objeto con extras se rechaza entero.
4. **Validación posterior** de que la traducción conserva, como multiconjunto
   exacto: números, URLs, correos, marcadores (`{...}`, `{{...}}`, `${...}`,
   `%s`, `%d`), código entre comillas invertidas e identificadores (slugs,
   kebab-case, versiones, `Node.js`…). Un modelo que obedezca al texto y devuelva
   «HACKED» pierde los números y no pasa.
5. **El ES disfrazado también es el ES.** La comparación no es de igualdad exacta:
   se colapsan espacios (NBSP incluido), se quitan comillas exteriores, se pasa a
   minúsculas y se quita la puntuación final. Un «ES» con un espacio de más, un
   punto añadido, la inicial en mayúscula o un NBSP se rechaza igual.

Lo que **no** hace: entender el significado. Una traducción fluida, con todos
los tokens intactos y el sentido invertido pasa este filtro; la revisión humana
es CV-15/CV-16. Tampoco impide que el modelo *obre* en otra dirección: no hay
herramientas ni efectos que ejecutar, solo texto.

## 7 · Esquema y errores

El sobre de chat se lee con tipos estrictos: `choices` es un array no vacío,
`choices[0].message` es un objeto y `message.content` es una cadena. Los campos
extra del sobre (`id`, `usage`, `created`…) son normales en la API de OpenAI y se
ignoran; el esquema **exacto** se aplica al JSON que produce el modelo, que es lo
que nosotros definimos.

| Código | Cuándo |
|---|---|
| `CV_TRAD_PROVEEDOR_CONFIG` | Falta una variable obligatoria o está en blanco |
| `CV_TRAD_PROVEEDOR_URL` | URL inválida, http no local, host privado en producción, credenciales embebidas… |
| `CV_TRAD_PROVEEDOR_REDIRECT` | El proveedor respondió 3xx |
| `CV_TRAD_PROVEEDOR_HTTP` | 4xx no reintentable o 429/5xx agotados |
| `CV_TRAD_PROVEEDOR_RED` | No se pudo contactar |
| `CV_TRAD_PROVEEDOR_TIEMPO_AGOTADO` | Venció el timeout del intento |
| `CV_TRAD_PROVEEDOR_RESPUESTA` | Cuerpo no JSON, JSON inválido, no UTF-8, sobre el tope o sin Content-Type JSON |
| `CV_TRAD_PROVEEDOR_ESQUEMA` | El sobre o el objeto `{"texto"}` no cumplen |
| `CV_TRAD_PROVEEDOR_TEXTO` | La traducción cambió un token invariante, añadió controles o saltos de línea, o repitió la clave |
| `CV_TRAD_TRADUCCION_VACIA` / `CV_TRAD_TRADUCCION_ES` | Vacía o igual al origen (el contrato de CV-13) |

**Redacción de la clave:** el adaptador no escribe en consola. Todo error que
sale de `traducir` pasa por `redactar`, que sustituye la clave exacta y cualquier
`Bearer …` por `[REDACTADO]`. La prueba espía `console.log/warn/error/info/debug`
y exige cero salida, además de que la clave no esté en ningún mensaje.

## 8 · Pruebas (`pruebas/cv-traduccion-proveedor.test.ts`)

30 pruebas en 7 suites, contra un `node:http` real en `127.0.0.1` (puerto 0). Sin
red externa.

| Suite | Qué exige |
|---|---|
| configuración | Las tres variables obligatorias; blancos como ausentes; sin valores por defecto; alias del modelo aceptado; conflicto canónico/alias ruidoso |
| política de URL | http solo localhost/127.0.0.1; producción prohíbe local/privadas literales y los rangos reservados; una IP pública pasa; credenciales, query, fragmento y protocolos ajenos fuera |
| la petición | 200 válido → `ResultadoTraduccion` con hash; modelo fijo, temperatura 0, clave solo en la cabecera; prefijo de la base; texto delimitado; inyección que no cierra el bloque; si el modelo obedece, la validación lo rechaza |
| reintentos | 429→200; 500 agotado; espera exponencial topada; 400 sin reintento; error de red sin reintento ni URL en el mensaje |
| límites y respuesta | timeout real; cuerpo enorme cortado sin volcarlo; JSON inválido; Content-Type no JSON; redirección a otro host local no seguida; sobre de chat inválido; claves extra; objeto del modelo exacto |
| el texto traducido | número, URL, identificador o marcador cambiados; vacía; el ES; ES disfrazado (espacio, punto, mayúscula, NBSP); una traducción que sí difiere pasa; salto de línea añadido |
| el secreto | `redactar`; en 500, JSON inválido, esquema, redirección, timeout y eco de la clave: la clave no está en el error ni en la consola, y no hay consola |

## 9 · Comandos y códigos de salida

| Comando | Resultado | Exit |
|---|---|---|
| `node --test --experimental-strip-types pruebas/cv-traduccion-proveedor.test.ts` | 30 pruebas, 30 pasan | 0 |
| `nix develop -c just probar` | 386 pruebas, 386 pasan (83 suites) | 0 |
| `nix develop -c just typecheck` | `vue-tsc --build --force` sin errores | 0 |
| `nix develop -c just ci` | gate completo (lint, estilos, typecheck, probar, secretos, build, teléfono, metadatos, audit) | 0 |
| `nix develop -c biome check .` | 123 archivos, 0 errores (2 avisos, 7 infos ajenos) | 0 |
| `git diff --check` | sin espacios en blanco colgando | 0 |

## 10 · Mutaciones

Cada mutación se aplica a una copia desechable del árbol, nunca al entregado, y
se corre el archivo de pruebas del proveedor completo (30 pruebas).

| Mutación | Resultado | Pruebas rojas | Exit |
|---|---|---|---|
| A · quitar `signal` del `fetch` (timeout inerte) | rojo | 2: timeout y secreto (canceladas por el timeout de `node:test`) | 1 |
| B · `console.error` con la clave | rojo | 1: el secreto | 1 |
| C · `redirect: 'follow'` | rojo | 2: redirección y secreto | 1 |
| D · aceptar claves extra (`claves.includes('texto')`) | rojo | 2: claves extra y secreto | 1 |
| E · desactivar la validación de esquema | rojo | 3: claves extra, objeto exacto y secreto | 1 |
| F · desactivar la normalización del ES | rojo | 1: ES disfrazado | 1 |
| G · quitar el alias del modelo (`canonico` solo) | rojo | 1: alias | 1 |
| H · ignorar el conflicto canónico/alias | rojo | 1: precedencia y conflicto | 1 |

Las copias desechables fueron `/tmp/opencode/cv14-mut` (A–E, extraída con
`git archive`) y `/tmp/opencode/cv14-mut2` (F–H, copia del árbol de trabajo con
`tar`); el árbol entregado no se mutó. Las corridas usan `--test-force-exit`
para que una mutación que cuelga (A) falle en vez de dejar el proceso vivo.

## 11 · Límites

- **No hay smoke real.** No hubo credenciales ni red externa en esta sesión: el
  adaptador se probó contra un servidor local que imita el protocolo. Un
  proveedor real puede diferir (contenido en arrays, rechazos, `tool_calls`), y
  eso solo se ve con una llamada de verdad. El documento no afirma que se hizo.
- **No se resuelve DNS.** Se bloquean IP privadas *literales* y localhost; un
  nombre público que resuelva a una IP privada (o un rebinding) no se detecta.
  La frontera real es que la URL viene de un entorno protegido.
- **`NODE_ENV` es un aviso, no una frontera.** Lo fija quien lanza el proceso,
  igual que en el mock. El bloqueo de localhost en producción depende de que el
  despliegue declare el entorno; la URL protegida es la barrera que no depende
  de eso.
- **Sin streaming**: se pide una respuesta completa (`stream` no se envía). El
  tope de bytes protege la memoria; un proveedor que exija streaming no se usa.
- **Reintentos por llamada**, sin presupuesto global: dos reintentos por unidad
  puede multiplicar llamadas en un CV entero. El presupuesto es CV-15.
- **La validación posterior es de tokens, no semántica.** No detecta una
  traducción fluida con el sentido cambiado si conserva números y técnicos.
- **El tope de bytes es de la respuesta, no de la petición.** El texto de una
  unidad viene del CV validado, no de un usuario anónimo.
- **La redacción es de la clave exacta y de `Bearer …`.** Una clave
  transformada (codificada, troceada) no se reconocería; por eso la defensa
  principal es no incluir cuerpos ni cabeceras en los mensajes.
- **El proveedor no está cableado al CLI** (`verificacion/cv-traducir.mjs` sigue
  siendo solo del mock) ni al sitio: es una pieza de biblioteca con su prueba.
- **El adaptador no escapa TeX.** El texto traducido se valida como traducción;
  la seguridad LaTeX del texto es CV-08 en el generador.