# CV-08 · Seguridad TeX por tipos

Rama `cv/CV-08-seguridad`, sobre `20b210f` (incluye CV-06 y CV-07), con una
segunda entrega que corrige los hallazgos del evaluador. El generador TeX del CV
ya no interpola cadenas: compone `MarcadoTeX`, un tipo opaco que solo producen
las funciones de `app/cv/tex-escape.ts`, y todo dato pasa por validación Unicode
y escape antes de entrar en la plantilla.

## 1 · Qué se construyó

| Archivo | Qué hace |
|---|---|
| `app/cv/tex-escape.ts` | El tipo `MarcadoTeX`, la etiqueta `tex`, el escape, la validación Unicode y la política de URLs. |
| `app/cv/tex.ts` | Reescrito sobre `MarcadoTeX`: ni una interpolación de datos cruda. La salida es idéntica al golden de CV-07. |
| `app/cv/plantilla.ts` | Preámbulo y cierre devuelven `MarcadoTeX[]`; nueva regla estructural `CV_TEX_COMANDO_PELIGROSO`; la guarda llega hasta el ÚLTIMO `\end{document}`. |
| `pruebas/cv-tex.test.ts` | Escape, Unicode, URLs, la prueba estructural del fuente, la invocación `--untrusted` y la integración adversarial (sin compilar). |
| `pruebas/cv-tex-seguridad.test.ts` | El corpus adversarial COMPILADO con Tectonic, en dos modos. |
| `pruebas/cv-tex-pdf.mjs` | Compila SIEMPRE con `--untrusted`. |
| `justfile` | Receta `cv-tex-seguridad`. |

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

Las URI tienen su propio límite (`LIMITE_URI = 512`) y su propia validación, y
rechazan el subrogado suelto con el MISMO código (`CV_TEX_SUBROGADO_SUELTO`): no
hay dos políticas para el mismo dato según por dónde entre.

**Por qué `LIMITE_PALABRA`**: XeTeX desborda la pila al partir una palabra
larguísima con `\tolerance` alto. Medido en este repo: 800 caracteres compilan,
1500 abortan la compilación con `thread 'main' has overflowed its stack`. 512 es
la mitad del primero, y el CV real no pasa de 187 caracteres en un campo entero.

**La amplificación**: el límite se mide sobre la ENTRADA, no sobre la salida.
Cada barra invertida se convierte en `\textbackslash{}` (16 caracteres), así que
512 barras producen 8 192 caracteres de TeX, y un dato de 4 096 podría producir
~65 000. Es una amplificación de ×16 medida en la prueba
(`mide la amplificación del escape en el límite de palabra`), y el corpus
compila las rachas de 512 barras y 512 llaves para demostrar que el motor las
tragina.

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
| `%` | `\char"0025{}` |
| `&` `#` `_` | `\&` `\#` `\_` |
| `^` `~` | `\textasciicircum{}` `\textasciitilde{}` |

`%` es la excepción medida: `\%` a 20 pt pide una fuente matemática (`cmmi`) y el
bundle no la trae (`Font OML/cmm/m/it/20 not loadable`); `\char"0025` es el mismo
glifo del texto sin matemáticas. Lo encontró el corpus adversarial, no una
suposición.

El resto del mapa es el de CV-06, así que el golden no cambia. Lo que cambia es
que ya no hay forma de saltárselo desde `tex.ts`.

## 5 · URLs

`tex.url` y `tex.enlace` aceptan SOLO `http:`, `https:` y `mailto:`. Se rechazan
`javascript:`, `data:`, `file:`, `vbscript:`, `ftp:` y cualquier esquema que no
esté en la lista, además de:

- saltos de línea, espacios y controles (romperían el argumento),
- llaves y barra invertida (cierran o escapan el argumento),
- subrogados sueltos, U+FFFD y controles bidi,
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
  variables: eso sería un dato).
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

## 8 · `--untrusted` y el corpus compilado

`--untrusted` está en TODAS las compilaciones del gate del PDF
(`pruebas/cv-tex-pdf.mjs`). El corpus adversarial
(`pruebas/cv-tex-seguridad.test.ts`, `just cv-tex-seguridad`) compila el MISMO
documento envenenado dos veces:

- **sin `--untrusted`**: el escape por sí solo impide la lectura;
- **con `--untrusted`**: además, el modo del motor.

En los dos modos se comprueba, sobre el .tex, el log y el PDF: `/tmp/pwned` y
`/tmp/pwned2` no existen; el marcador del centinela y `root:x:0:0` no aparecen
(ni en log ni en PDF); hay exactamente un `\end{document}` y el marcador
`FINDELDOCUMENTO` del final sigue en el PDF; solo hay URIs http/https/mailto; y
el log trae `Missing character` (emoji/RTL sin glifo: no desaparecen en
silencio).

