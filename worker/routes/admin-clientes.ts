import { calcularPuntos, normalizarMarca, normalizarNombre, normalizarPatente, normalizeArWhatsApp, hoyAR, TIPOS_SERVICIO, type TipoServicio } from '../../shared/domain';
import { HttpError, json } from '../lib/http';
import { newId } from '../lib/crypto';
import { atendioValido, getConfig, likeParam, saldoPuntos, servicioOut, vehiculosCon, type ServicioRow } from '../lib/data';
import { bool, fecha, id, int, num, oneOf, str } from '../lib/validate';
import { route, type Ctx, type Route } from '../router';

const TIPOS = Object.keys(TIPOS_SERVICIO) as TipoServicio[];

function filtroClientes(ctx: Ctx) {
  const sp = ctx.url.searchParams;
  const q = (sp.get('q') || '').trim().slice(0, 60);
  const marca = (sp.get('marca') || '').slice(0, 40);
  const tipo = sp.get('tipo') || 'todos';
  const puntosMin = Math.max(0, Number(sp.get('puntosMin')) || 0);
  const where: string[] = ['c.comercio_id = ?1'];
  const binds: unknown[] = [ctx.env.COMERCIO_ID];
  const p = (v: unknown) => { binds.push(v); return `?${binds.length}`; };
  if (q) {
    const like = p(likeParam(q));
    const plate = p(likeParam(normalizarPatente(q) || q));
    where.push(`(c.nombre LIKE ${like} ESCAPE '\\' OR c.telefono LIKE ${like} ESCAPE '\\' OR c.dni LIKE ${like} ESCAPE '\\'
      OR EXISTS (SELECT 1 FROM vehiculos v WHERE v.comercio_id = c.comercio_id AND v.cliente_id = c.id AND (v.patente LIKE ${plate} ESCAPE '\\' OR v.modelo LIKE ${like} ESCAPE '\\')))`);
  }
  if (marca) where.push(`EXISTS (SELECT 1 FROM vehiculos v WHERE v.comercio_id = c.comercio_id AND v.cliente_id = c.id AND v.marca = ${p(marca)})`);
  if (tipo === 'empresa') where.push('(EXISTS (SELECT 1 FROM vehiculos v WHERE v.comercio_id = c.comercio_id AND v.cliente_id = c.id AND v.grupo_id IS NOT NULL) OR EXISTS (SELECT 1 FROM grupo_roles g WHERE g.comercio_id = c.comercio_id AND g.cliente_id = c.id))');
  if (tipo === 'aviso') {
    where.push(`EXISTS (SELECT 1 FROM vehiculos v JOIN servicios s ON s.vehiculo_id = v.id AND s.comercio_id = v.comercio_id
      WHERE v.comercio_id = c.comercio_id AND v.cliente_id = c.id
        AND s.id = (SELECT s2.id FROM servicios s2 WHERE s2.comercio_id = v.comercio_id AND s2.vehiculo_id = v.id ORDER BY s2.fecha DESC, s2.created_at DESC LIMIT 1)
        AND ((s.prox_fecha IS NOT NULL AND s.prox_fecha <= date(${p(hoyAR())}, '+30 day')) OR (s.prox_km IS NOT NULL AND s.prox_km - v.km_actual <= 1000)))`);
  }
  const having = tipo === 'puntos' || puntosMin > 0 ? `WHERE puntos >= ${p(Math.max(puntosMin, tipo === 'puntos' ? 1 : 0))}` : '';
  return { where: where.join(' AND '), binds, having };
}

const LISTA_SQL = (where: string) => `
  SELECT c.id, c.nombre, c.telefono, c.dni, c.email, c.ultima_visita, c.created_at,
    (SELECT COALESCE(SUM(pm.delta), 0) FROM puntos_mov pm WHERE pm.comercio_id = c.comercio_id AND pm.cliente_id = c.id) AS puntos,
    (SELECT COUNT(*) FROM vehiculos v WHERE v.comercio_id = c.comercio_id AND v.cliente_id = c.id) AS autos,
    (SELECT group_concat(v.patente || ' · ' || trim(v.marca || ' ' || v.modelo), ' | ') FROM vehiculos v WHERE v.comercio_id = c.comercio_id AND v.cliente_id = c.id) AS vehiculos
  FROM clientes c WHERE ${where}`;

