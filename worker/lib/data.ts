import type { Env } from '../env';
import { estadoVehiculo, hoyAR, type FidelidadConfig } from '../../shared/domain';
import { HttpError } from './http';

export async function getConfig(env: Env): Promise<FidelidadConfig & { nombre: string; whatsapp: string }> {
  const r = await env.DB.prepare('SELECT nombre, whatsapp, fidelidad_modo, puntos_fijos, monto_por_punto FROM comercios WHERE id = ?')
    .bind(env.COMERCIO_ID).first<{ nombre: string; whatsapp: string; fidelidad_modo: 'fijo' | 'monto'; puntos_fijos: number; monto_por_punto: number }>();
  if (!r) throw new HttpError(500, 'Comercio no configurado.');
  return { nombre: r.nombre, whatsapp: r.whatsapp, modo: r.fidelidad_modo, puntosFijos: r.puntos_fijos, montoPorPunto: r.monto_por_punto };
}

export async function saldoPuntos(env: Env, clienteId: string): Promise<number> {
  const r = await env.DB.prepare('SELECT COALESCE(SUM(delta), 0) AS s FROM puntos_mov WHERE comercio_id = ? AND cliente_id = ?')
    .bind(env.COMERCIO_ID, clienteId).first<{ s: number }>();
  return Number(r?.s ?? 0);
}

/** Último service de cada vehículo (una fila por vehículo). */
export const ULTIMO_SERVICIO_SQL = `
  SELECT s.* FROM servicios s
  WHERE s.comercio_id = ?1 AND s.id = (
    SELECT s2.id FROM servicios s2 WHERE s2.comercio_id = s.comercio_id AND s2.vehiculo_id = s.vehiculo_id
    ORDER BY s2.fecha DESC, s2.created_at DESC LIMIT 1)`;

export interface VehiculoRow {
  id: string; cliente_id: string | null; grupo_id: string | null; patente: string; marca: string; modelo: string;
  anio: number | null; motor: string; km_actual: number; aceite_recomendado: string; filtro_recomendado: string;
}

export interface ServicioRow {
  id: string; vehiculo_id: string; fecha: string; km: number; tipo: string; tipo_caja: string; aceite: string; litros: number;
  filtro_aceite: number; filtro_aire: number; filtro_combustible: number; filtro_habitaculo: number; aceite_caja: string;
  otros_json: string; prox_km: number | null; prox_fecha: string | null; notas: string; monto: number; recordatorio_at: string | null; atendio?: string;
}

export function servicioOut(s: ServicioRow) {
  let otros: string[] = [];
  try { otros = JSON.parse(s.otros_json); } catch { /* vacío */ }
  return {
    id: s.id, vehiculoId: s.vehiculo_id, fecha: s.fecha, km: s.km, tipo: s.tipo, tipoCaja: s.tipo_caja, aceite: s.aceite, litros: s.litros,
    filtros: { aceite: !!s.filtro_aceite, aire: !!s.filtro_aire, combustible: !!s.filtro_combustible, habitaculo: !!s.filtro_habitaculo },
    aceiteCaja: s.aceite_caja, otros, proxKm: s.prox_km, proxFecha: s.prox_fecha, notas: s.notas, monto: s.monto, recordatorioAt: s.recordatorio_at, atendio: s.atendio ?? '',
  };
}

export function vehiculoOut(v: VehiculoRow, ultimo: ServicioRow | undefined, extra: Record<string, unknown> = {}) {
  return {
    id: v.id, clienteId: v.cliente_id, grupoId: v.grupo_id, patente: v.patente, marca: v.marca, modelo: v.modelo, anio: v.anio,
    motor: v.motor, kmActual: v.km_actual, aceiteRecomendado: v.aceite_recomendado, filtroRecomendado: v.filtro_recomendado,
    ultimo: ultimo ? servicioOut(ultimo) : null,
    estado: estadoVehiculo(ultimo ? { proxFecha: ultimo.prox_fecha, proxKm: ultimo.prox_km } : null, v.km_actual),
    ...extra,
  };
}

/** Trae vehículos por una condición ya filtrada por comercio y les pega su último service. */
export async function vehiculosCon(env: Env, where: string, binds: unknown[]) {
  const vs = await env.DB.prepare(`SELECT * FROM vehiculos v WHERE v.comercio_id = ?1 AND (${where}) ORDER BY v.created_at`)
    .bind(env.COMERCIO_ID, ...binds).all<VehiculoRow>();
  if (!vs.results.length) return [];
  const ult = await env.DB.prepare(`${ULTIMO_SERVICIO_SQL} AND s.vehiculo_id IN (SELECT v.id FROM vehiculos v WHERE v.comercio_id = ?1 AND (${where}))`)
    .bind(env.COMERCIO_ID, ...binds).all<ServicioRow>();
  const map = new Map(ult.results.map((s) => [s.vehiculo_id, s]));
  return vs.results.map((v) => vehiculoOut(v, map.get(v.id)));
}

export function likeParam(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
}

export { hoyAR };

/** Nombre de quien atendió: vacío, o uno de la lista del equipo. */
export async function atendioValido(env: Env, body: Record<string, unknown>): Promise<string> {
  const nombre = typeof body.atendio === 'string' ? body.atendio.trim().slice(0, 40) : '';
  if (!nombre) return '';
  const ok = await env.DB.prepare('SELECT 1 FROM equipo WHERE comercio_id = ? AND nombre = ? AND activo = 1').bind(env.COMERCIO_ID, nombre).first();
  if (!ok) throw new HttpError(400, 'Esa persona no está en el equipo.');
  return nombre;
}
