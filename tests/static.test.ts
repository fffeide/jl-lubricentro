import { describe, expect, it } from 'vitest';
import { serveStatic } from '../worker/static';

const get = (path: string, method = 'GET') => serveStatic(new Request(`https://jl.tabora.ar${path}`, { method }), new URL(`https://jl.tabora.ar${path}`));

describe('archivos empaquetados', () => {
  it('sirve index.html en rutas de la app', async () => {
    for (const p of ['/', '/paneladmin', '/MiLubricentro', '/invitacion/ABCD12']) {
      const r = get(p);
      expect(r.status).toBe(200);
      expect(r.headers.get('Content-Type')).toContain('text/html');
      expect(await r.text()).toContain('<div id="root">');
    }
  });
  it('sirve la letra con caché larga', () => {
    const r = get('/fonts/bricolage-grotesque-normal-400-800-latin.woff2');
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toBe('font/woff2');
    expect(r.headers.get('Cache-Control')).toContain('immutable');
  });
  it('404 para archivos que no existen y 405 para POST', () => {
    expect(get('/nada.js').status).toBe(404);
    expect(get('/', 'POST').status).toBe(405);
  });
});
