import { normalizarMarca, normalizarNombre, normalizarPatente, patenteValida } from '../../shared/domain';
import { newId, randomInviteCode, sha256 } from '../lib/crypto';
import { getConfig, saldoPuntos, servicioOut, vehiculosCon, type ServicioRow } from '../lib/data';
import { HttpError, json } from '../lib/http';
import { bindSession } from '../lib/session';
import { id, int, str } from '../lib/validate';
import { route, type Ctx, type Route } from '../router';

const INVITE_TTL_MS = 7 * 864e5;

function clienteId(ctx: Ctx): string {
  if (!ctx.session.sujetoId) throw new HttpError(409, 'Primero completá tu nombre.');
  return ctx.session.sujetoId;
}

async function familiaDe(ctx: Ctx, cid: string) {
  return ctx.env.DB.prepare(`SELECT f.id, f.nombre, f.titular_id FROM familias f JOIN familia_miembros m ON m.familia_id = f.id AND m.comercio_id = f.comercio_id
    WHERE f.comercio_id = ? AND m.cliente_id = ?`).bind(ctx.env.COMERCIO_ID, cid).first<{ id: string; nombre: string; titular_id: string }>();
}

/** Lo que un cliente puede ver: sus autos y los de su familia. */
const VISIBLES = `(v.cliente_id = ?2 OR v.cliente_id IN (
  SELECT m2.cliente_id FROM familia_miembros m2 WHERE m2.comercio_id = ?1 AND m2.familia_id IN (
    SELECT m1.familia_id FROM familia_miembros m1 WHERE m1.comercio_id = ?1 AND m1.cliente_id = ?2)))`;

async function meHub(ctx: Ctx) {
  const env = ctx.env;
  const cfg = await getConfig(env);
  const base = { telefono: ctx.session.telefono, comercio: { nombre: cfg.nombre, whatsapp: cfg.whatsapp } };
  if (!ctx.session.sujetoId) return json({ ...base, cliente: null, needsRegistration: true });
  const cid = ctx.session.sujetoId;
  const cliente = await env.DB.prepare('SELECT id, nombre, email, dni FROM clientes WHERE comercio_id = ? AND id = ?').bind(env.COMERCIO_ID, cid).first();
  if (!cliente) return json({ ...base, cliente: null, needsRegistration: true });
  const vehiculos = await vehiculosCon(env, VISIBLES, [cid]);
  const fam = await familiaDe(ctx, cid);
  const [recompensas, miembros, empresas] = await env.DB.batch([
    env.DB.prepare('SELECT id, nombre, descripcion, puntos FROM recompensas WHERE comercio_id = ? AND activa = 1 ORDER BY puntos').bind(env.COMERCIO_ID),
    env.DB.prepare(`SELECT c.id, c.nombre FROM familia_miembros m JOIN clientes c ON c.id = m.cliente_id AND c.comercio_id = m.comercio_id
      WHERE m.comercio_id = ? AND m.familia_id = ? ORDER BY c.nombre`).bind(env.COMERCIO_ID, fam?.id ?? ''),
    env.DB.prepare(`SELECT g.id, g.nombre FROM grupo_roles r JOIN grupos g ON g.id = r.grupo_id AND g.comercio_id = r.comercio_id
      WHERE r.comercio_id = ? AND r.cliente_id = ? AND r.rol = 'encargado' AND g.activa = 1`).bind(env.COMERCIO_ID, cid),
  ]);
  const nombres = new Map((miembros.results as { id: string; nombre: string }[]).map((m) => [m.id, m.nombre]));
  return json({
    ...base,
    cliente,
    needsRegistration: false,
    puntos: await saldoPuntos(env, cid),
    vehiculos: vehiculos.map((v) => ({ ...v, propio: v.clienteId === cid, de: v.clienteId === cid ? null : nombres.get(String(v.clienteId)) ?? null })),
    recompensas: recompensas.results,
    familia: fam ? { id: fam.id, nombre: fam.nombre, esTitular: fam.titular_id === cid, miembros: miembros.results } : null,
    empresas: empresas.results,
  });
}

async function registro(ctx: Ctx) {
  if (ctx.session.sujetoId) throw new HttpError(409, 'Ya tenés cuenta.');
  const nombre = normalizarNombre(str(ctx.body, 'nombre', 80, true));
  if (nombre.length < 2) throw new HttpError(400, 'Escribí tu nombre.');
  const cid = newId();
  await ctx.env.DB.prepare('INSERT INTO clientes (id, comercio_id, nombre, telefono, email) VALUES (?, ?, ?, ?, ?)')
    .bind(cid, ctx.env.COMERCIO_ID, nombre, ctx.session.telefono, str(ctx.body, 'email', 120)).run()
    .catch((e) => { if (String(e.message).includes('UNIQUE')) throw new HttpError(409, 'Ese WhatsApp ya tiene cuenta. Ingresá de nuevo.'); throw e; });
  await bindSession(ctx.env, ctx.session.tokenHash, cid);
  return json({ id: cid }, 201);
}

