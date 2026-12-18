import { esHostDeProduccion } from '../utils/entorno'

/**
 * Las cabeceras de seguridad, para lo que responde el WORKER.
 *
 * ═══ POR QUÉ NO BASTA CON `public/_headers` ═══
 *
 * Porque Cloudflare Pages aplica `_headers` a lo que sirve el manejador de
 * ESTÁTICOS, y toda ruta que no esté en el `exclude` de `_routes.json` la responde
 * el worker con las cabeceras por defecto de Nitro. El archivo `_headers` declara
 * `/*` con cinco cabeceras y su comentario daba por hecho que valían para todo.
 *
 * Medido en producción el 2026-08-27: `/` (estática) devolvía las cinco;
 * `/no-existe` y `/api/contacto` (worker) no devolvían ni `Permissions-Policy` ni
 * `Cross-Origin-Opener-Policy`. Es decir, justo las rutas dinámicas —las que
 * reciben datos— iban con menos protección que las páginas.
 *
 * Con este middleware valen las sirva quien las sirva. `_headers` se queda: cubre
 * los estáticos sin gastar una invocación del worker, y aquí no llegan.
 *
 * El número `00` es deliberado: Nitro ordena los middlewares alfabéticamente y las
 * cabeceras tienen que ponerse antes de que otro haga `throw` o redirija.
 */

/**
 * La política de contenido.
 *
 * ═══ POR QUÉ CADA ORIGEN ESTÁ AQUÍ ═══
 *
 * Ninguno es preventivo: los cuatro se midieron en el HTML servido y en la red de
 * una visita real.
 *
 *   `challenges.cloudflare.com`  el script de Turnstile, que se inserta en tiempo de
 *                               ejecución al primer foco, y su iframe del reto.
 *   `static.cloudflareinsights.com`  el beacon que inyecta el propio Cloudflare.
 *   `cloudflareinsights.com`     adonde ese beacon manda sus datos.
 *   `'unsafe-inline'` en script  el `<script type="importmap">` de Nuxt y los dos
 *                               bloques JSON-LD, que van en línea. Con hashes se
 *                               podría cerrar, pero el importmap cambia en cada
 *                               build y un hash caducado rompe el sitio entero: eso
 *                               sería cambiar una protección por una avería.
 *
 * `'unsafe-inline'` en estilos es inevitable con Vue: los estilos con ámbito y las
 * transiciones se aplican por atributo `style`.
 *
 * `object-src 'none'` y `base-uri 'self'` no cuestan nada y cierran dos vectores
 * clásicos que ningún sitio moderno necesita.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self' https://challenges.cloudflare.com https://cloudflareinsights.com https://static.cloudflareinsights.com",
  'frame-src https://challenges.cloudflare.com',
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ')

/**
 * HSTS: seis meses, sin `includeSubDomains` todavía.
 *
 * Sin esta cabecera, la primera visita de alguien que teclea `enerby.dev` sin
 * esquema viaja en claro: el edge responde 301 a HTTPS, pero el navegador no
 * recuerda nada y repite el viaje en claro la próxima vez. HSTS convierte esa
 * redirección en una regla que el navegador aplica solo.
 *
 * SIN `includeSubDomains` a propósito: `send.enerby.dev` existe para el correo y
 * no sirve HTTP, pero comprometer todos los subdominios presentes y futuros a
 * HTTPS-only es una decisión que se toma sabiendo qué hay debajo, no de pasada. Se
 * puede endurecer después; lo que no se puede es deshacer deprisa.
 */
const HSTS = 'max-age=15552000'

const CABECERAS: Record<string, string> = {
  'content-security-policy': CSP,
  'strict-transport-security': HSTS,
  'x-frame-options': 'DENY',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'cross-origin-opener-policy': 'same-origin',
  'permissions-policy':
    'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()',
}

export default defineEventHandler((evento) => {
  const esProd = !import.meta.dev && esHostDeProduccion(getRequestHost(evento))
  for (const [nombre, valor] of Object.entries(CABECERAS)) {
    if (
      !esProd &&
      (nombre === 'x-frame-options' ||
        nombre === 'strict-transport-security' ||
        nombre === 'cross-origin-opener-policy')
    ) {
      continue
    }
    if (!esProd && nombre === 'content-security-policy') {
      let csp = valor.replace("frame-ancestors 'none'", 'frame-ancestors *')
      if (import.meta.dev) {
        csp = csp
          .replace(
            "script-src 'self' 'unsafe-inline'",
            "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
          )
          .replace("connect-src 'self'", "connect-src 'self' ws: wss:")
          .replace("img-src 'self' data:", "img-src 'self' data: blob:")
          .replace('frame-src ', "frame-src 'self' ")
      }
      setResponseHeader(evento, nombre, csp)
      continue
    }
    setResponseHeader(evento, nombre, valor)
  }
})
