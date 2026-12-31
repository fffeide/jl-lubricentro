import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { formatArPhone } from '../../shared/domain';
import { api } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { Button, ErrorText, Field, IconButton, Modal, Spinner } from '../ui/ui';

export function Equipo({ onClose, yo }: { onClose: () => void; yo: string }) {
  const { data, loading, reload } = useLoad<{ equipo: { id: string; nombre: string; telefono: string; rol: string; activo: number }[] }>('/api/admin/equipo');
  const [f, setF] = useState({ nombre: '', telefono: '' });
  const [error, setError] = useState('');
  async function sumar(e: React.FormEvent) {
    e.preventDefault();
    try { await api('/api/admin/equipo', 'POST', f); setF({ nombre: '', telefono: '' }); setError(''); void reload(); } catch (err) { setError((err as Error).message); }
  }
  return (
    <Modal title="Equipo" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">Quienes están acá entran al panel con un código a su WhatsApp.</p>
        {loading && !data ? <Spinner /> : (
          <ul className="flex flex-col gap-2">
            {data?.equipo.filter((a) => a.activo).map((a) => (
              <li key={a.id} className="flex items-center justify-between rounded-ctl border border-line bg-field px-3 py-2">
                <span><span className="font-semibold">{a.nombre}</span> <span className="text-sm text-muted">· {formatArPhone(a.telefono)} · {a.rol === 'dueno' ? 'dueño' : 'empleado'}</span></span>
                {a.rol !== 'dueno' && a.id !== yo && <IconButton label={`Quitar a ${a.nombre}`} onClick={async () => { if (confirm(`¿Quitar a ${a.nombre}?`)) { await api(`/api/admin/equipo/${a.id}`, 'DELETE', {}); void reload(); } }}><Trash2 size={16} /></IconButton>}
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={sumar} className="grid grid-cols-2 gap-3">
          <Field label="Nombre" required value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
          <Field label="WhatsApp" type="tel" required value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} />
          <div className="col-span-2"><ErrorText>{error}</ErrorText></div>
          <Button type="submit" variant="secondary" className="col-span-2">Sumar al equipo</Button>
        </form>
      </div>
    </Modal>
  );
}
