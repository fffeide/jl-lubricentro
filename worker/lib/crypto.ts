const enc = new TextEncoder();

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomHex(bytes = 32): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 6 números sin sesgo de módulo. */
export function randomCode6(): string {
  const a = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / 1e6) * 1e6;
  do crypto.getRandomValues(a); while (a[0] >= limit);
  return String(a[0] % 1e6).padStart(6, '0');
}

/** Código de invitación legible (sin 0/O/1/I). */
export function randomInviteCode(len = 8): string {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const a = new Uint8Array(len);
  crypto.getRandomValues(a);
  return [...a].map((b) => abc[b % abc.length]).join('');
}

export function newId(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
