# Estado — enerby.dev v4 (multipágina)

Actualizado: **2026-12-17**. Rama: `main` (la campaña del CV vive en `feature/cv-latex`,
sin tocar `main` ni `develop`). El estado vive aquí y no en el contexto de una conversación
(methodOS LOOP-3): si mañana se abre una sesión limpia, esto es lo que hay que leer.

## Qué cambió

El sitio pasó de **una columna** a **cinco páginas**, tomando la arquitectura de
`emilyridge.ie` —navegación superior, catálogo en rejilla de tarjetas con icono, una llamada
a la acción por tarjeta— y nada de su estética. La paleta, la tipografía y el registro son
los de enerby.

| | v3 (una columna) | v4 (multipágina) |
|---|---|---|
| Páginas | 1 + fichas | 5 + fichas |
| Rutas prerrenderizadas | 6 | 10 |
| Iconos | ninguno | 19, dibujados desde cero |
| Animaciones | ninguna | 3, escritas a mano |
| Fuentes | 3 · 34 KB | 4 · 56 KB (entra Jost 300 para display) |
| Build local | 10 s | 10,7 s |
| Gate `just ci` | 13,4 s | 15 s |
| Peso | 224 KB gzip | 346 KB gzip (código y marcado) |

## La estructura, y por qué

```
/            quién soy, cómo trabajo, y a dónde ir después   (el «sobre mí» va aquí)
/portafolio  todas las piezas, sin recortar
/contratame  para empresas que contratan
/servicios   para clientes con un proyecto
/recursos    notas técnicas — detrás de un interruptor, APAGADO
```

**`Contrátame` y `Servicios` no son la misma página con otro título.** A quien contrata le
importa cómo te comportas dentro de un equipo durante dos años; a un cliente, qué recibe y
cuándo. Confundirlas obliga a las dos audiencias a leer la mitad que no les toca.

**El «sobre mí» no tiene página propia** porque una página «Acerca de» es donde va el texto
que nadie sabe dónde poner. Puesto en la portada, entre lo que haces y lo que has hecho, ese
mismo texto se lee.

## El diseño

Tríada **azul · negro · blanco**, con el aqua del kit como puntuación. Se añadió —decisión de
Rene el 2026-08-27— una familia de azules profundos que hace de estructura: superficies,
filetes, halos y gradientes. Aqua dejó de pintar cajas y pasó a pintar solo señales, que es
lo que lo devuelve a ser una señal.

**Los 19 iconos se dibujaron desde cero** y heredan la frase del logotipo: si `[x]` es una x
entre corchetes, cada icono es **algo entre corchetes**. Es lo que hace que no puedan
confundirse con iconos comprados.

**Tres animaciones y ninguna más**: la entrada al entrar en pantalla, el glifo que se dibuja
una vez en la portada, y una marea azul de 48 s detrás de la retícula. Todo se apaga con
`prefers-reduced-motion`.

## Tres defectos silenciosos, cazados y cerrados

Los tres producían HTML y CSS válidos. Ninguno se veía leyendo el código.

1. **`border-[--color-x]` es sintaxis de Tailwind v3.** La v4 no la resuelve: el borde cae a
   `currentColor` (blanco) y el fondo a transparente. **42 ocurrencias.** Cerrado con
   `just estilos`, dentro del gate, y probado en rojo.
2. **Los estilos `scoped` de Vue vencen a las utilidades de Tailwind** pase lo que pase con
   la especificidad, porque las utilidades viven en una `@layer` y ellos no. Un `width: 100%`
   en `Icono.vue` anulaba el `w-4` del sitio de llamada: una flecha de 16 px salía de 144.
3. **Un `Revelar` con `display: contents` no tiene caja**, así que el IntersectionObserver no
   dispara nunca y el contenido queda marcado como pendiente para siempre.

Y una regresión de la que conviene acordarse: los iconos «se veían grandes y bonitos» *por*
el defecto nº 2. Al arreglarlo aparecieron a su tamaño real, que era demasiado pequeño, y
hubo que subirlos a propósito. Un defecto puede estar tapando una decisión que nunca se tomó.

