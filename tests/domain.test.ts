import { describe, expect, it } from 'vitest';
import { calcularPuntos, estadoVehiculo, normalizarMarca, normalizarPatente, normalizeArWhatsApp, patenteValida } from '../shared/domain';
import { waLink, mensajeServicio } from '../shared/mensajes';

describe('normalizeArWhatsApp', () => {
  it.each([
    ['1159524189', '5491159524189'],
    ['+54 9 11 5952-4189', '5491159524189'],
    ['011 15 5952-4189', '5491159524189'],
    ['11 15 5952 4189', '5491159524189'],
    ['54 11 5952 4189', '5491159524189'],
    ['0351 15 612-3456', '5493516123456'],
    ['2944 15 12-3456', '5492944123456'],
    ['00 54 9 223 555 1234', '5492235551234'],
  ])('%s → %s', (raw, out) => expect(normalizeArWhatsApp(raw)).toBe(out));
  it.each(['', '123', 'hola', '+1 415 555 1234', '11595241899999'])('rechaza %s', (raw) => expect(normalizeArWhatsApp(raw)).toBeNull());
});

describe('patentes y marcas', () => {
  it('normaliza patentes', () => {
    expect(normalizarPatente(' ab-123 cd ')).toBe('AB123CD');
    expect(patenteValida('AB123CD')).toBe(true);
    expect(patenteValida('ABC124')).toBe(true);
    expect(patenteValida('A1')).toBe(false);
  });
  it('unifica marcas mal escritas', () => {
    expect(normalizarMarca('CHEVORLET')).toBe('Chevrolet');
    expect(normalizarMarca('VOFLWAGEN')).toBe('Volkswagen');
    expect(normalizarMarca('vw')).toBe('Volkswagen');
    expect(normalizarMarca('MERCEDES BENZ C200 KOMPRESSOR')).toBe('Mercedes-Benz');
    expect(normalizarMarca('Citroën')).toBe('Citroën');
    expect(normalizarMarca('RNAULT')).toBe('Renault');
    expect(normalizarMarca('great wall')).toBe('Great Wall');
  });
});

describe('puntos y estado', () => {
  it('calcula puntos fijos y por monto', () => {
    expect(calcularPuntos({ modo: 'fijo', puntosFijos: 10, montoPorPunto: 1000 }, 99999)).toBe(10);
    expect(calcularPuntos({ modo: 'monto', puntosFijos: 10, montoPorPunto: 1000 }, 45999)).toBe(45);
  });
  it('marca vencido, pronto y al día', () => {
    const hoy = new Date('2026-12-16T12:00:00Z');
    expect(estadoVehiculo(null, 0, hoy)).toBe('sin_historial');
    expect(estadoVehiculo({ proxFecha: '2026-12-01', proxKm: null }, 0, hoy)).toBe('vencido');
    expect(estadoVehiculo({ proxFecha: '2027-12-01', proxKm: 50000 }, 50500, hoy)).toBe('vencido');
    expect(estadoVehiculo({ proxFecha: '2027-01-05', proxKm: null }, 0, hoy)).toBe('pronto');
    expect(estadoVehiculo({ proxFecha: '2027-12-01', proxKm: 60000 }, 50000, hoy)).toBe('al_dia');
  });
  it('arma el mensaje sin la patente en el link', () => {
    const m = mensajeServicio('juan perez', { marca: 'Ford', modelo: 'Ka', patente: 'AB123CD' },
      { tipo: 'cambio_aceite', aceite: 'Shell 10W40', km: 45000, proxKm: 55000, proxFecha: '2027-12-16' }, 'https://jlubricentro.com/MiLubricentro');
    expect(m).toContain('Hola Juan!');
    expect(m).toContain('55.000 km');
    expect(m).not.toContain('?patente=');
    expect(waLink('+54 9 11 5952-4189', 'hola')).toBe('https://wa.me/5491159524189?text=hola');
  });
});
