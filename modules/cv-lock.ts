/**
 * La frescura del CV dentro del build de Nuxt.
 *
 * ═══ POR QUÉ UN MÓDULO Y NO UNA PRUEBA ═══
 *
 * Cloudflare Pages no ejecuta `just`: ejecuta `pnpm install && pnpm run build`.
 * Una verificación que solo viva en el justfile no protege el despliegue real, y
 * el build publicaría un PDF que no corresponde con el contenido sin que nadie
 * se entere. Este módulo corre en el PROCESO del build (server-side), no en el
 * navegador: no se envía ni una línea al cliente.
 *
 * ═══ LA ÚNICA VÁLVULA ═══
 *
 * `NUXT_CV_LOCK_SALTAR=1` salta la comprobación SOLO en desarrollo y SOLO fuera
 * de CI. En un build de producción la variable se ignora a propósito: una
 * válvula que también abre en producción no es una válvula, es un agujero.
 */
/// <reference path="./cv-lock/nodo.d.ts" />
import { defineNuxtModule } from 'nuxt/kit'
import { epochDeclarado, verificarLockEnBuild } from './cv-lock/frescura.ts'

export const VARIABLE_SALTAR = 'NUXT_CV_LOCK_SALTAR'

export default defineNuxtModule({
  meta: {
    name: 'cv-lock',
    configKey: 'cvLock',
  },
  setup(_opciones, nuxt) {
    nuxt.hook('build:before', () => {
      const resultado = verificarLockEnBuild({
        raiz: nuxt.options.rootDir,
        dev: Boolean(nuxt.options.dev),
        saltar: process.env[VARIABLE_SALTAR] === '1',
        ci: Boolean(process.env.CI),
        epochEntorno: epochDeclarado(),
      })

      if (resultado.saltado) {
        console.info(`[cv-lock] verificación saltada en desarrollo (${VARIABLE_SALTAR}=1)`)
        return
      }
      if (resultado.problemas.length > 0) {
        throw new Error(
          [
            '[cv-lock] el lock del CV no corresponde con el contenido o los PDF servidos.',
            'Regenera con «just cv-pdf» (o rebasa con «just cv-lock») y vuelve a construir.',
            ...resultado.problemas.map((problema) => `  · ${problema}`),
          ].join('\n'),
        )
      }
      for (const limite of resultado.limites) console.info(`[cv-lock] límite: ${limite}`)
      console.info('[cv-lock] lock del CV vigente')
    })
  },
})
