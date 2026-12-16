# CV-13 · Interfaz de traducción y mock determinista

- **Issue:** #49 · CV-13 · **Gate:** G3
- **Rama:** `cv/CV-13-traduccion` · **PR →** `feature/cv-latex`
- **Worktree:** `/home/enerby/Github_Proyectos/MyCode/Rust_Proyects/enerby.dev-worktrees/cv-latex/CV-13`
- **Base:** `ec4893a2aecda3e56b156436a697876ce1cc223a` (`feature/cv-latex` con CV-02/03/06/INFRA-01)
- **Modelo dev/eval:** `subq/subq-savant-1.4` (SubQ Savant 1.4)

Este documento registra lo construido y lo medido. El commit de entrega es local
(no se hizo push). Los comandos y sus códigos de salida están abajo; lo que no se
pudo ejecutar se dice en «Limitaciones» en vez de afirmarse.

---

## 1 · Qué se construyó

| Archivo | Papel |
|---|---|
| `app/cv/traduccion/tipos.ts` | `Unidad`, `ResultadoTraduccion`, `Traductor`, `FixtureMock`, códigos de error y `ErrorTraduccion` |
| `app/cv/traduccion/hash.ts` | Huella SHA-256 de `[versión, contexto, texto]`; la ruta no entra |
| `app/cv/traduccion/unidades.ts` | Política por campo, recorrido de hojas de texto, montaje del documento traducido |
| `app/cv/traduccion/mock.ts` | Traductor mock indexado por hash + guardas de entorno |
| `app/cv/traduccion/fixtures/mock.ts` | 79 fixtures: todas las unidades traducibles del CV ES |
| `verificacion/cv-traducir.mjs` | CLI: traduce a un destino permitido, `--check`, conteo de unidades |
| `pruebas/cv-traduccion.test.ts` | 35 pruebas: determinismo, cobertura, errores, guardas de entorno y de ruta, escaneo estático, CLI |

No se tocó `justfile`, `flake.nix`, `content/cv/*`, `app/data/cv.ts`, `HojaCV`, el
panel, el servidor, `verificacion/recorrido.mjs`, `docs/contenido-antiguo/` ni
`docs/notas.md`. `SEGUIMIENTO.md` tampoco se editó.

## 2 · La unidad (`tipos.ts`)

Una unidad es una **hoja de texto** del CV, no una sección:

```ts
interface Unidad {
  ruta: string      // estable, con [] para listas: experiencia[].puntos[]
  texto: string     // el ES tal cual está en content/cv/es.json
  contexto: string  // dominio y registro: CV · experiencia · viñeta
}
```

Dos decisiones que importan:

- **La ruta no entra en el hash.** El hash es SHA-256 de
  `[VERSION_UNIDADES, contexto, texto]`. Mover un campo de sitio no obliga a
  retraducirlo; dos viñetas iguales en contextos distintos no comparten hash.
- **La ruta usa `[]`, sin índices.** Reordenar `experiencia`, `destacados` o
  `puntos` no cambia la identidad de ninguna unidad. Hay una prueba que lo
  comprueba invirtiendo los arrays y comparando el multiconjunto de claves.

`VERSION_UNIDADES` entra en el hash a propósito: subirla invalida todos los
fixtures de golpe para que una traducción vieja no se reutilice en silencio.

## 3 · Política por campo (`unidades.ts`)

`POLITICA_UNIDADES` clasifica cada hoja de texto **exactamente una vez**, con el
mismo estilo que `COBERTURA_CV` del generador TeX. Tres clases:

- **traducible** — es una unidad; el traductor decide su EN.
- **intacta** — se copia tal cual: nombre propio, tecnología, fecha, ruta.
- **estructura** — no es texto del documento: `codigo`, que el pipeline fija al
  idioma destino.

Medido sobre `content/cv/es.json`:

