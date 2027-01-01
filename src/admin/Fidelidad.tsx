import { useEffect, useState } from 'react';
import { Gift, History, Plus, Sparkles, Trophy } from 'lucide-react';
import { api, fechaCorta, miles } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { Button, Card, Empty, ErrorText, Field, IconTile, Modal, PageHead, Segmented, Select, Spinner, Toggle, useToast } from '../ui/ui';
import { ClienteBuscador } from './ClienteBuscador';
import type { ClienteFila } from './types';

interface Recompensa { id: string; nombre: string; descripcion: string; puntos: number; activa: number }
interface Data { config: { modo: 'fijo' | 'monto'; puntosFijos: number; montoPorPunto: number }; recompensas: Recompensa[]; canjes: { id: string; recompensa: string; puntos: number; fecha: string; cliente: string }[] }

export function Fidelidad() {
  const { data, loading, reload } = useLoad<Data>('/api/admin/fidelidad');
  const [cfg, setCfg] = useState<Data['config'] | null>(null);
  const [edit, setEdit] = useState<Recompensa | 'nueva' | null>(null);
  const [cliente, setCliente] = useState<ClienteFila | null>(null);
  const [rid, setRid] = useState('');
  const [error, setError] = useState('');
  const toast = useToast();
  useEffect(() => { if (data) setCfg(data.config); }, [data]);

  if (loading && !data) return <Spinner />;
  if (!data || !cfg) return null;
  const activas = data.recompensas.filter((r) => r.activa);

  async function guardarCfg() {
    try { await api('/api/admin/fidelidad', 'PUT', cfg); toast('Regla de puntos actualizada'); setError(''); } catch (e) { setError((e as Error).message); }
  }
  async function canjear() {
    if (!cliente || !rid) return setError('Elegí cliente y recompensa.');
    try {
      const r = await api<{ saldo: number }>('/api/admin/canjes', 'POST', { clienteId: cliente.id, recompensaId: rid });
      toast(`Canje hecho. Le quedan ${miles(r.saldo)} puntos.`); setCliente(null); setRid(''); setError(''); void reload();
    } catch (e) { setError((e as Error).message); }
  }

  return (
    <>
    <PageHead title="Puntos y premios" />
    <section className="grid gap-4 lg:grid-cols-2">
      <Card className="flex flex-col gap-3">
        <h3 className="flex items-center gap-2.5 text-[19px] font-bold"><IconTile color="pink"><Sparkles size={16} /></IconTile>Cómo se suman</h3>
        <Segmented value={cfg.modo} onChange={(modo) => setCfg({ ...cfg, modo })} options={[{ value: 'fijo', label: 'Por visita' }, { value: 'monto', label: 'Por monto' }]} />
        {cfg.modo === 'fijo'
          ? <Field label="Puntos por service" inputMode="numeric" value={String(cfg.puntosFijos)} onChange={(e) => setCfg({ ...cfg, puntosFijos: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
          : <Field label="Pesos por cada punto" inputMode="numeric" value={String(cfg.montoPorPunto)} onChange={(e) => setCfg({ ...cfg, montoPorPunto: Number(e.target.value.replace(/\D/g, '')) || 1 })} hint="Por monto también suma en las ventas de caja." />}
        <Button variant="secondary" onClick={guardarCfg}>Guardar</Button>
      </Card>

      <Card className="flex flex-col gap-3">
        <h3 className="flex items-center gap-2.5 text-[19px] font-bold"><IconTile color="green"><Gift size={16} /></IconTile>Canjear</h3>
        {cliente ? <p>{cliente.nombre} · <strong>{miles(cliente.puntos)} puntos</strong> <button className="text-sm text-muted underline cursor-pointer" onClick={() => setCliente(null)}>cambiar</button></p>
          : <ClienteBuscador onPick={setCliente} />}
        <Select label="Recompensa" value={rid} onChange={(e) => setRid(e.target.value)}>
          <option value="">Elegí una</option>
          {activas.map((r) => <option key={r.id} value={r.id} disabled={!!cliente && cliente.puntos < r.puntos}>{r.nombre} · {miles(r.puntos)} pts</option>)}
        </Select>
        <ErrorText>{error}</ErrorText>
        <Button onClick={canjear}>Canjear</Button>
      </Card>

      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2.5 text-[19px] font-bold"><IconTile color="amber"><Trophy size={16} /></IconTile>Recompensas</h3>
          <Button size="sm" variant="secondary" onClick={() => setEdit('nueva')}><Plus size={16} />Agregar</Button>
        </div>
        {!data.recompensas.length ? <Empty>Sin recompensas.</Empty> : (
          <ul className="flex flex-col gap-2">
            {data.recompensas.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setEdit(r)} className={`flex w-full justify-between gap-2 rounded-ctl border border-line bg-field p-3 text-left cursor-pointer hover:border-muted/50 ${r.activa ? '' : 'opacity-60'}`}>
                  <span><span className="font-semibold">{r.nombre}</span>{r.descripcion && <span className="block text-sm text-muted">{r.descripcion}</span>}</span>
                  <span className="shrink-0 tabular-nums">{miles(r.puntos)} pts</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h3 className="flex items-center gap-2.5 text-[19px] font-bold"><IconTile color="violet"><History size={16} /></IconTile>Últimos canjes</h3>
        {!data.canjes.length ? <p className="text-sm text-muted">Todavía no hubo canjes.</p> : (
          <ul className="flex flex-col gap-2 text-sm">
            {data.canjes.map((k) => <li key={k.id} className="flex justify-between gap-2"><span>{fechaCorta(k.fecha)} · {k.cliente} · {k.recompensa}</span><span className="tabular-nums text-muted">-{miles(k.puntos)}</span></li>)}
          </ul>
        )}
      </Card>
      {edit && <RecompensaModal r={edit === 'nueva' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void reload(); }} />}
    </section>
    </>
  );
}

function RecompensaModal({ r, onClose, onSaved }: { r: Recompensa | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ nombre: r?.nombre ?? '', descripcion: r?.descripcion ?? '', puntos: String(r?.puntos ?? '50'), activa: r ? !!r.activa : true });
  const [error, setError] = useState('');
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const body = { ...f, puntos: Number(f.puntos) || 0 };
    try { if (r) await api(`/api/admin/recompensas/${r.id}`, 'PATCH', body); else await api('/api/admin/recompensas', 'POST', body); onSaved(); }
    catch (err) { setError((err as Error).message); }
  }
  return (
    <Modal title={r ? 'Editar recompensa' : 'Nueva recompensa'} onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit" form="recompensa">Guardar</Button></>}>
      <form id="recompensa" onSubmit={guardar} className="flex flex-col gap-3">
        <Field label="Nombre" required placeholder="Lavado gratis" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
        <Field label="Detalle" value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} />
        <Field label="Puntos" inputMode="numeric" value={f.puntos} onChange={(e) => setF({ ...f, puntos: e.target.value.replace(/\D/g, '') })} />
        {r && <Toggle label="Activa" checked={f.activa} onChange={(v) => setF({ ...f, activa: v })} />}
        <ErrorText>{error}</ErrorText>
      </form>
    </Modal>
  );
}
