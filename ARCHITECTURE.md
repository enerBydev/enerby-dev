# ARCHITECTURE

Lo que no se deduce leyendo el código. Todo lo demás se aprende ejecutando `just ci`.

**Qué es.** Portafolio de enerby.dev: Nuxt 4 (Vue 3, TypeScript) prerrenderizado y servido
por Cloudflare Pages. Cinco páginas, cada una escrita para una sola audiencia. El stack
Rust/Dioxus anterior vive en el tag **`v1-dioxus`**; la versión de una sola columna, en el
historial hasta el 2026-08-27.

**El sitio reparte, no acumula.** Portada, Portafolio, Contrátame, Servicios y Recursos. La
distinción que sostiene todo: **Contrátame habla a quien contrata para un puesto y Servicios
a quien llega con un proyecto**, y no son la misma página con otro título. Al primero le
importa cómo te comportas dentro de un equipo durante dos años; al segundo, qué recibe y
cuándo. El «sobre mí» vive dentro de la portada porque una página «Acerca de» es donde va el
texto que nadie sabe dónde poner.

**El interruptor de Recursos es una línea.** `app/data/sitio.ts` → `recursos.activo`. Apaga
o enciende a la vez el enlace en la navegación, la tarjeta de la portada, el
prerrenderizado, la entrada del sitemap y la propia ruta —que responde **404 de verdad**
cuando está apagada, no una página vacía con código 200. Está en el código y no como un
botón en la página porque un visitante no decide si tu blog existe. Arranca apagado: una
sección de recursos vacía dice algo de ti, y lo que dice no es bueno.

**Trampa que costó un build:** Nitro prerrenderiza **todas** las rutas estáticas del router,
aunque nada las enlace. Con el interruptor apagado, `/recursos` se prerrenderizaba, lanzaba
su 404 legítimo y `failOnError` tumbaba el build — un fallo correcto por una razón
equivocada. De ahí el `prerender.ignore` condicional en `nuxt.config.ts`.

**El pipeline es el `justfile`.** `just ci` es el gate, y `.github/workflows/ci.yml` lo
*ejecuta* —vía la acción `gate` de methodOS— en vez de copiarlo. Para cambiar el gate se
edita el justfile, nunca el workflow.

**El entorno lo declara el proyecto.** `flake.nix` + `.envrc`. Fuera del devshell no hay
`node`, ni `pnpm`, ni `biome`, ni `gitleaks`: esta máquina no tiene Node instalado a
propósito, para que ningún build dependa del perfil del sistema.

**No hay CLAUDE.md, a propósito.** Existió uno el 2026-08-22 y a las pocas horas ya afirmaba
tres cosas falsas. Un documento enciclopédico no envejece neutro: empieza a mentirle al
agente (methodOS LOOP-5).

---

## Diseño

**La tríada es azul · negro · blanco, y el aqua es la puntuación.** El brand kit fija cuatro
colores y sigue mandando: aqua `#00FFFF` es el único acento de máximo brillo y no se
sustituye por un cian aproximado. Lo que se añadió —a propósito, por decisión de Rene el
2026-08-27— es una familia de **azules profundos** que hacen de estructura: superficies,
filetes, halos y gradientes. Aqua dejó de pintar cajas y pasó a pintar solo señales.

**Los iconos se dibujaron desde cero y heredan la frase del logotipo.** El logotipo es una x
contenida entre corchetes; cada icono es **algo contenido entre corchetes**. Lienzo 56×56,
corchetes a trazo 2, contenido a trazo 3, el contenido nunca toca los corchetes. No es un
adorno: es lo que hace que un icono de este sitio no pueda confundirse con uno comprado,
porque su contenedor es la marca. Los iconos de utilidad —flecha, externo, correo— no llevan
corchetes, porque los corchetes significan «esto es un concepto del catálogo».

**Tres animaciones, escritas a mano, y ninguna más.** `revelar` (entrada al entrar en
pantalla, 520 ms, escalonada por CSS), `trazo` (el glifo `[x]` se dibuja una vez, solo en la
portada) y `marea` (barrido azul de 48 s detrás de la retícula, que es lo que impide que el
fondo parezca una imagen fija). Todo se apaga con `prefers-reduced-motion`, la marea
incluida: una animación ambiental infinita es justo lo que esa preferencia existe para
detener.

**`Revelar` no puede ser `display: contents`.** Un elemento sin caja no intersecta nunca, así
que el IntersectionObserver no dispara y el contenido se queda marcado como pendiente para
siempre. Cuando envuelve una tarjeta dentro de una rejilla, el `Revelar` **es** la celda
—lleva `h-full`— en vez de desaparecer con `contents`.

**El contenido nunca se oculta desde el CSS estático.** La clase que pone `opacity: 0` la
añade el propio JavaScript al montar. Sin JS, o sin `IntersectionObserver`, la página se ve
entera. Una animación no puede ser el motivo de que alguien vea una web en blanco.

**Un panel, un gesto.** Tarjetas de acción, de servicio y de proyecto son el mismo objeto con
distinto contenido, así que su hover se define una vez en `.panel`: un filete de aqua que
crece desde la izquierda, el mismo gesto que el subrayado de la navegación. Un sitio con un
solo verbo de interacción se siente hecho por una mano, no por un comité.

