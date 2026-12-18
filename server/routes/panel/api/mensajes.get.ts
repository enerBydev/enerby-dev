/**
 * Los mensajes del formulario, para el panel.
 *
 * Se leen de D1 y no se borran nunca desde aquí: un panel que borra mensajes con
 * un clic acaba borrando el que no era. Marcar como leído sí; borrar, desde la
 * consola de D1 y a propósito.
 */
export default defineEventHandler(async (evento) => {
  await exigirPanel(evento)

  const { base } = obtenerBaseContacto(evento)

  const r = await base
    .prepare(
      `SELECT id, creado, nombre, correo, empresa, tipo, plazo, presupuesto, mensaje, leido
     FROM mensajes ORDER BY creado DESC LIMIT 200`,
    )
    .all()

  return { mensajes: r.results ?? [], sinBase: false }
})