async function listar(ctx: Ctx) {
  const { where, binds, having } = filtroClientes(ctx);
  const orden = ctx.url.searchParams.get('orden') || 'ultima';
  const order = orden === 'puntos' ? 'puntos DESC, nombre' : orden === 'nombre' ? 'nombre COLLATE NOCASE' : 'ultima_visita IS NULL, ultima_visita DESC, created_at DESC';
  const page = Math.max(0, Number(ctx.url.searchParams.get('page')) || 0);
  const [rows, total] = await ctx.env.DB.batch([
    ctx.env.DB.prepare(`SELECT * FROM (${LISTA_SQL(where)}) ${having} ORDER BY ${order} LIMIT 50 OFFSET ${page * 50}`).bind(...binds),
    ctx.env.DB.prepare(`SELECT COUNT(*) AS n FROM (${LISTA_SQL(where)}) ${having}`).bind(...binds),
  ]);
  return json({ clientes: rows.results, total: (total.results[0] as { n: number }).n, page });
}

async function resumen(ctx: Ctx) {
  const c = ctx.env.COMERCIO_ID;
  const [a, b, d, m] = await ctx.env.DB.batch([
    ctx.env.DB.prepare('SELECT COUNT(*) AS n FROM clientes WHERE comercio_id = ?').bind(c),
    ctx.env.DB.prepare('SELECT COUNT(*) AS n FROM vehiculos WHERE comercio_id = ?').bind(c),
    ctx.env.DB.prepare('SELECT COUNT(*) AS n FROM servicios WHERE comercio_id = ? AND fecha = ?').bind(c, hoyAR()),
    ctx.env.DB.prepare("SELECT DISTINCT marca FROM vehiculos WHERE comercio_id = ? AND marca <> '' ORDER BY marca").bind(c),
  ]);
  const n = (r: D1Result) => (r.results[0] as { n: number }).n;
  return json({ clientes: n(a), autos: n(b), hoy: n(d), marcas: m.results.map((r) => (r as { marca: string }).marca) });
}

async function detalle(ctx: Ctx) {
  const cid = id(ctx.params[0]);
  const env = ctx.env;
  const cliente = await env.DB.prepare('SELECT id, nombre, telefono, dni, email, notas, ultima_visita, created_at FROM clientes WHERE comercio_id = ? AND id = ?')
    .bind(env.COMERCIO_ID, cid).first();
  if (!cliente) throw new HttpError(404, 'No encontramos ese cliente.');
  const vehiculos = await vehiculosCon(env, 'v.cliente_id = ?2', [cid]);
  const [servicios, movs, familia, grupos] = await env.DB.batch([
    env.DB.prepare(`SELECT s.* FROM servicios s JOIN vehiculos v ON v.id = s.vehiculo_id AND v.comercio_id = s.comercio_id
      WHERE s.comercio_id = ? AND v.cliente_id = ? ORDER BY s.fecha DESC, s.created_at DESC LIMIT 200`).bind(env.COMERCIO_ID, cid),
    env.DB.prepare('SELECT delta, motivo, created_at FROM puntos_mov WHERE comercio_id = ? AND cliente_id = ? ORDER BY created_at DESC LIMIT 30').bind(env.COMERCIO_ID, cid),
    env.DB.prepare(`SELECT f.id, f.nombre, f.titular_id FROM familias f JOIN familia_miembros m ON m.familia_id = f.id AND m.comercio_id = f.comercio_id
      WHERE f.comercio_id = ? AND m.cliente_id = ?`).bind(env.COMERCIO_ID, cid),
    env.DB.prepare(`SELECT g.id, g.nombre, r.rol FROM grupo_roles r JOIN grupos g ON g.id = r.grupo_id AND g.comercio_id = r.comercio_id
      WHERE r.comercio_id = ? AND r.cliente_id = ?`).bind(env.COMERCIO_ID, cid),
  ]);
  return json({
    cliente, vehiculos, puntos: await saldoPuntos(env, cid),
    servicios: (servicios.results as unknown as ServicioRow[]).map(servicioOut),
    movimientos: movs.results, familia: familia.results[0] ?? null, grupos: grupos.results,
  });
}

function datosVehiculo(b: Record<string, unknown>) {
  const patente = normalizarPatente(str(b, 'patente', 12, true));
  if (patente.length < 5) throw new HttpError(400, 'Revisá la patente.');
  return {
    patente, marca: normalizarMarca(str(b, 'marca', 40)), modelo: str(b, 'modelo', 60), anio: b.anio ? int(b, 'anio', 1950, 2100) : null,
    motor: str(b, 'motor', 40), km: int(b, 'kmActual', 0, 3_000_000, 0), aceite: str(b, 'aceiteRecomendado', 80), filtro: str(b, 'filtroRecomendado', 80),
    grupoId: b.grupoId ? id(String(b.grupoId)) : null,
  };
}

