# CV-11 · Verificador PDF/ATS y paridad web/PDF

- **Issue:** #47
- **Rama:** `cv/CV-11-ats` → `feature/cv-latex`
- **Base:** `c6887e096de3082307b106048d52eb5c9bc30464` (CV-10 integrado)
- **Modelo:** SubQ Savant 1.4
- **Depende de:** CV-10 (compilación hermética y lock)

## 1 · Qué se construyó

Un verificador que mide el PDF que descarga un reclutador con los mismos ojos que
un ATS, y que además lo compara con la web que lo originó:

| Archivo | Qué es |
| --- | --- |
| `verificacion/cv-ats.mjs` | El verificador. CLI (`just cv-ats`) y biblioteca (`verificarPDF`, `revisarParidad`, `textoDeHTML`, `seccionesEsperadas`). |
| `pruebas/cv-ats.test.ts` | 24 pruebas: caso base, un caso negativo por comprobación, paridad y helpers. |
| `pruebas/fixtures/cv-ats/pdf-sintetico.ts` | Constructor de PDFs sintéticos: fuente embebida real, texto con posición/tamaño/color, anotaciones, imagen, metadatos. |
| `justfile` | Receta `cv-ats` (solo se añadió; ninguna otra receta cambió). |

No se toca `content/cv/*`, el generador TeX, el panel, el servidor ni
`recorrido.mjs`. El PDF y el JSON son la ENTRADA: si el verificador los encuentra
mal, los enseña, no los arregla por su cuenta.

## 2 · Las comprobaciones

Cada fila es un código estable que una prueba puede exigir por nombre
(`CODIGOS`), con la herramienta que lo mide y el caso negativo que lo pone rojo.

| Código | Qué exige | Fuente | Caso negativo |
| --- | --- | --- | --- |
| `paginas` | 1–4 páginas, aviso si > 3, y el número del lock si existe | `pdfinfo`, `mutool stext` | 5 páginas |
| `a4` | 595,28 × 841,89 pt en TODAS las páginas | `mutool stext` / `pdftotext -bbox` | tamaño Carta |
| `estructura` | `qpdf --check` sin errores y `qpdf --json` legible | qpdf | startxref corrupto |
| `fuentes` | todas embebidas, ninguna Type 3, todas con ToUnicode | `pdffonts` | Helvetica base 14 · Type 3 |
| `metadatos` | Title, Author, Subject y `/Lang` BCP 47 que corresponde al idioma | `pdfinfo`, `qpdf --json` | sin `/Lang` |
| `secciones` | los rótulos del modelo, todos y en orden | `pdftotext -raw` | sección al revés |
| `extractores` | `-raw`, `-layout` y `mutool` leen lo mismo y en el mismo orden | los tres | flujo y posición en desacuerdo |
| `contacto` | nombre, correo, teléfono, ubicación y enlaces en los tres extractores | los tres | teléfono ausente |
| `cobertura` | cada hoja visible del JSON aparece en el texto; estructura/i18n se justifican | `COBERTURA_CV` de `app/cv/modelo.ts` | PDF vacío |
| `texto-invisible` | nada < 6 pt, casi blanco, transparente, fuera de MediaBox, solapado o duplicado | `mutool stext`, `pdftotext -bbox`, `mutool trace` | texto blanco · transparente (alfa) · 4 pt · fuera · viñeta duplicada |
| `imagenes` | cero imágenes: un ATS no las lee | `qpdf --json` | imagen en la página |
| `uris` | solo http, https o mailto; sin acciones JavaScript | `qpdf --json` | `javascript:alert(1)` |
| `keywords` | cada keyword de metadatos aparece en el texto visible | `pdfinfo` + texto | `Kubernetes` que no está |
| `telefono-html` | el teléfono NO está en el HTML indexable | `dist/` | teléfono inyectado en la hoja |
| `paridad` | secciones, hojas visibles y tokens: el PDF no dice nada que la web no diga | `dist/cv/**` | sección o viñeta que la web no tiene |

Un PDF vacío no puede estar verde en `secciones`, `contacto` ni `cobertura`, y
por eso su prueba exige exactamente esos tres códigos: es el conjunto mínimo
posible de un documento sin texto. El resto (A4, metadatos, fuentes, URIs) está
vacío y honestamente en verde.

## 3 · Por qué `mutool trace` además de `stext` y `-bbox`

Medido con los fixtures sintéticos: `pdftotext -bbox` y `mutool stext` **tiran**
el texto que no cabe en la página y **funden** el que se dibuja dos veces en la
misma posición. Son extractores de texto: su trabajo es devolver texto legible,
no todo lo dibujado. Un verificador que solo mira lo extraído no puede ver un
texto recortado ni una viñeta duplicada, que es justo lo que un ATS sufre.

`mutool draw -F trace` sí registra cada glifo dibujado con su matriz, así que:

- el texto fuera de la caja de la página se detecta ahí (x=650 en un A4);
- los glifos repetidos en la misma posición también;
- sus coordenadas se pasan a espacio de página aplicando la matriz del
  `fill_text` (`1 0 0 -1 e f`), porque los `<g>` vienen en espacio de texto.

Las tres fuentes de cajas se usan: `stext` para tamaño/color/líneas,
`-bbox` para palabras y `trace` para lo que los dos anteriores no ven.

## 4 · Cobertura campo a campo

Se recorre `content/cv/<idioma>.json` con `hojasDeCV` y se clasifica cada hoja
con la MISMA tabla `COBERTURA_CV` que usa el generador TeX:

- **visible** → tiene que aparecer en el texto extraído (normalizado: NFC, sin
  guiones blandos, espacios colapsados, para que una línea envuelta case).
- **estructura / i18n** → se omite con la justificación que ya declara la tabla
  (el idioma no se imprime, la navegación web no pinta en el papel).
- **sin clasificar o ambigua** → rojo, nombrando la ruta.

Una sección que el documento omite por estar vacía no se exige: `etiquetas.cursos`
solo se comprueba si `cursos` tiene elementos (el modelo omite la sección entera
cuando está vacía). Hoy: 107 hojas visibles, 4 de estructura, 12 de i18n y 2
omitidas, por idioma.

## 5 · Paridad web/PDF y diferencias permitidas

Se normaliza el texto de `/cv` y `/cv/en` prerenderizados (`dist/`) y el del PDF,
y se compara. La web se lee de `<article id="hoja">`, que es la hoja del CV; si no
existiera, de `<main>`; si tampoco, del documento sin `nav/header/footer`.

Diferencias **permitidas**, documentadas y no supuestas:

| Diferencia | Dirección | Por qué |
| --- | --- | --- |
| Teléfono | solo en el PDF | la página indexable no lo lleva (privacidad); el PDF se descarga a propósito. `telefono-html` comprueba que no vuelva. |
| Navegación, botón de descarga, cambio de idioma | solo en la web | interfaz; el papel no la tiene. Se excluyen al leer la hoja y los tokens solo-web se informan como aviso. |

Lo que **no** se permite: una sección, una hoja visible o un token del PDF que no
esté en la web. Es la dirección que delata un PDF viejo o una web rota. Los
tokens solo-web se informan (`avisos`) pero no fallan.

## 6 · Desviaciones y límites, dichos

- **Keywords de tipo documento.** `pdfkeywords` incluye «CV» (ES) y «resume»
  (EN), que no aparecen impresos. Se eximen por nombre (junto con «curriculum»
  y «curriculum vitae») porque describen qué ES el documento, no qué contiene, y
  se dice en el informe. Cualquier otra keyword tiene que estar visible. Sin
  esta exención el PDF real estaría rojo por dos palabras que ningún ATS
  interpreta como una afirmación de contenido.
- **Cero imágenes, no «imágenes que sustituyan texto».** Distinguir una imagen
  decorativa de una que lleva el texto exigiría adivinar; un CV ATS no necesita
  ninguna. Es más estricto a propósito y el mensaje lo explica.
- **Type 3** sale rojo también en `texto-invisible`: `stext` marca sus glifos
  como transparentes porque son dibujos sin color de texto. Es el mismo defecto
  visto por otra puerta, y la prueba lo dice.
- **No se simula un ATS comercial.** No hay uno aquí; se miden las propiedades
  que esos parsers necesitan con dos motores reales (poppler y mupdf) y se
  documenta que un ATS concreto puede parsear peor.
- **El orden de lectura** se juzga por el flujo (`-raw`) y por la posición
  (`-layout`): si discrepan, `extractores` lo dice aunque ambos textos sean
  completos.
- **El solape se mide solo entre textos idénticos.** Dos líneas DISTINTAS
  dibujadas encima de la misma caja no se marcan: sin semántica, el verificador
  no puede distinguirlas de dos líneas legítimas que comparten posición. El
  duplicado exacto sí se detecta (con `stext` y con `trace`). Una prueba fija
  el límite para que implementarlo algún día obligue a actualizar este párrafo.

## 7 · Pruebas y mutaciones

`pruebas/cv-ats.test.ts` construye PDFs sintéticos (fuente Jost real embebida con
ToUnicode, Helvetica sin embeber, Type 3, anotaciones, imagen) y exige el
CONJUNTO EXACTO de códigos rojos de cada caso. Una prueba que solo mirara «hay
algún fallo» pasaría con el PDF roto por el motivo equivocado.

Mutaciones ejecutadas: se convirtió cada `mal('<código>', …)` en un aviso (la
comprobación deja de poder ponerse roja) y se corrió su prueba. **15/15
detectadas**: paginas, a4, estructura, fuentes, metadatos, secciones,
extractores, contacto, cobertura, texto-invisible, imagenes, uris, keywords,
telefono-html y paridad. La prueba correspondiente se puso roja en todas; la
mutación se revirtió después de cada corrida.

## 8 · Comandos y evidencia

Toolchain del flake: poppler 26.06.0, mupdf 1.27.2, qpdf 12.3.2, node 22.

| Comando | Resultado |
| --- | --- |
| `just cv-ats` (ES y EN, con `dist/`) | `CV-ATS: todo en orden` · exit 0 |
| `node --test --experimental-strip-types pruebas/cv-ats.test.ts` | 24/24 |
| `just probar` | 451/451 |
| `just ci` | exit 0 |
| `git diff --check` | exit 0 |

`just cv-ats` mide 3 páginas A4 por idioma, 3 fuentes embebidas con Unicode,
`/Lang es-MX` y `en-US`, 8 secciones en orden, 107 hojas visibles cubiertas,
cero imágenes y cero URIs, paridad completa con `dist/`.

## 9 · Archivos

```
justfile                               + receta cv-ats
verificacion/cv-ats.mjs                nuevo
pruebas/cv-ats.test.ts                  nuevo
pruebas/fixtures/cv-ats/pdf-sintetico.ts nuevo
docs/trabajo/cv-latex/CV-11-ATS.md      nuevo
```