```text
124 hojas de texto (45 rutas únicas) · 79 traducibles · 44 intactas · 1 estructura
```

Las rutas `intacta` son `codigo` (estructura), `destacados[].slug`,
`experiencia[].org`, `experiencia[].periodo`, `experiencia[].lugar`,
`experiencia[].tecnologias`, `habilidades[].lineas[]`, `formacion[].centro`,
`formacion[].periodo`, `etiquetas.stack`, `etiquetas.otroIdioma` y
`etiquetas.otroIdiomaRuta`. La justificación de cada una está en la tabla y se
imprime con el error si una hoja nueva no casa con ningún patrón
(`CV_TRAD_POLITICA_SIN_CLASIFICAR`) o casa con dos (`CV_TRAD_POLITICA_AMBIGUA`).

`traducirCV(cv, traductor)` recorre el documento, pide **una traducción por hash
único** (un proveedor real cobra por petición), y vuelve a montar el documento
conservando orden y claves. El borrador se marca `codigo: "en"` y se valida con
`validarIdiomaCV(documento, 'en', 'en')` antes de escribirse.

## 4 · El mock (`mock.ts`)

- Se indexa por `hashUnidad`, no por ruta: 79 fixtures para 79 ocurrencias
  traducibles (hoy cada hash aparece una vez).
- **Nunca devuelve el ES como traducción.** Si el hash no está en los fixtures:
  `CV_TRAD_UNIDAD_DESCONOCIDA`. Si el fixture no coincide con la unidad:
  `CV_TRAD_FIXTURE_INCOHERENTE`. Si la traducción está vacía:
  `CV_TRAD_TRADUCCION_VACIA`. Si es igual al ES: `CV_TRAD_TRADUCCION_ES`.
- **Guardas de entorno:** `NODE_ENV` se normaliza (sin espacios, minúsculas) y se
  prohíben `production` y su alias defensivo `prod`, con cualquier grafía
  (`CV_TRAD_MOCK_EN_PRODUCCION`); con `publicar: true`, tampoco
  (`CV_TRAD_MOCK_NO_PUBLICA`). `NODE_ENV` lo controla quien lanza el proceso:
  avisa, no aísla. `--publicar` es la segunda barrera y no depende del entorno.
- No importa `fetch`, `http`, `https`, `XMLHttpRequest`, `WebSocket` ni `undici`.
  Lo comprueba un **escaneo estático** de las fuentes, no una prueba de
  aislamiento en ejecución (ver Limitaciones).

Los fixtures guardan `es`, `contexto` y `en`. `es`/`contexto` no son decoración:
el mock los compara con la unidad para que un hash no se convierta en un
documento sin identidad.

## 5 · El CLI (`verificacion/cv-traducir.mjs`)

```bash
node --experimental-strip-types verificacion/cv-traducir.mjs \
  --proveedor mock --salida build/cv/en.mock.json [--check] [--publicar]
```

- `--entrada` por defecto `content/cv/es.json`; se valida contra el contrato ES.
- La salida se comprueba por su **ruta real**, no por el texto tecleado: se
  resuelve con `realpath` el ancestro existente más profundo y se le añade el
  resto. Con `ln -s content/cv build`, `--salida build/en.json` es léxicamente
  `build/` pero escribe en `content/cv/en.json`; por eso el destino resuelto se
  compara contra `content/cv/`. `content/cv/en.json` es la traducción humana que
  se publica; el lock y el ES viven al lado y también se pisarían.
- La salida vive **dentro del repositorio**: una ruta fuera del workspace se
  rechaza, aunque exista y sea escribible. Un enlace ROTO en el camino también
  se rechaza con nombre (`CV_TRAD_RUTA_PROHIBIDA`), no con el `ENOENT` de
  `mkdir`: `realpath` no ve lo que no existe y el enlace se colaría como
  componente literal.
