// Reglas de negocio que usan el Worker y la web por igual.

/**
 * Lleva un celular argentino al formato que usa WhatsApp (549 + 10 dígitos).
 * Acepta +54 9 11..., 011 15..., 11 15..., 1159524189, etc. Devuelve null si no es válido.
 */
export function normalizeArWhatsApp(raw: string | null | undefined): string | null {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('54')) {
    d = d.slice(2);
    if (d.startsWith('9')) d = d.slice(1);
  }
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length === 12) {
    // Número con el 15 después de la característica (2, 3 o 4 dígitos).
    const order = d.startsWith('11') ? [2] : [3, 4, 2];
    for (const a of order) {
      if (d.slice(a, a + 2) === '15') { d = d.slice(0, a) + d.slice(a + 2); break; }
    }
  }
  if (d.length !== 10 || d.startsWith('0')) return null;
  return '549' + d;
}

/** Muestra 5491159524189 como 11 5952-4189. */
export function formatArPhone(e164: string | null | undefined): string {
  const d = String(e164 ?? '').replace(/\D/g, '').replace(/^549/, '');
  if (d.length !== 10) return String(e164 ?? '');
  const area = d.startsWith('11') ? 2 : d.startsWith('2') || d.startsWith('3') ? 3 : 4;
  const rest = d.slice(area);
  return `${d.slice(0, area)} ${rest.slice(0, rest.length - 4)}-${rest.slice(-4)}`;
}

export function normalizarPatente(raw: string | null | undefined): string {
  return String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
}

/** Formatos argentinos: AAA999 (viejo) y AA999AA (Mercosur). También motos A999AAA. */
export function patenteValida(p: string): boolean {
  return /^[A-Z]{3}\d{3}$/.test(p) || /^[A-Z]{2}\d{3}[A-Z]{2}$/.test(p) || /^[A-Z]\d{3}[A-Z]{3}$/.test(p) || /^\d{3}[A-Z]{3}$/.test(p);
}

const MARCAS: Record<string, string> = {
  CHEVROLET: 'Chevrolet', CHEVORLET: 'Chevrolet', CHEVY: 'Chevrolet',
  VOLKSWAGEN: 'Volkswagen', VOFLWAGEN: 'Volkswagen', VOLSKWAGEN: 'Volkswagen', VW: 'Volkswagen', GOL: 'Volkswagen',
  RENAULT: 'Renault', RNAULT: 'Renault',
  CITROEN: 'Citroën', CITRON: 'Citroën',
  MERCEDES: 'Mercedes-Benz', MERCEDESBENZ: 'Mercedes-Benz', MERCEDEZBENZ: 'Mercedes-Benz', MERCEDEZ: 'Mercedes-Benz',
  NISSAN: 'Nissan', NISSA: 'Nissan',
  FIAT: 'Fiat', FORD: 'Ford', PEUGEOT: 'Peugeot', TOYOTA: 'Toyota', HONDA: 'Honda', FIT: 'Honda',
  HYUNDAI: 'Hyundai', KIA: 'Kia', JEEP: 'Jeep', GRANCHEROKEE: 'Jeep', AUDI: 'Audi', BMW: 'BMW',
  CHERY: 'Chery', ISUZU: 'Isuzu', IVECO: 'Iveco', LANDROVER: 'Land Rover', MITSUBISHI: 'Mitsubishi',
  SEAT: 'Seat', SUBARU: 'Subaru', SUZUKI: 'Suzuki', VOLVO: 'Volvo', RAM: 'RAM', DODGE: 'Dodge',
};

/** Unifica marcas mal escritas ("CHEVORLET", "VW", "Mercedes Benz C200") en un solo nombre. */
export function normalizarMarca(raw: string | null | undefined): string {
  const limpio = String(raw ?? '').trim();
  if (!limpio) return '';
  const llave = limpio.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z]/g, '');
  if (MARCAS[llave]) return MARCAS[llave];
  for (const [k, v] of Object.entries(MARCAS)) if (k.length >= 4 && llave.startsWith(k)) return v;
  return limpio.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

export function normalizarNombre(raw: string | null | undefined): string {
  return String(raw ?? '').trim().replace(/\s+/g, ' ').toLowerCase().replace(/(^|\s|-)\p{L}/gu, (c) => c.toUpperCase()).slice(0, 80);
}

export interface FidelidadConfig { modo: 'fijo' | 'monto'; puntosFijos: number; montoPorPunto: number }

export function calcularPuntos(cfg: FidelidadConfig, monto: number): number {
  if (cfg.modo === 'monto') return Math.max(0, Math.floor((Number(monto) || 0) / Math.max(1, cfg.montoPorPunto)));
  return Math.max(0, cfg.puntosFijos);
}

export type EstadoVehiculo = 'sin_historial' | 'al_dia' | 'pronto' | 'vencido';

/** Al día / pronto (menos de 30 días o 1.000 km) / vencido, según el último service. */
export function estadoVehiculo(
  ultimo: { proxFecha: string | null; proxKm: number | null } | null,
  kmActual: number,
  hoy: Date = new Date(),
): EstadoVehiculo {
  if (!ultimo) return 'sin_historial';
  const dias = ultimo.proxFecha ? Math.floor((Date.parse(ultimo.proxFecha + 'T12:00:00Z') - hoy.getTime()) / 864e5) : null;
  const km = ultimo.proxKm != null ? ultimo.proxKm - kmActual : null;
  if ((dias != null && dias < 0) || (km != null && km <= 0)) return 'vencido';
  if ((dias != null && dias <= 30) || (km != null && km <= 1000)) return 'pronto';
  return 'al_dia';
}

export const TIPOS_SERVICIO = {
  cambio_aceite: 'Cambio de aceite',
  filtros: 'Filtros',
  refrigerante: 'Refrigerante',
  frenos: 'Frenos',
  completo: 'Service completo',
  otro: 'Otro',
} as const;
export type TipoServicio = keyof typeof TIPOS_SERVICIO;

export const CATEGORIAS = {
  lubricantes: 'Lubricantes',
  refrigerantes: 'Refrigerantes',
  filtros: 'Filtros',
  liquido_frenos: 'Líquido de frenos',
  aditivos_limpieza: 'Aditivos y limpieza',
  herramientas: 'Herramientas',
  accesorios: 'Accesorios',
} as const;
export type Categoria = keyof typeof CATEGORIAS;

export const TIPOS_GRUPO = {
  flota: 'Flota', concesionaria: 'Concesionaria', alquiler: 'Alquiler', transporte: 'Transporte', logistica: 'Logística', otro: 'Otro',
} as const;
export type TipoGrupo = keyof typeof TIPOS_GRUPO;

export const FORMAS_PAGO = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' } as const;
export type FormaPago = keyof typeof FORMAS_PAGO;

export function sumarDias(fechaIso: string, dias: number): string {
  const d = new Date(fechaIso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export function hoyAR(now: Date = new Date()): string {
  return new Date(now.getTime() - 3 * 3600e3).toISOString().slice(0, 10);
}
