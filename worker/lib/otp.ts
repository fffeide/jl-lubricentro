import type { Env } from '../env';
import { randomCode6, safeEqual, sha256 } from './crypto';

export type OtpPurpose = 'cliente' | 'admin';
export const OTP_TTL_MS = 10 * 60_000;
export const OTP_MAX_ATTEMPTS = 5;

async function keyHash(env: Env, purpose: OtpPurpose, phone: string) {
  return sha256(`otp:${env.COMERCIO_ID}:${purpose}:${phone}`);
}

/** Crea (o reemplaza) el desafío y devuelve el código en claro para mandarlo. Solo se guarda el hash. */
export async function issueOtp(env: Env, purpose: OtpPurpose, phone: string): Promise<string> {
  const kh = await keyHash(env, purpose, phone);
  const code = randomCode6();
  const codeHash = await sha256(`${kh}:${code}`);
  await env.DB.prepare(
    `INSERT INTO otp_challenges (key_hash, purpose, code_hash, attempts, expires_at_ms) VALUES (?, ?, ?, 0, ?)
     ON CONFLICT(key_hash, purpose) DO UPDATE SET code_hash = excluded.code_hash, attempts = 0,
       expires_at_ms = excluded.expires_at_ms, consumed_at = NULL, created_at = datetime('now')`,
  ).bind(kh, purpose, codeHash, Date.now() + OTP_TTL_MS).run();
  return code;
}

export async function discardOtp(env: Env, purpose: OtpPurpose, phone: string): Promise<void> {
  await env.DB.prepare('DELETE FROM otp_challenges WHERE key_hash = ? AND purpose = ?').bind(await keyHash(env, purpose, phone), purpose).run();
}

export type VerifyResult = { ok: true } | { ok: false; attemptsLeft: number };

/** Suma el intento de forma atómica antes de comparar y consume el código una sola vez. */
export async function verifyOtp(env: Env, purpose: OtpPurpose, phone: string, code: string): Promise<VerifyResult> {
  if (!/^\d{6}$/.test(code)) return { ok: false, attemptsLeft: 0 };
  const kh = await keyHash(env, purpose, phone);
  const now = Date.now();
  const row = await env.DB.prepare(
    `UPDATE otp_challenges SET attempts = attempts + 1
     WHERE key_hash = ? AND purpose = ? AND consumed_at IS NULL AND expires_at_ms > ? AND attempts < ?
     RETURNING code_hash, attempts`,
  ).bind(kh, purpose, now, OTP_MAX_ATTEMPTS).first<{ code_hash: string; attempts: number }>();
  if (!row) return { ok: false, attemptsLeft: 0 };
  if (!safeEqual(row.code_hash, await sha256(`${kh}:${code}`))) return { ok: false, attemptsLeft: OTP_MAX_ATTEMPTS - Number(row.attempts) };
  const consumed = await env.DB.prepare(
    `UPDATE otp_challenges SET consumed_at = datetime('now') WHERE key_hash = ? AND purpose = ? AND consumed_at IS NULL RETURNING key_hash`,
  ).bind(kh, purpose).first();
  return consumed ? { ok: true } : { ok: false, attemptsLeft: 0 };
}