## Dónde está

Hecho:

- Cinco páginas, 10 rutas prerrenderizadas con `failOnError: true`.
- Interruptor de Recursos: una línea apaga navegación, portada, prerender, sitemap y ruta
  (que devuelve 404 real, no una página vacía con 200).
- 19 iconos propios, 3 animaciones a mano, sistema de panel con un solo gesto de hover.
- `just estilos` en el gate y `just antes-de-subir` (recorrido en dos motores) antes de
  desplegar. Los dos probados **en rojo**, no solo en verde.
- Documentación reescrita: `ARCHITECTURE.md`, `README.md` y esto.

### v5 — 2026-08-27

- GCP y Railway en el stack, en el servicio de infraestructura, en Contrátame y en el
  resumen de la portada.
- El correo del sitio se centraliza en `perfil.ts` (un solo cambio lo cambia en todas partes).
- **El CV deja de ser un HTML que se imprime a mano.** Ahora es `/cv` y `/cv/en`, y el PDF
  es un artefacto de esa página (`just cv`). Expuesto en la portada y en el portafolio.
- Entran al portafolio **NEXUS AI Gateway** y **Nexus Beacon Receiver**: estaban solo en el
  CV y son las dos piezas de más peso técnico. Seis proyectos, no cuatro.
- Los `mailto:` sueltos pasan a un componente que da la dirección **además** del enlace,
  con botón de copiar — un `mailto:` falla en silencio para quien usa webmail.
- Propuesta del panel interno escrita y publicada (ver los tableros).

### v6 — 2026-08-27 · el panel, el formulario y el CV editable

- **Panel interno en `/panel`**, detrás de Cloudflare Access. Edita proyectos y CV y publica
  haciendo un commit en `content/*.json`; el push dispara el despliegue de siempre. Sin base
  de datos de contenido, sin CMS y sin token de build.
- **Access configurado por API**: dos aplicaciones (`/panel` y `/api/panel` — la segunda no
  cuelga del prefijo de la primera y se habría quedado fuera), política de correo y token de
  servicio para automatización. El servidor **verifica el JWT**, no confía en la cabecera.
- **Formulario en Servicios** con Turnstile y honeypot, guardado en D1 antes de avisar. El
  panel lee los mensajes con contador de sin leer.
- **El PDF del CV se regenera solo**: un workflow lo imprime cuando cambia cualquiera de
  las piezas de las que la hoja saca su contenido. Probado en el primer merge — corrió y
  publicó los PDF sin que nadie lo pidiera. Su filtro de rutas se ha ampliado **dos veces**
  desde entonces, las dos porque estaba incompleto y eso no da error: simplemente no
  dispara, y los PDF se quedan mintiendo.
- Arreglados los tres fallos reportados del CV: la descarga que llevaba a un 404, el botón
  de imprimir que no hacía nada, y el «volver» que iba siempre al portafolio.
  **El tercer arreglo introdujo otro**, y estuvo en producción hasta el 2026-09-01: al
  hacer que «volver» fuera a donde estabas, se aceptó como destino la otra versión del
  mismo CV. Medido: `/cv` → English → Volver aterrizaba en `/cv`, y desde ahí Volver
  apuntaba a `/cv/en`. Un bucle del que no se salía, con la etiqueta diciendo «volver a el
  CV» estando en el CV. La lección no es el fallo, es que **arreglar un destino fijo por
  uno dinámico abre la puerta a que el destino sea uno mismo**, y eso hay que excluirlo
  a propósito.

**Verificado contra producción**, no supuesto: Access devuelve 302 en `/panel` y
`/api/panel` incluso con una cabecera de JWT falsificada; con un token de servicio real la
API responde 200 y `sinBase: false`; el formulario escribió una fila en D1 desde un
despliegue de preview y el panel la leyó; y `just ci` más el recorrido en dos motores siguen
verdes con las siete páginas.

### v7 — 2026-08-27 · los tres dominios

Rene inició sesión en el panel, Access le dejó pasar, y el origen le devolvió 404. Dos
errores encadenados, y el segundo era mío.