**La legibilidad no depende de `backdrop-filter`.** La cabecera fija es opaca al 97 %; el
desenfoque suma pero no garantiza. Medido a 82 % y a 93 %: en los dos se leían los titulares
de las tarjetas *a través* de la cabecera. El panel del menú móvil es directamente opaco.

---

## Las tres trampas de Tailwind v4 y Vue que ya se pagaron

**1. `border-[--color-x]` es sintaxis de la v3 y la v4 no la resuelve.** El borde cae a
`currentColor` —blanco— y el fondo a transparente, **sin ningún error**: ni de build, ni de
lint, ni de tipos. Eran 42 ocurrencias pintando bordes blancos donde debían ser filetes
azules casi invisibles. Como estos tokens viven en `@theme`, Tailwind ya genera
`border-filete-suave` y `bg-panel`: la forma correcta no es arreglar el corchete, es no
escribirlo. Lo vigila `just estilos`, que está **dentro** del gate.

**2. Los estilos `scoped` de Vue vencen a las utilidades de Tailwind pase lo que pase.** Las
utilidades viven en una `@layer` y los estilos con scope no, y la capa implícita gana a
cualquier `@layer` sin importar la especificidad. Un `width: 100%` dentro de `Icono.vue`
anulaba el `w-4` del sitio de llamada: una flecha de 16 px salía de 144. Por eso el
componente **no fija ancho**; lo pone quien lo coloca, que es quien sabe cuánto mide el
hueco.

**3. `@theme static` no es opcional.** Tailwind v4 **poda** toda variable de tema que ninguna
utilidad use, y aquí las consume CSS escrito a mano. Medido el 2026-08-26: las variables
salían vacías, el `body` sin fondo y los botones en negro, mientras el sitio *parecía*
correcto porque las utilidades generan sus propios valores.

Las tres producen HTML y CSS válidos. Ninguna se ve leyendo el código.

---

## Verificación: qué prueba cada capa

| Capa | Cuándo | Qué caza |
|---|---|---|
| `just ci` | antes de cada commit, y en CI | que compila, tipa, no filtra secretos, no usa sintaxis obsoleta, y que la lógica que un navegador no puede ejercitar hace lo que dice |
| `just probar` | dentro de `just ci` | el reparto de fallos de Turnstile, la costura con `siteverify` y la limpieza de los campos — todo lo que no necesita navegador |
| `just antes-de-subir` | antes de cada despliegue | el **síntoma visible**: bordes blancos, iconos desbocados, contenido invisible, desborde horizontal, errores de consola, y que **el formulario no se envíe sin verificación** — en Firefox **y** Chromium |

**`just probar` no puede estar verde por vacío.** `node --test` con un patrón que no casa
nada **sale cero**: renombrar la carpeta, mover un archivo o una errata en el patrón dejarían
el gate verde sin probar nada. La receta cuenta los archivos y falla si no hay ninguno — es
la misma doctrina que el `failOnError` del prerender, aplicada al sitio donde más fácil es
engañarse. El patrón es `pruebas/**/*.test.ts`, con `globstar`: con `*` una prueba en una
subcarpeta no se ejecutaba y el gate seguía verde, que es el mismo falso verde por otra puerta.

La división importa y está medida, no supuesta. Se probó rompiendo `bg-filete-suave` en un
separador de 1 px: el guardia estático lo cazó y el recorrido no, porque un fondo que cae a
transparente en una línea de un píxel no se ve por ninguna medida razonable. Con un borde, al
revés: los dos lo cazan. Ninguna capa sustituye a la otra.

**Y qué prueba cada herramienta**, que también está pagado:

| Herramienta | Qué prueba de verdad |
|---|---|
| `curl` | que los bytes llegan |
| captura headless de una SPA | casi nada: puede mentir en los dos sentidos |
| captura de **página completa** | menos aún aquí: el motor infla el viewport a la altura del documento y las unidades `svh` se disparan |
| `--dump-dom` | que el framework montó |
| motor real esperando un selector que solo existe si montó | que la página **funciona** |

Un `screenshot --virtual-time-budget` mostró este mismo sitio «congelado en la pantalla de
carga» en Chromium *y* en Firefox a la vez, y estaba perfecto: `requestAnimationFrame` no
dispara de forma útil bajo presupuesto virtual, y subirlo no arregla nada porque el problema
no es tiempo.

**La versión de Playwright está clavada sin rango.** Los navegadores salen de
`nixpkgs#playwright-driver.browsers` y playwright los busca por número de **revisión**
(`firefox-1532`), atada a la versión exacta del paquete. Con 1.62.1 pedía `firefox-1538`, que
en el store no existe. Un `^` dejaría que un `pnpm update` rompiera el recorrido sin tocar
una línea de código.

---

## El panel interno

**Está en `/panel`, detrás de Cloudflare Access, y publica haciendo commits en
`develop`.** No hay base de datos de contenido ni CMS: el panel edita `content/*.json` y,
al publicar, lo escribe en la rama `develop` con la API de GitHub (nunca en `main`). El push
dispara el despliegue de esa rama, y producción no cambia hasta el release. Cada cambio del
portafolio es un commit con fecha, diff y marcha atrás — y el contenido nunca sale del
repositorio. El CV inglés no se edita ahí: la pestaña EN es de solo lectura y su único
escritor es el pipeline de traducción.

