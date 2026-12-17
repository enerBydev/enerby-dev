# CV-03 · Contrato CV v2 y migración de contenido

**Rama:** `cv/CV-03-contrato` · **Base:** `b86151d` · **Gate:** G1

Este documento fija el contrato de los datos del CV, la ventana de compatibilidad
del agregado antiguo y el formato inicial de los locks de traducción. La lógica
incremental completa del pipeline es CV-15; aquí solo hay estructura y validación.

---

## 1 · Dónde vive el CV

```
content/cv/es.json               ← idioma ES, fuente de verdad desde CV-03
content/cv/en.json               ← idioma EN, fuente de verdad desde CV-03
content/cv/lock.json             ← estado de traducción por unidad
content/cv/traduccion.lock.json  ← procedencia de cada traducción
content/cv.json                  ← AGREGADO de compatibilidad: { es, en }
```

`content/cv.json` **no se edita a mano**. Se genera desde los dos idiomas con
`verificacion/cv-datos.ts agregar` y una prueba exige que sea exactamente
`{ es, en }`, byte a byte. `dividir` es la migración inversa, para el arranque
y para el rollback.

---

## 2 · Esquema runtime: propio, sin dependencias

**Decisión:** un validador TypeScript propio en `app/data/cv-esquema.ts`, no
zod ni valibot.

**Por qué:**

- El contrato es pequeño y estable: un objeto por idioma con 12 secciones.
- El mismo módulo lo cargan la app (navegador), el panel, el Worker (sin Node),
  las pruebas con `node --experimental-strip-types`, el generador LaTeX y el
  traductor. Una dependencia más hay que resolverla en todos esos entornos y
  versionarla en el lockfile de cada uno.
- Los errores son de este dominio, no genéricos: `CV_SLUG_DUPLICADO` con la ruta
  del segundo slug se escribe mejor a mano que adaptando el mensaje de una librería.
- Si el contrato crece hasta que escribirlo a mano sea un lastre, se cambia en
  CV-15, con la migración de consumidores ya terminada delante.

**Lo que sí aporta:** no es un `as`. Mira el VALOR, no solo el tipo, y devuelve
errores con **código y ruta**: `CV_TIPO_INVALIDO en es.titular`.

### Contrato de un idioma

Campos obligatorios de `CV`:

| Campo | Forma |
|---|---|
| `codigo` | `"es"` o `"en"`, **coherente con el archivo** |
| `titular`, `resumen` | texto no vacío |
| `destacados` | lista de `{ slug, lineas[] }`; `slug` no se repite |
| `experiencia` | lista de `{ rol, org, periodo, lugar, puntos[], tecnologias? }` |
| `habilidades` | lista de `{ titulo, lineas[] }` |
| `blandas`, `idiomas` | listas de texto no vacío |
| `formacion` | lista de `{ titulo, centro, periodo, nota }` |
| `adicional` | lista de `{ k, v }` |
| `etiquetas` | objeto completo (ver abajo) |

Campos opcionales:

- `cursos?`: lista de `{ titulo, emisor, periodo, credencial? }`. Ausente y
  `[]` son estados legítimos; un CV sin cursos no pinta la sección.
- `experiencia[].tecnologias?`, `cursos[].credencial?`.

`etiquetas` exige las 17 claves actuales: 15 de texto, más `categorias`
(`software` y `web`, atadas a `CategoriaProyecto`) y `nombresVolver` (un registro
abierto de ruta → texto). `otroIdiomaRuta` debe empezar por `/`.

### Claves desconocidas

**No se borran.** El validador devuelve el MISMO objeto que recibió y emite un
aviso `CV_CLAVE_DESCONOCIDA` con su ruta. El panel republica lo que carga: perder
contenido por no entenderlo es peor que enseñarlo roto. Una clave desconocida en
`etiquetas` o en una sección fija se señala; las claves de `nombresVolver` y
`categorias` son datos abiertos por diseño y no se señalan.

