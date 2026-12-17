# CV-04 · Migración de consumidores al contrato v2

**Rama:** `cv/CV-04-consumidores` · **Base:** `a586521` (incluye CV-02/CV-03) · **Gate:** G1

Los datos del CV ya vivían en `content/cv/es.json` y `content/cv/en.json` desde
CV-03, pero varios consumidores seguían leyendo el agregado `content/cv.json`.
Aquí se migran todos los que puede migrar este issue y se cierra el trato del
panel: **carga por archivo, publica los dos idiomas y regenera el agregado**.

## 1 · Quién lee qué

| Consumidor | Antes | Ahora |
|---|---|---|
| `app/pages/cv/index.vue` | `cvEs` | igual (`content/cv/es.json`) |
| `app/pages/cv/en.vue` | `cvEn` | igual (`content/cv/en.json`) |
| `app/components/HojaCV.vue` | `CV` + ubicación fija en español | `CV` + `contactoCV.ubicacion[cv.codigo]` |
| `app/pages/panel.vue` | `cv: { es, en }` del agregado | el mismo par, servido por archivo; EN sigue editable |
| `server/routes/panel/api/contenido.get.ts` | `cvCrudo` = agregado | `cvCrudo` = `{ es, en }` crudos de los dos archivos |
| `server/routes/panel/api/publicar.post.ts` | escribía `content/cv.json` | escribe `es.json`, `en.json` y el agregado exacto, en un commit |
| `verificacion/cableado.mjs` | comparaba el agregado | compara cada documento con su archivo; añade casos de cuerpo parcial |
| `verificacion/recorrido.mjs` | agregado | **sin cambios** (lo migra INFRA-01 en paralelo) |

`app/data/cv.ts` ya no importa `content/cv.json`. `cvCrudo` se arma con los dos
documentos crudos importados de sus archivos, no con el agregado.

`app/pages/panel.vue` no necesitó cambios: el contrato HTTP sigue siendo
`{ es, en }` y EN sigue editable (dejarlo de solo lectura es CV-16).
`server/utils/panel.ts` tampoco: el commit de varios archivos ya existía.

## 2 · El panel

`GET /panel/api/contenido` devuelve `{ proyectos, cv: { es, en } }` con cada
documento **tal cual** (el validador conserva las claves desconocidas; no
reconstruye campo a campo).

`POST /panel/api/publicar` con `cv`:

1. Exige que el cuerpo sea **exactamente** `{ es, en }`. Un cuerpo con solo ES no
   puede borrar EN: se rechaza con 400 (`leerParDeIdiomasCV`).
2. Valida los dos documentos con el **mismo esquema runtime** que usa la app al
   cargar (`cargarCV`), no con una copia más floja.
3. Mantiene los cruces que el esquema de un idioma no puede ver: los dos idiomas
   destacan los mismos proyectos y tienen los mismos cursos, y ningún destacado
   apunta a un proyecto inexistente.
4. Escribe **tres archivos en el mismo commit**: `content/cv/es.json`,
   `content/cv/en.json` y `content/cv.json` = `{ es, en }` exacto.
5. Desde CV-05 la rama de destino es `develop`, no `main`: el commit llega al
   despliegue de esa rama y **no cambia producción hasta el release**. La
   publicación además exige `baseSha` y las huellas de lo leído, y responde 409
   si la rama o un archivo se movieron mientras editabas.

La serialización del agregado vive en una sola función (`serializarAgregadoCV`,
en `app/data/cv-esquema.ts`) que usan el script de mantenimiento y el panel: no
pueden divergir en un espacio ni en el orden de claves.

## 3 · La ventana de compatibilidad

`content/cv.json` **sigue existiendo** en CV-04. Lo único que queda leyéndolo es
`verificacion/recorrido.mjs` (para saber si hay cursos), y ese archivo es de
INFRA-01 en esta misma campaña. Retirarlo aquí rompería un gate ajeno en
silencio. El agregado se mantiene exacto con `verificacion/cv-datos.ts agregar`,
y una prueba exige que sea `{ es, en }` byte a byte.

## 4 · `cv-datos verificar` ya no declara válido un lock viejo

La validación era estructural. Un lock con la forma correcta y los hashes de hace
tres ediciones pasaba como «válido». Ahora, después de validar la estructura,
`verificar` recomputa los hashes de cada unidad contra los dos documentos
(`problemasDeLocksCV`) y sale con 1 nombrando cada unidad desfasada, con el
comando para regenerarlo. También detecta unidades que faltan, que sobran, y que
los dos locks no coincidan entre sí.

## 5 · Evidencia de gates

| Comando | Exit |
|---|---|
| `pnpm install --frozen-lockfile` | 0 |
| `node --test --experimental-strip-types pruebas/cv*.test.ts` | 0 (70 pruebas) |
| `pnpm exec vue-tsc --build --force` | 0 |
| `nix develop -c just ci` | 0 |
| `nix develop -c just cableado` | **bloqueado por infraestructura** (ver §7) |
| `nix develop -c just build` | 0 |
| `git diff --check` | 0 |
| `node --experimental-strip-types verificacion/cv-datos.ts verificar` | 0 |

## 6 · Mutaciones (en copia, nunca sobre los archivos reales)

| Mutación | Qué se puso rojo |
|---|---|
| lock con un `hashEn` cambiado | `cv-datos verificar` sale 1: «lock obsoleto» |
| `es.json` editado + agregado resincronizado | `cv-datos verificar` sale 1 y nombra `es.titular` |
| agregado alterado | `cv-datos verificar` sale 1: «NO coincide con {es,en}» |
| `problemasDeLocksCV` anulado en la copia | 2 pruebas de `cv-datos.test.ts` en rojo |
| `validarIdiomaCV` anulado en la copia | 6 pruebas de `cv-contrato.test.ts` en rojo |
| cuerpo del panel con solo ES / solo EN / un tercer idioma | `leerParDeIdiomasCV` lo rechaza (prueba) |
| EN con un destacado menos que ES | `problemasDeParejaCV` lo nombra; el panel responde 400 |

## 7 · Limitaciones

- **La primera corrida de `just ci` murió con SIGSEGV en `nuxt build`** (señal 11,
  con la máquina al límite de memoria). El `build` suelto y la segunda corrida
  completa salieron 0: se anota porque un gate que falla una vez y pasa a la
  siguiente hay que decirlo, no reintentarlo en silencio.
- **`just cableado` no se pudo ejecutar en este sandbox.** Wrangler 4.94 arranca
  workerd (el puerto 8788 escucha) pero ninguna petición recibe respuesta, ni
  siquiera un asset estático, y wrangler ya no imprime `Ready on http`. Las dos
  cosas son del entorno y del wrangler del flake, no de este cambio: el mismo
  fallo ocurre sin tocar los archivos. Los casos nuevos del cableado están
  escritos pero no se declaran verdes.
- El panel sigue usando `CV` como tipo de lo que edita: la frontera HTTP es una
  aserción de tipos, y quien valida de verdad es `cargarCV` en el servidor.
- EN sigue siendo editable en el panel; hacerlo de solo lectura es CV-16.
