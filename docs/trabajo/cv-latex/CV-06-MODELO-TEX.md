# CV-06 · Modelo de documento y generador TeX para ES

- **Issue:** #42 · CV-06
- **Rama:** `cv/CV-06-modelo-tex` · **PR →** `feature/cv-latex`
- **Worktree:** `/home/enerby/Github_Proyectos/MyCode/Rust_Proyects/enerby.dev-worktrees/cv-latex/CV-06`
- **Base:** `a5865213a454ded023e29cd48edcd83b3281a565` (`feature/cv-latex` con CV-02 y CV-03 integrados)
- **Modelo dev/eval:** `subq/subq-savant-1.4` (SubQ Savant 1.4)
- **Gate:** G2

Este documento registra lo construido y lo medido. Los comandos y sus códigos de
salida están abajo; lo que no se pudo ejecutar se dice en «Limitaciones» en vez de
afirmarse.

---

## 1 · Qué se construyó

| Archivo | Papel |
|---|---|
| `app/cv/modelo.ts` | Vista normalizada del CV por idioma + clasificación de cobertura del esquema |
| `app/cv/tex.ts` | Generador del `.tex` completo, determinista y con escape de todo dato |
| `verificacion/cv-tex.mjs` | CLI: genera, comprueba cobertura y compara con el golden |
| `pruebas/cv-tex.test.ts` | 16 pruebas puras: determinismo, golden, cobertura, errores, escape |
| `pruebas/fixtures/cv/es.tex` | Golden del documento ES |
| `justfile` | Receta `cv-tex` (el flujo del puerto 8099, `just cv`, no se tocó) |

## 2 · El modelo (`app/cv/modelo.ts`)

`construirModelo(cv, catalogo)` es una función pura: no lee archivos, no sale a la
red y no mira el reloj. Recibe el CV ya validado y el catálogo de proyectos, y
devuelve:

- `idioma`, `titular` y `contacto` (cabecera; el contacto sale de `perfil.ts`).
- `rotulos`: los textos que no pertenecen a una sección (hoy, `stack`).
- `secciones`: unión discriminada, en el orden del documento impreso:
  perfil → destacados → experiencia → habilidades → blandas → formación →
  cursos → idiomas → adicional.

Reglas que aplica:

- **Destacados**: cada `slug` se resuelve contra el catálogo. Si no existe, se
  lanza `CV_TEX_PROYECTO_AUSENTE` con el slug y su índice; **no** se filtra en
  silencio como hace la hoja web. Si la categoría del proyecto no tiene rótulo en
  `etiquetas.categorias`, se lanza `CV_TEX_CATEGORIA_SIN_ROTULO` en vez de
  dejarlo fuera del documento.
- **Agrupación por categoría**: mismo criterio que `/cv` (`HojaCV.vue`): el orden
  es el de las claves de `etiquetas.categorias` y un grupo vacío no se pinta.
- **Secciones vacías**: no se incluyen. `cursos` es opcional en el contrato;
  ausente y `[]` producen el mismo documento sin la sección.

### Por qué el catálogo entra por parámetro

`app/data/proyectos.ts` importa `content/proyectos.json` sin atributo de
importación. Vite lo resuelve; Node no. Medido en este worktree:

```text
$ node --experimental-strip-types -e "import('./app/data/proyectos.ts')..."
FALLO ERR_IMPORT_ATTRIBUTE_MISSING
Module ".../content/proyectos.json" needs an import attribute of "type: json"
```

Como el CLI y las pruebas corren en Node, `construirModelo` recibe el catálogo:
la app puede pasar `proyectos` de `proyectos.ts` tal cual, y el CLI carga el
mismo JSON y lo filtra con el MISMO contrato (`esProyecto`). El tipo `Proyecto`
viene de `proyectos.ts`, así que la proyección (nombre, año, repo, demo, stack,
categoría) no se duplica. No se tocó `app/data/proyectos.ts`.

## 3 · Cobertura del esquema

`COBERTURA_CV` clasifica cada hoja del CV. «Hoja» es un valor que ya no se
recorre: un texto, un número, o una lista/objeto vacío. Las rutas de listas usan
`[]` (`destacados[].slug`). La comprobación recorre el JSON de verdad, no el
tipo: un campo que el panel añada mañana aparece aunque el esquema no lo conozca
(el validador lo conserva y avisa) y rompe el gate con
`CV_TEX_SIN_CLASIFICAR`.

Clases:

- **visible** — se imprime en el `.tex`.
- **estructura** — decide orden o resolución; no se imprime.
- **i18n** — texto de interfaz web que el documento en papel no pinta.
- **excluida** — dato descartado a propósito. Hoy no hay ninguno: no se tira
  nada en silencio.

Resumen medido sobre `content/cv/es.json`:

```text
visible=32  estructura=2  i18n=12  excluida=0
```

Las 46 rutas únicas (el CLI las imprime en cada corrida). Los 12 `i18n` son
`descargar`, `volver`, `verboVolver`, `otroIdioma`, `otroIdiomaRuta` y las 7 claves
de `nombresVolver`; los 2 `estructura`, `codigo` y `destacados[].slug`.
`etiquetas.nombresVolver.*` es el único patrón abierto: es un registro ruta →
texto de navegación, abierto por diseño según `cv-esquema.ts`.

## 4 · El generador (`app/cv/tex.ts`)

`generarTeX(modelo)` devuelve el documento completo: `article` a 11 pt A4,
`fontspec` con las cuatro fuentes vendorizadas de `content/cv/fuentes/` por ruta
relativa (el `.tex` vive en `build/cv/`, así que `../../content/cv/fuentes/`
resuelve a la raíz), y las secciones del modelo. La plantilla es mínima a
propósito: geometría, colores, cortes de página y metadatos son CV-07.