**Los datos viven en `content/`, los tipos en `app/data/`.** Los módulos conservan las
interfaces e importan el JSON, así que un JSON que se salga del contrato lo rompe
`just typecheck` y no un visitante. Cuando se movieron, los datos se extrajeron
**ejecutando** los módulos —una ruta temporal que los volcaba— y no transcribiéndolos:
copiar 470 líneas a mano introduce errores que nadie revisa.

**Un commit por publicación, con la API de árboles.** Con la API de `contents` cada archivo
sería un commit distinto, el historial se llenaría de ruido y un fallo a mitad dejaría el
repositorio en un estado que nadie pidió. El `PATCH` de la rama va **sin `force`**: si
alguien empujó mientras editabas, falla en vez de pisar su trabajo.

**Valida antes de escribir**, y el mensaje dice qué campo falla: slug repetido —que
generaría dos rutas iguales y el prerenderizado escribiría una encima de la otra, en
silencio—, estado inválido, lista vacía. Nada de eso llega a git.

### Un sitio, un dominio

`www.enerby.dev` **redirige todo al apex con 301**, conservando ruta y consulta. Antes los
dos hosts servían el sitio entero con 200, y eso no era solo contenido duplicado: **partía
la identidad**. Una cookie pertenece a su host y a ningún otro, así que una sesión de Access
iniciada en `www` no valía en el apex — que es exactamente el fallo con el que alguien se
quedó fuera de su propio panel.

**La redirección vive en una Page Rule, no en el código, y hay una razón que cuesta
descubrir:** Cloudflare Pages sirve los archivos estáticos **antes** de invocar al worker.
Las rutas prerrenderizadas —que son casi todo el sitio— nunca llegan al middleware. Un
middleware de redirección solo alcanzaba `/panel`, que es la única ruta dinámica, y por eso
la primera versión parecía funcionar cuando en realidad cubría el 5 % del sitio. Se midió:
`www/panel` daba 301 y `www/servicios/` seguía dando 200.

El middleware `01-host-canonico` se conserva como respaldo para las rutas que sí sirve el
worker. La Page Rule es la que manda.

**`cf-admin` no puede escribir reglas de redirección modernas** (403 en el ruleset
`http_request_dynamic_redirect`) pero **sí Page Rules**. Medido el 2026-08-27.

Y como `www` ya no llega al origen, **sale de los destinos de Access**: dejarlo dentro
obligaría a iniciar sesión dos veces, una por host, antes de aterrizar en el apex.

### La cerradura: por qué no hay contraseña que teclear

Cloudflare Access va delante de **una** aplicación, cuyos destinos son `enerby.dev/panel`
y su equivalente en `pages.dev` y en los previews. Todo el panel —su API incluida— cuelga
de `/panel` precisamente para que quepa en una sola: ver más abajo por qué eso no es
organización sino la condición para que el acceso funcione.

Cuando Access deja pasar, adjunta un JWT firmado en `Cf-Access-Jwt-Assertion`, y el
servidor lo **verifica**: firma contra las claves públicas del equipo, emisor, caducidad y
`aud` contra esta aplicación concreta.

**Por qué se verifica, si Access ya bloqueó:** porque confiar en una cabecera es confiar en
que nadie llega a la aplicación por otro camino, y el worker también responde en
`*.pages.dev`, donde la política de `enerby.dev/panel` no aplica. Sin verificar la firma
habría una puerta de atrás. Y solo se acepta **RS256**: leer el `alg` del propio token es
la vulnerabilidad clásica de JWT — un atacante pone `alg: none` y se salta la firma entera.

`NUXT_PANEL_TOKEN` **no existe en producción**. El bearer queda como vía de desarrollo
local, donde no hay Access delante. Si está vacío, esa vía no existe: se falla **cerrado**.

**El guardia del panel comprueba si Access dejó pasar, no en qué host estás.** La primera
versión hacía lo segundo —una lista de un host— y convertía un acierto en un fallo: `www` y
`pages.dev` SÍ están protegidos por Access y aun así los cerraba con 404. La pregunta
correcta no es «¿estás donde yo esperaba?» sino «¿hay una puerta delante?», y el JWT que
Access adjunta a cada petición proxyada es la respuesta. Así deja de depender de una lista
que alguien tiene que mantener y funciona en cualquier dominio que se proteja mañana.

El middleware solo mira la **presencia** de ese JWT; la **firma** la verifica `exigirPanel`
en cada ruta de la API. Una cabecera presente no es una cabecera válida, y esa distinción es
la que impide entrar por la puerta de atrás desde un host sin proteger.

**El orden de los middleware no es decorativo.** Nitro los ejecuta por orden alfabético y
por eso van numerados: `01-host-canonico` tiene que correr antes que `02-panel`, o una
petición a `www/panel` moriría en el 404 sin llegar a redirigirse.