function telefonoOpcional(b: Record<string, unknown>): string | null {
  const raw = str(b, 'telefono', 30);
  if (!raw) return null;
  const t = normalizeArWhatsApp(raw);
  if (!t) throw new HttpError(400, 'Revisá el WhatsApp.');
  return t;
}

function conflicto(e: unknown): never {
  const msg = String((e as Error)?.message || e);
  if (msg.includes('UNIQUE') && msg.includes('patente')) throw new HttpError(409, 'Esa patente ya está cargada.');
  if (msg.includes('UNIQUE') && msg.includes('telefono')) throw new HttpError(409, 'Ya hay un cliente con ese WhatsApp.');
  if (msg.includes('FOREIGN KEY')) throw new HttpError(400, 'Algún dato relacionado no existe.');
  throw e;
}

async function grupoValido(ctx: Ctx, grupoId: string | null) {
  if (!grupoId) return;
  const g = await ctx.env.DB.prepare('SELECT id FROM grupos WHERE comercio_id = ? AND id = ?').bind(ctx.env.COMERCIO_ID, grupoId).first();
  if (!g) throw new HttpError(400, 'Ese grupo no existe.');
}

async function crearCliente(ctx: Ctx) {
  const b = ctx.body;
  const env = ctx.env;
  const nombre = normalizarNombre(str(b, 'nombre', 80, true));
  const telefono = telefonoOpcional(b);
  const cid = newId();
  const stmts = [env.DB.prepare('INSERT INTO clientes (id, comercio_id, nombre, telefono, dni, email, notas) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(cid, env.COMERCIO_ID, nombre, telefono, str(b, 'dni', 20), str(b, 'email', 120), str(b, 'notas', 500))];
  if (b.vehiculo && typeof b.vehiculo === 'object') {
    const v = datosVehiculo(b.vehiculo as Record<string, unknown>);
    await grupoValido(ctx, v.grupoId);
    stmts.push(env.DB.prepare(`INSERT INTO vehiculos (id, comercio_id, cliente_id, grupo_id, patente, marca, modelo, anio, motor, km_actual, aceite_recomendado, filtro_recomendado)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(newId(), env.COMERCIO_ID, cid, v.grupoId, v.patente, v.marca, v.modelo, v.anio, v.motor, v.km, v.aceite, v.filtro));
  }
  await env.DB.batch(stmts).catch(conflicto);
  return json({ id: cid }, 201);
}

async function editarCliente(ctx: Ctx) {
  const cid = id(ctx.params[0]);
  const b = ctx.body;
  const r = await ctx.env.DB.prepare('UPDATE clientes SET nombre = ?, telefono = ?, dni = ?, email = ?, notas = ? WHERE comercio_id = ? AND id = ?')
    .bind(normalizarNombre(str(b, 'nombre', 80, true)), telefonoOpcional(b), str(b, 'dni', 20), str(b, 'email', 120), str(b, 'notas', 500), ctx.env.COMERCIO_ID, cid)
    .run().catch(conflicto);
  if (!r.meta.changes) throw new HttpError(404, 'No encontramos ese cliente.');
  return json({ ok: true });
}

async function borrarCliente(ctx: Ctx) {
  const cid = id(ctx.params[0]);
  if (ctx.body.confirmar !== 'BORRAR') throw new HttpError(400, 'Falta confirmar.');
  const r = await ctx.env.DB.prepare('DELETE FROM clientes WHERE comercio_id = ? AND id = ?').bind(ctx.env.COMERCIO_ID, cid).run();
  if (!r.meta.changes) throw new HttpError(404, 'No encontramos ese cliente.');
  return json({ ok: true });
}

async function crearVehiculo(ctx: Ctx) {
  const v = datosVehiculo(ctx.body);
  const clienteId = ctx.body.clienteId ? id(String(ctx.body.clienteId)) : null;
  if (clienteId) {
    const c = await ctx.env.DB.prepare('SELECT id FROM clientes WHERE comercio_id = ? AND id = ?').bind(ctx.env.COMERCIO_ID, clienteId).first();
    if (!c) throw new HttpError(400, 'Ese cliente no existe.');
  }
  await grupoValido(ctx, v.grupoId);
  const vid = newId();
  await ctx.env.DB.prepare(`INSERT INTO vehiculos (id, comercio_id, cliente_id, grupo_id, patente, marca, modelo, anio, motor, km_actual, aceite_recomendado, filtro_recomendado)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(vid, ctx.env.COMERCIO_ID, clienteId, v.grupoId, v.patente, v.marca, v.modelo, v.anio, v.motor, v.km, v.aceite, v.filtro)
    .run().catch(conflicto);
  return json({ id: vid }, 201);
}

async function editarVehiculo(ctx: Ctx) {
  const vid = id(ctx.params[0]);
  const v = datosVehiculo(ctx.body);
  await grupoValido(ctx, v.grupoId);
  const clienteId = ctx.body.clienteId ? id(String(ctx.body.clienteId)) : null;
  if (clienteId) {
    const c = await ctx.env.DB.prepare('SELECT id FROM clientes WHERE comercio_id = ? AND id = ?').bind(ctx.env.COMERCIO_ID, clienteId).first();
    if (!c) throw new HttpError(400, 'Ese cliente no existe.');
  }
  const r = await ctx.env.DB.prepare(`UPDATE vehiculos SET cliente_id = ?, grupo_id = ?, patente = ?, marca = ?, modelo = ?, anio = ?, motor = ?, km_actual = ?,
    aceite_recomendado = ?, filtro_recomendado = ? WHERE comercio_id = ? AND id = ?`)
    .bind(clienteId, v.grupoId, v.patente, v.marca, v.modelo, v.anio, v.motor, v.km, v.aceite, v.filtro, ctx.env.COMERCIO_ID, vid).run().catch(conflicto);
  if (!r.meta.changes) throw new HttpError(404, 'No encontramos ese vehículo.');
  return json({ ok: true });
}

async function borrarVehiculo(ctx: Ctx) {
  const r = await ctx.env.DB.prepare('DELETE FROM vehiculos WHERE comercio_id = ? AND id = ?').bind(ctx.env.COMERCIO_ID, id(ctx.params[0])).run();
  if (!r.meta.changes) throw new HttpError(404, 'No encontramos ese vehículo.');
  return json({ ok: true });
}

async function crearServicio(ctx: Ctx) {
  const env = ctx.env;
  const vid = id(ctx.params[0]);
  const b = ctx.body;
  const v = await env.DB.prepare('SELECT id, cliente_id, km_actual FROM vehiculos WHERE comercio_id = ? AND id = ?')
    .bind(env.COMERCIO_ID, vid).first<{ id: string; cliente_id: string | null; km_actual: number }>();
  if (!v) throw new HttpError(404, 'No encontramos ese vehículo.');
  const fechaServ = fecha(b, 'fecha', true)!;
  const km = int(b, 'km', 0, 3_000_000);
  const tipo = oneOf(b, 'tipo', TIPOS, 'cambio_aceite');
  const tipoCaja = oneOf(b, 'tipoCaja', ['manual', 'automatica'] as const, 'manual');
  const monto = int(b, 'monto', 0, 100_000_000, 0);
  const otros = Array.isArray(b.otros) ? b.otros.filter((x): x is string => typeof x === 'string').map((x) => x.trim().slice(0, 80)).filter(Boolean).slice(0, 20) : [];
  const filtros = (b.filtros && typeof b.filtros === 'object' ? b.filtros : {}) as Record<string, unknown>;
  const proxKm = b.proxKm === '' || b.proxKm == null ? null : int(b, 'proxKm', 0, 3_000_000);
  const aceite = str(b, 'aceite', 80);
  const atendio = await atendioValido(env, b);
  const sid = newId();
  const cfg = await getConfig(env);
  const puntos = v.cliente_id ? calcularPuntos(cfg, monto) : 0;
  const stmts = [
    env.DB.prepare(`INSERT INTO servicios (id, comercio_id, vehiculo_id, fecha, km, tipo, tipo_caja, aceite, litros, filtro_aceite, filtro_aire, filtro_combustible,
      filtro_habitaculo, aceite_caja, otros_json, prox_km, prox_fecha, notas, monto, created_by, atendio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(sid, env.COMERCIO_ID, vid, fechaServ, km, tipo, tipoCaja, aceite, num(b, 'litros', 0, 100), bool(filtros, 'aceite') ? 1 : 0, bool(filtros, 'aire') ? 1 : 0,
        bool(filtros, 'combustible') ? 1 : 0, bool(filtros, 'habitaculo') ? 1 : 0, tipoCaja === 'automatica' ? str(b, 'aceiteCaja', 80) : '', JSON.stringify(otros),
        proxKm, fecha(b, 'proxFecha'), str(b, 'notas', 1000), monto, ctx.session.sujetoId, atendio),
    env.DB.prepare(`UPDATE vehiculos SET km_actual = MAX(km_actual, ?), aceite_recomendado = CASE WHEN ? <> '' THEN ? ELSE aceite_recomendado END
      WHERE comercio_id = ? AND id = ?`).bind(km, aceite, aceite, env.COMERCIO_ID, vid),
  ];
  if (v.cliente_id) {
    stmts.push(env.DB.prepare('UPDATE clientes SET ultima_visita = MAX(COALESCE(ultima_visita, ?), ?) WHERE comercio_id = ? AND id = ?')
      .bind(fechaServ, fechaServ, env.COMERCIO_ID, v.cliente_id));
    if (puntos > 0) stmts.push(env.DB.prepare("INSERT INTO puntos_mov (id, comercio_id, cliente_id, delta, motivo, ref_id) VALUES (?, ?, ?, ?, 'servicio', ?)")
      .bind(newId(), env.COMERCIO_ID, v.cliente_id, puntos, sid));
  }
  await env.DB.batch(stmts);
  const previos = await env.DB.prepare('SELECT COUNT(*) AS n FROM servicios WHERE comercio_id = ? AND vehiculo_id = ?').bind(env.COMERCIO_ID, vid).first<{ n: number }>();
  return json({ id: sid, puntos, primerServicio: Number(previos?.n) === 1 }, 201);
}

async function borrarServicio(ctx: Ctx) {
  const sid = id(ctx.params[0]);
  await ctx.env.DB.batch([
    ctx.env.DB.prepare("DELETE FROM puntos_mov WHERE comercio_id = ? AND motivo = 'servicio' AND ref_id = ?").bind(ctx.env.COMERCIO_ID, sid),
    ctx.env.DB.prepare('DELETE FROM servicios WHERE comercio_id = ? AND id = ?').bind(ctx.env.COMERCIO_ID, sid),
  ]);
  return json({ ok: true });
}

const csvCell = (v: unknown) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita fórmulas al abrir en Excel
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

async function exportarCsv(ctx: Ctx) {
  const { where, binds, having } = filtroClientes(ctx);
  const rows = await ctx.env.DB.prepare(`SELECT * FROM (${LISTA_SQL(where)}) ${having} ORDER BY nombre COLLATE NOCASE`).bind(...binds).all<Record<string, unknown>>();
  const head = ['nombre', 'telefono', 'dni', 'email', 'autos', 'vehiculos', 'puntos', 'ultima_visita'];
  const body = rows.results.map((r) => head.map((h) => csvCell(r[h])).join(','));
  return new Response('﻿' + [head.join(','), ...body].join('\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="clientes-${hoyAR()}.csv"`, 'Cache-Control': 'no-store' },
  });
}

async function buscarPatente(ctx: Ctx) {
  const p = normalizarPatente(ctx.url.searchParams.get('patente'));
  if (!p) return json({ vehiculo: null });
  const r = await ctx.env.DB.prepare(`SELECT v.id, v.patente, v.marca, v.modelo, v.cliente_id, c.nombre AS cliente_nombre FROM vehiculos v
    LEFT JOIN clientes c ON c.id = v.cliente_id AND c.comercio_id = v.comercio_id WHERE v.comercio_id = ? AND v.patente = ?`).bind(ctx.env.COMERCIO_ID, p).first();
  return json({ vehiculo: r ?? null });
}

export const clientesRoutes: Route[] = [
  route('GET', '/api/admin/resumen', resumen),
  route('GET', '/api/admin/clientes', listar),
  route('GET', '/api/admin/clientes.csv', exportarCsv),
  route('POST', '/api/admin/clientes', crearCliente),
  route('GET', '/api/admin/clientes/:id', detalle),
  route('PATCH', '/api/admin/clientes/:id', editarCliente),
  route('DELETE', '/api/admin/clientes/:id', borrarCliente),
  route('GET', '/api/admin/patente', buscarPatente),
  route('POST', '/api/admin/vehiculos', crearVehiculo),
  route('PATCH', '/api/admin/vehiculos/:id', editarVehiculo),
  route('DELETE', '/api/admin/vehiculos/:id', borrarVehiculo),
  route('POST', '/api/admin/vehiculos/:id/servicios', crearServicio),
  route('DELETE', '/api/admin/servicios/:id', borrarServicio),
];
