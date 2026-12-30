import { TIPOS_SERVICIO, normalizarNombre, type TipoServicio } from './domain';

const primerNombre = (n: string) => normalizarNombre(n || 'Cliente').split(' ')[0];
const fechaLarga = (iso: string | null) =>
  iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
const km = (n: number | null | undefined) => (n == null ? '' : `${n.toLocaleString('es-AR')} km`);

export interface AutoMsg { marca: string; modelo: string; patente: string }

export function mensajeBienvenida(nombre: string, auto: AutoMsg, link: string): string {
  return `Hola ${primerNombre(nombre)}! Te damos la bienvenida a Mi Lubricentro de JL Lubricentro.\n\nAhí vas a ver el historial de tu ${auto.marca} ${auto.modelo} (${auto.patente}) y cuándo te toca el próximo service. Entrás con este número de WhatsApp:\n${link}\n\nGracias por confiar en nosotros.`;
}

export function mensajeServicio(
  nombre: string,
  auto: AutoMsg,
  s: { tipo: TipoServicio; aceite: string; km: number; proxKm: number | null; proxFecha: string | null },
  link: string,
): string {
  const lineas = [
    `Hola ${primerNombre(nombre)}! Terminamos el ${TIPOS_SERVICIO[s.tipo].toLowerCase()} de tu ${auto.marca} ${auto.modelo} (${auto.patente}).`,
    '',
    `Kilometraje: ${km(s.km)}`,
    s.aceite ? `Aceite: ${s.aceite}` : '',
    s.proxKm || s.proxFecha ? `Próximo service: ${[km(s.proxKm), fechaLarga(s.proxFecha)].filter(Boolean).join(' o el ')}` : '',
    '',
    `Tu historial: ${link}`,
  ];
  return lineas.filter((l, i, a) => l !== '' || (a[i - 1] ?? '') !== '').join('\n');
}

export function mensajeRecordatorio(nombre: string, auto: AutoMsg, proxFecha: string | null, proxKm: number | null): string {
  const cuando = [km(proxKm), fechaLarga(proxFecha)].filter(Boolean).join(' o el ');
  return `Hola ${primerNombre(nombre)}! Te escribimos de JL Lubricentro: a tu ${auto.marca} ${auto.modelo} (${auto.patente}) le toca el service${cuando ? ` (${cuando})` : ''}. ¿Te reservamos un turno?`;
}

export function waLink(telefono: string, texto: string): string {
  return `https://wa.me/${telefono.replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`;
}
