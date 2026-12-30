import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { browser, loginAdmin, loginCliente, makeEnv, mockWhatsApp } from './helpers';

let wa: ReturnType<typeof mockWhatsApp>;
beforeEach(() => { wa = mockWhatsApp(); });
afterEach(() => wa.restore());

async function setup() {
  const { env, db } = makeEnv();
  const admin = browser(env, '2.2.2.2');
  await loginAdmin(admin, wa, db);
  return { env, db, admin };
}

describe('cada dato filtrado por el comercio', () => {
  it('no se ven clientes ni vehículos de otro comercio', async () => {
    const { db, admin } = await setup();
    db.exec(`INSERT INTO comercios (id, nombre) VALUES ('otro', 'Otro');
      INSERT INTO clientes (id, comercio_id, nombre, telefono) VALUES ('c_otro', 'otro', 'Ajeno', '5491199999999');
      INSERT INTO vehiculos (id, comercio_id, cliente_id, patente) VALUES ('v_otro', 'otro', 'c_otro', 'ZZZ999');`);
    expect((await admin.get('/api/admin/clientes')).data.total).toBe(0);
    expect((await admin.get('/api/admin/clientes/c_otro')).status).toBe(404);
    expect((await admin.patch('/api/admin/vehiculos/v_otro', { patente: 'ZZZ999' })).status).toBe(404);
    expect((await admin.post('/api/admin/vehiculos/v_otro/servicios', { fecha: '2026-12-16', km: 1 })).status).toBe(404);
    expect((await admin.get('/api/admin/patente?patente=ZZZ999')).data.vehiculo).toBeNull();
  });
});

describe('clientes, servicios y puntos', () => {
  it('alta de cliente con auto, servicio que suma puntos y actualiza km', async () => {
    const { admin } = await setup();
    const c = await admin.post('/api/admin/clientes', { nombre: 'fernando gomez', telefono: '1159524189', vehiculo: { patente: 'ad-880 rm', marca: 'FIAT', modelo: 'Fiorino', kmActual: 50000 } });
    expect(c.status).toBe(201);
    const d1 = await admin.get(`/api/admin/clientes/${c.data.id}`);
    expect(d1.data.cliente.nombre).toBe('Fernando Gomez');
    expect(d1.data.cliente.telefono).toBe('5491159524189');
    const v = d1.data.vehiculos[0];
    expect(v.patente).toBe('AD880RM');
    expect(v.marca).toBe('Fiat');
    const s = await admin.post(`/api/admin/vehiculos/${v.id}/servicios`, {
      fecha: '2026-12-16', km: 52000, tipo: 'cambio_aceite', aceite: 'Shell 10W40', litros: 4, filtros: { aceite: true, aire: true }, proxKm: 62000, proxFecha: '2027-12-16', monto: 45000,
    });
    expect(s.status).toBe(201);
    expect(s.data).toMatchObject({ puntos: 10, primerServicio: true });
    const d2 = await admin.get(`/api/admin/clientes/${c.data.id}`);
    expect(d2.data.puntos).toBe(10);
    expect(d2.data.vehiculos[0]).toMatchObject({ kmActual: 52000, aceiteRecomendado: 'Shell 10W40', estado: 'al_dia' });
    expect(d2.data.servicios[0].filtros).toEqual({ aceite: true, aire: true, combustible: false, habitaculo: false });
    expect((await admin.get('/api/admin/clientes?q=AD880')).data.total).toBe(1);
    expect((await admin.get('/api/admin/clientes?tipo=puntos')).data.total).toBe(1);
    expect((await admin.get('/api/admin/clientes?marca=Fiat')).data.total).toBe(1);
    expect((await admin.get('/api/admin/resumen')).data).toMatchObject({ clientes: 1, autos: 1 });
  });

  it('no deja repetir WhatsApp ni patente', async () => {
    const { admin } = await setup();
    await admin.post('/api/admin/clientes', { nombre: 'A', telefono: '1159524189', vehiculo: { patente: 'AB123CD' } });
    expect((await admin.post('/api/admin/clientes', { nombre: 'B', telefono: '+54 9 11 5952 4189' })).status).toBe(409);
    expect((await admin.post('/api/admin/vehiculos', { patente: 'AB123CD' })).status).toBe(409);
  });

  it('el CSV evita fórmulas de Excel', async () => {
    const { admin } = await setup();
    await admin.post('/api/admin/clientes', { nombre: '=HYPERLINK("x")' });
    const r = await admin.get('/api/admin/clientes.csv');
    expect(r.headers.get('Content-Type')).toContain('text/csv');
    expect(r.data).not.toMatch(/\n=/);
  });
});

