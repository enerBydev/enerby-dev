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
-- Son DOS bases con el mismo esquema desde el 2026-09-01: preview dejó de escribir en
-- la de producción.
--
-- Y este fichero NO las mantiene sincronizadas solas, aunque sea el origen de las
-- dos. Nada lo aplica a las bases remotas —`just cableado` solo lo corre contra la
-- local— y un `CREATE TABLE IF NOT EXISTS` es un no-op sobre una tabla que ya
-- existe, así que tampoco puede converger una base que ya haya derivado. Hay que
-- aplicarlo A MANO en las dos, con los comandos de arriba, y nada comprueba que se
-- haya hecho. Hoy son idénticas porque se compararon columna a columna, no porque
-- ningún mecanismo lo garantice.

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

-- ── Qué base es esta ─────────────────────────────────────────────────────────
--
-- La comparten dos entornos que NO deben mezclarse, y la configuración de Pages no
-- alcanza para garantizarlo: se deriva del `wrangler.toml` de la rama que se
-- construye, así que empujar una rama que no declare `[env.preview]` devuelve
-- preview a la base de producción. Pasó dieciséis minutos después del arreglo.
--
-- Por eso cada base dice quién es, y el código lo comprueba antes de escribir. La
-- comprobación es una PUERTA, `baseParaEscribir` en `server/utils/entorno.ts`: para
-- escribir hay que pedirle la base, así que una escritura nueva no puede olvidarse
-- de ella. La primera versión sí se olvidó — el `UPDATE` del panel escribía por
-- fuera— y eso es la mitad de las escrituras del proyecto.
--
-- Es la única defensa que ningún push puede deshacer.
--
-- La tabla se crea vacía a propósito: el VALOR no puede vivir en un fichero
-- compartido por las dos bases. Se pone una vez, por base:
--
--   INSERT INTO meta (clave, valor) VALUES ('entorno', 'produccion')
--     ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor;
--
-- Sin esa fila, un despliegue que no sea producción se niega a escribir. Es
-- deliberado: falla cerrado justo donde el daño sería escribir en el registro real.
CREATE TABLE IF NOT EXISTS meta (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);
