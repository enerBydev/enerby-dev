/** Marca un mensaje como leído. */
export default defineEventHandler(async (evento) => {
  await exigirPanel(evento)
  const { id, leido } = await readBody<{ id: number; leido: boolean }>(evento)
  if (typeof id !== 'number') throw createError({ statusCode: 400, message: 'Falta el id' })

  const entorno = (evento.context.cloudflare?.env ?? {}) as { CONTACTO?: D1Database }
  // Por la misma puerta que el formulario, y no por comodidad: este UPDATE se
  // olvidó del centinela en la primera versión, y con el binding revertido a la
  // base real marcaba como leída la fila de un cliente desde un preview. Era la
  // mitad de las escrituras del proyecto pasando por fuera de la defensa.
  const base = await baseParaEscribir(evento, entorno.CONTACTO)

  await base
    .prepare('UPDATE mensajes SET leido = ? WHERE id = ?')
    .bind(leido ? 1 : 0, id)
    .run()
  return { ok: true }
})