describe('caja', () => {
  it('cobra con el precio de la base, descuenta stock y no vende de más', async () => {
    const { admin } = await setup();
    const p = await admin.post('/api/admin/productos', { nombre: 'Aceite 10W40 4L', categoria: 'lubricantes', precio: 30000, stock: 2 });
    const v = await admin.post('/api/admin/ventas', { items: [{ productoId: p.data.id, cantidad: 2, precio: 1 }], formaPago: 'efectivo' });
    expect(v.status).toBe(201);
    expect(v.data.total).toBe(60000);
    expect((await admin.get('/api/admin/productos')).data.productos[0].stock).toBe(0);
    expect((await admin.post('/api/admin/ventas', { items: [{ productoId: p.data.id, cantidad: 1 }] })).status).toBe(409);
    expect((await admin.get('/api/admin/ventas')).data.ventas).toHaveLength(1);
  });
});

describe('fidelidad', () => {
  it('canjea solo si alcanzan los puntos', async () => {
    const { admin } = await setup();
    const c = await admin.post('/api/admin/clientes', { nombre: 'Ana' });
    const r = await admin.post('/api/admin/recompensas', { nombre: 'Lavado', puntos: 50 });
    expect((await admin.post('/api/admin/canjes', { clienteId: c.data.id, recompensaId: r.data.id })).status).toBe(409);
    await admin.post(`/api/admin/clientes/${c.data.id}/puntos`, { delta: 60 });
    const k = await admin.post('/api/admin/canjes', { clienteId: c.data.id, recompensaId: r.data.id });
    expect(k.status).toBe(201);
    expect(k.data.saldo).toBe(10);
    expect((await admin.post('/api/admin/canjes', { clienteId: c.data.id, recompensaId: r.data.id })).status).toBe(409);
  });
});

