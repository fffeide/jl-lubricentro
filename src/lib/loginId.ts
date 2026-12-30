// Lado del cliente del ingreso por WhatsApp: valida y recuerda el número (nunca la sesión, que va en cookie httpOnly).
import { formatArPhone, normalizeArWhatsApp } from '../../shared/domain';

const KEY = 'jl:ultimo-whatsapp';

export function parseLoginId(raw: string): { ok: true; phone: string; display: string } | { ok: false; error: string } {
  const phone = normalizeArWhatsApp(raw);
  if (!phone) return { ok: false, error: 'Revisá el número: código de área y número, sin el 0 ni el 15.' };
  return { ok: true, phone, display: formatArPhone(phone) };
}

export function rememberLoginId(phone: string) {
  try { localStorage.setItem(KEY, phone); } catch { /* modo privado */ }
}

export function lastLoginId(): string {
  try { const v = localStorage.getItem(KEY); return v ? formatArPhone(v) : ''; } catch { return ''; }
}

export function cleanCode(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 6);
}
