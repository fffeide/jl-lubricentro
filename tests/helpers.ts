import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import worker from '../worker/index';
import type { Env } from '../worker/env';

type Row = Record<string, unknown>;

class Stmt {
  constructor(private db: DatabaseSync, public sql: string, public params: unknown[] = []) {}
  bind(...p: unknown[]) { return new Stmt(this.db, this.sql, p.map((v) => (typeof v === 'boolean' ? Number(v) : v === undefined ? null : v))); }
  private returnsRows() { return /^\s*(SELECT|WITH)/i.test(this.sql) || /\bRETURNING\b/i.test(this.sql); }
  exec(): { results: Row[]; meta: { changes: number } } {
    const st = this.db.prepare(this.sql);
    if (this.returnsRows()) {
      const before = (this.db.prepare('SELECT total_changes() AS t').get() as Row).t as number;
      const rows = st.all(...(this.params as never[])) as Row[];
      const after = (this.db.prepare('SELECT total_changes() AS t').get() as Row).t as number;
      return { results: rows.map((r) => ({ ...r })), meta: { changes: after - before } };
    }
    const r = st.run(...(this.params as never[]));
    return { results: [], meta: { changes: Number(r.changes) } };
  }
  async first<T = Row>(): Promise<T | null> { return (this.exec().results[0] as T) ?? null; }
  async all<T = Row>() { const r = this.exec(); return { results: r.results as T[], success: true, meta: r.meta }; }
  async run() { const r = this.exec(); return { results: r.results, success: true, meta: r.meta }; }
}

export function makeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  const dir = join(import.meta.dirname, '..', 'migrations');
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(join(dir, f), 'utf8'));
  const d1 = {
    raw: db,
    prepare: (sql: string) => new Stmt(db, sql),
    async batch(stmts: Stmt[]) {
      db.exec('BEGIN');
      try {
        const out = stmts.map((s) => ({ ...s.exec(), success: true }));
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    async exec(sql: string) { db.exec(sql); return { count: 1, duration: 0 }; },
  };
  return d1;
}

export function makeKV() {
  const m = new Map<string, string>();
  return { get: async (k: string) => m.get(k) ?? null, put: async (k: string, v: string) => { m.set(k, v); }, delete: async (k: string) => { m.delete(k); } };
}

export const ORIGIN = 'https://jl.tabora.ar';

export function makeEnv(over: Partial<Env> = {}) {
  const DB = makeD1();
  const env = {
    DB, KV: makeKV(), COMERCIO_ID: 'jl', ALLOWED_ORIGINS: 'https://jl.tabora.ar,https://jlubricentro.com', PUBLIC_URL: 'https://jlubricentro.com',
    WA_TEMPLATE_CODIGO: 'codigo_tabora', WA_TEMPLATE_LANG: 'es_AR', WHATSAPP_TOKEN: 'test-token', WHATSAPP_PHONE_ID: '123', RESEND_API_KEY: 're_test', RESEND_FROM: 'JL Lubricentro <panel@tabora.ar>', ...over,
  } as unknown as Env;
  return { env, db: DB.raw };
}

/** Cliente HTTP con cookies, como un navegador. */
export function browser(env: Env, ip = '1.1.1.1') {
  const jar = new Map<string, string>();
  async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const h: Record<string, string> = { 'CF-Connecting-IP': ip, ...headers };
    if (method !== 'GET' && !('Origin' in headers)) h.Origin = ORIGIN;
    if (body !== undefined) h['Content-Type'] = 'application/json';
    if (jar.size) h.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await worker.fetch(new Request(ORIGIN + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), env);
    const sc = res.headers.get('Set-Cookie');
    if (sc) {
      const [kv] = sc.split(';');
      const [k, v] = kv.split('=');
      if (v) jar.set(k, v); else jar.delete(k);
    }
    const text = await res.text();
    let data: any = text;
    try { data = JSON.parse(text); } catch { /* texto */ }
    return { status: res.status, data, headers: res.headers };
  }
  return { call, jar, get: (p: string) => call('GET', p), post: (p: string, b: unknown = {}) => call('POST', p, b), patch: (p: string, b: unknown) => call('PATCH', p, b), del: (p: string, b: unknown = {}) => call('DELETE', p, b) };
}

/** Captura los mensajes que saldrían a Meta y los emails que saldrían a Resend. */
export function mockWhatsApp() {
  const sent: any[] = [];
  const emails: any[] = [];
  const orig = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith('https://graph.facebook.com/')) {
      sent.push({ url, headers: init?.headers, body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify({ messages: [{ id: 'wamid.x' }] }), { status: 200 });
    }
    if (url === 'https://api.resend.com/emails') {
      emails.push({ headers: init?.headers, body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify({ id: 'email_x' }), { status: 200 });
    }
    return orig(input as RequestInfo, init);
  }) as typeof fetch;
  return { sent, emails, lastEmailCode: () => /\b(\d{6})\b/.exec(emails.at(-1)?.body.text ?? '')?.[1] as string, lastCode: () => sent.at(-1)?.body.template.components[0].parameters[0].text as string, restore: () => { globalThis.fetch = orig; } };
}

export async function loginCliente(b: ReturnType<typeof browser>, wa: ReturnType<typeof mockWhatsApp>, telefono: string) {
  await b.post('/api/auth/cliente/send-code', { telefono });
  return b.post('/api/auth/cliente/verify-code', { telefono, codigo: wa.lastCode() });
}

export async function loginAdmin(b: ReturnType<typeof browser>, wa: ReturnType<typeof mockWhatsApp>, db: DatabaseSync, email = 'dueno@jl.com') {
  db.prepare("INSERT OR IGNORE INTO admins (id, comercio_id, nombre, email, rol) VALUES ('adm1', 'jl', 'Dueño', ?, 'dueno')").run(email);
  await b.post('/api/auth/admin/send-code', { email });
  return b.post('/api/auth/admin/verify-code', { email, codigo: wa.lastEmailCode() });
}