- `--check` no escribe: regenera en memoria y compara byte a byte; distingue
  archivo ausente (`CV_TRAD_SALIDA_AUSENTE`) de archivo que difiere
  (`CV_TRAD_SALIDA_DIFIERE`, con la primera línea distinta).
- `--proveedor openai-compatible` se rechaza nombrando CV-14: no se implementó.
- Con `--publicar`, o con `NODE_ENV=production`/`prod` (normalizado), el mock se niega.

Salida de una corrida real:

```text
cv-traducir: 124 hojas de texto · 79 traducibles (79 únicas) · 44 intactas · 1 estructura · mock · build/cv/en.mock.json
```

`build/` está ignorado por git: el artefacto no se versiona.

El hallazgo del evaluador, reproducido y corregido en una copia desechable:

```text
$ ln -s content/cv build && node ... cv-traducir.mjs --proveedor mock --salida build/en.json
cv-traducir: CV_TRAD_RUTA_PROHIBIDA: «content/cv/en.json» resuelve a content/cv/: ...
EXIT=1
ANTES=5707e3d6938b3711f08395af3ccc21bbc39dd8bc11a8b00ec978c42f1838c881
DESPUES=5707e3d6938b3711f08395af3ccc21bbc39dd8bc11a8b00ec978c42f1838c881
EN_INTACTO=si
```

## 6 · Pruebas (`pruebas/cv-traduccion.test.ts`)

35 pruebas en 5 suites:

| Suite | Qué exige |
|---|---|
| identidad de una unidad | mismo hash para la misma unidad; cambia con contexto, texto y versión; reordenar arrays no cambia nada |
| política y cobertura | toda hoja clasificada una vez; sin patrones repetidos; hoja nueva rompe; **toda** unidad traducible tiene fixture; ningún fixture sobra; ninguno devuelve el ES |
| el mock | dos corridas idénticas; el borrador EN cumple el contrato; lo intacto se copia; unidad desconocida falla; quitar un fixture falla; ES/vacío/incoherente fallan; producción y publicar se rechazan |
| sin red | **escaneo estático**: las cinco fuentes no nombran ni importan APIs de red (no prueba aislamiento en ejecución) |
| el CLI | genera y `--check` OK; dos archivos byte a byte idénticos; `--check` manipulado/ausente falla; `content/cv/en.json` se rechaza y **no se toca** (relativo y absoluto); un symlink a `content/cv` se rechaza y el EN real no cambia; un symlink roto se rechaza con nombre; `..` y absolutas fuera del workspace se rechazan; proveedor desconocido; producción con varias grafías; publicar |

## 7 · Comandos y códigos de salida

| Comando | Resultado | Exit |
|---|---|---|
| `node --test --experimental-strip-types pruebas/cv-traduccion.test.ts` | 35 pruebas, 35 pasan | 0 |
| `nix develop -c just probar` | 292 pruebas, 292 pasan (63 suites) | 0 |
| `nix develop -c just ci` | gate completo, incluido `build` | 0 |
| `node ... cv-traducir.mjs --proveedor mock --salida build/cv/en.mock.json` | escribe el borrador | 0 |
| `node ... cv-traducir.mjs --proveedor mock --salida build/cv/en.mock.json --check` | coincide | 0 |
| `ln -s content/cv build` + `--salida build/en.json` | `CV_TRAD_RUTA_PROHIBIDA`; el SHA de `content/cv/en.json` no cambia | 1 |
| `node ... cv-traducir.mjs --proveedor mock --salida content/cv/en.json` | `CV_TRAD_RUTA_PROHIBIDA` | 1 |
| `node ... cv-traducir.mjs --proveedor mock --salida /tmp/x.json` | `CV_TRAD_RUTA_PROHIBIDA` (fuera del workspace) | 1 |
| `NODE_ENV=production` (o `PRODUCTION`, `prod`) + mock | `CV_TRAD_MOCK_EN_PRODUCCION` | 1 |
| `node ... cv-traducir.mjs --proveedor mock ... --publicar` | `CV_TRAD_MOCK_NO_PUBLICA` | 1 |
| `node ... cv-traducir.mjs --proveedor openai-compatible ...` | `CV_TRAD_PROVEEDOR_DESCONOCIDO` (menciona CV-14) | 1 |
| `nix develop -c biome check app/cv/traduccion verificacion/cv-traducir.mjs pruebas/cv-traduccion.test.ts` | 7 archivos | 0 |
| `git diff --check` | sin espacios en blanco colgando | 0 |

