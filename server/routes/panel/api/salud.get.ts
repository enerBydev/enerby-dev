/**
 * El estado de las integraciones, para el panel.
 *
 * Responde a la pregunta que hasta ahora solo se podía contestar rompiendo algo:
 * «¿el token que acabo de rotar funciona?». No escribe nada — ver `server/utils/salud.ts`.
 *
 * Va detrás de Access como el resto del panel: el detalle de un fallo dice qué le
 * falta exactamente a cada credencial, y eso no es información pública.
 */
import { saludGithub, saludResend } from '../../../utils/salud'

export default defineEventHandler(async (evento) => {
  await exigirPanel(evento)

  const config = useRuntimeConfig(evento)
  const entorno = (evento.context.cloudflare?.env ?? {}) as { CONTACTO?: unknown }

  // En paralelo: son dos llamadas a terceros y no dependen una de otra.
  const [github, resend] = await Promise.all([
    saludGithub(config.githubToken ?? '', config.public.githubRepo ?? ''),
    saludResend(config.resendKey ?? '', config.correoRemitente ?? ''),
  ])

  return {
    integraciones: [
      github,
      resend,
      {
        nombre: 'Base de datos',
        ok: Boolean(entorno.CONTACTO),
        detalle: entorno.CONTACTO
          ? 'binding CONTACTO presente'
          : 'sin binding: el formulario no puede guardar',
      },
      {
        nombre: 'Turnstile',
        ok: Boolean(config.turnstileSecret),
        detalle: config.turnstileSecret
          ? 'secreto configurado'
          : 'sin secreto: el formulario se cierra a propósito',
      },
    ],
  }
})
