import { CATEGORIAS, FORMAS_PAGO, TIPOS_GRUPO, calcularPuntos, hoyAR, normalizarNombre, normalizarPatente, sumarDias, type Categoria, type FormaPago, type TipoGrupo } from '../../shared/domain';
import { mensajeRecordatorio } from '../../shared/mensajes';
import { newId } from '../lib/crypto';
import { normalizeEmail } from '../lib/email';
import { getConfig, saldoPuntos, vehiculosCon } from '../lib/data';
import { HttpError, json } from '../lib/http';
import { bool, id, int, oneOf, str } from '../lib/validate';
import { sendTemplate } from '../lib/whatsapp';
import { route, type Ctx, type Route } from '../router';

const CATS = Object.keys(CATEGORIAS) as Categoria[];
const PAGOS = Object.keys(FORMAS_PAGO) as FormaPago[];
const GTIPOS = Object.keys(TIPOS_GRUPO) as TipoGrupo[];

async function me(ctx: Ctx) {
  const admin = await ctx.env.DB.prepare('SELECT id, nombre, rol FROM admins WHERE comercio_id = ? AND id = ? AND activo = 1')
    .bind(ctx.env.COMERCIO_ID, ctx.session.sujetoId).first();
  if (!admin) throw new HttpError(401, 'Tenés que ingresar de nuevo.');
  const cfg = await getConfig(ctx.env);
  return json({ admin, comercio: { nombre: cfg.nombre, whatsapp: cfg.whatsapp } });
}

// ---------- Estadísticas ----------
async function estadisticas(ctx: Ctx) {
  const c = ctx.env.COMERCIO_ID;
  const desde = sumarDias(hoyAR(), -365);
  const db = ctx.env.DB;
  const [porMes, porTipo, ventasMes, marcas, top, nuevos, totales] = await db.batch([
    db.prepare("SELECT substr(fecha, 1, 7) AS mes, COUNT(*) AS servicios, COALESCE(SUM(monto), 0) AS monto FROM servicios WHERE comercio_id = ? AND fecha >= ? GROUP BY mes ORDER BY mes").bind(c, desde),
    db.prepare('SELECT tipo, COUNT(*) AS n FROM servicios WHERE comercio_id = ? AND fecha >= ? GROUP BY tipo ORDER BY n DESC').bind(c, desde),
    db.prepare("SELECT substr(created_at, 1, 7) AS mes, COUNT(*) AS ventas, COALESCE(SUM(total), 0) AS total FROM ventas WHERE comercio_id = ? AND created_at >= ? GROUP BY mes ORDER BY mes").bind(c, desde),
    db.prepare("SELECT marca, COUNT(*) AS n FROM vehiculos WHERE comercio_id = ? AND marca <> '' GROUP BY marca ORDER BY n DESC LIMIT 8").bind(c),
    db.prepare(`SELECT i.nombre, SUM(i.cantidad) AS cantidad, SUM(i.cantidad * i.precio_unit) AS total FROM venta_items i
      JOIN ventas v ON v.id = i.venta_id AND v.comercio_id = i.comercio_id WHERE i.comercio_id = ? AND v.created_at >= ? GROUP BY i.nombre ORDER BY cantidad DESC LIMIT 8`).bind(c, desde),
    db.prepare("SELECT substr(created_at, 1, 7) AS mes, COUNT(*) AS n FROM clientes WHERE comercio_id = ? AND created_at >= ? GROUP BY mes ORDER BY mes").bind(c, desde),
    db.prepare(`SELECT
      (SELECT COUNT(*) FROM servicios WHERE comercio_id = ?1 AND fecha >= ?2) AS servicios_mes,
      (SELECT COALESCE(SUM(monto), 0) FROM servicios WHERE comercio_id = ?1 AND fecha >= ?2) AS monto_servicios_mes,
      (SELECT COALESCE(SUM(total), 0) FROM ventas WHERE comercio_id = ?1 AND created_at >= ?2) AS ventas_mes,
      (SELECT COUNT(DISTINCT v.cliente_id) FROM servicios s JOIN vehiculos v ON v.id = s.vehiculo_id WHERE s.comercio_id = ?1 AND s.fecha >= ?2) AS clientes_mes`)
      .bind(c, hoyAR().slice(0, 8) + '01'),
  ]);
  return json({
    porMes: porMes.results, porTipo: porTipo.results, ventasMes: ventasMes.results, marcas: marcas.results,
    topProductos: top.results, clientesNuevos: nuevos.results, totales: totales.results[0],
  });
}

