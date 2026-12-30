import type { Env } from '../env';
import { sha256 } from './crypto';

/**
 * Límite atómico en D1 (mismo patrón que consumePublicRequestRateLimit de Tábora).
 * Devuelve true si todavía está dentro del límite.
 */
export async function consumeSendLimit(env: Env, scope: 'phone' | 'ip', key: string, windowMs: number, limit: number): Promise<boolean> {
  const keyHash = await sha256(`send:${scope}:${key}`);
  const now = Date.now();
  const row = await env.DB.prepare(
    `INSERT INTO otp_send_rate_limits (scope, key_hash, attempts, window_expires_at_ms) VALUES (?, ?, 1, ?)
     ON CONFLICT(scope, key_hash) DO UPDATE SET
       attempts = CASE WHEN otp_send_rate_limits.window_expires_at_ms <= ? THEN 1 ELSE MIN(otp_send_rate_limits.attempts + 1, ?) END,
       window_expires_at_ms = CASE WHEN otp_send_rate_limits.window_expires_at_ms <= ? THEN excluded.window_expires_at_ms ELSE otp_send_rate_limits.window_expires_at_ms END,
       updated_at = datetime('now')
     RETURNING attempts`,
  ).bind(scope, keyHash, now + windowMs, now, limit + 1, now).first<{ attempts: number }>();
  if (!row) throw new Error('RATE_LIMIT_UNAVAILABLE');
  return Number(row.attempts) <= limit;
}

/** Límite rápido en KV por minuto (para frenar ráfagas de la API). */
export async function kvLimit(env: Env, key: string, perMinute: number): Promise<boolean> {
  const k = `rl:${key}:${Math.floor(Date.now() / 60_000)}`;
  const count = Number((await env.KV.get(k).catch(() => null)) || '0');
  if (count >= perMinute) return false;
  await env.KV.put(k, String(count + 1), { expirationTtl: 120 }).catch(() => {});
  return true;
}
