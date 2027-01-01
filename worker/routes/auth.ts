import type { Env } from '../env';
import { normalizeArWhatsApp } from '../../shared/domain';
import { HttpError, clientIp, json, readJson } from '../lib/http';
import { discardOtp, issueOtp, verifyOtp, type OtpPurpose } from '../lib/otp';
import { consumeSendLimit, kvLimit } from '../lib/ratelimit';
import { clearCookie, createSession, getSession, destroySession, type Rol } from '../lib/session';
import { sendCodigo } from '../lib/whatsapp';
import { normalizeEmail, sendCodigoEmail } from '../lib/email';

function phoneFrom(body: Record<string, unknown>): string {
  const phone = normalizeArWhatsApp(typeof body.telefono === 'string' ? body.telefono : '');
  if (!phone) throw new HttpError(400, 'Revisá el número de WhatsApp.');
  return phone;
}

/** Cliente: WhatsApp normalizado. Panel: email. */
function loginIdFrom(body: Record<string, unknown>, purpose: OtpPurpose): string {
  if (purpose === 'cliente') return phoneFrom(body);
  const email = normalizeEmail(body.email);
  if (!email) throw new HttpError(400, 'Revisá el email.');
  return email;
}

async function adminActivo(env: Env, email: string) {
  return env.DB.prepare('SELECT id, nombre FROM admins WHERE comercio_id = ? AND email = ? AND activo = 1')
    .bind(env.COMERCIO_ID, email).first<{ id: string; nombre: string }>();
}

export async function sendCode(request: Request, env: Env, purpose: OtpPurpose): Promise<Response> {
  const body = await readJson(request, 2048);
  const phone = loginIdFrom(body, purpose);
  const ip = clientIp(request);
  // Límites de envío: por IP y por número (ventana corta y diaria).
  if (!(await consumeSendLimit(env, 'ip', ip, 15 * 60_000, 10))) throw new HttpError(429, 'Pediste muchos códigos. Probá en un rato.');
  if (!(await consumeSendLimit(env, 'phone', `${purpose}:${phone}:10m`, 10 * 60_000, 3))) throw new HttpError(429, 'Ya te mandamos varios códigos. Probá en 10 minutos.');
  if (!(await consumeSendLimit(env, 'phone', `${purpose}:${phone}:1d`, 864e5, 8))) throw new HttpError(429, 'Llegaste al límite de códigos por hoy.');

  // El panel solo manda código a emails del equipo; la respuesta es igual para no revelar quién es admin.
  if (purpose === 'admin' && !(await adminActivo(env, phone))) return json({ ok: true, resendIn: 60 });

  const code = await issueOtp(env, purpose, phone);
  if (env.DEV_OTP_ECHO === '1') return json({ ok: true, resendIn: 60, devCode: code });
  const sent = purpose === 'admin' ? await sendCodigoEmail(env, phone, code) : await sendCodigo(env, phone, code);
  if (!sent.ok) {
    await discardOtp(env, purpose, phone);
    console.error(purpose === 'admin' ? 'email_send_failed' : 'whatsapp_send_failed', sent.error);
    throw new HttpError(502, 'No pudimos mandar el código. Probá de nuevo.');
  }
  return json({ ok: true, resendIn: 60 });
}

export async function verifyCode(request: Request, env: Env, purpose: OtpPurpose): Promise<Response> {
  if (!(await kvLimit(env, `verify:${clientIp(request)}`, 20))) throw new HttpError(429, 'Demasiados intentos. Probá en un minuto.');
  const body = await readJson(request, 2048);
  const phone = loginIdFrom(body, purpose);
  const code = String(body.codigo ?? '').replace(/\D/g, '');
  const result = await verifyOtp(env, purpose, phone, code);
  if (!result.ok) {
    throw new HttpError(400, result.attemptsLeft > 0 ? 'El código no es correcto.' : 'El código venció. Pedí uno nuevo.', { attemptsLeft: result.attemptsLeft });
  }
  if (purpose === 'admin') {
    const admin = await adminActivo(env, phone);
    if (!admin) throw new HttpError(403, 'Ese email no es del equipo.');
    const cookie = await createSession(env, 'admin', phone, admin.id);
    return json({ ok: true, nombre: admin.nombre }, 200, { 'Set-Cookie': cookie });
  }
  const cliente = await env.DB.prepare('SELECT id FROM clientes WHERE comercio_id = ? AND telefono = ?')
    .bind(env.COMERCIO_ID, phone).first<{ id: string }>();
  const cookie = await createSession(env, 'cliente', phone, cliente?.id ?? null);
  return json({ ok: true, needsRegistration: !cliente }, 200, { 'Set-Cookie': cookie });
}

export async function logout(request: Request, env: Env, rol: Rol): Promise<Response> {
  const s = await getSession(request, env, rol);
  if (s) await destroySession(env, s.tokenHash);
  return json({ ok: true }, 200, { 'Set-Cookie': clearCookie(rol) });
}