### Errores nombrados

`CV_ES_AUSENTE`, `CV_EN_AUSENTE`, `CV_CLAVE_FALTANTE`, `CV_TIPO_INVALIDO`,
`CV_VALOR_VACIO`, `CV_CODIGO_INCOHERENTE`, `CV_SLUG_DUPLICADO`,
`CV_LOCK_VERSION`, `CV_LOCK_CLAVE_INCOHERENTE`, `CV_LOCK_HASH`, `CV_LOCK_ESTADO`.

---

## 3 · Carga y ventana de compatibilidad

`app/data/cv.ts` carga los dos archivos, los valida con `cargarCV` y exporta:

- `cvEs`, `cvEn`: los documentos validados.
- `cvCrudo`: los **dos documentos crudos por archivo** (`{ es, en }` tal como
  están en `content/cv/es.json` y `en.json`), que es lo que sirve
  `/panel/api/contenido` al panel. No se reconstruyen campo a campo: una
  reconstrucción borraría cualquier clave que el formulario no conozca.
  (Antes de CV-04 era el agregado; el agregado ya no lo lee el panel.)

Si falta un archivo o no cumple el contrato, la carga lanza un error con todos los
defectos juntos y el build falla. No hay un CV a medias que prerrenderizar.

### La ventana

Mientras dure:

1. `content/cv.json` sigue existiendo y es exactamente `{ es, en }`.
2. El ÚNICO consumidor que todavía lee el agregado es
   `verificacion/recorrido.mjs` (lo migra INFRA-01 en paralelo). El panel, la
   hoja, las páginas y el endpoint de publicación ya leen los dos archivos por
   idioma desde CV-04.
3. ~~Si el panel publica, escribe SOLO `content/cv.json`.~~ **Desde CV-04** el
   panel escribe `content/cv/es.json`, `content/cv/en.json` y el agregado exacto
   `{ es, en }`, los tres en el mismo commit. Si el agregado y los idiomas se
   separan, la prueba de igualdad se pone roja: no hay silencio.
4. La ventana se cierra cuando se retire `content/cv.json`. CV-04 ya migró app,
   hoja, páginas y panel; `verificacion/recorrido.mjs` todavía lo lee, y lo migra
   INFRA-01 en paralelo. Hasta entonces el agregado se mantiene exacto.

---

## 4 · Locks de traducción

Dos archivos, con responsabilidades separadas para no duplicar la verdad:

### `content/cv/lock.json` · estado vigente

```json
{
  "version": 1,
  "algoritmo": "sha256",
  "idiomaOrigen": "es",
  "entradas": {
    "<hashEs>": {
      "unidad": "es.titular",
      "hashEs": "<sha256>",
      "hashEn": "<sha256>",
      "estado": "humano"
    }
  }
}
```

- **Clave de entrada:** `hashEs` (SHA-256 del JSON canónico de la unidad ES).
- **Unidad:** una sección de primer nivel del idioma (`es.titular`,
  `es.destacados`, …). Es la granularidad inicial; CV-15 puede refinarla.
- **`hashEn`:** el observado en el EN actual. Si la unidad no existe en EN, se
  hashea `null` y el estado es `pendiente`.
- **`estado`:** `humano`, `maquina`, `revisado` o `pendiente`.

### `content/cv/traduccion.lock.json` · procedencia

```json
{
  "version": 1,
  "entradas": {
    "<hashEs>": {
      "unidad": "es.titular",
      "hashEs": "<sha256>",
      "hashEn": "<sha256>",
      "proveedor": null,
      "modelo": null,
      "prompt": null
    }
  }
}
```

`proveedor`, `modelo` y `prompt` son `null` para una traducción humana y texto
para una de máquina. El estado NO se repite aquí: vive en `lock.json`, y las
pruebas exigen que ambos archivos cubran las mismas entradas con los mismos hashes.

### Siembra

