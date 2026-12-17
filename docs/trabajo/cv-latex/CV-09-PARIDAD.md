# CV-09 · Generador EN y paridad estructural

- **Issue:** #45
- **Rama:** `cv/CV-09-generador-en` → `feature/cv-latex`
- **Base:** `a92e0f96bd418d001bf17cb4afd6ee4ffbd7f868` (CV-08 integrado)
- **Modelo:** SubQ Savant 1.4
- **Depende de:** CV-07 (plantilla), CV-08 (seguridad TeX)

## 1 · Qué se hizo

El generador TeX ya no está atado al español: el modelo se construye con el CV
del idioma pedido y el CLI `cv-tex` acepta `--idioma es` y `--idioma en`. El
documento EN se genera con el MISMO generador y la MISMA plantilla; lo único que
cambia por idioma son los datos (rótulos curados de `content/cv/en.json`, prosa,
periodos y lugares), `babel english` y `pdflang={en-US}`.

No se traduce nada con MT: el contenido EN ya existe escrito a mano en
`content/cv/en.json`. Lo que hace este trabajo es impedir que los dos
documentos se separen en silencio.

Archivos:

| Archivo | Cambio |
| --- | --- |
| `app/cv/modelo.ts` | `contactoDesdePerfil(idioma)`, `UBICACION_CV`, `revisarParidad` |
| `app/cv/tex.ts` | la línea «Regenerar» nombra la receta del idioma |
| `verificacion/cv-tex.mjs` | acepta `--idioma en`; la paridad ES/EN es obligatoria antes de escribir |
| `pruebas/cv-tex.test.ts` | golden EN, paridad y sus mutaciones, ubicación y periodos |
| `pruebas/cv-tex-pdf.mjs` | el caso EN deja de llamarse «fixture» |
| `pruebas/fixtures/cv/en.tex` | golden EN (nuevo) |
| `pruebas/fixtures/cv/es.tex` | golden ES actualizado por la ubicación de la cabecera |
| `justfile` | receta `cv-tex-en` (la `cv-tex` de ES no se toca) |

## 2 · Política de ubicación

Hay dos ubicaciones y no son la misma cosa:

1. **Cabecera de contacto.** Sale de `contactoCV.ubicacion` de
   `app/data/cv.ts`, que está localizada por idioma
   (`Nuevo Laredo, Tamaulipas, México` / `Nuevo Laredo, Tamaulipas, Mexico`).
   El generador corre en Node y `cv.ts` no se puede importar allí (importa los
   JSON del CV sin atributo de importación), así que `app/cv/modelo.ts` guarda
   la MISMA cadena en `UBICACION_CV`. `pruebas/cv-tex.test.ts` lee el fuente de
   `cv.ts` y exige que las dos copias no diverjan: la duplicación está vigilada,
   no confiada.
   Antes de este trabajo la cabecera usaba `perfil.ubicacion`
   (`Nuevo Laredo, México · remoto`), que no distingue idioma y dejaba «remoto»
   en español en el CV inglés.

2. **Lugar de cada entrada.** `experiencia[].lugar` se copia TAL CUAL del JSON
   del idioma. No se parsea ni se reordena: el contenido curado ya escribe
   `Nuevo Laredo, Tamaulipas (Remoto / Presencial)` o
   `Nuevo Laredo, Tamaulipas (Remote / On-site)`.

## 3 · Política de fechas y periodos

- `experiencia[].periodo`, `formacion[].periodo` y `cursos[].periodo` se
  **copian literales** del JSON de cada idioma. No hay parseo de fechas ni
  formateo por locale: el generador no sabe qué es un mes y no lo inventa.
- El idioma del periodo es responsabilidad del contenido curado
  (`ENE 2025 – Actualidad` vs `Jan 2025 – Present`). Una prueba comprueba que
  el documento EN no contiene los periodos del ES y sí los suyos, para que
  «copiar literal» no se convierta en «copiar el otro idioma».
- El año de un destacado (`anio`) viene del catálogo de proyectos y es el
  mismo en los dos idiomas: es un dato del proyecto, no del CV.

## 4 · Reglas de paridad

`revisarParidad(es, en, catalogo)` devuelve TODOS los problemas con el código
`CV_TEX_PARIDAD` y un `aspecto`:

