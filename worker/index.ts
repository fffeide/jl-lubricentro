import type { Env } from './env';
import { HttpError, checkOrigin, clientIp, json, readJson, withSecurityHeaders } from './lib/http';
import { kvLimit } from './lib/ratelimit';
import { getSession, type Rol } from './lib/session';
import { match, type Route } from './router';
import { logout, sendCode, verifyCode } from './routes/auth';
import { clientesRoutes } from './routes/admin-clientes';
import { enviarRecordatoriosAutomaticos, negocioRoutes } from './routes/admin-negocio';
import { hubRoutes } from './routes/hub';

const adminRoutes: Route[] = [...clientesRoutes, ...negocioRoutes];

async function adminActivo(env: Env, adminId: string | null): Promise<boolean> {
  if (!adminId) return false;
  return Boolean(await env.DB.prepare('SELECT 1 FROM admins WHERE comercio_id = ? AND id = ? AND activo = 1').bind(env.COMERCIO_ID, adminId).first());
}

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  checkOrigin(request, env);
  const path = url.pathname;
  const m = /^\/api\/auth\/(cliente|admin)\/(send-code|verify-code|logout)$/.exec(path);
  if (m && request.method === 'POST') {
    const rol = m[1] as Rol;
    if (m[2] === 'send-code') return sendCode(request, env, rol);
    if (m[2] === 'verify-code') return verifyCode(request, env, rol);
    return logout(request, env, rol);
  }
  if (path === '/api/health') return json({ ok: true });

  const rol: Rol | null = path.startsWith('/api/admin/') ? 'admin' : path.startsWith('/api/hub/') ? 'cliente' : null;
  if (!rol) throw new HttpError(404, 'No encontrado.');
  const found = match(rol === 'admin' ? adminRoutes : hubRoutes, request.method, path);
  if (!found) throw new HttpError(404, 'No encontrado.');
  const session = await getSession(request, env, rol);
  if (!session || (rol === 'admin' && !(await adminActivo(env, session.sujetoId)))) throw new HttpError(401, 'Tenés que ingresar de nuevo.');
  if (!(await kvLimit(env, `${rol}:${session.tokenHash.slice(0, 16)}`, rol === 'admin' ? 300 : 120))) throw new HttpError(429, 'Demasiados pedidos seguidos. Probá en un minuto.');
  const body = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method) && request.headers.get('Content-Length') !== '0' && request.headers.get('Content-Type')
    ? await readJson(request)
    : {};
  return found.route.handler({ request, env, url, params: found.params, session, body });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env, url);
      } catch (e) {
        if (e instanceof HttpError) return json({ error: e.message, ...e.extra }, e.status, e.status === 429 ? { 'Retry-After': '60' } : {});
        console.error('api_error', url.pathname, clientIp(request), (e as Error)?.stack || e);
        return json({ error: 'Algo salió mal. Probá de nuevo.' }, 500);
      }
    }
    // Rutas viejas: /MiLubricentro?patente=... ya no inicia sesión con la patente.
    if (url.searchParams.has('patente')) {
      url.searchParams.delete('patente');
      return Response.redirect(url.toString(), 302);
    }
    if (!env.ASSETS) return new Response('Not found', { status: 404 });
    return withSecurityHeaders(await env.ASSETS.fetch(request));
  },

  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil((async () => {
      await env.DB.prepare('DELETE FROM sesiones WHERE expires_at_ms < ?').bind(Date.now()).run();
      await env.DB.prepare('DELETE FROM otp_challenges WHERE expires_at_ms < ?').bind(Date.now() - 864e5).run();
      await env.DB.prepare('DELETE FROM otp_send_rate_limits WHERE window_expires_at_ms < ?').bind(Date.now()).run();
      const n = await enviarRecordatoriosAutomaticos(env);
      console.log('recordatorios_enviados', n);
    })());
  },
} satisfies ExportedHandler<Env>;