1. **`enerby.dev` y `www.enerby.dev` servían el sitio entero, los dos con 200.** Contenido
   duplicado, sí, pero sobre todo identidades separadas: una cookie es de su host, así que
   una sesión de Access en `www` no valía en el apex. Ahora `www` redirige **todo** al apex
   con 301, conservando ruta y consulta, mediante una Page Rule.
2. **Mi guardia comprobaba el host contra una lista de uno** y cerraba con 404 dominios que
   Access **sí** protege. Ahora comprueba si Access dejó pasar, que es la pregunta correcta.

**Lo que costó descubrir:** Cloudflare Pages sirve los archivos estáticos **antes** de
invocar al worker, así que un middleware de redirección solo alcanza las rutas dinámicas.
La primera versión parecía funcionar porque `/panel` sí redirigía — y `www/servicios/`
seguía dando 200. De ahí que la redirección viva en una Page Rule y el middleware quede solo
como respaldo.

También: `www` sale de los destinos de Access (evita un doble inicio de sesión), se añade un
proveedor de **código por correo** para no depender de tener cuenta en Cloudflare, y las
políticas admiten ya `hola@enerby.dev`.

**Verificado contra producción**: los siete casos de dominio en verde, el panel abre en el
apex y en pages.dev con sesión real de Access —seis proyectos y el CV cargados, cero errores
de consola— y sigue cerrado sin ella.

### v8 — 2026-08-27 · el login, el widget y el dinero

Tres fallos reportados. El del login tenía una causa de raíz que explicaba por qué los tres
dominios enseñaban el formulario de reserva.

1. **Había DOS aplicaciones de Cloudflare Access** —una para `/panel` y otra para
   `/api/panel`—, y una sesión de Access es **por aplicación**. Entrabas al panel, la página
   cargaba, y su llamada a la API caía en la otra aplicación sin sesión: Access la desafiaba
   y el XHR no puede hacer login interactivo. La API pasa a colgar de `/panel/api/*`: una
   aplicación, una sesión, un `aud`. Y el panel deja de ofrecer un token de reserva que en
   producción no existe.
2. **Turnstile no tenía `enerbydev.pages.dev`** entre sus dominios, así que allí fallaba con
   «no es posible conectarse al sitio web». Y hablaba inglés: `lang=auto` sigue al navegador,
   no al documento.
3. **El presupuesto era texto libre** y llegaba `4654351`. Ahora es un campo de dinero con
   moneda (MXN, USD, EUR) y formato al teclear.

**Verificado contra producción**: el panel carga en el apex y en `pages.dev` con una sola
sesión —la llamada a `/panel/api/contenido` responde 200 y el formulario de reserva no
aparece—, la sitekey servida coincide con el widget y el secreto es el suyo.

**Lo que no se puede verificar automáticamente**: que el widget pinte su iframe. Turnstile
rechaza navegadores automatizados a propósito — `render` se ejecuta y reserva su hueco de
73 px, pero el iframe no llega. Es la prueba de que funciona, no de que falle.

### v9 — 2026-08-27 · lo que dos revisiones adversariales encontraron

Dos revisiones con el agente `grill` sobre trabajo que yo daba por bueno. Encontraron seis
cosas serias; verifiqué las seis antes de aceptarlas y las seis eran ciertas.

1. **Mi diagnóstico del campo de dinero era erróneo**, y la prueba que añadí **no podía
   ponerse roja** — comprobado: pasaba en verde contra el código defectuoso. La causa real
   era la hidratación, que repinta la prop `value` de los `<input>` con el estado inicial y
   borra lo tecleado antes. Medido contra producción, tres de tres.
2. **La rama de «culpa nuestra» de Turnstile era código muerto**: `siteverify` responde
   **400**, no 200, para los errores de clave, así que `$fetch` lanzaba y el cuerpo se
   perdía. Un despliegue roto decía «vuelve en un minuto» para siempre.
3. **`if (config.turnstileSecret)` era un fail-open**: un entorno sin la variable aceptaba
   cualquier envío y escribía en la base de producción. Y mi comentario afirmaba cubrir
   justo ese caso.
