import { HttpError } from './http';

type Obj = Record<string, unknown>;

export function str(o: Obj, key: string, max = 200, required = false): string {
  const v = o[key];
  if (v == null || v === '') { if (required) throw new HttpError(400, `Falta ${key}.`); return ''; }
  if (typeof v !== 'string' && typeof v !== 'number') throw new HttpError(400, `${key} inválido.`);
  const s = String(v).trim();
  if (s.length > max) throw new HttpError(400, `${key} es muy largo.`);
  if (required && !s) throw new HttpError(400, `Falta ${key}.`);
  return s;
}

export function int(o: Obj, key: string, min = 0, max = 1e9, fallback?: number): number {
  const v = o[key];
  if ((v == null || v === '') && fallback !== undefined) return fallback;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${key} inválido.`);
  return n;
}

export function num(o: Obj, key: string, min = 0, max = 1e6, fallback = 0): number {
  const v = o[key];
  if (v == null || v === '') return fallback;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(400, `${key} inválido.`);
  return n;
}

export function bool(o: Obj, key: string): boolean {
  return o[key] === true || o[key] === 1 || o[key] === '1';
}

export function oneOf<T extends string>(o: Obj, key: string, values: readonly T[], fallback?: T): T {
  const v = o[key];
  if ((v == null || v === '') && fallback !== undefined) return fallback;
  if (typeof v !== 'string' || !values.includes(v as T)) throw new HttpError(400, `${key} inválido.`);
  return v as T;
}

export function fecha(o: Obj, key: string, required = false): string | null {
  const v = o[key];
  if (v == null || v === '') { if (required) throw new HttpError(400, `Falta ${key}.`); return null; }
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw new HttpError(400, `${key} inválida.`);
  return v;
}

export function id(v: string | undefined): string {
  if (!v || !/^[A-Za-z0-9_-]{1,64}$/.test(v)) throw new HttpError(404, 'No encontrado.');
  return v;
}
