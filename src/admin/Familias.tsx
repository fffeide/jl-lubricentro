import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { api } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { Button, Card, Empty, ErrorText, Field, IconButton, Modal, PageHead, Spinner } from '../ui/ui';
import { ClienteBuscador } from './ClienteBuscador';
import type { ClienteFila } from './types';

interface Familia { id: string; nombre: string; titularId: string; titular: string; miembros: { id: string; nombre: string }[]; autos: number }

export function Familias() {
  const { data, loading, reload } = useLoad<{ familias: Familia[] }>('/api/admin/familias');
  const [nueva, setNueva] = useState(false);
  const [error, setError] = useState('');
  const accion = async (fn: () => Promise<unknown>) => { try { await fn(); setError(''); void reload(); } catch (e) { setError((e as Error).message); } };
  return (
    <section className="flex flex-col gap-4">
      <PageHead title="Familias" chip={data ? data.familias.length : undefined} actions={<Button onClick={() => setNueva(true)}><Plus size={17} />Nueva familia</Button>} />
      <ErrorText>{error}</ErrorText>
      {loading && !data ? <Spinner /> : !data?.familias.length ? <Empty>Todavía no hay familias. También las arman los clientes desde Mi Lubricentro.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.familias.map((f) => (
            <Card key={f.id} className="flex flex-col gap-3">
              <div className="flex justify-between"><span className="font-semibold">{f.nombre}</span><span className="text-sm text-muted">{f.autos} {f.autos === 1 ? 'auto' : 'autos'}</span></div>
              <ul className="flex flex-wrap gap-2">
                {f.miembros.map((m) => (
                  <li key={m.id} className="inline-flex items-center gap-1 rounded-full border border-line bg-field py-1 pl-3 pr-1 text-sm">
                    {m.nombre}{m.id === f.titularId && <span className="text-muted">· titular</span>}
                    <IconButton label={`Sacar a ${m.nombre}`} className="h-6 w-6" onClick={() => {
                      if (confirm(m.id === f.titularId ? 'Si sacás al titular se disuelve la familia. ¿Seguro?' : `¿Sacar a ${m.nombre}?`)) void accion(() => api(`/api/admin/familias/${f.id}/miembros/${m.id}`, 'DELETE', {}));
                    }}><X size={12} /></IconButton>
                  </li>
                ))}
              </ul>
              <ClienteBuscador label="Sumar a alguien" onPick={(c) => void accion(() => api(`/api/admin/familias/${f.id}/miembros`, 'POST', { clienteId: c.id }))} />
            </Card>
          ))}
        </div>
      )}
      {nueva && <NuevaFamilia onClose={() => setNueva(false)} onDone={() => { setNueva(false); void reload(); }} />}
    </section>
  );
}

function NuevaFamilia({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [nombre, setNombre] = useState('');
  const [titular, setTitular] = useState<ClienteFila | null>(null);
  const [error, setError] = useState('');
  async function crear() {
    if (!titular) return setError('Elegí quién es el titular.');
    try { await api('/api/admin/familias', 'POST', { nombre: nombre || `Familia ${titular.nombre.split(' ').slice(-1)[0]}`, titularId: titular.id }); onDone(); }
    catch (e) { setError((e as Error).message); }
  }
  return (
    <Modal title="Nueva familia" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button onClick={crear}>Crear</Button></>}>
      <div className="flex flex-col gap-3">
        <Field label="Nombre" placeholder="Familia Pérez" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        {titular ? <p>Titular: <strong>{titular.nombre}</strong> <button className="text-sm text-muted underline cursor-pointer" onClick={() => setTitular(null)}>cambiar</button></p>
          : <ClienteBuscador label="Titular" onPick={setTitular} />}
        <ErrorText>{error}</ErrorText>
      </div>
    </Modal>
  );
}
