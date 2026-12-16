# CV-08 · Seguridad TeX por tipos

Rama `cv/CV-08-seguridad`, sobre `20b210f` (incluye CV-06 y CV-07). El generador
TeX del CV ya no interpola cadenas: compone `MarcadoTeX`, un tipo opaco que solo
producen las funciones de `app/cv/tex-escape.ts`, y todo dato pasa por
validación Unicode y escape antes de entrar en la plantilla.

## 1 · Qué se construyó

| Archivo | Qué hace |
|---|---|
| `app/cv/tex-escape.ts` | El tipo `MarcadoTeX`, la etiqueta `tex`, el escape, la validación Unicode y la política de URLs. |
| `app/cv/tex.ts` | Reescrito sobre `MarcadoTeX`: ni una interpolación de datos cruda. La salida es idéntica al golden de CV-07. |
| `app/cv/plantilla.ts` | Preámbulo y cierre devuelven `MarcadoTeX[]`; nueva regla estructural `CV_TEX_COMANDO_PELIGROSO`; la guarda llega hasta el ÚLTIMO `\end{document}`. |
| `pruebas/cv-tex.test.ts` | Pruebas del escape, Unicode, URLs, la prueba estructural del fuente y la integración adversarial (sin compilar). |
| `pruebas/cv-tex-seguridad.test.ts` | El corpus adversarial COMPILADO con Tectonic. |
| `justfile` | Receta `cv-tex-seguridad` (el corpus compila; no entra en `just ci` por la caché del bundle). |

## 2 · El tipo: `MarcadoTeX`

`MarcadoTeX` es una interfaz con una marca `unique symbol` que no se exporta. En
tiempo de ejecución los fragmentos se reconocen por identidad (un `WeakSet`): un
objeto JSON con `texto: "..."` NO es marcado. Los únicos productores son:

- `tex\`...\``: etiqueta de plantilla. Las partes literales son código (raw);
  cada interpolación es un `string` (se valida y se escapa) o un `MarcadoTeX`
  (ya seguro).
- `tex.dato(texto)`: valida y escapa.
- `tex.url(uri)` / `tex.enlace(uri, texto)`: validan la URI contra la lista
  blanca.
- `tex.unir(partes, separador)`: une fragmentos YA marcados; rechaza el resto.
- `tex.crudo(texto)`: la única puerta cruda, para constantes de plantilla.
- `tex.vacio()`.

La etiqueta usa `partes.raw`, no el valor cocinado: en una plantilla etiquetada
`\n` es un salto de línea cocinado y `\s` es `undefined`; TeX necesita la barra
invertida literal. Hay una prueba que lo fija (`tex\`\nuevo\`` sale `\nuevo`).

Las funciones del generador devuelven `MarcadoTeX` y reciben `MarcadoTeX`: un
`string` suelto no entra ni por tipo ni por descuido.

## 3 · Validación Unicode

`normalizarDato` (en `tex-escape.ts`), en este orden:

1. Saltos: `CRLF`/`CR` → `\n`; `U+2028`/`U+2029` → `\n`.
2. NFC (`normalize('NFC')`).
3. Límites: `LIMITE_DATO = 4096` por dato y `LIMITE_PALABRA = 512` por racha sin
   espacios.
4. Rechazo, con código nombrado: NUL; controles C0/C1 salvo `\n` y `\t`;
   controles bidi (`U+200E`, `U+200F`, `U+202A–202E`, `U+2066–2069`, más
   `U+061C`); `U+FFFD`; subrogados sueltos.

Las URI tienen su propio límite (`LIMITE_URI = 512`) y su propia validación.

**Por qué `LIMITE_PALABRA`**: XeTeX desborda la pila al partir una palabra
larguísima con `\tolerance` alto. Medido en este repo: 800 caracteres compilan,
1500 abortan la compilación con `thread 'main' has overflowed its stack`. 512 es
la mitad del primero, y el CV real no pasa de 187 caracteres en un campo entero.
El límite global sigue protegiendo el tamaño; el de palabra, al motor.

**Saltos de línea**: un dato con `\n` se imprime como un espacio, nunca como
`\par`. En TeX una línea en blanco es estructura, y un dato no decide
estructura. `\r` no se rechaza: se normaliza a `\n` antes (es un salto, no un
control arbitrario); `U+0085` (NEL) sí se rechaza.

## 4 · Escape

Los diez especiales, en una pasada y con comandos de LaTeX base (TS1):

| Carácter | Salida |
|---|---|
| `\` | `\textbackslash{}` |
| `{` `}` | `\textbraceleft{}` `\textbraceright{}` |
| `$` | `\textdollar{}` |
| `&` `#` `%` `_` | `\&` `\#` `\%` `\_` |
| `^` `~` | `\textasciicircum{}` `\textasciitilde{}` |

Es el mismo mapa de CV-06, así que el golden no cambia. Lo que cambia es que ya
no hay forma de saltárselo desde `tex.ts`.

## 5 · URLs

`tex.url` y `tex.enlace` aceptan SOLO `http:`, `https:` y `mailto:`. Se rechazan
`javascript:`, `data:`, `file:`, `vbscript:`, `ftp:` y cualquier esquema que no
esté en la lista, además de:

- saltos de línea, espacios y controles (romperían el argumento),
- llaves y barra invertida (cierran o escapan el argumento),
- para `\href` además los diez especiales: `%` comentaría el cierre de la llave,
  `#` es un parámetro, `&` es una tabulación de alineación, `$` abre matemáticas.

`\url` es verbatim y sí admite `% # & _ $ ^ ~`; `\href` se usa cuando la URI es
«limpia». En `tex.ts` las URIs del modelo (repo, demo, enlaces de contacto) se
validan con `exigirURI` aunque el papel solo pinte su texto: un enlace con
esquema prohibido aborta la generación con `CV_TEX_URI_ESQUEMA`.

## 6 · Integración y prueba estructural

- `tex.ts` y `plantilla.ts` no tienen ni una plantilla de TeX sin la etiqueta
  `tex`: la prueba recorre el fuente, ignora comentarios y cadenas, y exige que
  toda apertura de plantilla vaya precedida de `tex`.
- Todo `tex.crudo(...)` tiene que llevar un literal como argumento (nada de
  variables: eso sería un dato). La misma prueba lo exige.
- La guarda estructural de `plantilla.ts` gana `CV_TEX_COMANDO_PELIGROSO`
  (`\input`, `\include`, `\write18`, `\directlua`, `\catcode`, `\csname`,
  `\openout`, `\openin`, `\read`, `\usepackage`, `\documentclass` y
  `\end{document}` en el cuerpo) y recorre hasta el ÚLTIMO `\end{document}`: un
  cierre inyectado antes no esconde lo que hay detrás.

## 7 · Emoji (decisión explícita)

El emoji NO se filtra ni se sustituye. Jost y JetBrainsMono no tienen glifo de
emoji: XeTeX escribe `Missing character: There is no 🚀 (U+1F680) in font ...` y
el gate del PDF (`just cv-tex-pdf`) lo convierte en rojo. Lo mismo con el RTL que
la fuente no cubra. Preferimos un rojo ruidoso a un emoji que desaparece del
papel sin que nadie se entere.

## 8 · Corpus adversarial compilado

`pruebas/cv-tex-seguridad.test.ts`, con `just cv-tex-seguridad`:

Se inyectan en todos los campos de texto del CV: `\input{/etc/passwd}`,
`\input{<centinela>}`, `\write18{touch /tmp/pwned}`,
`\directlua{os.execute(...)}`, `\end{document}`, `%`, `$ & # _ ^ ~`, llaves
desbalanceadas, 512 caracteres sin espacios, RTL (`שלום עולם`), emoji, comillas
tipográficas, un salto de línea y texto con combinada. Se añaden `\url` y
`\href` permitidos, se compila con Tectonic y se comprueba:

- `/tmp/pwned` y `/tmp/pwned2` NO existen.
- El marcador del centinela y `root:x:0:0` no están ni en el log ni en el PDF:
  `/etc/passwd` no se leyó.
- Exactamente un `\end{document}`, y la última sección sigue en el PDF.
- Solo URIs `http`/`https`/`mailto` en el documento.
- El log trae `Missing character` (emoji/RTL sin glifo): no desaparecen en
  silencio.

El corpus vive en `build/cv-seguridad-*` (ignorado por git) para que
`../../content/cv/fuentes` resuelva igual que en el documento real.

## 9 · Mutaciones

Cada una se aplicó al archivo real, se corrió la prueba y se restauró el
original (verificado con `diff -q`):

| Mutación | Resultado |
|---|---|
| Quitar el escape (`salida += caracter`) | rojo: golden, escape, marcado seguro, URLs |
| Permitir `javascript:` en la lista de esquemas | rojo: pruebas de URLs e integración |
| `tex.crudo(seccion.titulo)` sobre un dato | rojo: prueba estructural y su mutación |
| Desactivar el rechazo bidi/control | rojo: rechazo de bidi y controles |

## 10 · Gates ejecutados

| Comando | Estado |
|---|---|
| `node --test pruebas/cv-tex.test.ts` | 0 · 47 pruebas |
| `nix develop -c just cv-tex` | 0 · golden OK |
| `nix develop -c just cv-tex-pdf` | 0 · ES y EN-fixture |
| `nix develop -c just cv-tex-seguridad` | 0 · corpus compilado |
| `nix develop -c just typecheck` | 0 |
| `nix develop -c just ci` | 0 · gate completo (audit es advisory) |
| `git diff --check` | 0 |

## 11 · Limitaciones

- El bundle de Tectonic vive en `.cache/tectonic` (ignorado por git). Sin él, el
  corpus se SALTA en `just ci`; se ejecuta con `just cv-tex-seguridad`, que lo
  fuerza y falla si falta el toolchain. Es la misma razón por la que
  `cv-tex-pdf` no está en `ci`.
- `\href` es más estricto que `\url` por diseño: una URI con `%`, `#`, `&`, `_`
 … solo se tipografía con `\url` o percent-encoded. El documento real hoy no
  usa ninguno de los dos: los enlaces se muestran como texto.
- La etiqueta de plantilla no decide si el literal es «plantilla» o «dato»: eso
  lo garantiza la prueba estructural sobre el fuente, no el tipo.
- `\textbackslash{}` y compañía son comandos del kernel de LaTeX; si un día se
  cambia el motor (CV-10), el corpus compilado es el que lo vuelve a medir.