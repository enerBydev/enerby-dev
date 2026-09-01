-- La tabla del formulario de contacto.
--
-- ═══ POR QUÉ ESTÁ AQUÍ, Y NO SOLO EN PRODUCCIÓN ═══
--
-- Porque hasta el 2026-08-27 NO estaba: la tabla existía únicamente en la base de
-- producción, creada a mano, sin nada en git. Eso significa tres cosas, y las tres
-- malas: nadie puede recrear la base, ningún cambio de esquema aparece en un diff,
-- y no hay forma de levantar una copia local para probar contra ella. Es
-- exactamente lo que methodOS LOOP-2 prohíbe — la superficie de ejecución se
-- declara en git, no en una consola que nadie revisa.
--
-- Se extrajo de `sqlite_master` de la base real, así que esto ES lo que hay en
-- producción, no una reconstrucción de memoria.
--
--   Aplicar en local:   wrangler d1 execute enerby-contacto --local --file esquema/001-mensajes.sql
--   Aplicar en remoto:  wrangler d1 execute enerby-contacto --remote --file esquema/001-mensajes.sql
--   Y en preview:       wrangler d1 execute enerby-contacto-preview --remote --file esquema/001-mensajes.sql
--
-- Son DOS bases con el mismo esquema desde el 2026-08-28: preview dejó de escribir en
-- la de producción. Este fichero es la única fuente de las dos, así que no pueden
-- divergir sin que alguien lo haga a propósito.

CREATE TABLE IF NOT EXISTS mensajes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  creado      TEXT    NOT NULL,
  nombre      TEXT    NOT NULL,
  correo      TEXT    NOT NULL,
  empresa     TEXT,
  tipo        TEXT    NOT NULL,
  plazo       TEXT,
  presupuesto TEXT,
  mensaje     TEXT    NOT NULL,
  origen      TEXT,
  ip_pais     TEXT,
  leido       INTEGER NOT NULL DEFAULT 0
);

-- El panel lista por fecha descendente y nada más: es el único orden que se pide.
CREATE INDEX IF NOT EXISTS idx_mensajes_creado ON mensajes (creado DESC);
