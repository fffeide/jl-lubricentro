import type { Env } from '../env';

export interface EmailResult { ok: boolean; error?: string }

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/;
export function normalizeEmail(v: unknown): string | null {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return e.length <= 254 && EMAIL_RE.test(e) ? e : null;
}

/** Manda el código del panel con Resend. */
export async function sendCodigoEmail(env: Env, to: string, code: string): Promise<EmailResult> {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM) return { ok: false, error: 'RESEND_NOT_CONFIGURED' };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.RESEND_FROM,
      to: [to],
      subject: `${code} es tu código para el panel de JL`,
      text: `Tu código para entrar al panel de JL Lubricentro es ${code}.\n\nVence en 10 minutos. Si no lo pediste, ignorá este email.`,
      html: `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#17110d;max-width:420px">
<p style="font-size:15px">Tu código para entrar al panel de JL Lubricentro:</p>
<p style="font-size:34px;font-weight:700;letter-spacing:6px;margin:16px 0">${code}</p>
<p style="font-size:13px;color:#6b6053">Vence en 10 minutos. Si no lo pediste, ignorá este email.</p></div>`,
    }),
  });
  if (res.ok) return { ok: true };
  const body = (await res.json().catch(() => ({}))) as { message?: string; name?: string };
  return { ok: false, error: `${res.status} ${body.name ?? ''} ${body.message ?? ''}`.trim().slice(0, 300) };
}