**Escape.** Todo dato pasa por `escaparTeX` antes de entrar en la plantilla:
`\ { } $ & # % _ ^ ~` se sustituyen por comandos de texto de LaTeX base. Es una
sola pasada sobre el mapa (encadenar `replace` volvería a escapar las llaves que
introduce la sustitución del backslash). CV-08 endurece el resto: Unicode,
controles, NUL, bidi y URLs. Hoy el ÚNICO valor interpolado sin `escaparTeX` es
`modelo.idioma` en un comentario, y el contrato lo restringe a `es|en`.

**Determinismo.** Sin fecha, sin entorno y sin aleatoriedad: mismo modelo, mismo
texto. Lo comprueban la prueba de dos corridas y el golden.

## 5 · CLI y receta

```bash
# Generar y comprobar cobertura + golden
node --experimental-strip-types verificacion/cv-tex.mjs \
  --idioma es --salida build/cv/es.tex --check

# Lo mismo, por la receta (dentro del toolchain del flake)
nix develop -c just cv-tex

# Regenerar el golden cuando el cambio es intencionado
node --experimental-strip-types verificacion/cv-tex.mjs \
  --idioma es --salida build/cv/es.tex --actualizar-golden
```

Errores nombrados: `CV_TEX_IDIOMA_INVALIDO`, `CV_TEX_IDIOMA_NO_SOPORTADO` (EN es
CV-09), `CV_TEX_PROYECTO_AUSENTE`, `CV_TEX_CATEGORIA_SIN_ROTULO`,
`CV_TEX_SIN_CLASIFICAR`, `CV_TEX_CLASIFICACION_AMBIGUA`, `CV_TEX_GOLDEN_DIFIERE`.

La cobertura se comprueba ANTES de escribir: un campo sin clasificar no genera
salida.

## 6 · Compilación

Con la caché del bundle preparada en este worktree, el `.tex` generado compila
con Tectonic sin red:

```text
$ nix develop -c bash -c 'cd build/cv && XDG_CACHE_HOME=$PWD/../../.cache \
    tectonic --only-cached es.tex'
note: using only cached resource files
note: Running TeX ...
note: Running xdvipdfmx ...
note: Writing `es.pdf` (40.724609375 KiB)
# exit 0
```

Sin overfull tras añadir `\emergencystretch=3em` (la partición en español llega
con `babel` en CV-07). Las fuentes del CV se embeben; el PDF es un artefacto de
`build/` no versionado.

## 7 · Mutaciones

| Mutación | Cómo | Resultado medido |
|---|---|---|
| Quitar una sección del generador | `case 'idiomas':` sin cuerpo en `tex.ts` | `just cv-tex` **exit 1** · `CV_TEX_GOLDEN_DIFIERE`, primera diferencia línea 123 |
| Campo nuevo sin clasificar | `cv.campoNuevo = 'x'` en memoria y `revisarCobertura` | **exit 1** · `CV_TEX_SIN_CLASIFICAR campoNuevo` |
| Cambiar el orden de destacados | intercambiar los dos primeros y comparar con el golden | **difiere** · `GOLDEN DIFIERE (bien)` |
| Idioma inválido | `--idioma fr` | **exit 1** · `CV_TEX_IDIOMA_INVALIDO: «fr» no es un idioma del CV` |

Las tres primeras están además como pruebas en `pruebas/cv-tex.test.ts`; el
idioma inválido se prueba lanzando el CLI de verdad.

## 8 · Gates

| Gate | Comando | Exit |
|---|---|---|
| Pruebas del issue | `node --test --experimental-strip-types pruebas/cv-tex.test.ts` | 0 (16 pruebas) |
| Receta | `nix develop -c just cv-tex` | 0 |
| Compilación | `tectonic --only-cached es.tex` | 0 |
| Gate completo | `nix develop -c just ci` | 0 |
| Formato | `nix develop -c biome check app/cv verificacion/cv-tex.mjs pruebas/cv-tex.test.ts` | 0 |
| Diff limpio | `git diff --check` | 0 |

## 9 · Limitaciones

- **El catálogo no se importa de `app/data/proyectos.ts` en Node** por el
  atributo de importación del JSON (medido arriba). La app puede pasarlo; el CLI
  lo carga del mismo archivo y lo filtra con el mismo contrato.
- **El escape es el mínimo**: CV-08 añade normalización Unicode, rechazo de
  controles/bidi, lista blanca de esquemas y `--untrusted`. Aquí solo se
  neutraliza la sintaxis TeX.
- **La plantilla es mínima**: CV-07 hace el sistema visual completo (geometría,
  tipografía, colores, cortes, metadatos). Aquí solo compila.
- **Solo ES**: el generador EN y la paridad estructural son CV-09. `--idioma en`
  falla a propósito con `CV_TEX_IDIOMA_NO_SOPORTADO`.
- **La cobertura recorre los datos, no el tipo**: un campo que exista solo en el
  tipo y en ningún JSON no se puede ver desde aquí; de eso se encarga `vue-tsc`.
- **La cabecera usa `perfil.ubicacion`** (`Nuevo Laredo, México · remoto`) y no
  la cadena fijada en `contactoCV` de `cv.ts`; CV-04 localiza esa cadena y esta
  pasa a ser la única. `cv.ts` no se puede cargar en Node por los mismos imports
  de JSON.
- **No se compila con `--untrusted`**: es CV-08.