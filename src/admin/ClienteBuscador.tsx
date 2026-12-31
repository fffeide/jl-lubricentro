import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useDebounced } from '../lib/useLoad';
import { Field } from '../ui/ui';
import type { ClienteFila } from './types';

export function ClienteBuscador({ label = 'Cliente', onPick }: { label?: string; onPick: (c: ClienteFila) => void }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<ClienteFila[]>([]);
  const dq = useDebounced(q, 250);
  useEffect(() => {
    if (dq.trim().length < 2) { setRes([]); return; }
    api<{ clientes: ClienteFila[] }>(`/api/admin/clientes?q=${encodeURIComponent(dq)}`).then((r) => setRes(r.clientes.slice(0, 6))).catch(() => setRes([]));
  }, [dq]);
  return (
    <div className="relative">
      <Field label={label} placeholder="Nombre, patente o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
      {res.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-ctl border border-line bg-field">
          {res.map((c) => (
            <li key={c.id}>
              <button type="button" className="w-full px-3 py-2 text-left hover:bg-line cursor-pointer" onClick={() => { onPick(c); setQ(''); setRes([]); }}>
                <div className="font-semibold">{c.nombre}</div>
                <div className="truncate text-xs text-muted">{c.vehiculos || 'Sin autos'}</div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
