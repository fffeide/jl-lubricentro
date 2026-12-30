import type { Env } from '../env';

const GRAPH = 'https://graph.facebook.com/v21.0';

export interface TemplateResult { ok: boolean; error?: string }

export async function sendTemplate(env: Env, to: string, name: string, components: unknown[]): Promise<TemplateResult> {
  if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_ID) return { ok: false, error: 'WHATSAPP_NOT_CONFIGURED' };
  const res = await fetch(`${GRAPH}/${encodeURIComponent(env.WHATSAPP_PHONE_ID.trim())}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN.trim()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: { name, language: { code: env.WA_TEMPLATE_LANG || 'es_AR' }, components },
    }),
  });
  if (res.ok) return { ok: true };
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number } };
  return { ok: false, error: `${res.status} ${body.error?.code ?? ''} ${body.error?.message ?? ''}`.trim().slice(0, 300) };
}

/** Plantilla de autenticación de Meta (codigo_tabora): cuerpo con el código y botón "copiar código". */
export function sendCodigo(env: Env, to: string, code: string): Promise<TemplateResult> {
  return sendTemplate(env, to, env.WA_TEMPLATE_CODIGO || 'codigo_tabora', [
    { type: 'body', parameters: [{ type: 'text', text: code }] },
    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
  ]);
}