## 8 · Mutaciones

Cada mutación se aplicó a una **copia desechable** del worktree (`/tmp/opencode/mut`),
nunca al árbol entregado, y se corrió el archivo de pruebas completo (35 pruebas).

| Mutación | Resultado | Pruebas rojas |
|---|---|---|
| A · quitar una entrada del fixture | rojo | 8 (`TODA unidad traducible tiene fixture`, determinismo, contrato, CLI…) |
| B · un fixture devuelve el ES (`en := es`) | rojo | 8 (`ningún fixture devuelve el ES`, determinismo, contrato, CLI…) |
| C · anular el contexto en el hash | rojo | 10 (`cambiar el contexto cambia el hash`, cobertura de fixtures, CLI…) |
| D · hash constante (`valorHasheable = []`) | rojo | 12 (contexto, texto y versión, cobertura, CLI…) |
| E · quitar el `realpath` de la salida | rojo | 1 (`un symlink que apunta a content/cv se rechaza y no cambia el EN real`) |

## 9 · Limitaciones

- El mock **no es una traducción real**: los EN de los fixtures son plausibles
  pero no revisados por una persona; CV-15 hará el pipeline real con lock y
  revisión humana.
- Las rutas `intacta` se copian: `experiencia[].lugar` conserva «(Remoto /
  Presencial)», `formacion[].centro` conserva «· En línea» y
  `habilidades[].lineas[]` conserva la prosa suelta que haya dentro. Se decidió
  no traducirlas porque hoy su traducción correcta es el mismo texto (nombres
  propios, tecnologías, fechas) y forzar una diferencia habría sido mentir sobre
  lo que hace el mock. Queda documentado para que CV-15 lo refine campo a campo.
- El borrador EN copia los rótulos de navegación (`otroIdioma: "English"`,
  `otroIdiomaRuta: "/cv/en"`): adaptarlos es CV-16, no CV-13.
- El proveedor OpenAI-compatible real **no** se implementa aquí: es CV-14.
- No se añadió receta al `justfile` (lo está usando CV-07). El comando completo
  está en §5 y en las pruebas.
- La comprobación de la ruta y la escritura no son atómicas (**TOCTOU**): un
  cambio del árbol entre ambas podría redirigir la escritura. En este CLI local,
  sin adversario concurrente, se acepta; cerrarlo del todo exigiría abrir el
  archivo sin seguir enlaces en cada componente, algo que Node no ofrece
  directamente.
- `NODE_ENV` no es una frontera de seguridad: lo fija quien lanza el proceso.
  La guarda cubre las grafías razonables (`production`, `prod`, mayúsculas,
  espacios) porque una guarda exacta se salta con una mayúscula, pero `prod` es
  un alias defensivo, **no** un entorno que este repositorio declare. La segunda
  barrera es `--publicar`.
- La prueba «sin red» es un **escaneo estático** de las fuentes: demuestra que
  el código no nombra APIs de red, no que el proceso no pueda abrir un socket.
  La prueba de ejecución sería `unshare -n`, que este sandbox no permite; por
  eso no se afirma aislamiento en ejecución.
- La salida ahora se limita al workspace del repositorio: rutas absolutas fuera
  de él se rechazan (antes se permitían). Es una decisión de seguridad
  deliberada, no una capacidad que haga falta para el flujo (`build/` queda
  dentro).