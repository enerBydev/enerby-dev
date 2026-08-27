/** Marca un mensaje como leído. */
export default defineEventHandler(async (evento) => {
  await exigirPanel(evento)
  const { id, leido } = await readBody<{ id: number; leido: boolean }>(evento)
  if (typeof id !== 'number') throw createError({ statusCode: 400, message: 'Falta el id' })

  const entorno = (evento.context.cloudflare?.env ?? {}) as { CONTACTO?: D1Database }
  if (!entorno.CONTACTO) throw createError({ statusCode: 503, message: 'Sin base de datos' })

  await entorno.CONTACTO.prepare('UPDATE mensajes SET leido = ? WHERE id = ?')
    .bind(leido ? 1 : 0, id)
    .run()
  return { ok: true }
})
