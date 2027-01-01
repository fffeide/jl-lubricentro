-- El panel entra con código por email (Resend). El teléfono del equipo pasa a ser opcional.
CREATE TABLE admins_new (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  nombre TEXT NOT NULL,
  email TEXT CHECK (email IS NULL OR (email = lower(email) AND email LIKE '%_@_%._%')),
  telefono TEXT,
  rol TEXT NOT NULL DEFAULT 'dueno' CHECK (rol IN ('dueno', 'empleado')),
  activo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO admins_new (id, comercio_id, nombre, telefono, rol, activo, created_at)
  SELECT id, comercio_id, nombre, telefono, rol, activo, created_at FROM admins;
DROP TABLE admins;
ALTER TABLE admins_new RENAME TO admins;
CREATE UNIQUE INDEX admins_email ON admins (comercio_id, email) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX admins_telefono ON admins (comercio_id, telefono) WHERE telefono IS NOT NULL;