describe('Hub del cliente', () => {
  it('registro corto, auto propio y sin poder tomar una patente ajena', async () => {
    const { env, admin } = await setup();
    await admin.post('/api/admin/clientes', { nombre: 'Otro', telefono: '1144444444', vehiculo: { patente: 'ABC124' } });
    const b = browser(env, '3.3.3.3');
    const v = await loginCliente(b, wa, '1155555555');
    expect(v.data.needsRegistration).toBe(true);
    expect((await b.get('/api/hub/me')).data.needsRegistration).toBe(true);
    expect((await b.post('/api/hub/vehiculos', { patente: 'AB999CD', marca: 'Ford', modelo: 'Ka' })).status).toBe(409);
    expect((await b.post('/api/hub/registro', { nombre: 'lucia diaz' })).status).toBe(201);
    expect((await b.post('/api/hub/vehiculos', { patente: 'ABC124', marca: 'Toyota', modelo: 'Corolla' })).status).toBe(409);
    expect((await b.post('/api/hub/vehiculos', { patente: 'AB999CD', marca: 'ford', modelo: 'Ka' })).status).toBe(201);
    const me = await b.get('/api/hub/me');
    expect(me.data.cliente.nombre).toBe('Lucia Diaz');
    expect(me.data.vehiculos.map((x: any) => x.patente)).toEqual(['AB999CD']);
  });

  it('cliente existente entra directo y ve su historial sin montos ni notas', async () => {
    const { env, admin } = await setup();
    const c = await admin.post('/api/admin/clientes', { nombre: 'Marcelo', telefono: '1153786368', vehiculo: { patente: 'AC339UN', marca: 'Renault', modelo: 'Kwid' } });
    const vid = (await admin.get(`/api/admin/clientes/${c.data.id}`)).data.vehiculos[0].id;
    await admin.post(`/api/admin/vehiculos/${vid}/servicios`, { fecha: '2026-12-16', km: 30000, monto: 50000, notas: 'interno' });
    const b = browser(env, '4.4.4.4');
    expect((await loginCliente(b, wa, '11 5378-6368')).data.needsRegistration).toBe(false);
    const me = await b.get('/api/hub/me');
    expect(me.data.puntos).toBe(10);
    const h = await b.get(`/api/hub/vehiculos/${vid}`);
    expect(h.data.servicios[0].km).toBe(30000);
    expect(h.data.servicios[0].monto).toBeUndefined();
    expect(h.data.servicios[0].notas).toBeUndefined();
  });

  it('no ve autos de otros clientes', async () => {
    const { env, admin } = await setup();
    const c = await admin.post('/api/admin/clientes', { nombre: 'Ajeno', telefono: '1166666666', vehiculo: { patente: 'AA111AA' } });
    const ajeno = (await admin.get(`/api/admin/clientes/${c.data.id}`)).data.vehiculos[0].id;
    const b = browser(env, '5.5.5.5');
    await loginCliente(b, wa, '1177777777');
    await b.post('/api/hub/registro', { nombre: 'Yo' });
    expect((await b.get(`/api/hub/vehiculos/${ajeno}`)).status).toBe(404);
  });

  it('familia: invitación de un solo uso que comparte los autos', async () => {
    const { env } = await setup();
    const titular = browser(env, '6.6.6.6');
    await loginCliente(titular, wa, '1110000001');
    await titular.post('/api/hub/registro', { nombre: 'Titular' });
    await titular.post('/api/hub/vehiculos', { patente: 'AB100CD', marca: 'Ford', modelo: 'Focus' });
    await titular.post('/api/hub/familia', { nombre: 'Los Pérez' });
    const inv = await titular.post('/api/hub/familia/invitacion');
    expect(inv.data.codigo).toMatch(/^[A-Z2-9]{8}$/);

    const hijo = browser(env, '7.7.7.7');
    await loginCliente(hijo, wa, '1110000002');
    await hijo.post('/api/hub/registro', { nombre: 'Hijo' });
    expect((await hijo.post('/api/hub/familia/unirse', { codigo: inv.data.codigo })).status).toBe(200);
    const me = await hijo.get('/api/hub/me');
    expect(me.data.familia.miembros).toHaveLength(2);
    expect(me.data.vehiculos[0]).toMatchObject({ patente: 'AB100CD', propio: false, de: 'Titular' });

    const otro = browser(env, '8.8.8.8');
    await loginCliente(otro, wa, '1110000003');
    await otro.post('/api/hub/registro', { nombre: 'Otro' });
    expect((await otro.post('/api/hub/familia/unirse', { codigo: inv.data.codigo })).status).toBe(400);
    expect((await hijo.del(`/api/hub/familia/miembros/${me.data.familia.miembros.find((m: any) => m.nombre === 'Titular').id}`)).status).toBe(403);
  });

  it('portal empresa: solo el encargado ve la flota', async () => {
    const { env, admin } = await setup();
    const g = await admin.post('/api/admin/grupos', { nombre: 'Transportes Sur', tipo: 'transporte' });
    const enc = await admin.post('/api/admin/clientes', { nombre: 'Encargado', telefono: '1120000001' });
    await admin.post(`/api/admin/grupos/${g.data.id}/personas`, { clienteId: enc.data.id, rol: 'encargado' });
    await admin.post('/api/admin/vehiculos', { patente: 'AE500FG', marca: 'Iveco', grupoId: g.data.id });

    const b = browser(env, '10.0.0.1');
    await loginCliente(b, wa, '1120000001');
    const me = await b.get('/api/hub/me');
    expect(me.data.empresas).toEqual([{ id: g.data.id, nombre: 'Transportes Sur' }]);
    expect((await b.get(`/api/hub/empresa/${g.data.id}`)).data.vehiculos).toHaveLength(1);

    const intruso = browser(env, '10.0.0.2');
    await loginCliente(intruso, wa, '1120000002');
    await intruso.post('/api/hub/registro', { nombre: 'Intruso' });
    expect((await intruso.get(`/api/hub/empresa/${g.data.id}`)).status).toBe(404);
  });
});

describe('recordatorios', () => {
  it('lista vencidos y próximos con el mensaje listo', async () => {
    const { admin } = await setup();
    const c = await admin.post('/api/admin/clientes', { nombre: 'Kevin', telefono: '1121715454', vehiculo: { patente: 'AB105RD', marca: 'Fiat', modelo: 'Palio' } });
    const vid = (await admin.get(`/api/admin/clientes/${c.data.id}`)).data.vehiculos[0].id;
    await admin.post(`/api/admin/vehiculos/${vid}/servicios`, { fecha: '2025-12-01', km: 10000, proxFecha: '2026-12-01' });
    const r = await admin.get('/api/admin/whatsapp');
    expect(r.data.recordatorios).toHaveLength(1);
    expect(r.data.recordatorios[0]).toMatchObject({ patente: 'AB105RD', vencido: true });
    expect(r.data.recordatorios[0].mensaje).toContain('Hola Kevin!');
    expect((await admin.post(`/api/admin/whatsapp/${r.data.recordatorios[0].servicioId}/enviado`)).status).toBe(200);
  });
});

describe('rutas viejas', () => {
  it('/MiLubricentro?patente= ya no abre una sesión', async () => {
    const { env } = makeEnv();
    const r = await browser(env).get('/MiLubricentro?patente=ABC124');
    expect(r.status).toBe(302);
    expect(r.headers.get('Location')).toBe('https://jl.tabora.ar/MiLubricentro');
  });
});
