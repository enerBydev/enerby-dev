import tailwindcss from '@tailwindcss/vite'
import { sitio } from './app/data/sitio'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  // Tailwind v4 entra por su plugin de Vite. No hay tailwind.config.js: la v4 es
  // CSS-first y toda la configuración vive en @theme dentro de main.css.
  vite: {
    plugins: [tailwindcss()],
  },

  css: ['~/assets/css/main.css'],

  // Cloudflare Pages, git-conectado. `cloudflare_pages` produce dist/ con su
  // _worker.js; el proyecto de Pages ya apunta ahí.
  //
  // HÍBRIDO a propósito: las rutas se prerrenderizan en el build —un portafolio
  // debe ser HTML estático para que un reclutador y un buscador lo lean sin
  // ejecutar nada— pero queda un worker vivo para lo que sí necesite servidor,
  // como el formulario de contacto. No hay que elegir entre estático y fullstack.
  nitro: {
    preset: 'cloudflare_pages',
    prerender: {
      crawlLinks: true,
      routes: ['/', '/404.html', '/sitemap.xml'],
      // Nitro prerrenderiza TODAS las rutas estáticas del router, aunque nada las
      // enlace. Sin esta exclusión, /recursos se prerrenderizaba con el interruptor
      // apagado, la página lanzaba su 404 legítimo y `failOnError` tumbaba el build
      // — un fallo correcto por una razón equivocada. Apagado, la ruta no se genera
      // y el worker responde 404 en vivo, que es lo que debe pasar.
      // El panel es dinámico: necesita el Worker vivo para hablar con su API.
      // Prerrenderizarlo publicaría una copia estática de la pantalla de acceso.
      ignore: [...(sitio.recursos.activo ? [] : ['/recursos']), '/panel'],
      // Un prerender que falla debe TUMBAR el build. Con `false` la ruta rota se
      // publicaba igual —vacía— y el despliegue salía verde: un gate que no puede
      // ponerse rojo no informa de nada.
      failOnError: true,
    },
  },

  app: {
    head: {
      htmlAttrs: { lang: 'es' },
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: 'any' },
        { rel: 'apple-touch-icon', href: '/icons/icon-180.png' },
        // Las fuentes se autoalojan y son críticas para el primer pintado. Se
        // precargan las TRES que aparecen en la primera pantalla del SITIO: la
        // ligera y la normal componen los titulares, y la mono las etiquetas.
        //
        // El comentario anterior decía «las DOS» con tres entradas debajo, y añadía
        // que la 500 «no aparece hasta bien entrada la página». Lo segundo es cierto
        // en el sitio y FALSO en el CV, donde la 500 pinta el nombre a 256 px del
        // borde superior — o sea, en la primera pantalla. Por eso el layout de la
        // hoja precarga la suya aparte: esto es la cabecera del sitio, no la del CV,
        // y una lista global no puede acertar en las dos.
        {
          rel: 'preload',
          as: 'font',
          type: 'font/woff2',
          href: '/fonts/jost-300.woff2',
          crossorigin: '',
        },
        {
          rel: 'preload',
          as: 'font',
          type: 'font/woff2',
          href: '/fonts/jost-400.woff2',
          crossorigin: '',
        },
        {
          rel: 'preload',
          as: 'font',
          type: 'font/woff2',
          href: '/fonts/jbmono-400.woff2',
          crossorigin: '',
        },
      ],
      meta: [
        { name: 'theme-color', content: '#04070b' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ],
    },
  },

  // Los secretos NO llevan valor aquí: se rellenan desde el entorno del despliegue
  // (NUXT_PANEL_TOKEN, NUXT_GITHUB_TOKEN). Lo que va en `public` sí viaja al
  // navegador, así que ahí solo hay identificadores, nunca credenciales.
  runtimeConfig: {
    panelToken: '',
    githubToken: '',
    turnstileSecret: '',
    resendKey: '',
    // De DÓNDE sale el aviso, que no es lo mismo que a dónde llega. Con las dos
    // direcciones iguales el correo aparece en la bandeja como enviado por uno
    // mismo. Es un buzón del dominio verificado en Resend —el DKIM está en el apex,
    // `resend._domainkey.enerby.dev`— así que no hace falta dar de alta nada.
    //
    // Va FUERA de `public` aposta: `public` se serializa en `window.__NUXT__.config`
    // de todas las páginas, y esto no lo usa ni una línea del cliente. Publicarlo
    // sería regalar una segunda dirección cosechable a cambio de nada — justo lo
    // que hizo inútil la ofuscación de correo que se quitó de la zona.
    correoRemitente: 'formulario@enerby.dev',
    // Vacío = la URL real de Resend. Se puede apuntar a un doble para probar el
    // CABLEADO del aviso en workerd, no solo la función suelta.
    resendUrl: '',
    /**
     * Hosts extra aceptados como origen de un token de Turnstile, separados por
     * comas. Vacío en producción: los propios ya están en el código. Existe para
     * que la verificación de cableado pueda usar el secreto de PRUEBA, que resuelve
     * los retos en `example.com`.
     */
    hostsTurnstile: '',
    public: {
      githubRepo: 'enerBydev/enerby-dev',
      githubRama: 'main',
      // La clave de sitio de Turnstile es PÚBLICA por diseño: va incrustada en la
      // página. La que no puede salir de aquí es el secreto, y ese vive arriba.
      turnstileSiteKey: '0x4AAAAAAEde92sO3uHJDX4Z',
      correoAviso: 'hola@enerby.dev',

      // El host canónico, en un solo sitio: lo usa el guardia que hace que el
      // panel no exista fuera de él.
      sitioUrl: 'https://enerby.dev',
      // Ni el dominio del equipo ni los `aud` son secretos: el dominio aparece en
      // la URL de login y los `aud` viajan dentro del propio JWT. Lo que importa
      // es que el servidor los COMPRUEBE, no que estén escondidos.
      accessDominio: 'green-scene-ee00.cloudflareaccess.com',
      // UNA aplicación de Access, y por tanto UN `aud`. Había dos —una para la
      // página y otra para su API— y eso rompía el acceso: una sesión de Access es
      // POR APLICACIÓN, así que la llamada de la página a su propia API caía en
      // otra aplicación sin sesión y Access la desafiaba. Con la API colgando de
      // /panel, una sola aplicación cubre las dos cosas.
      accessAud: ['a65ed2d5548563cd1795649211addcd06e0cc677fd01749bf9531a87fc40c0c1'],
    },
  },

  typescript: {
    typeCheck: false, // lo corre `just typecheck`, no cada build de dev
    strict: true,
  },
})
