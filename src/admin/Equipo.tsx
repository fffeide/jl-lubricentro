import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { Button, Empty, ErrorText, Field, IconButton, Modal, Spinner, avatarTone } from '../ui/ui';

/** Como en Tábora: solo el titular entra al panel; el equipo son nombres para anotar quién atendió. */
export function Equipo({ onClose, yo }: { onClose: () => void; yo: string }) {
  const { data, loading, reload } = useLoad<{ equipo: { id: string; nombre: string }[] }>('/api/admin/equipo');
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState('');
  async function sumar(e: React.FormEvent) {
    e.preventDefault();
    try { await api('/api/admin/equipo', 'POST', { nombre }); setNombre(''); setError(''); void reload(); } catch (err) { setError((err as Error).message); }
  }
  return (
    <Modal title="Equipo" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3 rounded-card bg-field px-4 py-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-[12px] font-bold text-on-ink">{yo}</span>
          <span className="grid text-[14px] leading-tight"><b className="font-semibold">Vos</b><small className="text-muted">Titular · entra al panel</small></span>
        </div>
        {loading && !data ? <Spinner /> : !data?.equipo.length ? <Empty>Sumá a quienes atienden para anotar quién hizo cada service y cada venta.</Empty> : (
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line">
            {data.equipo.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-[12px] font-bold ${avatarTone(a.nombre)}`}>{a.nombre.slice(0, 2).toUpperCase()}</span>
                <b className="min-w-0 flex-1 truncate text-[14.5px] font-semibold">{a.nombre}</b>
                <IconButton label={`Quitar a ${a.nombre}`} onClick={async () => { if (confirm(`¿Quitar a ${a.nombre}?`)) { await api(`/api/admin/equipo/${a.id}`, 'DELETE', {}); void reload(); } }}><Trash2 size={16} /></IconButton>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={sumar} className="flex items-end gap-2">
          <Field label="Nombre" placeholder="Ej.: Nico" maxLength={40} autoComplete="off" value={nombre} onChange={(e) => setNombre(e.target.value)} className="flex-1" />
          <Button type="submit" variant="secondary" disabled={!nombre.trim()} className="min-h-11"><Plus size={16} />Sumar</Button>
        </form>
        <ErrorText>{error}</ErrorText>
      </div>
    </Modal>
  );
}
