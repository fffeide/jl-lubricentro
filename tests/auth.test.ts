import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { browser, loginAdmin, makeEnv, mockWhatsApp } from './helpers';

let wa: ReturnType<typeof mockWhatsApp>;
beforeEach(() => { wa = mockWhatsApp(); });
afterEach(() => wa.restore());

describe('código por WhatsApp (cliente)', () => {
  it('manda la plantilla codigo_tabora en es_AR con botón copiar código', async () => {
    const { env } = makeEnv();
    const b = browser(env);
    const r = await b.post('/api/auth/cliente/send-code', { telefono: '11 5952-4189' });
    expect(r.status).toBe(200);
    expect(wa.sent).toHaveLength(1);
    const { body, url } = wa.sent[0];
    expect(url).toBe('https://graph.facebook.com/v21.0/123/messages');
    expect(body.to).toBe('5491159524189');
    expect(body.template.name).toBe('codigo_tabora');
    expect(body.template.language.code).toBe('es_AR');
    const code = wa.lastCode();
    expect(code).toMatch(/^\d{6}$/);
    expect(body.template.components[1]).toEqual({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] });
  });

  it('guarda solo el hash del código', async () => {
    const { env, db } = makeEnv();
    await browser(env).post('/api/auth/cliente/send-code', { telefono: '1159524189' });
    const row = db.prepare('SELECT code_hash FROM otp_challenges').get() as { code_hash: string };
    expect(row.code_hash).toHaveLength(64);
    expect(row.code_hash).not.toContain(wa.lastCode());
  });

  it('rechaza POST sin Origin o de otro sitio', async () => {
    const { env } = makeEnv();
    const b = browser(env);
    expect((await b.call('POST', '/api/auth/cliente/send-code', { telefono: '1159524189' }, { Origin: 'https://malo.com' })).status).toBe(403);
    expect(wa.sent).toHaveLength(0);
  });

  it('rechaza números inválidos', async () => {
    const { env } = makeEnv();
    expect((await browser(env).post('/api/auth/cliente/send-code', { telefono: '123' })).status).toBe(400);
  });

  it('verifica, crea sesión con cookie segura y no deja reusar el código', async () => {
    const { env } = makeEnv();
    const b = browser(env);
    await b.post('/api/auth/cliente/send-code', { telefono: '1159524189' });
    const code = wa.lastCode();
    const r = await b.post('/api/auth/cliente/verify-code', { telefono: '1159524189', codigo: code });
    expect(r.status).toBe(200);
    expect(r.data.needsRegistration).toBe(true);
    const cookie = r.headers.get('Set-Cookie')!;
    expect(cookie).toMatch(/^__Host-jl_cli=[a-f0-9]{64}; Path=\/; HttpOnly; Secure; SameSite=Lax/);
    const again = await browser(env).post('/api/auth/cliente/verify-code', { telefono: '1159524189', codigo: code });
    expect(again.status).toBe(400);
  });

  it('corta a los 5 intentos fallidos', async () => {
    const { env } = makeEnv();
    const b = browser(env);
    await b.post('/api/auth/cliente/send-code', { telefono: '1159524189' });
    const good = wa.lastCode();
    const bad = good === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      const r = await b.post('/api/auth/cliente/verify-code', { telefono: '1159524189', codigo: bad });
      expect(r.status).toBe(400);
      expect(r.data.attemptsLeft).toBe(Math.max(0, 4 - i));
    }
    expect((await b.post('/api/auth/cliente/verify-code', { telefono: '1159524189', codigo: good })).status).toBe(400);
  });

  it('limita los envíos por número', async () => {
    const { env } = makeEnv();
    const b = browser(env);
    for (let i = 0; i < 3; i++) expect((await b.post('/api/auth/cliente/send-code', { telefono: '1159524189' })).status).toBe(200);
    expect((await b.post('/api/auth/cliente/send-code', { telefono: '1159524189' })).status).toBe(429);
  });

  it('limita los envíos por IP', async () => {
    const { env } = makeEnv();
    const b = browser(env, '9.9.9.9');
    for (let i = 0; i < 10; i++) expect((await b.post('/api/auth/cliente/send-code', { telefono: `11000000${String(i).padStart(2, '0')}` })).status).toBe(200);
    expect((await b.post('/api/auth/cliente/send-code', { telefono: '1100000099' })).status).toBe(429);
  });

  it('si Meta falla, no queda un código vivo', async () => {
    const { env, db } = makeEnv({ WHATSAPP_TOKEN: undefined });
    const r = await browser(env).post('/api/auth/cliente/send-code', { telefono: '1159524189' });
    expect(r.status).toBe(502);
    expect((db.prepare('SELECT COUNT(*) AS n FROM otp_challenges').get() as { n: number }).n).toBe(0);
  });
});

