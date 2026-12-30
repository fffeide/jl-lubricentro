import { useState } from 'react';
import { useLoad } from '../lib/useLoad';
import { Field, Select } from '../ui/ui';

export interface VehiculoDatos { patente: string; marca: string; modelo: string; anio: string; motor: string; kmActual: string; aceiteRecomendado: string; filtroRecomendado: string; grupoId: string }
export const vehiculoVacio: VehiculoDatos = { patente: '', marca: '', modelo: '', anio: '', motor: '', kmActual: '', aceiteRecomendado: '', filtroRecomendado: '', grupoId: '' };

export function useVehiculoForm(inicial: Partial<VehiculoDatos> = {}) {
  return useState<VehiculoDatos>({ ...vehiculoVacio, ...inicial });
}

export function VehiculoFields({ v, set, conGrupo = true }: { v: VehiculoDatos; set: (v: VehiculoDatos) => void; conGrupo?: boolean }) {
  const grupos = useLoad<{ grupos: { id: string; nombre: string }[] }>(conGrupo ? '/api/admin/grupos' : null);
  const f = (k: keyof VehiculoDatos) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => set({ ...v, [k]: e.target.value }) });
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Patente" required placeholder="AB123CD" autoCapitalize="characters" {...f('patente')} />
      <Field label="Marca" placeholder="Toyota" {...f('marca')} />
      <Field label="Modelo" placeholder="Corolla" {...f('modelo')} />
      <Field label="Año" inputMode="numeric" {...f('anio')} />
      <Field label="Kilometraje" inputMode="numeric" {...f('kmActual')} />
      <Field label="Motor" placeholder="1.8" {...f('motor')} />
      <Field label="Aceite" placeholder="Shell 10W40" {...f('aceiteRecomendado')} />
      <Field label="Filtro" {...f('filtroRecomendado')} />
      {conGrupo && (
        <Select label="Empresa" className="col-span-2" {...f('grupoId')}>
          <option value="">Particular</option>
          {grupos.data?.grupos.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}
        </Select>
      )}
    </div>
  );
}

export function vehiculoBody(v: VehiculoDatos) {
  return { ...v, anio: v.anio ? Number(v.anio) : null, kmActual: Number(v.kmActual.replace(/\D/g, '')) || 0, grupoId: v.grupoId || null };
}
