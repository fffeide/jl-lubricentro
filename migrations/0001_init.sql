-- JL Lubricentro: base propia. Toda tabla de negocio lleva comercio_id.
PRAGMA foreign_keys = ON;

CREATE TABLE comercios (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  whatsapp TEXT NOT NULL DEFAULT '',
  fidelidad_modo TEXT NOT NULL DEFAULT 'fijo' CHECK (fidelidad_modo IN ('fijo', 'monto')),
  puntos_fijos INTEGER NOT NULL DEFAULT 10 CHECK (puntos_fijos >= 0),
  monto_por_punto INTEGER NOT NULL DEFAULT 1000 CHECK (monto_por_punto > 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE admins (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  nombre TEXT NOT NULL,
  telefono TEXT NOT NULL,
  rol TEXT NOT NULL DEFAULT 'dueno' CHECK (rol IN ('dueno', 'empleado')),
  activo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (comercio_id, telefono)
);

CREATE TABLE grupos (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'flota' CHECK (tipo IN ('flota', 'concesionaria', 'alquiler', 'transporte', 'logistica', 'otro')),
  cuit TEXT NOT NULL DEFAULT '',
  contacto_nombre TEXT NOT NULL DEFAULT '',
  contacto_email TEXT NOT NULL DEFAULT '',
  telefono TEXT NOT NULL DEFAULT '',
  direccion TEXT NOT NULL DEFAULT '',
  notas TEXT NOT NULL DEFAULT '',
  activa INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE clientes (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  nombre TEXT NOT NULL,
  telefono TEXT,
  dni TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  notas TEXT NOT NULL DEFAULT '',
  ultima_visita TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX clientes_telefono ON clientes (comercio_id, telefono) WHERE telefono IS NOT NULL;
CREATE INDEX clientes_ultima ON clientes (comercio_id, ultima_visita);

CREATE TABLE grupo_roles (
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  grupo_id TEXT NOT NULL REFERENCES grupos(id) ON DELETE CASCADE,
  cliente_id TEXT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  rol TEXT NOT NULL DEFAULT 'encargado' CHECK (rol IN ('encargado', 'chofer')),
  PRIMARY KEY (grupo_id, cliente_id)
);

CREATE TABLE vehiculos (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  cliente_id TEXT REFERENCES clientes(id) ON DELETE SET NULL,
  grupo_id TEXT REFERENCES grupos(id) ON DELETE SET NULL,
  patente TEXT NOT NULL,
  marca TEXT NOT NULL DEFAULT '',
  modelo TEXT NOT NULL DEFAULT '',
  anio INTEGER,
  motor TEXT NOT NULL DEFAULT '',
  km_actual INTEGER NOT NULL DEFAULT 0 CHECK (km_actual >= 0),
  aceite_recomendado TEXT NOT NULL DEFAULT '',
  filtro_recomendado TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (comercio_id, patente)
);
CREATE INDEX vehiculos_cliente ON vehiculos (comercio_id, cliente_id);
CREATE INDEX vehiculos_grupo ON vehiculos (comercio_id, grupo_id);

CREATE TABLE familias (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  nombre TEXT NOT NULL,
  titular_id TEXT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE familia_miembros (
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  familia_id TEXT NOT NULL REFERENCES familias(id) ON DELETE CASCADE,
  cliente_id TEXT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (familia_id, cliente_id)
);
-- Un cliente está en una sola familia.
CREATE UNIQUE INDEX familia_un_cliente ON familia_miembros (comercio_id, cliente_id);

CREATE TABLE familia_invitaciones (
  code_hash TEXT PRIMARY KEY CHECK (length(code_hash) = 64),
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  familia_id TEXT NOT NULL REFERENCES familias(id) ON DELETE CASCADE,
  expires_at_ms INTEGER NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE servicios (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  vehiculo_id TEXT NOT NULL REFERENCES vehiculos(id) ON DELETE CASCADE,
  fecha TEXT NOT NULL,
  km INTEGER NOT NULL CHECK (km >= 0),
  tipo TEXT NOT NULL CHECK (tipo IN ('cambio_aceite', 'filtros', 'refrigerante', 'frenos', 'completo', 'otro')),
  tipo_caja TEXT NOT NULL DEFAULT 'manual' CHECK (tipo_caja IN ('manual', 'automatica')),
  aceite TEXT NOT NULL DEFAULT '',
  litros REAL NOT NULL DEFAULT 0,
  filtro_aceite INTEGER NOT NULL DEFAULT 0,
  filtro_aire INTEGER NOT NULL DEFAULT 0,
  filtro_combustible INTEGER NOT NULL DEFAULT 0,
  filtro_habitaculo INTEGER NOT NULL DEFAULT 0,
  aceite_caja TEXT NOT NULL DEFAULT '',
  otros_json TEXT NOT NULL DEFAULT '[]',
  prox_km INTEGER,
  prox_fecha TEXT,
  notas TEXT NOT NULL DEFAULT '',
  monto INTEGER NOT NULL DEFAULT 0 CHECK (monto >= 0),
  recordatorio_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX servicios_vehiculo ON servicios (comercio_id, vehiculo_id, fecha);
CREATE INDEX servicios_fecha ON servicios (comercio_id, fecha);
CREATE INDEX servicios_prox ON servicios (comercio_id, prox_fecha);

CREATE TABLE productos (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  nombre TEXT NOT NULL,
  categoria TEXT NOT NULL CHECK (categoria IN ('lubricantes', 'refrigerantes', 'filtros', 'liquido_frenos', 'aditivos_limpieza', 'herramientas', 'accesorios')),
  marca TEXT NOT NULL DEFAULT '',
  descripcion TEXT NOT NULL DEFAULT '',
  precio INTEGER NOT NULL DEFAULT 0 CHECK (precio >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  codigo_barras TEXT NOT NULL DEFAULT '',
  activo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX productos_comercio ON productos (comercio_id, categoria);

CREATE TABLE ventas (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  cliente_id TEXT REFERENCES clientes(id) ON DELETE SET NULL,
  vehiculo_id TEXT REFERENCES vehiculos(id) ON DELETE SET NULL,
  cliente_nombre TEXT NOT NULL DEFAULT '',
  forma_pago TEXT NOT NULL CHECK (forma_pago IN ('efectivo', 'tarjeta', 'transferencia')),
  total INTEGER NOT NULL CHECK (total >= 0),
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX ventas_fecha ON ventas (comercio_id, created_at);

CREATE TABLE venta_items (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  venta_id TEXT NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
  producto_id TEXT REFERENCES productos(id) ON DELETE SET NULL,
  nombre TEXT NOT NULL,
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  precio_unit INTEGER NOT NULL CHECK (precio_unit >= 0)
);

CREATE TABLE recompensas (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  nombre TEXT NOT NULL,
  descripcion TEXT NOT NULL DEFAULT '',
  puntos INTEGER NOT NULL CHECK (puntos > 0),
  activa INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE canjes (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  cliente_id TEXT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  recompensa_id TEXT REFERENCES recompensas(id) ON DELETE SET NULL,
  recompensa_nombre TEXT NOT NULL,
  puntos INTEGER NOT NULL CHECK (puntos > 0),
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Libro de puntos: el saldo es la suma. Nunca se guarda un saldo suelto.
CREATE TABLE puntos_mov (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  cliente_id TEXT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  delta INTEGER NOT NULL,
  motivo TEXT NOT NULL CHECK (motivo IN ('servicio', 'venta', 'canje', 'ajuste', 'migracion')),
  ref_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX puntos_cliente ON puntos_mov (comercio_id, cliente_id);

-- Ingreso por código de WhatsApp (mismo método que Tábora).
CREATE TABLE otp_challenges (
  key_hash TEXT NOT NULL CHECK (length(key_hash) = 64),
  purpose TEXT NOT NULL CHECK (purpose IN ('cliente', 'admin')),
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  expires_at_ms INTEGER NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (key_hash, purpose)
);

CREATE TABLE otp_send_rate_limits (
  scope TEXT NOT NULL CHECK (scope IN ('phone', 'ip')),
  key_hash TEXT NOT NULL CHECK (length(key_hash) = 64),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  window_expires_at_ms INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (scope, key_hash)
);

CREATE TABLE sesiones (
  token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  rol TEXT NOT NULL CHECK (rol IN ('cliente', 'admin')),
  telefono TEXT NOT NULL,
  sujeto_id TEXT,
  expires_at_ms INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX sesiones_expira ON sesiones (expires_at_ms);

CREATE TABLE whatsapp_envios (
  id TEXT PRIMARY KEY,
  comercio_id TEXT NOT NULL REFERENCES comercios(id),
  servicio_id TEXT REFERENCES servicios(id) ON DELETE SET NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('recordatorio', 'manual')),
  estado TEXT NOT NULL CHECK (estado IN ('enviado', 'error')),
  detalle TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO comercios (id, nombre, whatsapp) VALUES ('jl', 'JL Lubricentro', '5491127963982');
