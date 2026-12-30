import type { Env } from '../env';
import { randomHex, sha256 } from './crypto';
import { HttpError } from './http';

export type Rol = 'cliente' | 'admin';
export const COOKIE: Record<Rol, string> = { cliente: '__Host-jl_cli', admin: '__Host-jl_adm' };
const TTL_MS: Record<Rol, number> = { cliente: 60 * 864e5, admin: 7 * 864e5 };

export interface Session { tokenHash: string; rol: Rol; telefono: string; sujetoId: string | null }

export function readCookie(request: Request, name: string): string | null {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

function cookieHeader(rol: Rol, value: string, maxAgeSec: number): string {
  return `${COOKIE[rol]}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

export async function createSession(env: Env, rol: Rol, telefono: string, sujetoId: string | null): Promise<string> {
  const token = randomHex(32);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sesiones WHERE expires_at_ms < ?').bind(Date.now()),
    env.DB.prepare('INSERT INTO sesiones (token_hash, comercio_id, rol, telefono, sujeto_id, expires_at_ms) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(await sha256(token), env.COMERCIO_ID, rol, telefono, sujetoId, Date.now() + TTL_MS[rol]),
  ]);
  return cookieHeader(rol, token, Math.floor(TTL_MS[rol] / 1000));
}

export function clearCookie(rol: Rol): string {
  return cookieHeader(rol, '', 0);
}

export async function getSession(request: Request, env: Env, rol: Rol): Promise<Session | null> {
  const token = readCookie(request, COOKIE[rol]);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare(
    'SELECT telefono, sujeto_id FROM sesiones WHERE token_hash = ? AND rol = ? AND comercio_id = ? AND expires_at_ms > ?',
  ).bind(tokenHash, rol, env.COMERCIO_ID, Date.now()).first<{ telefono: string; sujeto_id: string | null }>();
  return row ? { tokenHash, rol, telefono: row.telefono, sujetoId: row.sujeto_id } : null;
}

export async function requireSession(request: Request, env: Env, rol: Rol): Promise<Session> {
  const s = await getSession(request, env, rol);
  if (!s) throw new HttpError(401, 'Tenés que ingresar de nuevo.');
  return s;
}

export async function bindSession(env: Env, tokenHash: string, sujetoId: string): Promise<void> {
  await env.DB.prepare('UPDATE sesiones SET sujeto_id = ? WHERE token_hash = ? AND comercio_id = ?').bind(sujetoId, tokenHash, env.COMERCIO_ID).run();
}

export async function destroySession(env: Env, tokenHash: string): Promise<void> {
  await env.DB.prepare('DELETE FROM sesiones WHERE token_hash = ?').bind(tokenHash).run();
}
