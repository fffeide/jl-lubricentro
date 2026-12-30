import type { Env } from '../env';

export class HttpError extends Error {
  constructor(public status: number, message: string, public extra?: Record<string, unknown>) { super(message); }
}

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Cache-Control': 'no-store',
};

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS, ...headers } });
}

export function withSecurityHeaders(res: Response): Response {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (k !== 'Cache-Control') out.headers.set(k, v);
  out.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  out.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  out.headers.set(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: https://media.base44.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  );
  return out;
}

/** Todo pedido que cambia algo debe venir de uno de nuestros dominios. */
export function checkOrigin(request: Request, env: Env): void {
  if (request.method === 'GET' || request.method === 'HEAD') return;
  const origin = request.headers.get('Origin');
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
  const self = new URL(request.url).origin;
  if (!origin || (origin !== self && !allowed.includes(origin))) throw new HttpError(403, 'Origen no permitido.');
  const site = request.headers.get('Sec-Fetch-Site');
  if (site && site !== 'same-origin' && site !== 'same-site' && site !== 'none') throw new HttpError(403, 'Origen no permitido.');
}

export async function readJson<T = Record<string, unknown>>(request: Request, maxBytes = 32_768): Promise<T> {
  if (!(request.headers.get('Content-Type') || '').includes('application/json')) throw new HttpError(415, 'Mandá JSON.');
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, 'El pedido es muy grande.');
  try {
    const v = JSON.parse(text);
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error();
    return v as T;
  } catch {
    throw new HttpError(400, 'JSON inválido.');
  }
}

export function clientIp(request: Request): string {
  return (request.headers.get('CF-Connecting-IP') || 'unknown').trim() || 'unknown';
}