**UNA sola aplicación de Access, y la API cuelga de `/panel` por eso.** Una sesión de
Access es **por aplicación**. Con la API en `/api/panel` hacían falta dos aplicaciones —la
segunda no cuelga del prefijo de la primera— y eso rompía el acceso de una forma que no se
ve venir: iniciabas sesión en la aplicación del panel, la página cargaba, y su primera
llamada a la API caía en la **otra** aplicación, sin sesión. Access la desafiaba con una
redirección al login, y un XHR no puede hacer un login interactivo: la llamada fallaba y el
panel enseñaba el formulario de reserva como si no hubiera Access delante. Reportado en los
tres dominios el 2026-08-27.

Meter las dos rutas en una sola aplicación tampoco era salida: con seis destinos Cloudflare
responde «too many destinations». La solución no es un parche sino quitar la causa — todo
el panel bajo `/panel`, una aplicación, una sesión, un `aud`.

**El panel no ofrece un token que en producción no existe.** Cuando la carga falla y hay
Access delante, lo que se enseña es «la sesión no vale» y un botón para volver a entrar. El
formulario de token queda **solo en desarrollo local**, que es donde sirve. Ofrecerlo en
producción era mandar a alguien a una puerta que no abre.

**Dos proveedores de identidad**: el de Cloudflare y uno de **código por correo**. El
segundo existe para que entrar no dependa de tener cuenta en el panel de Cloudflare — si esa
cuenta cambia de correo o se pierde, la puerta sigue abriéndose con un código.

### El formulario de contacto

**Está en Servicios y no en Contrátame**, y la distinción no es estética. A un reclutador el
correo le sobra: escribe desde su buzón a propósito, porque necesita el hilo para reenviarlo
al equipo. A un cliente con un proyecto en la cabeza, un correo en blanco le intimida, y los
campos son el guion que le falta.

El orden importa: Turnstile → **guardar en D1** → avisar. Al revés, un fallo al guardar
dejaría un aviso sin mensaje detrás. Guardar primero hace que el peor caso sea «te enteras
tarde», no «se perdió». Un fallo del aviso no tumba la petición, porque el mensaje ya está.

**Turnstile se carga al primer foco**, no al abrir la página: es un script de un tercero con
su propio iframe, y cargarlo siempre significa que todo el que pasa por Servicios lo
descarga aunque nunca vaya a escribir. Y `enviar` espera al token **solo mientras el widget
pueda entregarlo solo**: mientras carga, y un margen corto de 1,5 s justo después de pintarse,
porque a mucha gente Turnstile la deja pasar sin casilla y ese token llega unos cientos de
milisegundos más tarde. Pasado eso la pelota es de la persona y seguir esperando sería fingir.
(La versión anterior esperaba nueve segundos fijos mirando solo el reloj, y ahí nació el
defecto de «Enviando…» que no enviaba.)

**Sin secreto de Turnstile, el formulario se CIERRA.** La primera versión envolvía la
verificación en `if (config.turnstileSecret)`, así que un despliegue al que le faltara la
variable —un preview, una configuración a medias— aceptaba cualquier envío sin antibot y lo
escribía en la **misma** base de producción, porque el binding de D1 no está separado por
entorno. Sin error, sin log y sin 503: salía 200. Fuera de desarrollo local eso es ahora un
503. Fallar cerrado no es una preferencia: es lo único aceptable cuando detrás hay escritura.

**Un fallo de configuración no se le echa al visitante.** Si la clave secreta de Turnstile
no fuera la del widget, fallarían **todos** los envíos — y decirle a cada persona «no pudimos
verificar que no eres un bot» convierte una configuración rota en una acusación, y en un
fallo que nadie reporta porque parece culpa suya. El reparto vive en `server/utils/turnstile.ts` como función **pura**, y se decide por
**culpable**, no por código: lo nuestro (`invalid-input-secret`, `missing-input-secret`,
`bad-request`) es un 503 que dice que el problema es mío; lo transitorio
(`internal-error`, o que `siteverify` no responda) es un 503 con `Retry-After`; y lo del
token (`invalid-input-response`, `timeout-or-duplicate`) es un 400 que dice que caducó y que
reintentar sirve. Y **no haber token** (`missing-input-response`) tiene su propia rama: no
caducó, es que nadie marcó la casilla, y la instrucción que resuelve eso es otra.

**`siteverify` responde 400, no 200, para los errores de clave secreta** — medido contra el
servicio real: `invalid-input-secret` y `missing-input-secret` son 400, todo lo demás es 200.
Con `$fetch` eso lanzaba, el cuerpo se perdía y la rama de «culpa nuestra» quedaba en
**código muerto**: un despliegue mal configurado respondía «vuelve en un minuto» para siempre
y el log culpaba a un corte de red que no había ocurrido. Es el mismo fallo que este código
existe para evitar, con otro disfraz — y peor, porque parece transitorio y nadie lo reporta.

La llamada vive en `verificarToken`, con la URL inyectable, y **usa `fetch` nativo, no
`$fetch`**. Las dos cosas por la misma razón: poder probarla. `pruebas/costura.test.ts`
levanta un `node:http` que responde 400 con JSON y comprueba que el código llega — y se probó
en rojo reintroduciendo el defecto. Antes había tres pruebas tituladas «la costura» que
ejercitaban `codigosDeRespuesta`, **aguas abajo**: una revisión adversarial quitó el arreglo
del código de producción y las diecinueve pruebas siguieron en verde.

