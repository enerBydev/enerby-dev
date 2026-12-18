# CV-10 · Compilación hermética y lock de frescura

Rama `cv/CV-10-lock` · base `7ee8ec3` (CV-09) · gate G2.

## 1 · Qué se construye

Los PDF del CV se compilan con Tectonic a un directorio temporal y solo se
promueven a `public/cv/` si la verificación del lock pasa. La frescura deja de
medirse por fechas de commit: se mide por **contenido**.

```
contenido ──► proyecciones ──► hashes de ENTRADA ─┐
generador ──► hashes de archivo ──────────────────┤
fuentes ────► hashes de archivo ──────────────────┤
Tectonic ───► versión + bundle ───────────────────┴──► content/cv/lock.json (sección «pdf»)
                                                              │
compilación doble ──► PDF normalizado (qpdf) ──► sha256 ───────┤
                 └──► texto + páginas + cajas ──► semántico ───┘

just cv-lock-verificar: recomputa todo y compara, nombrando la unidad que falla.
build de Nuxt:        valida entradas y bytes de los PDF; aborta si algo no cuadra.
```

## 2 · El lock

La sección `pdf` se añade DENTRO de `content/cv/lock.json`, junto a las
entradas de traducción, que no se tocan. Es la decisión de la campaña: un solo
archivo de locks del CV. `verificacion/cv-pdf.mjs` reemplaza solo su sección.

```json
"pdf": {
  "version": 1,
  "algoritmo": "sha256",
  "epoch": 1735689600,
  "entorno": {
    "tectonic": "0.17.0",
    "bundle": "https://data1.fullyjustified.net/tlextras-2022.0r0.tar",
    "bundleDigest": "6ffe0558…",
    "herramientas": { "qpdf": "12.3.2", "mupdf": "1.27.2", "poppler": "26.06.0" }
  },
  "entradas": { "<unidad>": "<sha256>" , "…": "…" },
  "salidas": {
    "es": { "pdf": "<sha256>", "semantico": "<sha256>", "paginas": 3, "fecha": 1735689600 },
    "en": { "pdf": "<sha256>", "semantico": "<sha256>", "paginas": 3, "fecha": 1735689600 }
  }
}
```

### Entradas

| Unidad | Qué es | Cómo se hashea |
|---|---|---|
| `content/cv/es.json`, `en.json` | El contenido del CV | JSON canónico |
| `content/cv/traduccion.lock.json` | Procedencia de la traducción | JSON canónico |
| `proyeccion:proyectos.json` | Las fichas que el CV destaca, con los campos que imprime | JSON canónico de la proyección |
| `proyeccion:perfil.ts` | Lo que la cabecera toma de `perfil.ts` (nombre, correo, teléfono, enlaces, sitio) | JSON canónico de la proyección |
| `app/cv/{modelo,plantilla,tex,tex-escape}.ts` | El generador | bytes |
| `content/cv/fuentes/*.ttf` | Las fuentes vendorizadas | bytes |
| `tectonic:version`, `tectonic:bundle` | El motor y su bundle | hash del valor declarado |

Las proyecciones son deliberadamente parciales: un proyecto que el CV no
destaca puede cambiar su resumen sin invalidar el PDF; el teléfono que sí se
imprime, no. Un JSON reformateado o con las claves en otro orden tiene el MISMO
valor canónico y por tanto el mismo hash: `touch` no invalida nada.

Política/glosario: hoy no existe ninguno. `ENTRADAS_OPCIONALES` los incluiría si
aparecieran en `content/cv/glosario.json`, `app/cv/glosario.ts` o
`app/cv/traduccion/glosario.ts`; cuando CV-15 los cree, el lock se pondrá rojo
hasta regenerarlo, que es exactamente la señal.

### Salidas

Por idioma:

- `pdf`: SHA-256 del PDF **normalizado** con `qpdf --deterministic-id` (el /ID
  sale del contenido, no de la hora).
- `semantico`: SHA-256 de `{ idioma, páginas, texto extraído normalizado,
  cajas normalizadas }`. Las cajas salen de `mutool draw -F stext`, con líneas,
  bbox redondeado a 0,1 pt y el nombre del archivo descartado (mutool lo imprime
  dentro del XML y haría parecer distintas dos compilaciones idénticas).
- `paginas`: número de páginas.
- `fecha`: epoch leído del `CreationDate` del PDF. Es lo que ata el PDF al
  `epoch` del lock.

## 3 · SOURCE_DATE_EPOCH

`epoch` fijo: **1735689600** (2025-01-01T00:00:00Z). Tectonic lo usa como fecha
del documento, así que el mismo contenido da los mismos bytes.

El epoch lo manda el LOCK, no el proceso. `nix develop` fija su propio
`SOURCE_DATE_EPOCH=315532800` (1980-01-01) para sus builds; ese valor se ignora
porque no es una decisión sobre este documento. Cualquier otro valor sí se
compara y se rechaza si no coincide. Además, la fecha grabada DENTRO del PDF se
compara con `lock.epoch`: editar el epoch del lock pone rojo sin depender del
entorno.

## 4 · Determinismo

Medido en este issue, dos compilaciones de ES y EN en directorios distintos con
el mismo `SOURCE_DATE_EPOCH`:

- **PDF idénticos byte a byte** (sha256 igual) en los dos directorios, y también
  entre ejecuciones y con `TZ` distinto.