async function datos(ctx: Ctx) {
  const cid = clienteId(ctx);
  await ctx.env.DB.prepare('UPDATE clientes SET nombre = ?, email = ?, dni = ? WHERE comercio_id = ? AND id = ?')
    .bind(normalizarNombre(str(ctx.body, 'nombre', 80, true)), str(ctx.body, 'email', 120), str(ctx.body, 'dni', 20), ctx.env.COMERCIO_ID, cid).run();
  return json({ ok: true });
}

async function sumarAuto(ctx: Ctx) {
  const cid = clienteId(ctx);
  const patente = normalizarPatente(str(ctx.body, 'patente', 12, true));
  if (!patenteValida(patente)) throw new HttpError(400, 'Revisá la patente (ej: AB123CD o ABC123).');
  const vid = newId();
  await ctx.env.DB.prepare('INSERT INTO vehiculos (id, comercio_id, cliente_id, patente, marca, modelo, anio, km_actual) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(vid, ctx.env.COMERCIO_ID, cid, patente, normalizarMarca(str(ctx.body, 'marca', 40, true)), str(ctx.body, 'modelo', 60, true),
      ctx.body.anio ? int(ctx.body, 'anio', 1950, 2100) : null, int(ctx.body, 'kmActual', 0, 3_000_000, 0)).run()
    .catch((e) => {
      // Nunca se pasa una patente ajena a otra cuenta desde el Hub.
      if (String(e.message).includes('UNIQUE')) throw new HttpError(409, 'Esa patente ya está cargada. Si es tuya, avisanos en el local y la pasamos a tu nombre.');
      throw e;
    });
  return json({ id: vid }, 201);
}

async function historial(ctx: Ctx) {
  const cid = clienteId(ctx);
  const vid = id(ctx.params[0]);
  const visibles = await vehiculosCon(ctx.env, `v.id = ?3 AND (${VISIBLES} OR v.grupo_id IN (
    SELECT r.grupo_id FROM grupo_roles r WHERE r.comercio_id = ?1 AND r.cliente_id = ?2 AND r.rol = 'encargado'))`, [cid, vid]);
  if (!visibles.length) throw new HttpError(404, 'No encontramos ese auto.');
  const s = await ctx.env.DB.prepare('SELECT * FROM servicios WHERE comercio_id = ? AND vehiculo_id = ? ORDER BY fecha DESC, created_at DESC LIMIT 200')
    .bind(ctx.env.COMERCIO_ID, vid).all<ServicioRow>();
  // El cliente no ve el monto cobrado ni las notas internas del técnico.
  return json({ vehiculo: visibles[0], servicios: s.results.map((x) => ({ ...servicioOut(x), monto: undefined, notas: undefined })) });
}

// ---------- Familia ----------
async function crearFamilia(ctx: Ctx) {
  const cid = clienteId(ctx);
  if (await familiaDe(ctx, cid)) throw new HttpError(409, 'Ya estás en una familia.');
  const fid = newId();
  await ctx.env.DB.batch([
    ctx.env.DB.prepare('INSERT INTO familias (id, comercio_id, nombre, titular_id) VALUES (?, ?, ?, ?)').bind(fid, ctx.env.COMERCIO_ID, str(ctx.body, 'nombre', 60) || 'Mi familia', cid),
    ctx.env.DB.prepare('INSERT INTO familia_miembros (comercio_id, familia_id, cliente_id) VALUES (?, ?, ?)').bind(ctx.env.COMERCIO_ID, fid, cid),
  ]);
  return json({ id: fid }, 201);
}

async function invitar(ctx: Ctx) {
  const cid = clienteId(ctx);
  const fam = await familiaDe(ctx, cid);
  if (!fam || fam.titular_id !== cid) throw new HttpError(403, 'Solo quien armó la familia puede invitar.');
  const codigo = randomInviteCode();
  await ctx.env.DB.prepare('INSERT INTO familia_invitaciones (code_hash, comercio_id, familia_id, expires_at_ms) VALUES (?, ?, ?, ?)')
    .bind(await sha256(`fam:${ctx.env.COMERCIO_ID}:${codigo}`), ctx.env.COMERCIO_ID, fam.id, Date.now() + INVITE_TTL_MS).run();
  return json({ codigo, vence: new Date(Date.now() + INVITE_TTL_MS).toISOString() }, 201);
}