describe('panel admin', () => {
  it('no manda código a emails que no son del equipo, y responde igual', async () => {
    const { env } = makeEnv();
    const r = await browser(env).post('/api/auth/admin/send-code', { email: 'otro@ejemplo.com' });
    expect(r.status).toBe(200);
    expect(wa.emails).toHaveLength(0);
    expect(wa.sent).toHaveLength(0);
  });

  it('el código del panel sale por email con Resend, no por WhatsApp', async () => {
    const { env, db } = makeEnv();
    await loginAdmin(browser(env), wa, db, 'Dueno@JL.com'.toLowerCase());
    expect(wa.sent).toHaveLength(0);
    expect(wa.emails).toHaveLength(1);
    const { body, headers } = wa.emails[0];
    expect(body.to).toEqual(['dueno@jl.com']);
    expect(body.from).toBe('JL Lubricentro <panel@tabora.ar>');
    expect((headers as Record<string, string>).Authorization).toBe('Bearer re_test');
  });

  it('acepta el email con mayúsculas y espacios, y rechaza uno mal escrito', async () => {
    const { env, db } = makeEnv();
    db.prepare("INSERT INTO admins (id, comercio_id, nombre, email, rol) VALUES ('a1', 'jl', 'Dueño', 'dueno@jl.com', 'dueno')").run();
    const b = browser(env);
    expect((await b.post('/api/auth/admin/send-code', { email: '  Dueno@JL.com ' })).status).toBe(200);
    expect(wa.emails).toHaveLength(1);
    expect((await b.post('/api/auth/admin/send-code', { email: 'no-es-email' })).status).toBe(400);
  });

  it('el equipo son nombres: no entran al panel y quedan anotados en services y ventas', async () => {
    const { env, db } = makeEnv();
    const dueno = browser(env);
    await loginAdmin(dueno, wa, db);
    expect((await dueno.post('/api/admin/equipo', { nombre: 'nico' })).status).toBe(201);
    expect((await dueno.post('/api/admin/equipo', { nombre: '' })).status).toBe(400);
    expect((await dueno.get('/api/admin/equipo')).data.equipo.map((a: { nombre: string }) => a.nombre)).toEqual(['Nico']);
    // Nico no tiene email: no puede pedir código al panel.
    expect(wa.emails).toHaveLength(1);
    const c = await dueno.post('/api/admin/clientes', { nombre: 'ana ruiz', telefono: '1159524189', vehiculo: { patente: 'AB123CD', marca: 'Fiat', modelo: 'Uno', kmActual: 1000 } });
    const vid = c.data.vehiculoId ?? (db.prepare('SELECT id FROM vehiculos LIMIT 1').get() as { id: string }).id;
    expect((await dueno.post(`/api/admin/vehiculos/${vid}/servicios`, { fecha: '2026-12-20', km: 2000, atendio: 'Otro' })).status).toBe(400);
    expect((await dueno.post(`/api/admin/vehiculos/${vid}/servicios`, { fecha: '2026-12-20', km: 2000, atendio: 'Nico' })).status).toBe(201);
    expect((db.prepare('SELECT atendio FROM servicios').get() as { atendio: string }).atendio).toBe('Nico');
    const quitar = db.prepare("SELECT id FROM equipo").get() as { id: string };
    expect((await dueno.del(`/api/admin/equipo/${quitar.id}`)).status).toBe(200);
    expect((await dueno.get('/api/admin/equipo')).data.equipo).toHaveLength(0);
  });

  it('si Resend falla, no queda el código guardado', async () => {
    const { env, db } = makeEnv({ RESEND_API_KEY: undefined });
    db.prepare("INSERT INTO admins (id, comercio_id, nombre, email, rol) VALUES ('a1', 'jl', 'Dueño', 'dueno@jl.com', 'dueno')").run();
    const r = await browser(env).post('/api/auth/admin/send-code', { email: 'dueno@jl.com' });
    expect(r.status).toBe(502);
    expect((db.prepare('SELECT COUNT(*) AS n FROM otp_challenges').get() as { n: number }).n).toBe(0);
  });

  it('el dueño entra con código y la cookie es aparte de la del cliente', async () => {
    const { env, db } = makeEnv();
    const b = browser(env);
    const r = await loginAdmin(b, wa, db);
    expect(r.status).toBe(200);
    expect(r.headers.get('Set-Cookie')).toMatch(/^__Host-jl_adm=[a-f0-9]{64}; Path=\/; HttpOnly; Secure; SameSite=Lax/);
    expect((await b.get('/api/admin/resumen')).status).toBe(200);
    expect((await b.get('/api/hub/me')).status).toBe(401);
  });

  it('sin sesión, la API del panel no devuelve nada', async () => {
    const { env } = makeEnv();
    const b = browser(env);
    for (const p of ['/api/admin/clientes', '/api/admin/resumen', '/api/admin/clientes.csv', '/api/admin/estadisticas']) expect((await b.get(p)).status).toBe(401);
  });

  it('una sesión de cliente no entra al panel', async () => {
    const { env } = makeEnv();
    const b = browser(env);
    await b.post('/api/auth/cliente/send-code', { telefono: '5491100000001' });
    await b.post('/api/auth/cliente/verify-code', { telefono: '5491100000001', codigo: wa.lastCode() });
    expect((await b.get('/api/admin/clientes')).status).toBe(401);
  });

  it('al desactivar a un empleado se corta su sesión', async () => {
    const { env, db } = makeEnv();
    const b = browser(env);
    await loginAdmin(b, wa, db);
    db.prepare("UPDATE admins SET activo = 0").run();
    expect((await b.get('/api/admin/resumen')).status).toBe(401);
  });

  it('cerrar sesión borra la cookie', async () => {
    const { env, db } = makeEnv();
    const b = browser(env);
    await loginAdmin(b, wa, db);
    const r = await b.post('/api/auth/admin/logout');
    expect(r.headers.get('Set-Cookie')).toContain('Max-Age=0');
    expect((await b.get('/api/admin/resumen')).status).toBe(401);
  });
});