- Texto extraído y cajas normalizadas idénticos.

Por eso `generar` exige siempre la igualdad **semántica** y solo informa de la
igualdad de bytes: la primera es la promesa, la segunda se afirma cuando se
mide. Si otra versión de Tectonic o del bundle cambia los bytes sin cambiar el
documento, la salida semántica sigue valiendo y se conserva el PDF anterior.

Límites que quedan escritos:

- La salida semántica se mide con `mutool`/`pdftotext`; otra versión de las
  herramientas puede cambiar la extracción. Las versiones se registran en el
  entorno y `cv-lock-verificar` las compara.
- El bundle es el de Tectonic 0.17 del flake; `data1.fullyjustified.net` sirve
  los archivos bajo demanda. El lock fija su identidad (URL + digest de la caché)
  pero no versiona el bundle entero.
- La lista de archivos del bundle no se versiona: un clon limpio necesita un
  `--prefetch` con red antes de compilar sin red.

## 5 · Comandos

```bash
just cv-pdf              # compila (--only-cached), verifica y promueve si cambió
just cv-pdf --prefetch   # la primera vez, para llenar la caché del bundle
just cv-lock             # compila, verifica y REESCRIBE el lock (rebasa el entorno)
just cv-lock-verificar   # no compila: lock contra contenido, PDF y entorno
```

- `cv-pdf` compila ES y EN dos veces en directorios distintos, exige la misma
  salida semántica y construye el lock candidato. **Antes de promover** lo
  verifica. Si la salida semántica no cambió respecto del lock, conserva el PDF
  anterior y no reescribe nada: sin commit vacío.
- `cv-lock` es el mismo camino forzando la reescritura.
- `cv-lock-verificar` es el gate estricto: necesita el devShell (Tectonic, qpdf,
  mutool, poppler) y la caché del bundle.

## 6 · La verificación en el build de Nuxt

Cloudflare Pages ejecuta `pnpm install && pnpm run build`, no `just`. Por eso la
verificación vive en `modules/cv-lock.ts`, un módulo de build (server-side, cero
código cliente) registrado en `nuxt.config.ts`, que engancha `build:before` y
**tumba el build** con un mensaje que lista cada problema.

En el build se comprueba lo comprobable sin Tectonic:

- cada entrada de archivo (contenido, proyecciones, generador, fuentes);
- la coherencia interna entre `entorno` y los hashes `tectonic:*`;
- que los PDF de `public/cv` existan y sus bytes sean los del lock;
- que `epoch` coincida con la fecha declarada y con `SOURCE_DATE_EPOCH` si el
  proceso declara uno.

La salida semántica y el binario/bundle de Tectonic no se pueden recomputar ahí
(no hay mutool ni tectonic): el build imprime esos límites y los cubre
`just cv-lock-verificar`. No se finge que se midieron.

`NUXT_CV_LOCK_SALTAR=1` salta la comprobación **solo en desarrollo y solo fuera
de CI**. En un build de producción la variable se ignora.

## 7 · Pruebas y mutaciones

`pruebas/cv-lock.test.ts` (30 pruebas) trabaja sobre un árbol temporal copiado
del real y mutado. Verdes y rojos exigidos:

| Mutación | Resultado |
|---|---|
| Cambiar una palabra en `es.json` | rojo, nombra `content/cv/es.json` |
| Reformatear/reordenar un JSON o `touch` | verde |
| Reformatear el lock entero | verde |
| Un byte del PDF | rojo, nombra el PDF |
| PDF ausente | rojo |
| Un byte de una fuente | rojo, nombra la fuente |
| Cambiar el generador | rojo, nombra el archivo |
| Cambiar el stack de un destacado referenciado | proyección distinta (rojo) |
| Cambiar el stack de un proyecto no destacado | proyección igual (verde) |
| Cambiar el teléfono del perfil | proyección distinta (rojo) |
| Cambiar el alias del perfil | proyección igual (verde) |
| Cambiar el bundle o su digest en el lock | rojo (`tectonic:bundle`) |
| Quitar una entrada del lock | rojo, nombra la unidad |
| Epoch del lock distinto de la fecha del PDF | rojo |
| `SOURCE_DATE_EPOCH` distinto del lock | rojo |
| Lock sin sección `pdf` | rojo |
| Segunda escritura del lock | sin diff |
| Módulo de Nuxt con lock roto | el build cae |
| Módulo de Nuxt en producción/CI con la variable de salto | NO se salta |

## 8 · Archivos de este issue

- `content/cv/lock.json` · sección `pdf` (las entradas de traducción no se tocan).
- `modules/cv-lock.ts` · el hook de build.
- `modules/cv-lock/frescura.ts` · hashes, proyecciones, lock y comparación.
- `modules/cv-lock/nodo.d.ts` · lo mínimo de Node que el proyecto no tipa.
- `verificacion/cv-pdf.mjs` · compilación, medición, promoción y verificación.
- `pruebas/cv-lock.test.ts` · la matriz de arriba.
- `justfile` · `cv-pdf`, `cv-lock`, `cv-lock-verificar`.
- `nuxt.config.ts` · registro del módulo.
- `public/cv/enerby-cv-{es,en}.pdf` · los PDF promovidos por la verificación.
- `docs/trabajo/cv-latex/CV-10-LOCK.md` · este documento.

`SEGUIMIENTO.md` no se toca: lo gestiona el orquestador.