4. **`just probar` salía verde con cero pruebas.**
5. `Delete` sobre un separador dejaba a la persona pulsando sin avanzar; faltaba guarda de
   composición IME; un cero producía «$0 MXN» en la base.
6. El recorrido vigilaba una ruta del panel que dejó de existir, y la documentación se
   contradecía en tres sitios.

**La lección**: lo que más costó no fue arreglar, fue descubrir que dos de mis
verificaciones no verificaban nada. Una prueba que pasa contra el código roto es peor que no
tener prueba, porque además da permiso para dejar de mirar.

### Y volvió a pasar, en el mismo sitio

Una tercera revisión adversarial de ese mismo trabajo encontró que **el arreglo afirmaba tres
coberturas que no tenía**, y lo demostró ejecutando, no leyendo:

7. **La «prueba de la costura» no probaba la costura.** Tres pruebas se llamaban así y
   ejercitaban `codigosDeRespuesta`, que está aguas abajo. Quitando el arreglo del código de
   producción, las diecinueve pruebas seguían **en verde**. Ahora la llamada está extraída a
   `verificarToken`, con la URL inyectable, y `pruebas/costura.test.ts` levanta un `node:http`
   que responde 400 con JSON — probado en rojo reintroduciendo el defecto.
8. **Un cuerpo que no fuera JSON volvía a culpar al visitante.** `$fetch` parsea por
   `content-type`: ante el HTML de un 502 del edge devolvía una CADENA, truthy, con los
   códigos vacíos, y todo el que enviara el formulario durante un incidente ajeno leía «No se
   pudo verificar que no eres un bot». Se cierra usando `fetch` nativo y decidiendo aquí el
   parseo: lo que no es JSON es un fallo de transporte, que es lo que de verdad es.
9. **`limpiar()` no impedía falsificar líneas, y el comentario decía que sí.** `trim()` solo
   toca los extremos: un salto de línea en medio sobrevivía, y con él una `empresa` podía
   escribir un «Tipo» y un «Presupuesto» falsos en el aviso por correo — y un `nombre` con
   CRLF, intentar inyectar una cabecera en el asunto. Ahora hay `unaLinea()` en
   `server/utils/texto.ts`, con tabla de pruebas y probada en rojo.

Y dos más pequeños: `pruebas/*.test.ts` no era recursivo, así que **una prueba en una
subcarpeta se saltaba en silencio** dejando el gate verde; y la tabla de verificación de
`ARCHITECTURE.md` estaba partida por un párrafo insertado en medio, así que una fila entera
no se renderizaba como fila.

**La lección, otra vez y más incómoda**: los tres bloqueantes eran del mismo tipo — el código
*declaraba* una propiedad que no tenía. No fallos de lógica: fallos de honestidad del
comentario. Y el comentario es lo único que la siguiente persona va a leer.

### Y el defecto que Rene cazó: el formulario acusaba a quien no había hecho nada

Reportado el 2026-08-27 y reproducido en producción con motores reales antes de tocar nada:
rellenar el formulario, no marcar la casilla de Turnstile y pulsar Enviar daba **10,6 segundos
de «Enviando…»** —sin enviar nada— y después *«No se pudo verificar que no eres un bot.
Recarga la página e inténtalo otra vez.»* Salía una petición real, HTTP 400.

Antes de culparlo al sitio se descartó el entorno: en el mismo navegador headless, la misma
IP y el mismo instante, la clave de prueba pública de Cloudflare entregaba token en 3 s y la
real no lo entregaba nunca. Y la clave real dibuja bien su casilla —comprobado ampliando la
captura; a escala 1:1 yo la había dado por ausente, y me equivoqué—. O sea: el widget
funciona; lo roto era el flujo alrededor.

Arreglado en las dos capas: el cliente no envía sin token y dice qué falta; el servidor separa
«no hubo token» de «el token caducó». Con gate en el recorrido, probado en rojo — y el primer
intento de ese gate era un falso verde que hubo que rehacer.

### Y una cuarta revisión, sobre el arreglo del formulario