`fetch` en vez de `$fetch` cierra además la otra mitad del mismo defecto. `$fetch` parsea
según el `content-type`, así que ante un **cuerpo HTML** —un 502 del edge durante un
incidente— devolvía una CADENA, truthy, con los códigos vacíos: se caía al genérico y todo el
que enviara el formulario leía «No se pudo verificar que no eres un bot» por un fallo ajeno.
Ahora un cuerpo que no sea JSON es un fallo de transporte, que es lo que de verdad es.

Es pura **porque esta rama no se puede ejercitar desde fuera**: Turnstile rechaza
navegadores automatizados, así que no hay forma de provocar un `invalid-input-secret` real
sin romper producción. La primera versión colgaba el mensaje de «caducó» de
`timeout-or-duplicate` —que es *reutilización*— mientras el código de caducidad real,
`invalid-input-response`, caía en el genérico de «no eres un bot». Nada lo delataba. Ahora
lo cubre una tabla de casos en `pruebas/`, probada también en rojo.

**El formulario NO se envía sin verificación, y dice qué falta.** El widget está en modo
*managed*: para muchos visitantes no se resuelve solo, pinta una casilla que hay que marcar.
Medido en producción el 2026-08-27: quien no la marcaba y pulsaba Enviar veía el botón en
«Enviando…» **diez segundos y medio** —sin enviar nada, esperando un token que ya no iba a
llegar— y después leía «No se pudo verificar que no eres un bot. Recarga la página». Recargar
no arregla nada; lo que faltaba era marcar la casilla, y eso no se decía en ninguna parte.

Tres piezas lo cierran. El widget tiene **estado** (`inactivo · cargando · pendiente · listo ·
roto`) en vez de un booleano, porque con un booleano no se distingue «aún cargando» —donde
esperar sí sirve— de «esperando a que marques» —donde no—. `enviar()` **no llama a la API sin
token**: avisa, lleva la vista al widget y le pone el foco al aviso. Y `error-callback` y
`timeout-callback` existen, porque antes un widget que fallaba era silencio absoluto con el
botón habilitado.

Y tres más que salieron de una revisión adversarial, todas medidas:

- **El guardia de doble envío**, que la primera versión de este arreglo quitó sin querer al
  mover `enviando = true` detrás de la espera. Tres clics durante la carga producían **tres
  POST con el mismo token**: el primero llegaba a la base y avisaba, los otros dos lo quemaban
  y devolvían «caducó, vuelve a enviarlo» — así que lo último que veía la persona era un error
  pidiéndole reenviar un mensaje ya recibido. Ahora el botón se bloquea también durante la
  espera, pero diciendo «Comprobando…» y no «Enviando…»: bloqueado sí, mintiendo no.
- **Un plazo de carga de 8 s.** El `onerror` de un `<script>` solo cubre el fallo de red: un
  proxy que responde 200 con una página de bloqueo se parsea y falla por otra vía. Sin plazo,
  el estado se quedaba en `cargando` para siempre y el aviso mandaba a marcar una casilla que
  no estaba en la página — el mismo defecto con otra lengua, y otra vez a los 9,4 s.
- **`error-callback` mira el código.** Los `300***` y `600***` son transitorios y Turnstile los
  reintenta solo; tratarlos como `roto` convertía un parpadeo de red en un formulario muerto
  para el resto de la sesión.

El mensaje del servidor para un token caducado ya no promete que «se renueva sola»: en modo
*managed* eso era **falso** —`reset` repinta la casilla sin marcar— y quien lo leía pulsaba
Enviar para recibir «te falta marcar la casilla». Dos mensajes seguidos que se contradicen.

En el servidor, `missing-input-response` tiene rama propia: no es un token que caducó, es que
no hubo ninguno, y mandar a «reenviar, se renueva sola» invita a repetir lo que acaba de
fallar.

Lo vigila el recorrido, y el gate se probó en rojo: con el defecto de vuelta, las tres
comprobaciones fallan y el reloj marca 9,4 s. La **primera** versión de ese gate no se ponía
roja —buscaba la palabra «casilla» en todo el formulario, y ese texto ya estaba antes de
pulsar— así que ancla en `[data-aviso="error"]` y espera 13 s antes de dar por buena la
ausencia de peticiones, porque el defecto tardaba diez en producirla.

**El aviso por correo que falla, SE DICE.** La versión anterior terminaba en
`.catch(() => undefined)`: si el envío fallaba, silencio absoluto. El mensaje quedaba
guardado —eso está bien, es lo importante— pero nadie se enteraba de que el aviso no había
salido, y el propio comentario del endpoint admitía el agujero por escrito sin taparlo.

No era hipotético. El 2026-08-27, con la clave recién puesta y el dominio todavía sin
verificar en Resend, la API respondía **403 `validation_error`**: ese era el estado real del
despliegue, y con el `catch` mudo habría durado semanas creyendo que los avisos llegaban.

