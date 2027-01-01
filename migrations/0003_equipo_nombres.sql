-- Como en Tábora: solo el titular entra al panel (con su email). El equipo es una lista de nombres
-- y cada service o venta guarda quién atendió.
CREATE TABLE equipo (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  nombre TEXT NOT NULL CHECK (length(nombre) BETWEEN 1 AND 40),
  activo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX equipo_nombre ON equipo (comercio_id, nombre);
ALTER TABLE servicios ADD COLUMN atendio TEXT NOT NULL DEFAULT '';
ALTER TABLE ventas ADD COLUMN atendio TEXT NOT NULL DEFAULT '';