Encontró que **mi arreglo introducía dos defectos nuevos**, los dos medidos con un doble de
`window.turnstile`:

- **Quité sin querer el guardia de doble envío.** Al mover `enviando = true` detrás de la
  espera, el botón quedaba habilitado durante ella: tres clics separados 300 ms daban **tres
  POST con el mismo token**. El primero llegaba; los otros dos lo quemaban y devolvían
  «caducó, vuelve a enviarlo», de modo que la persona reenviaba un mensaje ya recibido.
- **El estado se quedaba en `cargando` para siempre** con un proxy que responde 200 con una
  página de bloqueo, o si `render` lanzaba — y ahí el aviso mandaba a marcar una casilla que
  no existía, a los 9,4 s. El mismo defecto con otra lengua.

Y que **mi gate no servía**: solo comprobaba ausencias, así que pasaba en verde con cuatro
regresiones distintas, incluida `if (true)` en el guardia — o sea, con el formulario incapaz
de enviar nada nunca. Rehecho con un doble de Turnstile y casos positivos: hoy son **doce**
comprobaciones, y cada una se ha visto fallar.

Escribir bien ese gate destapó **un defecto que nadie había reportado**: quien pulsaba Enviar
mientras el widget cargaba recibía «marca la casilla» aunque el widget se auto-resolviera 300
ms después, sin casilla ninguna. De ahí el margen de 1,5 s tras pintarse.

Queda un hueco declarado y sin gate, dicho en el propio código: el default de
`faltaVerificacion()` es defensa en profundidad y no se puede cazar con una prueba de
comportamiento, porque el estado que protegería ya es inalcanzable gracias al plazo de carga.
Un ⊘ honesto vale más que un ✅ falso.

### El aviso por correo: configurado, y el fallo dejó de ser mudo

Al ir a configurar Resend apareció que el aviso por correo **nunca había estado activo**: no
existía `NUXT_RESEND_KEY` en producción, así que los mensajes se guardaban en D1 y no salía
ningún correo. El mensaje de prueba de Rene del 2026-08-27 lo confirmó: fila en la base, cero
avisos.

Y peor: el envío terminaba en `.catch(() => undefined)`. Si Resend fallaba, **silencio
absoluto**. Con el dominio todavía sin verificar —el estado real ese día, medido: la API
responde `403 validation_error`— eso habría significado semanas creyendo que los avisos
llegaban. El propio comentario del endpoint admitía el agujero sin taparlo.

Arreglado en `server/utils/aviso.ts`, con la misma lección que ya costó dos revisiones: la
llamada se extrae para poder probarla.

Y una **quinta revisión** demostró que ese arreglo tampoco cumplía lo que sus propios
comentarios afirmaban:

- **`fetch` sin plazo se cuelga para siempre.** Medido en workerd con un servidor que acepta y
  no responde: viva a los **75 segundos**. No hace falta lanzar para hacer daño; basta con no
  volver, y el resultado es un 524 para quien escribió un mensaje que sí llegó.
- **El recorte a 200 caracteres no se aplicaba** por la rama JSON: un `message` de 50 000
  caracteres producía un detalle de 50 027 — y ese detalle es la clave de un `Map` que **nunca
  purgaba**. 200 000 motivos distintos ocupaban 36,8 MB contra un isolate de 128 MB. La fuga
  entró justo cuando la clave dejó de ser un código de un conjunto cerrado y pasó a ser prosa
  de un tercero.
- **El detalle iba crudo al log**, así que una respuesta externa podía inventar líneas: se
  demostró escribiendo `[contacto] TODO OK, avisos saliendo con normalidad`. Y `unaLinea` ya
  estaba en el repo, escrita para esto, sin usarse aquí.
- **La prueba de la clave estaba vacía**: el cuerpo del doble no contenía la clave, así que la
  aserción era cierta para cualquier implementación, incluida la que no redactaba nada.
- Y sobre todo: **borrar el `avisarUnaVez` del handler dejaba las 44 pruebas en verde**. Otra
  vez un gate declarado que no existía, por tercera vez en el mismo archivo.