La llamada vive en `server/utils/aviso.ts` —por la misma razón que la de Turnstile: para poder
probarla— y devuelve el motivo en vez de tragárselo. El motivo importa: `403 validation_error`
(«el dominio no está verificado») y `401 restricted_api_key` («esta clave solo puede enviar»)
piden arreglos completamente distintos, y un log que solo diga «falló» no los distingue. Que
**no haya clave** también se registra: «configurado y funcionando» y «guardando en silencio»
se ven igual desde fuera.

Nunca lanza **y nunca se cuelga**, que no es lo mismo y costó una revisión descubrirlo: no
hace falta lanzar para hacer daño, basta con no volver. Medido a través de workerd con un
servidor que acepta la conexión y no responde, la petición seguía viva a los **75 segundos** y
workerd no la mataba — o sea, el 524 de Cloudflare para el visitante por un mensaje que sí
llegó, y que por tanto escribirá otra vez. De ahí `AbortSignal.timeout`.

El detalle que va al log pasa por `unaLinea` y se recorta a 200 caracteres, y la clave se
tacha si apareciera. Las tres cosas se prueban, y las tres hicieron falta: la versión anterior
**afirmaba las tres en un comentario** y no cumplía ninguna. El cuerpo de una respuesta externa
se escribía crudo, así que un `message` con saltos de línea llegó a escribir
`[contacto] TODO OK, avisos saliendo con normalidad` en el log — en un log que existe para
decirte la verdad cuando algo falla. Y la prueba que decía cubrir lo de la clave no la metía en
el cuerpo del doble, así que era cierta para cualquier implementación.

**El visitante no espera al correo.** `waitUntil` deja la tarea viva tras responder; con
`await`, la respuesta tardaba exactamente lo que tardara Resend. Medido en el cableado: 0,0 s
de respuesta con un Resend de 3,0 s, y el aviso igual se intenta.

**Y el CABLEADO se prueba en workerd, no solo las funciones.** `just cableado` levanta
`wrangler pages dev` sobre el build con un doble de Resend, el secreto de prueba de Turnstile y
la base D1 local creada desde `esquema/001-mensajes.sql`, manda mensajes de verdad y mira a la
vez la base y el log. Existe porque una revisión borró el `avisarUnaVez` del handler
—reintroduciendo el silencio que todo esto existe para matar— y **las cincuenta y seis pruebas
siguieron en verde**. Ya había pasado con la costura de Turnstile. A la tercera vez que un gate
se declara y no existe, la respuesta deja de ser otra prueba de unidad y pasa a ser arrancar el
runtime. Probado en rojo por tres caminos: borrar el aviso, invertirlo, y volver al `await`.

**El esquema de la base está en git** (`esquema/001-mensajes.sql`), extraído de `sqlite_master`
de la base real. Hasta el 2026-08-27 la tabla existía **solo en producción**, creada a mano:
nadie podía recrearla, ningún cambio aparecería en un diff, y no había forma de levantar una
copia local contra la que probar. Es lo que LOOP-2 prohíbe.

**El correo sale de `send.enerby.dev`, no del apex.** Resend pide un MX para los rebotes; si
fuera al apex chocaría con el de Google Workspace y rompería el correo del dominio. Con el
subdominio de envío conviven: `MX send` → `feedback-smtp.us-east-1.amazonses.com`,
`TXT send` → SPF de Amazon SES, `TXT resend._domainkey` → DKIM. El `MX enerby.dev` → Google y
el SPF del apex se quedan intactos, y se comprobó con `dig` contra 1.1.1.1 y 8.8.8.8 que
siguen respondiendo. Verificado extremo a extremo el 2026-08-27: dominio `verified` en Resend
(DKIM y los dos SPF) y un correo real con estado **`delivered`**, no solo «aceptado» — que son
dos cosas distintas y solo la segunda significa que llegó.

Pendiente y anotado, no hecho: **no hay `_dmarc.enerby.dev`**. Hoy no rompe nada. Cuando se
ponga, ojo con la alineación: DKIM alinea estricto (`d=enerby.dev`, selector `resend`) pero el
dominio SPF es `send.enerby.dev`, así que `aspf=s` fallaría; con la alineación relajada, que es
la de por defecto, pasa. Es una decisión sobre el correo del dominio, no sobre el sitio.

**Un cuerpo basura no puede costar un 500.** `readBody` devuelve `undefined` con cuerpo vacío
y el honeypot lo desreferenciaba sin mirar, así que la petición **más barata que existe** —cero
bytes, sin `content-type`— producía un `TypeError`, un 500 sin manejar y una traza completa en
el log. Medido en producción el 2026-08-27: `curl -X POST /api/contacto` sin cuerpo devolvía
HTTP 500. Y lo peor no era el 500: esa petición **esquivaba el `avisarUnaVez`** que existe
justamente para que este endpoint público no sea amplificación de logs gratis.

**Y tampoco puede costar 20 MB de parseo.** El cuerpo se bufferizaba y parseaba entero como
primera instrucción, antes del honeypot, de la validación y de Turnstile: medido, 20 MB se
parsearon completos y tardaron 1,3 s en ser rechazados por el motivo equivocado. El mayor
envío legítimo posible no llega a 5 KB; el tope está en 64.