Las 11 unidades del EN actual están registradas como **`humano`**: el EN lo
escribió una persona. Los hashes se calcularon con la Web Crypto del propio
entorno (`crypto.subtle`), sin `node:crypto`, para que el mismo módulo corra en
navegador, Node y Worker.

---

## 5 · Comandos

```bash
# Comprobar que el agregado es {es,en} y que los locks validan
node --experimental-strip-types verificacion/cv-datos.ts verificar

# Regenerar el agregado desde los idiomas
node --experimental-strip-types verificacion/cv-datos.ts agregar

# Migración inicial / resincronización desde el agregado (pisa; --forzar obligatorio)
node --experimental-strip-types verificacion/cv-datos.ts dividir --forzar

# Reescribir la siembra de los locks (CV-15 la sustituye por lógica incremental)
node --experimental-strip-types verificacion/cv-datos.ts locks
```

---

## 6 · Pruebas

`pruebas/cv-contrato.test.ts` (nuevo) afirma:

- `es.json` y `en.json` son deep-equal con el agregado anterior;
- el agregado es `{ es, en }` exacto, también en texto;
- el CV real carga sin errores ni avisos;
- `en.json` ausente → `CV_EN_AUSENTE`; `es.json` ausente → `CV_ES_AUSENTE`;
- clave obligatoria borrada → `CV_CLAVE_FALTANTE` en su ruta;
- tipo cambiado → `CV_TIPO_INVALIDO`;
- `codigo` incoherente → `CV_CODIGO_INCOHERENTE`;
- slug repetido → `CV_SLUG_DUPLICADO` en el segundo;
- clave desconocida (de primer nivel y anidada): se conserva y se avisa;
- los locks validan, cubren lo mismo, el estado sembrado es humano y los hashes
  son los observados en los archivos;
- lock mutado (versión, clave, hash, estado, proveedor) → error nombrado.

`pruebas/cv.test.ts` se adaptó a leer `content/cv/es.json` y `en.json` en vez del
agregado. No se quitó ninguna aserción: son las mismas sobre el documento que de
verdad se edita.

---

## 7 · Evidencia de gates

| Comando | Exit |
|---|---|
| `pnpm install --frozen-lockfile` (para tener node_modules) | 0 |
| `node --test --experimental-strip-types pruebas/cv*.test.ts` | 0 (70 pruebas de CV: `cv-contrato`, `cv.test`, `cv-datos` y `cv-workflow`; hoy el mismo glob suma además `cv-tex`, de CV-07) |
| `pnpm exec vue-tsc --build --force` | 0 |
| `nix develop -c just ci` | 0 |
| `git diff --check` | 0 |

Mutaciones demostradas (copias en memoria, nunca archivos reales): clave
obligatoria borrada, `codigo` cambiado, slug duplicado, hash/estado/proveedor
inválidos y ausencia de `en.json`. Todas ponen rojo un caso concreto.

---

## 8 · Limitaciones conocidas

- **Granularidad gruesa:** una unidad es una sección entera; cambiar una coma en
  `es.experiencia` invalida el hash de toda la sección. Es suficiente para el
  lock inicial; CV-15 decide granularidad fina, glosario y revisión humana.
- **Sin lógica incremental:** no se detecta qué cambió entre dos versiones ni se
  reutiliza traducción por similitud. Solo estructura, siembra y validación.
- **La ventana del agregado depende de `verificacion/recorrido.mjs`**, el último
  consumidor. El panel ya escribe los dos idiomas y el agregado en el mismo
  commit (CV-04) y lo hace con comprobación de concurrencia (CV-05); la prueba de
  igualdad detecta cualquier desfase, pero no puede impedirlo.
- **La paridad ES/EN es una prueba del documento completo**, no del validador de
  un idioma: cada archivo se valida contra su propio contrato y su `codigo`.
- **Colisión de hash por unidad:** el script aborta si dos unidades tienen el
  mismo `hashEs`; resolverlo (fusionar o subir la granularidad) es CV-15.