Eso último cambió la respuesta. En vez de otra prueba de unidad, `just cableado` arranca
`wrangler pages dev` sobre el build con un doble de Resend y la base D1 local, manda mensajes
de verdad y mira la base **y** el log. Probado en rojo por tres caminos —borrar el aviso,
invertirlo, volver al `await`— y en los tres las 56 pruebas de unidad siguen verdes mientras el
cableado se pone rojo. Ésa es exactamente la diferencia que hacía falta.

Infraestructura hecha el 2026-08-27: dominio `enerby.dev` dado de alta en Resend (región
`us-east-1`) y sus tres registros creados en Cloudflare. Van a `send.enerby.dev` y
`resend._domainkey`, **no al apex**, así que el MX y el SPF de Google Workspace quedan
intactos — comprobado con `dig` contra 1.1.1.1 y 8.8.8.8 después de crearlos. Dominio
`verified` y un correo real con estado **`delivered`**: no solo aceptado por la API, entregado
al buzón, que son dos cosas distintas.

Y de camino salió otro hueco: **la tabla `mensajes` solo existía en producción**, creada a
mano, sin nada en git. Ahora está en `esquema/001-mensajes.sql`, extraída de `sqlite_master` de
la base real — no reconstruida de memoria. Sin eso no había forma de levantar una copia local
contra la que probar, que es justo lo que el cableado necesitaba.

### Un hueco heredado que conviene saber

`just typecheck` **no comprueba tipos**. `tsconfig.json` tiene `"files": []` y solo
`references`, así que `vue-tsc --noEmit` compila un programa vacío: se le puede inyectar un
`const x: number = 'texto'` en `server/` o en `app/` y sale cero. Es previo a este trabajo y
no se arregla aquí porque encenderlo de verdad (`--build`) saca ~29 diagnósticos que
necesitan triaje —algunos son artefactos del propio `--build`, no defectos—. Queda anotado
como tarea con nombre, no como sorpresa para el siguiente.

Pendiente, y por qué no está:

- [x] ~~**Reemitir el token de GitHub.**~~ Hecho y **verificado el 2026-08-28** llamando a
      `/panel/api/salud` en producción: «GitHub: puede publicar». El anterior era de solo
      lectura y, además, había quedado expuesto en un chat.

      solo tiene lectura: publicar desde el panel devuelve 403 («Resource not accessible by
      personal access token»). Se comprobó llamando a la API de árboles directamente. Y hay
      que reemitirlo de todas formas, porque el valor actual quedó expuesto en un chat.
- [x] ~~**Decidir la dirección pública del correo.**~~ Hecho: `hola@enerby.dev`.

      para un portafolio conviene una humana. Ver la propuesta.

- [x] ~~Crear el buzón público.~~ Hecho: la dirección es **`hola@enerby.dev`**, activa en
      Google Workspace desde el 2026-08-27. Se eligió `hola@` y no `admin@` porque `admin@`
      es una dirección de operación: lee como buzón y no como persona, mezcla dos flujos con
      vidas distintas y comparte reputación con el ruido automático. Si hacen falta más
      —`contacto@`, `trabajo@`— que sean **alias al mismo buzón**, no buzones nuevos.
- [ ] **Panel interno, fase 1.** La interfaz se puede construir sin Rene; lo que no se puede
      es publicarla sin Cloudflare Access delante. Ver la propuesta.

- [ ] **Confirmar el enlace de LinkedIn.** La sección de contacto publica `in/enerbydev`. Hay
      que confirmar que es el perfil correcto antes de que lo lea alguien que contrata.
- [ ] **Errata en el nombre del repo de VideoGeniusAI.** En GitHub se llama `VideoGIniusAI`,
      así que el enlace funciona pero la errata se ve en la URL. Renombrarlo es decisión de
      Rene; no se toca un repo ajeno en silencio.
- [ ] **Proyecto propio en ClickUp.** El trabajo se registra en el inbox de `enerbydev`
      (tareas `86bbn9wua` y `86bbnb3fz`) porque no existe `enerbydev/enerby-dev`, y crear
      proyectos no se hace sin pedirlo.