**La tensión, medida**: en Tectonic 0.17.0 `--untrusted` NO impide `\input`. Un
canario con `\input` CRUDO compilado CON `--untrusted` sigue leyendo su fichero
(el marcador aparece en el PDF), y `\input{/etc/passwd}` también se abre (el log
nombra `/etc/passwd`). Tampoco bloquea `\openout`: el canario del corpus hace un
`\immediate\openout` y COMPRUEBA que el fichero existe tras compilar con
`--untrusted`. El veredicto del canario absoluto se decide fuera del
`try/catch`: un éxito inesperado no queda verde por tragarse el `assert`. El shell escape ya está desactivado por defecto en
esta versión. La prueba AFIRMA estos hechos: si un Tectonic futuro bloquea la
lectura, la prueba rompe y obliga a releer este documento en vez de dejar una
afirmación vieja. Por eso `--untrusted` es defensa en profundidad, no la única
defensa: la que impide la lectura es el escape.

**El envenenamiento es de todos los campos de texto**: un recorrido recursivo
sobre `content/cv/es.json` (conservando `codigo` y los `slug`, que son contrato),
más contacto (perfil), fichas de destacados (catálogo de proyectos), un curso con
todos sus campos y `tecnologías` en cada puesto. Cada interpolación del
generador recibe carga maliciosa: `\input{/etc/passwd}`, `\input{<centinela>}`,
`\write18{touch /tmp/pwned}`, `\directlua{...}`, `\end{document}`, `%`, `$ & # _
^ ~`, llaves desbalanceadas, 512 caracteres sin espacios, 512 barras, 512
llaves, RTL, emoji, comillas tipográficas, salto de línea y texto con combinada.

**Salto o fallo, sin ambigüedad**: sin `CV_TEX_SEGURIDAD=1` y sin caché, la
prueba se SALTA (mensaje visible en `node --test`, exit 0). Con
`CV_TEX_SEGURIDAD=1` (la receta) NO se salta: si falta tectonic, la prueba
FALLA con `CV_TEX_SEGURIDAD=1 exige tectonic en PATH`. Medido: PATH sin tectonic
→ skip exit 0; PATH sin tectonic + forzado → exit 1.

## 9 · Mutaciones

Cada una se aplicó al archivo real, se corrió la prueba y se restauró el
original (verificado con `diff -q` / `git diff --check`):

| Mutación | Resultado |
|---|---|
| Quitar el escape (`salida += caracter`) | rojo: golden, escape, marcado seguro, URLs |
| Permitir `javascript:` en la lista de esquemas | rojo: pruebas de URLs e integración |
| `tex.crudo(seccion.titulo)` sobre un dato | rojo: prueba estructural y su mutación |
| Desactivar el rechazo bidi/control | rojo: rechazo de bidi y controles |
| Desactivar el rechazo de subrogados | rojo: rechazo de subrogados (texto y URL) |
| Quitar `--untrusted` de `cv-tex-pdf.mjs` | rojo: la prueba que fija la invocación |
| Forzar que el canario absoluto (`\input{/etc/passwd}`) compile | rojo: «compiló» no es null |
| Desactivar el canario de `\openout` (escribe otro fichero) | rojo: el fichero esperado no existe |

La última es una prueba de la INVOCACIÓN, no del comportamiento: en 0.17.0 el
flag no cambia nada observable (ver §8), así que quitarlo no rompería ninguna
medición; se fija en el fuente para que no desaparezca en silencio.

## 10 · Gates ejecutados

| Comando | Estado |
|---|---|
| `node --test pruebas/cv-tex.test.ts` | 0 · 50 pruebas |
| `nix develop -c just cv-tex` | 0 · golden OK |
| `nix develop -c just cv-tex-pdf` | 0 · ES y EN-fixture, con `--untrusted` |
| `nix develop -c just cv-tex-seguridad` | 0 · corpus en dos modos (5 pruebas) |
| `nix develop -c just typecheck` | 0 |
| `nix develop -c just ci` | 0 · gate completo (audit es advisory) |
| `git diff --check` | 0 |

## 11 · Limitaciones

- El bundle de Tectonic vive en `.cache/tectonic` (ignorado por git). Sin él, el
  corpus se SALTA en `just ci`; se ejecuta con `just cv-tex-seguridad`, que lo
  fuerza y falla si falta el toolchain. Es la misma razón por la que
  `cv-tex-pdf` no está en `ci`.
- `--untrusted` no restringe la lectura ni la escritura de ficheros en Tectonic
  0.17.0: solo desactiva funciones inseguras (shell escape, ya desactivado por
  defecto). Es defensa en profundidad, no un sandbox.
- `\href` es más estricto que `\url` por diseño; el documento real hoy no usa
  ninguno de los dos (los enlaces se muestran como texto, validados).
- La etiqueta de plantilla no decide si el literal es «plantilla» o «dato»: eso
  lo garantiza la prueba estructural sobre el fuente, no el tipo.
- El límite de longitud se mide sobre la entrada: la salida puede amplificarse
  ×16 (medido), y el tamaño total del .tex queda acotado por el esquema, no por
  un límite de documento explícito.
- `\textbackslash{}` y compañía son comandos del kernel de LaTeX; si un día se
  cambia el motor (CV-10), el corpus compilado es el que lo vuelve a medir.