| Aspecto | Qué exige |
| --- | --- |
| `secciones` | los mismos tipos de sección y en el mismo orden |
| `destacados` | los mismos slugs en el mismo orden |
| `categorias` | los mismos grupos de categoría en el mismo orden |
| `destacados.lineas` | las mismas viñetas por destacado |
| `experiencia` | el mismo número de puestos |
| `experiencia[i].puntos` | las mismas viñetas por puesto |
| `experiencia[i].tecnologias` | la línea técnica está en los dos o en ninguno |
| `habilidades` | el mismo número de grupos |
| `habilidades[i].lineas` | las mismas líneas por grupo |
| `blandas`, `formacion`, `cursos`, `idiomas`, `adicional` | la misma longitud de lista |
| `etiquetas.claves` | las mismas claves (recursivas) de `etiquetas` |
| `etiquetas.idioma` | ningún rótulo EN es el texto de uno de ES |
| `prosa` | ninguna prosa EN es idéntica a la ES |

El CLI ejecuta la paridad SIEMPRE, antes de escribir el `.tex`: un documento que
no cuenta lo mismo que el otro idioma no se genera, aunque el pedido esté bien
formado. El error de idioma inválido sigue siendo nombrado:
`CV_TEX_IDIOMA_INVALIDO` (`--idioma fr`) y no escribe salida.

### Lista blanca de rótulos

Solo dos rótulos pueden coincidir entre idiomas:

- `Stack` — término técnico que se escribe igual en los dos documentos.
- `Español` — nombre propio del idioma, tal como se ofrece el enlace al otro
  idioma dentro del CV inglés.

Cualquier otra coincidencia se considera una traducción pendiente. La lista vive
en `ROTULOS_PERMITIDOS` (`app/cv/modelo.ts`) y una coincidencia nueva obliga a
justificarla ahí.

### Qué NO se compara como prosa

Nombres propios, organizaciones, centros, emisores, periodos, lugares y listas
de tecnologías («SeCe», «CONALEP Nuevo Laredo», «Rust · Tokio · Axum») se
escriben igual en los dos idiomas legítimamente. La prosa que se compara es la
que alguien tuvo que escribir dos veces: titular, resumen, viñetas, roles,
títulos de grupo, habilidades blandas, notas de formación, idiomas y filas
adicionales.

## 5 · Gate y resultados

| Comando | Resultado |
| --- | --- |
| `node --test --experimental-strip-types pruebas/cv-tex.test.ts` | 61 pruebas, 0 fallos |
| `just cv-tex` (ES) | golden OK · paridad ES/EN OK |
| `just cv-tex-en` (EN) | golden OK · paridad ES/EN OK |
| `just cv-tex-pdf` | ES y EN: 3 páginas, A4, fuentes embebidas, qpdf OK, sin Missing character ni Overfull, sin spans blancos, texto dentro de página, 8 secciones en orden; mutaciones OK |
| `just ci` | verde (0): lint, tipos, pruebas, secretos, build, teléfono, metadatos y audit |

El EN compila con Tectonic 0.17.0 (`--untrusted --only-cached`) y su texto se
extrae con `pdftotext`: el orden de las 8 secciones es el del modelo.

## 6 · Mutaciones medidas (en memoria, nunca sobre el archivo)

| Mutación | Resultado |
| --- | --- |
| quitar un destacado EN | rojo en `destacados` (y `categorias` si desaparece el grupo) |
| quitar una viñeta EN | rojo en `destacados.lineas` |
| poner un rótulo ES en EN | rojo en `etiquetas.idioma` |
| igualar el resumen EN al ES | rojo en `prosa` |
| quitar una línea de habilidades EN | rojo en `habilidades[0].lineas` |
| quitar una etiqueta EN | rojo en `etiquetas.claves` |
| `--idioma fr` | `CV_TEX_IDIOMA_INVALIDO`, exit ≠ 0, sin escribir `.tex` |

## 7 · Limitaciones

- La ubicación de la cabecera está duplicada de `cv.ts` porque `cv.ts` no se
  puede importar desde Node. La prueba de sincronía la protege, pero una
  refactorización futura debería unificarla (mover el registro a un módulo sin
  imports de JSON).
- La detección de un rótulo español «parecido» pero no idéntico al de ES no es
  completa: se detecta la copia exacta y las claves que faltan. Un texto español
  nuevo, distinto del de ES y no presente en la lista de ES, solo lo vería una
  revisión humana o un detector de idioma.
- La igualdad de prosa se comprueba campo a campo del mismo índice. Reordenar
  dos puestos a la vez que se traducen no lo detecta la paridad; el golden y el
  diff del documento sí.
- `CV_TEX_IDIOMA_NO_SOPORTADO` desaparece del modelo: ya no hay idioma del CV
  no soportado. Los documentos históricos CV-06/CV-07 lo mencionan como estado
  de su momento.
