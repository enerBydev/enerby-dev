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
      ignore: sitio.recursos.activo ? [] : ['/recursos'],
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
        // precargan las DOS que aparecen en la primera pantalla: la ligera compone
        // todos los titulares y la mono, las etiquetas. La 500 no se precarga
        // porque no aparece hasta bien entrada la página.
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

  typescript: {
    typeCheck: false, // lo corre `just typecheck`, no cada build de dev
    strict: true,
  },
})
