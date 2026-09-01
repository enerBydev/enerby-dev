# La zona de Cloudflare: qué está configurado y por qué

Este archivo existe porque **estos ajustes no viven en git**. Son configuración de
zona, se cambian desde una consola o por API, y no aparecen en ningún diff — que es
exactamente lo que methodOS LOOP-2 señala como peligroso. No se puede versionar el
estado, pero sí la **decisión**: qué está puesto, por qué, y qué se descartó.

Todo lo de aquí se aplicó el **2026-08-27** con `cf-admin`, y se verificó midiendo.

---

## Los cuatro cambios de ese día, y el hallazgo que los provocó

Salieron de una auditoría adversarial del sitio. Cada uno responde a algo medido, no
a una lista de buenas prácticas.

### `email_obfuscation: on → off`

**Rompía el correo y no protegía nada.** Cloudflare reescribía todas las direcciones
del sitio como `/cdn-cgi/l/email-protection#…` con el texto visible
`[email protected]`. Quien navegaba sin JavaScript veía ese literal en el héroe y,
al pulsar, aterrizaba en un **404 de Cloudflare**: cero formas de escribir, en un
sitio cuya portada dice «Directo, sin formulario. El correo funciona desde hace
cincuenta años».

Y no protegía: en el **mismo HTML**, la dirección aparecía en claro dos veces —dentro
del JSON-LD y en `window.__NUXT__.config`—, así que cualquier raspador la leía igual.
Coste para el visitante, cero beneficio.

Medido después: 4 enlaces `mailto:` reales, 0 de `/cdn-cgi/`, sin placeholder.

### Límite de tasa en `/api/contacto`

**Turnstile era el único coste por fila escrita.** Los tokens son de un solo uso, así
que la relación era 1 token = 1 `INSERT`, sin tope por IP, por minuto ni por día. La
zona no tenía ninguna regla: las tres fases (`http_ratelimit`,
`http_request_firewall_custom`, `http_request_firewall_managed`) devolvían «could not
find entrypoint ruleset».

Regla: `(http.request.uri.path eq "/api/contacto" and http.request.method eq "POST")`
→ `block`, por `ip.src` + `cf.colo.id`.

**Los números los impone el plan Free, no el criterio**: la API rechaza cualquier
ventana que no sea 10 s (*«can only use a period among [10]»*) y cualquier bloqueo
que no sea 10 s. Así que son **3 peticiones / 10 s, bloqueo de 10 s**. Con un plan de
pago convendría una ventana larga y un bloqueo largo — 5 cada 10 minutos, por
ejemplo—, porque lo que interesa frenar es la insistencia sostenida, no la ráfaga.

Medido: al sexto POST seguido llega el **429**, el bloqueo se levanta solo, y `/`,
`/servicios/`, `/portafolio/` y `/cv/` siguen en 200.

### DMARC en observación

**No existía `_dmarc.enerby.dev`**, y el dominio sí envía correo por dos vías
distintas (Google Workspace en el apex, Resend desde `send.`). Sin DMARC no hay
política que le diga a un receptor qué hacer con un correo que no alinea, y el SPF
está en `~all` (softfail): un correo falsificado con `From: hola@enerby.dev` se
entrega igual, a lo sumo marcado como sospechoso.

```
v=DMARC1; p=none; rua=mailto:hola@enerby.dev; ruf=mailto:hola@enerby.dev; fo=1; adkim=r; aspf=r
```

Dos decisiones que no son por defecto:

- **`p=none`** — observa y no bloquea. Publicar `quarantine` sin haber leído los
  informes es apostar el correo del dominio a que no hay ningún remitente legítimo
  olvidado. **El siguiente paso es leer los agregados unas semanas y entonces
  endurecer.** Mientras siga en `none`, esto informa pero no defiende.
- **`adkim=r; aspf=r`** (alineación relajada) — DKIM firma con `enerby.dev` pero el
  dominio SPF es `send.enerby.dev`. Con alineación estricta, `aspf=s` fallaría en
  todos los avisos del formulario.

### `min_tls_version: 1.0 → 1.2` (y `always_use_https: off → on`)

TLS 1.0 y 1.1 están retirados desde 2020 y el edge ya servía 1.2 y 1.3. `always_use_https`
no estaba en el hallazgo original pero es el par del HSTS que emite el código
(`server/middleware/00-cabeceras.ts`): sin él, la primera visita por `http://` viaja
en claro antes de que llegue la redirección.

Aviso sobre la verificación: **desde la máquina de desarrollo no se puede comprobar
que el servidor rechaza TLS 1.0**, porque su propio OpenSSL ya no lo ofrece y el
error es indistinguible. La confirmación buena es la API (`min_tls_version = "1.2"`);
lo medible desde fuera es que 1.2 y 1.3 responden 200 y que se negocia 1.3.

---

## Preview tiene su propia base (2026-09-01)

Hasta ese día, preview y producción compartían el `database_id` de D1. Como cada push
a **cualquier** rama publica un `*.enerbydev.pages.dev` en vivo con el formulario
funcionando, una rama a medias escribía en el registro real de mensajes de clientes —
y una vez dentro, una fila de prueba es indistinguible de una de verdad.

