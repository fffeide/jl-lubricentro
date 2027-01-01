import type { EstadoVehiculo } from '../../shared/domain';

export interface Servicio {
  id: string; vehiculoId: string; fecha: string; km: number; tipo: string; tipoCaja: string; aceite: string; litros: number;
  filtros: { aceite: boolean; aire: boolean; combustible: boolean; habitaculo: boolean }; aceiteCaja: string; otros: string[];
  proxKm: number | null; proxFecha: string | null; notas?: string; monto?: number; recordatorioAt?: string | null; atendio?: string;
}
export interface Vehiculo {
  id: string; clienteId: string | null; grupoId: string | null; patente: string; marca: string; modelo: string; anio: number | null; motor: string;
  kmActual: number; aceiteRecomendado: string; filtroRecomendado: string; ultimo: Servicio | null; estado: EstadoVehiculo; propio?: boolean; de?: string | null;
}
export interface ClienteFila { id: string; nombre: string; telefono: string | null; dni: string; ultima_visita: string | null; puntos: number; autos: number; vehiculos: string | null }
