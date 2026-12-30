export class ApiError extends Error {
  constructor(public status: number, message: string, public data: Record<string, unknown> = {}) { super(message); }
}

export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) window.dispatchEvent(new CustomEvent('jl:logout'));
    throw new ApiError(res.status, (data as { error?: string }).error || 'Algo salió mal. Probá de nuevo.', data);
  }
  return data as T;
}

export const pesos = (n: number | null | undefined) =>
  (Number(n) || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
export const miles = (n: number | null | undefined) => (Number(n) || 0).toLocaleString('es-AR');
export const fechaCorta = (iso: string | null | undefined) =>
  iso ? new Date(iso.length === 10 ? iso + 'T12:00:00Z' : iso.replace(' ', 'T') + 'Z').toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' }) : '—';
export const fechaLarga = (iso: string | null | undefined) =>
  iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
export const hoy = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