// ---------- Productos ----------
function datosProducto(b: Record<string, unknown>) {
  return {
    nombre: str(b, 'nombre', 120, true), categoria: oneOf(b, 'categoria', CATS), marca: str(b, 'marca', 60), descripcion: str(b, 'descripcion', 500),
    precio: int(b, 'precio', 0, 100_000_000, 0), stock: int(b, 'stock', 0, 1_000_000, 0), codigo: str(b, 'codigoBarras', 40),
  };
}

async function productos(ctx: Ctx) {
  const r = await ctx.env.DB.prepare(`SELECT id, nombre, categoria, marca, descripcion, precio, stock, codigo_barras AS codigoBarras
    FROM productos WHERE comercio_id = ? AND activo = 1 ORDER BY categoria, nombre COLLATE NOCASE`).bind(ctx.env.COMERCIO_ID).all();
  return json({ productos: r.results });
}

async function crearProducto(ctx: Ctx) {
  const p = datosProducto(ctx.body);
  const pid = newId();
  await ctx.env.DB.prepare('INSERT INTO productos (id, comercio_id, nombre, categoria, marca, descripcion, precio, stock, codigo_barras) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(pid, ctx.env.COMERCIO_ID, p.nombre, p.categoria, p.marca, p.descripcion, p.precio, p.stock, p.codigo).run();
  return json({ id: pid }, 201);
}

async function editarProducto(ctx: Ctx) {
  const p = datosProducto(ctx.body);
  const r = await ctx.env.DB.prepare('UPDATE productos SET nombre = ?, categoria = ?, marca = ?, descripcion = ?, precio = ?, stock = ?, codigo_barras = ? WHERE comercio_id = ? AND id = ? AND activo = 1')
    .bind(p.nombre, p.categoria, p.marca, p.descripcion, p.precio, p.stock, p.codigo, ctx.env.COMERCIO_ID, id(ctx.params[0])).run();
  if (!r.meta.changes) throw new HttpError(404, 'No encontramos ese producto.');
  return json({ ok: true });
}

async function borrarProducto(ctx: Ctx) {
  await ctx.env.DB.prepare('UPDATE productos SET activo = 0 WHERE comercio_id = ? AND id = ?').bind(ctx.env.COMERCIO_ID, id(ctx.params[0])).run();
  return json({ ok: true });
}

// ---------- Caja ----------
async function crearVenta(ctx: Ctx) {
  const env = ctx.env;
  const b = ctx.body;
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) throw new HttpError(400, 'El carrito está vacío.');
  const pedidos = new Map<string, number>();
  for (const it of b.items as Record<string, unknown>[]) {
    const pid = id(String(it?.productoId ?? ''));
    pedidos.set(pid, (pedidos.get(pid) ?? 0) + int(it, 'cantidad', 1, 1000));
  }
  const ids = [...pedidos.keys()];
  const prods = await env.DB.prepare(`SELECT id, nombre, precio, stock FROM productos WHERE comercio_id = ? AND activo = 1 AND id IN (${ids.map(() => '?').join(',')})`)
    .bind(env.COMERCIO_ID, ...ids).all<{ id: string; nombre: string; precio: number; stock: number }>();
  if (prods.results.length !== ids.length) throw new HttpError(400, 'Hay un producto que ya no existe.');
  for (const p of prods.results) if (p.stock < pedidos.get(p.id)!) throw new HttpError(409, `No alcanza el stock de ${p.nombre} (quedan ${p.stock}).`);
  const total = prods.results.reduce((acc, p) => acc + p.precio * pedidos.get(p.id)!, 0);
  const formaPago = oneOf(b, 'formaPago', PAGOS, 'efectivo');

  let clienteId: string | null = null;
  let vehiculoId: string | null = null;
  const patente = normalizarPatente(str(b, 'patente', 12));
  if (patente) {
    const v = await env.DB.prepare('SELECT id, cliente_id FROM vehiculos WHERE comercio_id = ? AND patente = ?').bind(env.COMERCIO_ID, patente).first<{ id: string; cliente_id: string | null }>();
    if (!v) throw new HttpError(400, 'No encontramos esa patente.');
    vehiculoId = v.id;
    clienteId = v.cliente_id;
  }
  const vid = newId();
  const stmts = [env.DB.prepare('INSERT INTO ventas (id, comercio_id, cliente_id, vehiculo_id, cliente_nombre, forma_pago, total, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(vid, env.COMERCIO_ID, clienteId, vehiculoId, str(b, 'clienteNombre', 80), formaPago, total, ctx.session.sujetoId)];
  for (const p of prods.results) {
    const cant = pedidos.get(p.id)!;
    stmts.push(env.DB.prepare('INSERT INTO venta_items (id, comercio_id, venta_id, producto_id, nombre, cantidad, precio_unit) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(newId(), env.COMERCIO_ID, vid, p.id, p.nombre, cant, p.precio));
    // CHECK (stock >= 0) frena la venta entera si otra caja vendió lo mismo al mismo tiempo.
    stmts.push(env.DB.prepare('UPDATE productos SET stock = stock - ? WHERE comercio_id = ? AND id = ?').bind(cant, env.COMERCIO_ID, p.id));
  }
  let puntos = 0;
  if (clienteId) {
    const cfg = await getConfig(env);
    puntos = cfg.modo === 'monto' ? calcularPuntos(cfg, total) : 0;
    if (puntos > 0) stmts.push(env.DB.prepare("INSERT INTO puntos_mov (id, comercio_id, cliente_id, delta, motivo, ref_id) VALUES (?, ?, ?, ?, 'venta', ?)")
      .bind(newId(), env.COMERCIO_ID, clienteId, puntos, vid));
  }
  try {
    await env.DB.batch(stmts);
  } catch (e) {
    if (String((e as Error).message).includes('CHECK')) throw new HttpError(409, 'Se quedó sin stock mientras cobrabas. Revisá el carrito.');
    throw e;
  }
  return json({ id: vid, total, puntos }, 201);
}

async function ventas(ctx: Ctx) {
  const c = ctx.env.COMERCIO_ID;
  const hoy = hoyAR();
  const [lista, tot] = await ctx.env.DB.batch([
    ctx.env.DB.prepare(`SELECT v.id, v.total, v.forma_pago AS formaPago, v.cliente_nombre AS clienteNombre, v.created_at AS fecha, ve.patente,
      (SELECT group_concat(i.cantidad || ' x ' || i.nombre, ', ') FROM venta_items i WHERE i.comercio_id = v.comercio_id AND i.venta_id = v.id) AS detalle
      FROM ventas v LEFT JOIN vehiculos ve ON ve.id = v.vehiculo_id AND ve.comercio_id = v.comercio_id
      WHERE v.comercio_id = ? ORDER BY v.created_at DESC LIMIT 100`).bind(c),
    ctx.env.DB.prepare(`SELECT forma_pago AS formaPago, COUNT(*) AS n, SUM(total) AS total FROM ventas
      WHERE comercio_id = ? AND date(created_at, '-3 hours') = ? GROUP BY forma_pago`).bind(c, hoy),
  ]);
  return json({ ventas: lista.results, hoy: tot.results });
}

// ---------- WhatsApp (recordatorios) ----------
async function recordatorios(ctx: Ctx) {
  const hoy = hoyAR();
  const r = await ctx.env.DB.prepare(`
    SELECT s.id AS servicioId, s.fecha, s.prox_fecha AS proxFecha, s.prox_km AS proxKm, s.recordatorio_at AS recordatorioAt,
      v.id AS vehiculoId, v.patente, v.marca, v.modelo, v.km_actual AS kmActual, c.id AS clienteId, c.nombre, c.telefono
    FROM servicios s
    JOIN vehiculos v ON v.id = s.vehiculo_id AND v.comercio_id = s.comercio_id
    JOIN clientes c ON c.id = v.cliente_id AND c.comercio_id = v.comercio_id
    WHERE s.comercio_id = ?1
      AND s.id = (SELECT s2.id FROM servicios s2 WHERE s2.comercio_id = s.comercio_id AND s2.vehiculo_id = s.vehiculo_id ORDER BY s2.fecha DESC, s2.created_at DESC LIMIT 1)
      AND ((s.prox_fecha IS NOT NULL AND s.prox_fecha <= date(?2, '+15 day')) OR (s.prox_km IS NOT NULL AND s.prox_km - v.km_actual <= 1000))
    ORDER BY COALESCE(s.prox_fecha, '9999') LIMIT 300`).bind(ctx.env.COMERCIO_ID, hoy).all<Record<string, unknown>>();
  const items = r.results.map((x) => ({
    ...x,
    vencido: (x.proxFecha != null && String(x.proxFecha) < hoy) || (x.proxKm != null && Number(x.proxKm) - Number(x.kmActual) <= 0),
    mensaje: mensajeRecordatorio(String(x.nombre), { marca: String(x.marca), modelo: String(x.modelo), patente: String(x.patente) }, x.proxFecha as string | null, x.proxKm as number | null),
  }));
  return json({ recordatorios: items, automatico: Boolean(ctx.env.WA_TEMPLATE_RECORDATORIO && ctx.env.WHATSAPP_TOKEN) });
}

async function marcarEnviado(ctx: Ctx) {
  const sid = id(ctx.params[0]);
  const r = await ctx.env.DB.prepare("UPDATE servicios SET recordatorio_at = datetime('now') WHERE comercio_id = ? AND id = ?").bind(ctx.env.COMERCIO_ID, sid).run();
  if (!r.meta.changes) throw new HttpError(404, 'No encontrado.');
  await ctx.env.DB.prepare("INSERT INTO whatsapp_envios (id, comercio_id, servicio_id, tipo, estado) VALUES (?, ?, ?, 'manual', 'enviado')").bind(newId(), ctx.env.COMERCIO_ID, sid).run();
  return json({ ok: true });
}

/** Lo usa el cron diario: manda la plantilla de recordatorio a los que todavía no recibieron aviso. */
export async function enviarRecordatoriosAutomaticos(env: Ctx['env']): Promise<number> {
  if (!env.WA_TEMPLATE_RECORDATORIO || !env.WHATSAPP_TOKEN) return 0;
  const hoy = hoyAR();
  const r = await env.DB.prepare(`
    SELECT s.id, s.prox_fecha, c.nombre, c.telefono, v.marca, v.modelo, v.patente FROM servicios s
    JOIN vehiculos v ON v.id = s.vehiculo_id AND v.comercio_id = s.comercio_id
    JOIN clientes c ON c.id = v.cliente_id AND c.comercio_id = v.comercio_id
    WHERE s.comercio_id = ?1 AND s.recordatorio_at IS NULL AND c.telefono IS NOT NULL
      AND s.id = (SELECT s2.id FROM servicios s2 WHERE s2.comercio_id = s.comercio_id AND s2.vehiculo_id = s.vehiculo_id ORDER BY s2.fecha DESC, s2.created_at DESC LIMIT 1)
      AND s.prox_fecha IS NOT NULL AND s.prox_fecha <= date(?2, '+7 day') AND s.prox_fecha >= date(?2, '-30 day')
    LIMIT 100`).bind(env.COMERCIO_ID, hoy).all<{ id: string; prox_fecha: string; nombre: string; telefono: string; marca: string; modelo: string; patente: string }>();
  let enviados = 0;
  for (const x of r.results) {
    const res = await sendTemplate(env, x.telefono, env.WA_TEMPLATE_RECORDATORIO, [
      { type: 'body', parameters: [x.nombre.split(' ')[0], `${x.marca} ${x.modelo}`.trim(), x.patente].map((text) => ({ type: 'text', text })) },
    ]);
    await env.DB.batch([
      env.DB.prepare('INSERT INTO whatsapp_envios (id, comercio_id, servicio_id, tipo, estado, detalle) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(newId(), env.COMERCIO_ID, x.id, 'recordatorio', res.ok ? 'enviado' : 'error', res.error ?? ''),
      ...(res.ok ? [env.DB.prepare("UPDATE servicios SET recordatorio_at = datetime('now') WHERE comercio_id = ? AND id = ?").bind(env.COMERCIO_ID, x.id)] : []),
    ]);
    if (res.ok) enviados++;
  }
  return enviados;
}

// ---------- Familias ----------
async function familias(ctx: Ctx) {
  const c = ctx.env.COMERCIO_ID;
  const r = await ctx.env.DB.prepare(`
    SELECT f.id, f.nombre, f.titular_id AS titularId, t.nombre AS titular,
      (SELECT json_group_array(json_object('id', cl.id, 'nombre', cl.nombre)) FROM familia_miembros m JOIN clientes cl ON cl.id = m.cliente_id AND cl.comercio_id = m.comercio_id
        WHERE m.comercio_id = f.comercio_id AND m.familia_id = f.id) AS miembros,
      (SELECT COUNT(*) FROM familia_miembros m JOIN vehiculos v ON v.cliente_id = m.cliente_id AND v.comercio_id = m.comercio_id
        WHERE m.comercio_id = f.comercio_id AND m.familia_id = f.id) AS autos
    FROM familias f JOIN clientes t ON t.id = f.titular_id AND t.comercio_id = f.comercio_id WHERE f.comercio_id = ? ORDER BY f.nombre`).bind(c).all<Record<string, unknown>>();
  return json({ familias: r.results.map((f) => ({ ...f, miembros: JSON.parse(String(f.miembros || '[]')) })) });
}

async function clienteDelComercio(ctx: Ctx, cid: string) {
  const c = await ctx.env.DB.prepare('SELECT id FROM clientes WHERE comercio_id = ? AND id = ?').bind(ctx.env.COMERCIO_ID, cid).first();
  if (!c) throw new HttpError(400, 'Ese cliente no existe.');
}

async function crearFamilia(ctx: Ctx) {
  const titularId = id(String(ctx.body.titularId ?? ''));
  await clienteDelComercio(ctx, titularId);
  const fid = newId();
  await ctx.env.DB.batch([
    ctx.env.DB.prepare('INSERT INTO familias (id, comercio_id, nombre, titular_id) VALUES (?, ?, ?, ?)').bind(fid, ctx.env.COMERCIO_ID, str(ctx.body, 'nombre', 60, true), titularId),
    ctx.env.DB.prepare('INSERT INTO familia_miembros (comercio_id, familia_id, cliente_id) VALUES (?, ?, ?)').bind(ctx.env.COMERCIO_ID, fid, titularId),
  ]).catch((e) => { if (String(e.message).includes('UNIQUE')) throw new HttpError(409, 'Ese cliente ya está en una familia.'); throw e; });
  return json({ id: fid }, 201);
}

async function sumarMiembro(ctx: Ctx) {
  const fid = id(ctx.params[0]);
  const cid = id(String(ctx.body.clienteId ?? ''));
  await clienteDelComercio(ctx, cid);
  const f = await ctx.env.DB.prepare('SELECT id FROM familias WHERE comercio_id = ? AND id = ?').bind(ctx.env.COMERCIO_ID, fid).first();
  if (!f) throw new HttpError(404, 'No encontramos esa familia.');
  await ctx.env.DB.prepare('INSERT INTO familia_miembros (comercio_id, familia_id, cliente_id) VALUES (?, ?, ?)').bind(ctx.env.COMERCIO_ID, fid, cid).run()
    .catch((e) => { if (String(e.message).includes('UNIQUE')) throw new HttpError(409, 'Ese cliente ya está en una familia.'); throw e; });
  return json({ ok: true });
}

async function quitarMiembro(ctx: Ctx) {
  const [fid, cid] = [id(ctx.params[0]), id(ctx.params[1])];
  const f = await ctx.env.DB.prepare('SELECT titular_id FROM familias WHERE comercio_id = ? AND id = ?').bind(ctx.env.COMERCIO_ID, fid).first<{ titular_id: string }>();
  if (!f) throw new HttpError(404, 'No encontramos esa familia.');
  if (f.titular_id === cid) await ctx.env.DB.prepare('DELETE FROM familias WHERE comercio_id = ? AND id = ?').bind(ctx.env.COMERCIO_ID, fid).run();
  else await ctx.env.DB.prepare('DELETE FROM familia_miembros WHERE comercio_id = ? AND familia_id = ? AND cliente_id = ?').bind(ctx.env.COMERCIO_ID, fid, cid).run();
  return json({ ok: true });
}

// ---------- Grupos / empresas ----------
function datosGrupo(b: Record<string, unknown>) {
  return {
    nombre: str(b, 'nombre', 100, true), tipo: oneOf(b, 'tipo', GTIPOS, 'flota'), cuit: str(b, 'cuit', 20), contactoNombre: str(b, 'contactoNombre', 80),
    contactoEmail: str(b, 'contactoEmail', 120), telefono: str(b, 'telefono', 30), direccion: str(b, 'direccion', 160), notas: str(b, 'notas', 500),
    activa: b.activa === undefined ? 1 : bool(b, 'activa') ? 1 : 0,
  };
}

async function grupos(ctx: Ctx) {
  const r = await ctx.env.DB.prepare(`
    SELECT g.id, g.nombre, g.tipo, g.cuit, g.contacto_nombre AS contactoNombre, g.contacto_email AS contactoEmail, g.telefono, g.direccion, g.notas, g.activa,
      (SELECT COUNT(*) FROM vehiculos v WHERE v.comercio_id = g.comercio_id AND v.grupo_id = g.id) AS autos,
      (SELECT json_group_array(json_object('id', c.id, 'nombre', c.nombre, 'rol', r.rol)) FROM grupo_roles r JOIN clientes c ON c.id = r.cliente_id AND c.comercio_id = r.comercio_id
        WHERE r.comercio_id = g.comercio_id AND r.grupo_id = g.id) AS personas
    FROM grupos g WHERE g.comercio_id = ? ORDER BY g.activa DESC, g.nombre`).bind(ctx.env.COMERCIO_ID).all<Record<string, unknown>>();
  return json({ grupos: r.results.map((g) => ({ ...g, personas: JSON.parse(String(g.personas || '[]')) })) });
}

async function crearGrupo(ctx: Ctx) {
  const g = datosGrupo(ctx.body);
  const gid = newId();
  await ctx.env.DB.prepare(`INSERT INTO grupos (id, comercio_id, nombre, tipo, cuit, contacto_nombre, contacto_email, telefono, direccion, notas, activa)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(gid, ctx.env.COMERCIO_ID, g.nombre, g.tipo, g.cuit, g.contactoNombre, g.contactoEmail, g.telefono, g.direccion, g.notas, g.activa).run();
  return json({ id: gid }, 201);
}

async function editarGrupo(ctx: Ctx) {
  const g = datosGrupo(ctx.body);
  const r = await ctx.env.DB.prepare(`UPDATE grupos SET nombre = ?, tipo = ?, cuit = ?, contacto_nombre = ?, contacto_email = ?, telefono = ?, direccion = ?, notas = ?, activa = ?
    WHERE comercio_id = ? AND id = ?`).bind(g.nombre, g.tipo, g.cuit, g.contactoNombre, g.contactoEmail, g.telefono, g.direccion, g.notas, g.activa, ctx.env.COMERCIO_ID, id(ctx.params[0])).run();
  if (!r.meta.changes) throw new HttpError(404, 'No encontramos ese grupo.');
  return json({ ok: true });
}

async function sumarPersonaGrupo(ctx: Ctx) {
  const gid = id(ctx.params[0]);
  const g = await ctx.env.DB.prepare('SELECT id FROM grupos WHERE comercio_id = ? AND id = ?').bind(ctx.env.COMERCIO_ID, gid).first();
  if (!g) throw new HttpError(404, 'No encontramos ese grupo.');
  const cid = id(String(ctx.body.clienteId ?? ''));
  await clienteDelComercio(ctx, cid);
  await ctx.env.DB.prepare(`INSERT INTO grupo_roles (comercio_id, grupo_id, cliente_id, rol) VALUES (?, ?, ?, ?)
    ON CONFLICT(grupo_id, cliente_id) DO UPDATE SET rol = excluded.rol`).bind(ctx.env.COMERCIO_ID, gid, cid, oneOf(ctx.body, 'rol', ['encargado', 'chofer'] as const, 'encargado')).run();
  return json({ ok: true });
}

async function quitarPersonaGrupo(ctx: Ctx) {
  await ctx.env.DB.prepare('DELETE FROM grupo_roles WHERE comercio_id = ? AND grupo_id = ? AND cliente_id = ?').bind(ctx.env.COMERCIO_ID, id(ctx.params[0]), id(ctx.params[1])).run();
  return json({ ok: true });
}

async function vehiculosGrupo(ctx: Ctx) {
  return json({ vehiculos: await vehiculosCon(ctx.env, 'v.grupo_id = ?2', [id(ctx.params[0])]) });
}

// ---------- Fidelidad ----------
async function fidelidad(ctx: Ctx) {
  const c = ctx.env.COMERCIO_ID;
  const cfg = await getConfig(ctx.env);
  const [rec, canjes] = await ctx.env.DB.batch([
    ctx.env.DB.prepare('SELECT id, nombre, descripcion, puntos, activa FROM recompensas WHERE comercio_id = ? ORDER BY activa DESC, puntos').bind(c),
    ctx.env.DB.prepare(`SELECT k.id, k.recompensa_nombre AS recompensa, k.puntos, k.created_at AS fecha, c.nombre AS cliente FROM canjes k
      JOIN clientes c ON c.id = k.cliente_id AND c.comercio_id = k.comercio_id WHERE k.comercio_id = ? ORDER BY k.created_at DESC LIMIT 50`).bind(c),
  ]);
  return json({ config: { modo: cfg.modo, puntosFijos: cfg.puntosFijos, montoPorPunto: cfg.montoPorPunto }, recompensas: rec.results, canjes: canjes.results });
}

async function guardarFidelidad(ctx: Ctx) {
  const b = ctx.body;
  await ctx.env.DB.prepare('UPDATE comercios SET fidelidad_modo = ?, puntos_fijos = ?, monto_por_punto = ? WHERE id = ?')
    .bind(oneOf(b, 'modo', ['fijo', 'monto'] as const), int(b, 'puntosFijos', 0, 10_000), int(b, 'montoPorPunto', 1, 10_000_000), ctx.env.COMERCIO_ID).run();
  return json({ ok: true });
}

async function crearRecompensa(ctx: Ctx) {
  const rid = newId();
  await ctx.env.DB.prepare('INSERT INTO recompensas (id, comercio_id, nombre, descripcion, puntos, activa) VALUES (?, ?, ?, ?, ?, 1)')
    .bind(rid, ctx.env.COMERCIO_ID, str(ctx.body, 'nombre', 80, true), str(ctx.body, 'descripcion', 300), int(ctx.body, 'puntos', 1, 1_000_000)).run();
  return json({ id: rid }, 201);
}

async function editarRecompensa(ctx: Ctx) {
  const b = ctx.body;
  const r = await ctx.env.DB.prepare('UPDATE recompensas SET nombre = ?, descripcion = ?, puntos = ?, activa = ? WHERE comercio_id = ? AND id = ?')
    .bind(str(b, 'nombre', 80, true), str(b, 'descripcion', 300), int(b, 'puntos', 1, 1_000_000), bool(b, 'activa') ? 1 : 0, ctx.env.COMERCIO_ID, id(ctx.params[0])).run();
  if (!r.meta.changes) throw new HttpError(404, 'No encontrada.');
  return json({ ok: true });
}

async function canjear(ctx: Ctx) {
  const env = ctx.env;
  const cid = id(String(ctx.body.clienteId ?? ''));
  const rid = id(String(ctx.body.recompensaId ?? ''));
  const rec = await env.DB.prepare('SELECT nombre, puntos FROM recompensas WHERE comercio_id = ? AND id = ? AND activa = 1').bind(env.COMERCIO_ID, rid).first<{ nombre: string; puntos: number }>();
  if (!rec) throw new HttpError(404, 'Esa recompensa no está activa.');
  await clienteDelComercio(ctx, cid);
  const kid = newId();
  // El movimiento solo entra si el saldo alcanza: evita canjes dobles simultáneos.
  const [mov] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO puntos_mov (id, comercio_id, cliente_id, delta, motivo, ref_id)
      SELECT ?, ?, ?, ?, 'canje', ? WHERE (SELECT COALESCE(SUM(delta), 0) FROM puntos_mov WHERE comercio_id = ? AND cliente_id = ?) >= ?`)
      .bind(newId(), env.COMERCIO_ID, cid, -rec.puntos, kid, env.COMERCIO_ID, cid, rec.puntos),
    env.DB.prepare(`INSERT INTO canjes (id, comercio_id, cliente_id, recompensa_id, recompensa_nombre, puntos, created_by)
      SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM puntos_mov WHERE comercio_id = ? AND ref_id = ? AND motivo = 'canje')`)
      .bind(kid, env.COMERCIO_ID, cid, rid, rec.nombre, rec.puntos, ctx.session.sujetoId, env.COMERCIO_ID, kid),
  ]);
  if (!mov.meta.changes) throw new HttpError(409, 'No le alcanzan los puntos.');
  return json({ id: kid, saldo: await saldoPuntos(env, cid) }, 201);
}

async function ajustarPuntos(ctx: Ctx) {
  const cid = id(ctx.params[0]);
  await clienteDelComercio(ctx, cid);
  const delta = int(ctx.body, 'delta', -1_000_000, 1_000_000);
  if (!delta) throw new HttpError(400, 'Poné una cantidad.');
  await ctx.env.DB.prepare("INSERT INTO puntos_mov (id, comercio_id, cliente_id, delta, motivo) VALUES (?, ?, ?, ?, 'ajuste')").bind(newId(), ctx.env.COMERCIO_ID, cid, delta).run();
  return json({ saldo: await saldoPuntos(ctx.env, cid) });
}

// ---------- Equipo (quién entra al panel) ----------
async function equipo(ctx: Ctx) {
  const r = await ctx.env.DB.prepare('SELECT id, nombre, email, rol, activo FROM admins WHERE comercio_id = ? ORDER BY rol, nombre').bind(ctx.env.COMERCIO_ID).all();
  return json({ equipo: r.results });
}

async function soloDueno(ctx: Ctx) {
  const a = await ctx.env.DB.prepare("SELECT 1 FROM admins WHERE comercio_id = ? AND id = ? AND rol = 'dueno' AND activo = 1").bind(ctx.env.COMERCIO_ID, ctx.session.sujetoId).first();
  if (!a) throw new HttpError(403, 'Solo el dueño puede cambiar el equipo.');
}

async function sumarEquipo(ctx: Ctx) {
  await soloDueno(ctx);
  const email = normalizeEmail(ctx.body.email);
  if (!email) throw new HttpError(400, 'Revisá el email.');
  await ctx.env.DB.prepare(`INSERT INTO admins (id, comercio_id, nombre, email, rol) VALUES (?, ?, ?, ?, 'empleado')
    ON CONFLICT(comercio_id, email) WHERE email IS NOT NULL DO UPDATE SET activo = 1, nombre = excluded.nombre`).bind(newId(), ctx.env.COMERCIO_ID, normalizarNombre(str(ctx.body, 'nombre', 60, true)), email).run();
  return json({ ok: true }, 201);
}

async function quitarEquipo(ctx: Ctx) {
  await soloDueno(ctx);
  const aid = id(ctx.params[0]);
  if (aid === ctx.session.sujetoId) throw new HttpError(400, 'No podés quitarte a vos.');
  await ctx.env.DB.batch([
    ctx.env.DB.prepare("UPDATE admins SET activo = 0 WHERE comercio_id = ? AND id = ? AND rol <> 'dueno'").bind(ctx.env.COMERCIO_ID, aid),
    ctx.env.DB.prepare("DELETE FROM sesiones WHERE comercio_id = ? AND rol = 'admin' AND sujeto_id = ?").bind(ctx.env.COMERCIO_ID, aid),
  ]);
  return json({ ok: true });
}

export const negocioRoutes: Route[] = [
  route('GET', '/api/admin/me', me),
  route('GET', '/api/admin/estadisticas', estadisticas),
  route('GET', '/api/admin/productos', productos),
  route('POST', '/api/admin/productos', crearProducto),
  route('PATCH', '/api/admin/productos/:id', editarProducto),
  route('DELETE', '/api/admin/productos/:id', borrarProducto),
  route('GET', '/api/admin/ventas', ventas),
  route('POST', '/api/admin/ventas', crearVenta),
  route('GET', '/api/admin/whatsapp', recordatorios),
  route('POST', '/api/admin/whatsapp/:id/enviado', marcarEnviado),
  route('GET', '/api/admin/familias', familias),
  route('POST', '/api/admin/familias', crearFamilia),
  route('POST', '/api/admin/familias/:id/miembros', sumarMiembro),
  route('DELETE', '/api/admin/familias/:id/miembros/:cid', quitarMiembro),
  route('GET', '/api/admin/grupos', grupos),
  route('POST', '/api/admin/grupos', crearGrupo),
  route('PATCH', '/api/admin/grupos/:id', editarGrupo),
  route('GET', '/api/admin/grupos/:id/vehiculos', vehiculosGrupo),
  route('POST', '/api/admin/grupos/:id/personas', sumarPersonaGrupo),
  route('DELETE', '/api/admin/grupos/:id/personas/:cid', quitarPersonaGrupo),
  route('GET', '/api/admin/fidelidad', fidelidad),
  route('PUT', '/api/admin/fidelidad', guardarFidelidad),
  route('POST', '/api/admin/recompensas', crearRecompensa),
  route('PATCH', '/api/admin/recompensas/:id', editarRecompensa),
  route('POST', '/api/admin/canjes', canjear),
  route('POST', '/api/admin/clientes/:id/puntos', ajustarPuntos),
  route('GET', '/api/admin/equipo', equipo),
  route('POST', '/api/admin/equipo', sumarEquipo),
  route('DELETE', '/api/admin/equipo/:id', quitarEquipo),
];