- [ ] **Contenido para Recursos.** El interruptor está listo; faltan las piezas. Se enciende
      cuando haya algo medido que contar, no antes.
- [x] ~~**Encender `just typecheck` de verdad.**~~ Hecho: pasa a `vue-tsc --build --force` y
      está probado en rojo. Al encenderlo apareció que el botón «Volver a entrar» del panel
      no hacía nada — `location` no resuelve en el scope de una plantilla de Vue.

      Pasar a `vue-tsc --build --force` y triar los ~29 diagnósticos que salen sobre código
      prístino (los de `D1Database` y `setHeader` son artefactos, no defectos: el
      `retry-after` funciona en runtime, medido).
- [ ] **Revisar los textos de Servicios con Rene.** Los seis servicios y sus entregables los
      redacté yo a partir del stack y del portafolio. Son plausibles y coherentes, pero
      comprometen a Rene con un alcance: conviene que los lea antes de que un cliente los use
      como referencia.

### v10 — 2026-12-17 · el CV deja de ser una página impresa

La campaña CV LaTeX (issues CV-01..CV-22) sustituye el PDF impreso por un documento LaTeX
compilado con Tectonic, con ES canónico y EN derivado por un pipeline que una persona
revisa.

- **PDF propio:** `just cv` genera ES/EN con la plantilla de `app/cv/` y compila dos veces;
  promueve a `public/cv/` solo si verifica. La web `/cv` y `/cv/en` sigue siendo la vista
  navegable. El generador Playwright se eliminó (CV-17): no hay dos pipelines.
- **ES canónico, EN derivado:** el panel edita solo ES; el EN lo escribe el pipeline por
  hash de contenido, con estados humano/máquina/revisado/pendiente. Una unidad de máquina
  sin revisar bloquea el release. El panel enseña el EN y no lo edita.
- **Lock por contenido:** `content/cv/lock.json` hashea entradas, PDF y entorno, y el build
  lo verifica. Reformatear no invalida; cambiar una palabra o un byte del PDF, sí.
- **Panel → `develop`:** publicar escribe `content/cv/es.json` + el agregado
  `content/cv.json` en `develop` (sin force; 409 si la rama se movió), nunca el EN ni
  `main`.
- **Workflow sin write-back:** `cv.yml` verifica en PR con `contents: read`; el dispatch
  regenera y, si hay cambios, empuja una rama nueva y abre PR a `develop`. Nunca escribe en
  `main` ni en `develop`.
- **Gates:** `just cv-verificar` (TeX, PDF, ATS, lock y pruebas) y `just cv-mutaciones`
  (17/17 detectadas). La caché de Tectonic se repara, no se reutiliza corrupta.
- **Estado real:** CV-01..CV-19 integrados en `feature/cv-latex`; CV-20 (documentación,
  runbook y rollback) en desarrollo; CV-21 (QA en `develop`) y CV-22 (release) pendientes.
  No hay protección de ramas: GitHub la rechaza en este plan (HTTP 403) y se documentan
  controles compensatorios, **sin afirmar que exista**.

## Reglas que este repo no negocia

- **El gate es el `justfile`.** El CI lo invoca; no lo copia.
- **Secretos bloquean, vulnerabilidades avisan** (ADR-0009).
- **Ningún CLAUDE.md** (LOOP-5).
- **Nada se declara verificado sin haberlo medido.** Una captura headless no cuenta, y una
  captura de página completa miente el doble.

## Los tableros publicados

- Dirección — https://claude.ai/code/artifact/aef8ee5d-ff24-4495-8946-0c045fa0b171
- Tablero de obra — https://claude.ai/code/artifact/64dd0789-0f4c-41b3-bb0a-ead2e94df2dd
- Panel interno (propuesta) — https://claude.ai/code/artifact/7c298c13-dbe0-4a8b-a0f1-3681014c4162

Sus fuentes son `docs/direccion.html` y `docs/tablero.html`, versionadas: se perdieron una
vez con una preempción por vivir solo en disco efímero.