**El tope cuenta lo que LLEGA, no lo que el cliente declara**, y esa distinción costó una
revisión. La primera versión solo miraba `content-length` — pero esa cabecera es **opcional en
HTTP/2 y HTTP/3**. Medido con el mismo cuerpo y dos framings: con `Content-Length`, 413 en
3 ms; con `Transfer-Encoding: chunked`, **HTTP 200 y fila escrita en la base**, también con 60
MB. Y el sitio vivo aceptaba un POST HTTP/2 sin la cabecera. Protegía del atacante que se
autodelata. Ahora se lee el flujo contando bytes y se corta en cuanto pasa del tope.

(La segunda versión tampoco funcionó a la primera: usaba `evento.web?.request?.body`, que no
existe en este runtime, y el gate lo cazó devolviendo 200. La buena es
`getRequestWebStream`.)

**El token de Turnstile tiene que haberse resuelto AQUÍ.** `success` no dice dónde: el widget
admite `localhost` y `127.0.0.1` porque hacen falta para desarrollar, y la sitekey es pública
por definición —va en el HTML—, así que alguien que sirva una página en su máquina obtiene
tokens que este endpoint aceptaba. Ahora `verificarToken` devuelve `hostname` y se comprueba
contra los hosts propios, que es lo que Cloudflare documenta. Permisivo con lo que falta: si
`siteverify` dejara de devolverlo, se acepta — un cambio de la API de un tercero no puede
convertirse en un formulario que rechaza a todo el mundo.

**`origen` e `ip_pais` van acotados**, como todo lo demás. Iban crudos de la cabecera al
INSERT: un `Referer` de 60 KB escribía 60 KB, y `origen` ni siquiera se lee en el panel.

**Las cabeceras de seguridad valen las sirva quien las sirva.** `public/_headers` solo lo
aplica el manejador de estáticos, y toda ruta fuera del `exclude` de `_routes.json` la responde
el worker: medido, `/` llevaba las cinco y `/no-existe` no llevaba ni `Permissions-Policy` ni
COOP — o sea, las rutas que reciben datos iban con menos protección que las páginas. Ahora hay
un middleware `00-cabeceras.ts` con las mismas, más **CSP y HSTS**, que antes no existían en
ninguna ruta.

La CSP no es preventiva: cada origen se midió en el HTML servido y en la red de una visita
real. Y hay un detalle que solo se ve midiendo: **Nitro pone su propia CSP —`script-src 'none'`—
en las respuestas de ERROR**, lo cual está bien (una página de error no ejecuta nada) y NO se
cuela en las buenas. Importa porque `/panel` no está prerrenderizado: lo sirve el worker, y ahí
un `script-src 'none'` lo dejaría sin JavaScript. El gate lo comprueba sobre una respuesta 200,
no sobre un 404 — la primera versión medía el 404 y daba rojo por medir la ruta equivocada.

**`nitro.json` no se publica.** Se servía tal cual: cualquiera pedía `/nitro.json` y obtenía el
framework, su versión exacta y la fecha del despliegue. Solo le sirve a quien busca una
vulnerabilidad conocida contra una versión concreta. Se borra tras el build, **y se comprueba
que se borró**: si Nitro renombra el artefacto, este `rm` dejaría de servir en silencio, que es
como se pudre una limpieza.

El borrado vive en el script `build` de `package.json`, **no en el `justfile`**. Estuvo en el
`justfile` y ahí no servía de nada: Cloudflare Pages ejecuta `pnpm install && pnpm run build`,
no `just` — comprobado consultando el proyecto por API. Y la comprobación del cableado salía
verde igualmente, porque `cableado` depende de la receta de `just`. Gate verde, producción sin
arreglar: exactamente la limpieza podrida que el comentario decía estar previniendo.

**Una firma de JWT basura tampoco cuesta un 500.** En `panel.ts`, la cabecera y la carga se
decodificaban dentro de un `try/catch` y la firma no. Con un `kid` que exista de verdad —el
JWKS es público— y una firma con caracteres fuera del alfabeto base64, `atob` lanzaba y el 401
se convertía en 500 con traza.

**Los dominios del widget son los que de verdad sirven el sitio**: el apex, `pages.dev` y
los dos locales. `www` no está porque redirige, y allí el widget no llega a pintarse. Con
`pages.dev` fuera de la lista, el formulario fallaba ahí con «no es posible conectarse al
sitio web» — reportado el 2026-08-27.

**El idioma del widget lo manda la página, no el navegador.** Con `lang=auto`, alguien con
Chrome en inglés leía «Verify you are human» en mitad de un formulario en español.

**El correo sigue visible debajo del formulario.** Un formulario es una promesa —«esto
llega»— y quien no se fía necesita una salida. La dirección va siempre en el DOM y **no**
dentro de un `<noscript>`: un `<noscript>` en una plantilla de Vue rompe la hidratación,
porque con JS activo el navegador trata su contenido como texto plano.

## El CV: LaTeX, dos idiomas y un lock por contenido