Ahora hay `enerby-contacto-preview` (`22fd0769-…`), con el esquema aplicado desde el
mismo `esquema/001-mensajes.sql`, y el binding del entorno preview apuntado a ella.
Declarado en `wrangler.toml`, no solo en la consola.

**Verificado por escritura, no por configuración:** con el secreto de prueba de
Turnstile puesto temporalmente en preview, un POST al host de preview devolvió 200 y
la fila apareció en la base de preview (0 → 1) mientras producción se quedaba en 3.
Después se restauró el secreto real.

### El arreglo se deshizo solo, y por qué

Dieciséis minutos después de apuntar preview a su base, un push a otra rama lo
devolvió a `da82be93`. No fue un descuido: es cómo funciona Pages.

**La configuración del proyecto se deriva del `wrangler.toml` de la rama que se
construye, en cada build.** Una rama que no declare `[env.preview]` cae al bloque de
nivel superior —que es producción— y de paso sobrescribe la configuración guardada
del proyecto. Con `preview_deployment_setting: "all"`, *toda* rama se publica, así
que basta con empujar cualquiera de las antiguas para revertirlo.

Es decir: **declararlo en `wrangler.toml` protege solo a la rama que lo lleva.**

Lo que sí se queda hecho es el centinela de `server/utils/entorno.ts`: cada base
lleva una fila `meta(entorno)` y el endpoint se niega a escribir si no cuadra con el
host que atiende. Fuera de producción falla cerrado —incluida la base sin marcar—; en
producción no, porque tumbar el formulario real por un centinela sería peor que el
problema que evita. Eso ningún push lo puede deshacer.

---

### Dos cosas que cuestan una hora si no están escritas

**Con un `wrangler.toml` en el repo, la API no puede escribir un `plain_text`.** Se
puso `NUXT_HOSTS_TURNSTILE` con `type: "plain_text"`, la API respondió
`success: true`, y la variable **no aparecía** al releer. Con `secret_text` se guardó
a la primera.

No es un bug de la API: es que el fichero de configuración manda. Y la regla es de
**categoría, no de campo declarado**: con un fichero presente, Pages congela toda la
clase de campos que ese fichero *puede* declarar —`vars` entre ellos—, los declare o
no. Por eso la escritura se descartó **aunque este `wrangler.toml` no tenga ninguna
sección `[vars]`**. Los secretos no son de esa clase, y por eso sí se guardan.

Decirlo como «los campos que el fichero declara» sonaba razonable y predecía justo lo
contrario de lo medido dos párrafos antes. Es la misma regla que hizo que el binding
de D1 se revirtiera solo (ver arriba).

**La consecuencia práctica:** una variable NO secreta va en `[vars]` y
`[env.preview.vars]` del `wrangler.toml`, no por API. Meterla como `secret_text` para
que «se quede» funciona, y es exactamente el atajo que hay que no tomar. Y en
cualquier caso: **releer siempre después de escribir**, porque el `success` no
garantiza nada.

**Para probar el formulario en un preview hacen falta DOS variables, no una.** Con el
secreto de prueba de Turnstile, `siteverify` responde `hostname: "example.com"`, y la
comprobación de host del endpoint lo rechaza con razón. Hay que poner también
`NUXT_HOSTS_TURNSTILE=example.com`. Las dos se quitan al terminar: el secreto de
prueba deja el endpoint sin antibot en un host público.

---

## Lo que estaba puesto antes y sigue igual

| | |
|---|---|
| Zona | `enerby.dev`, dos NS de la cuenta (`jason` / `jill`) |
| Correo | MX del apex → `smtp.google.com` (Workspace), SPF `include:_spf.google.com` |
| Envío | `send.enerby.dev` → SES de Resend, DKIM en `resend._domainkey` |
| Page Rule | `www.enerby.dev/*` → `https://enerby.dev/$1`, 301 |
| Turnstile | widget `enerby.dev contacto`, modo *managed*, dominios: apex, `pages.dev`, `localhost`, `127.0.0.1` |
| Access | una aplicación sobre `/panel`, un solo `aud`, tres destinos |
| WAF | `off`; `security_level: medium`; `browser_check: on` |

---

## Lo que NO se hizo, y por qué

- **HSTS en la zona.** Lo emite el código, con `max-age` de seis meses y **sin
  `includeSubDomains`**. Activarlo también en la zona duplicaría la cabecera, y
  extenderlo a subdominios es una decisión que se toma sabiendo qué cuelga de
  `enerby.dev` — `send.` existe para el correo. Se puede endurecer después; lo que no
  se puede es deshacer deprisa, porque los navegadores lo recuerdan.
- **Registros CAA.** No los hay. Limitarían qué autoridades pueden emitir certificados
  para el dominio. Cloudflare gestiona el certificado Universal, así que ponerlos mal
  rompe la renovación: merece hacerse a conciencia, no de pasada.
- **`localhost` y `127.0.0.1` fuera del widget de Turnstile.** Siguen porque hacen
  falta para desarrollar. El riesgo que abrían —un token resuelto en la máquina de
  otro— está cerrado en el servidor: `hostAceptable()` comprueba el `hostname` que
  devuelve `siteverify`.
