export interface Env {
  DB: D1Database;
  KV: KVNamespace;
  ASSETS?: Fetcher;
  COMERCIO_ID: string;
  ALLOWED_ORIGINS: string;
  PUBLIC_URL: string;
  WA_TEMPLATE_CODIGO: string;
  WA_TEMPLATE_LANG: string;
  WA_TEMPLATE_RECORDATORIO?: string;
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_ID?: string;
  /** Solo en desarrollo local: devuelve el código en la respuesta en vez de mandarlo. */
  DEV_OTP_ECHO?: string;
}