async function unirse(ctx: Ctx) {
  const cid = clienteId(ctx);
  const codigo = str(ctx.body, 'codigo', 20, true).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (await familiaDe(ctx, cid)) throw new HttpError(409, 'Ya estás en una familia. Salí primero.');
  const inv = await ctx.env.DB.prepare(`UPDATE familia_invitaciones SET used_at = datetime('now')
    WHERE code_hash = ? AND comercio_id = ? AND used_at IS NULL AND expires_at_ms > ? RETURNING familia_id`)
    .bind(await sha256(`fam:${ctx.env.COMERCIO_ID}:${codigo}`), ctx.env.COMERCIO_ID, Date.now()).first<{ familia_id: string }>();
  if (!inv) throw new HttpError(400, 'Esa invitación no sirve o ya venció.');
  await ctx.env.DB.prepare('INSERT INTO familia_miembros (comercio_id, familia_id, cliente_id) VALUES (?, ?, ?)').bind(ctx.env.COMERCIO_ID, inv.familia_id, cid).run();
  return json({ ok: true });
}

async function quitarMiembro(ctx: Ctx) {
  const cid = clienteId(ctx);
  const target = id(ctx.params[0]);
  const fam = await familiaDe(ctx, cid);
  if (!fam) throw new HttpError(404, 'No estás en una familia.');
  if (target !== cid && fam.titular_id !== cid) throw new HttpError(403, 'Solo quien armó la familia puede sacar a alguien.');
  if (target === fam.titular_id) await ctx.env.DB.prepare('DELETE FROM familias WHERE comercio_id = ? AND id = ?').bind(ctx.env.COMERCIO_ID, fam.id).run();
  else await ctx.env.DB.prepare('DELETE FROM familia_miembros WHERE comercio_id = ? AND familia_id = ? AND cliente_id = ?').bind(ctx.env.COMERCIO_ID, fam.id, target).run();
  return json({ ok: true });
}

// ---------- Portal empresa ----------
async function encargado(ctx: Ctx, gid: string) {
  const g = await ctx.env.DB.prepare(`SELECT g.id, g.nombre FROM grupos g JOIN grupo_roles r ON r.grupo_id = g.id AND r.comercio_id = g.comercio_id
    WHERE g.comercio_id = ? AND g.id = ? AND r.cliente_id = ? AND r.rol = 'encargado' AND g.activa = 1`).bind(ctx.env.COMERCIO_ID, gid, clienteId(ctx)).first<{ id: string; nombre: string }>();
  if (!g) throw new HttpError(404, 'No encontramos esa empresa.');
  return g;
}

async function flota(ctx: Ctx) {
  const g = await encargado(ctx, id(ctx.params[0]));
  return json({ grupo: g, vehiculos: await vehiculosCon(ctx.env, 'v.grupo_id = ?2', [g.id]) });
}

async function sumarAFlota(ctx: Ctx) {
  const g = await encargado(ctx, id(ctx.params[0]));
  const patente = normalizarPatente(str(ctx.body, 'patente', 12, true));
  if (!patenteValida(patente)) throw new HttpError(400, 'Revisá la patente.');
  const vid = newId();
  await ctx.env.DB.prepare('INSERT INTO vehiculos (id, comercio_id, grupo_id, patente, marca, modelo, anio, km_actual) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(vid, ctx.env.COMERCIO_ID, g.id, patente, normalizarMarca(str(ctx.body, 'marca', 40, true)), str(ctx.body, 'modelo', 60, true),
      ctx.body.anio ? int(ctx.body, 'anio', 1950, 2100) : null, int(ctx.body, 'kmActual', 0, 3_000_000, 0)).run()
    .catch((e) => { if (String(e.message).includes('UNIQUE')) throw new HttpError(409, 'Esa patente ya está cargada. Avisanos y la sumamos a la flota.'); throw e; });
  return json({ id: vid }, 201);
}

export const hubRoutes: Route[] = [
  route('GET', '/api/hub/me', meHub),
  route('POST', '/api/hub/registro', registro),
  route('PATCH', '/api/hub/datos', datos),
  route('POST', '/api/hub/vehiculos', sumarAuto),
  route('GET', '/api/hub/vehiculos/:id', historial),
  route('POST', '/api/hub/familia', crearFamilia),
  route('POST', '/api/hub/familia/invitacion', invitar),
  route('POST', '/api/hub/familia/unirse', unirse),
  route('DELETE', '/api/hub/familia/miembros/:id', quitarMiembro),
  route('GET', '/api/hub/empresa/:id', flota),
  route('POST', '/api/hub/empresa/:id/vehiculos', sumarAFlota),
];
