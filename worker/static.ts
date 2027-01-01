import { FILES } from './static.gen';

const cache = new Map<string, Uint8Array>();
function bytes(path: string): Uint8Array {
  let b = cache.get(path);
  if (!b) {
    const bin = atob(FILES[path][1]);
    b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    cache.set(path, b);
  }
  return b;
}

/** Sirve la app empaquetada. Rutas sin archivo (p. ej. /paneladmin) devuelven index.html. */
export function serveStatic(request: Request, url: URL): Response {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Método no permitido', { status: 405, headers: { Allow: 'GET, HEAD' } });
  let path = url.pathname;
  if (!FILES[path]) {
    if (/\.[a-z0-9]+$/i.test(path)) return new Response('No encontrado', { status: 404 });
    path = '/index.html';
  }
  const inmutable = path.startsWith('/assets/') || path.startsWith('/fonts/');
  const body = bytes(path);
  return new Response(request.method === 'HEAD' ? null : body, {
    headers: {
      'Content-Type': FILES[path][0],
      'Content-Length': String(body.length),
      'Cache-Control': inmutable ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate',
    },
  });
}