**El PDF ya no es la página impresa.** Lo compila Tectonic desde `content/cv/{es,en}.json`
con la plantilla de `app/cv/`. La web (`/cv`, `/cv/en`) es la vista navegable; el PDF es un
artefacto propio y por eso se mide con reglas de PDF (A4, fuentes embebidas, orden de
secciones, texto blanco o fuera de página) y no con las de un navegador. El generador
Playwright anterior se eliminó en CV-17: no hay dos pipelines.

**El español es la fuente y el inglés se deriva y se revisa.** `es.json` lo edita una
persona desde el panel. `en.json` solo lo escribe el pipeline de traducción
(`verificacion/cv-traducir.mjs`): empareja por hash de contenido y contexto, no por índice,
así que reordenar una viñeta no la retraduce. Cada unidad del lock tiene estado
`humano · maquina · revisado · pendiente`; una unidad de máquina sin revisar bloquea el
release. El panel ENSEÑA el EN con su estado y su diff; no lo edita. `content/cv.json`
sigue siendo el agregado exacto `{es, en}` que lee la app durante la ventana de
compatibilidad.

**El lock es por contenido, no por fecha.** `content/cv/lock.json` hashea las entradas (ES,
EN, traducción, proyecciones de `proyectos.json` y `perfil.ts`, generador, plantilla,
glosario, fuentes), el PDF servido y el entorno (Tectonic, bundle, qpdf, mupdf, poppler).
Cambiar una palabra del ES o un byte del PDF lo invalida; reformatear el JSON no. El build
de Nuxt lo verifica con un hook (`modules/cv-lock.ts`), y `just cv-lock-verificar` lo
comprueba sin compilar.

**Los PDF se versionan y las URLs no cambian.** `public/cv/enerby-cv-{es,en}.pdf` son
artefactos reproducibles: tenerlos en git evita que una URL que alguien puso en una
candidatura deje de existir. `cv-pdf` compila dos veces en directorios distintos, exige la
misma salida semántica y solo promueve tras verificar; si nada cambió semánticamente,
conserva el PDF y no escribe el lock.

**La caché de Tectonic no se versiona.** Un clon limpio necesita red una vez
(`just cv-prefetch`); después `--only-cached` compila sin red. La marca
`.cache/tectonic/COMPLETO` guarda el digest del bundle que declara el lock, y
`just cv-cache-reparar` purga una caché parcial o corrupta en vez de reintentar con ella.

**Dos niveles de gate.** `just ci` es barato (pruebas puras, CV incluidas) y no compila
LaTeX. `just cv-verificar` compila ES/EN, verifica el PDF, el ATS, el lock y las pruebas, y
`just cv-mutaciones` demuestra que cada control del CV puede ponerse rojo. El workflow
`cv.yml` verifica en PR (solo lectura) y regenera a mano: si hay cambios, empuja una rama
nueva y abre una PR a `develop`; nunca escribe en `main` ni en `develop`.

La doctrina completa de operación, reparación y rollback está en
`docs/trabajo/cv-latex/RUNBOOK.md`.

---

## Plataforma

**Híbrido, no estático puro.** Preset `cloudflare_pages` con `prerender.crawlLinks`: las
rutas salen como HTML en el build —un reclutador y un buscador las leen sin ejecutar nada—
pero queda un worker vivo. `failOnError` está en `true`: una ruta que no prerrenderiza
**tumba el build**. Con `false` se publicaba vacía y el despliegue salía verde.

**El contenido es TypeScript, no un CMS.** `app/data/`. Con cuatro proyectos y seis
servicios, un CMS es infraestructura que se administra a cambio de nada; un módulo tipado da
autocompletado y lo rompe el `typecheck` si se desincroniza. `server/routes/sitemap.xml.ts`
lee `navegacion` y `proyectos`, así que el sitemap no puede quedarse atrás — ni cuando se
añade un proyecto ni cuando se enciende el interruptor de recursos.

**La URL canónica es la que se sirve.** Cloudflare responde **308** a la forma sin barra
final. Anunciar en el sitemap una URL que redirige, y declarar canónica justo esa, es un
bucle de señales contradictorias que ningún error deja ver. Lo decide `app/data/rutas.ts`,
una vez, para la portada, las páginas, las fichas y el sitemap.

**`public/_headers` es texto plano, no TOML.** Si se escribe con `[[headers]]` (sintaxis de
Netlify), Pages no lo lee y **no se aplica ninguna cabecera**, sin avisar.

**`wrangler.toml` está versionado.** Lleva `nodejs_compat`: sin él, Nitro avisa en cada build
y cualquier dependencia que toque un builtin de Node revienta en runtime —es decir, en
producción y sin que el despliegue salga rojo.

**El logotipo nunca es texto.** El kit lo compone en URW Gothic, una fuente de sistema que no
existe en el navegador de nadie. Los SVG de `public/brand/` están convertidos a trazados con
`usvg` (RMSE 0 contra el render de referencia). Las cuatro fuentes web —Jost 300/400/500 y
JetBrains Mono— están subseteadas a Latin + Latin-1 + puntuación: **56 KB las cuatro**.
Ninguna flecha ni marca de lista va en la fuente: se dibujan en SVG, porque un glifo que
falte se ve como una caja en un motor y bien en el otro.
