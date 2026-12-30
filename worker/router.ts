import type { Env } from './env';
import type { Session } from './lib/session';

export interface Ctx { request: Request; env: Env; url: URL; params: string[]; session: Session; body: Record<string, unknown> }
export type Handler = (ctx: Ctx) => Promise<Response>;
export interface Route { method: string; path: RegExp; handler: Handler }

export const route = (method: string, path: string, handler: Handler): Route => ({
  method,
  path: new RegExp('^' + path.replace(/:[a-zA-Z]+/g, '([A-Za-z0-9_-]+)') + '$'),
  handler,
});

export function match(routes: Route[], method: string, pathname: string): { route: Route; params: string[] } | null {
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = r.path.exec(pathname);
    if (m) return { route: r, params: m.slice(1) };
  }
  return null;
}
