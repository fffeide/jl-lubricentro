import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { TIPOS_GRUPO, type TipoGrupo } from '../../shared/domain';
import { api, miles } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { Button, Card, Empty, ErrorText, EstadoBadge, Field, IconButton, Modal, PageHead, Segmented, Select, Spinner, TextArea, Toggle } from '../ui/ui';
import { ClienteBuscador } from './ClienteBuscador';
import { VehiculoModal } from './ClienteModal';
import type { Vehiculo } from './types';

interface Grupo {
  id: string; nombre: string; tipo: TipoGrupo; cuit: string; contactoNombre: string; contactoEmail: string; telefono: string; direccion: string; notas: string; activa: number;
  autos: number; personas: { id: string; nombre: string; rol: 'encargado' | 'chofer' }[];
}

export function Grupos() {
  const { data, loading, reload } = useLoad<{ grupos: Grupo[] }>('/api/admin/grupos');
  const [edit, setEdit] = useState<Grupo | 'nuevo' | null>(null);
  const [abierto, setAbierto] = useState<Grupo | null>(null);
  return (
    <section className="flex flex-col gap-4">
      <PageHead title="Empresas" chip={data ? data.grupos.length : undefined} actions={<Button onClick={() => setEdit('nuevo')}><Plus size={17} />Nueva empresa</Button>} />
      {loading && !data ? <Spinner /> : !data?.grupos.length ? <Empty>Sin empresas ni flotas cargadas.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.grupos.map((g) => (
            <Card key={g.id} onClick={() => setAbierto(g)} className={g.activa ? '' : 'opacity-60'}>
              <div className="flex justify-between gap-2"><span className="font-semibold">{g.nombre}</span><span className="text-sm text-muted">{TIPOS_GRUPO[g.tipo]}</span></div>
              <div className="text-sm text-muted">{miles(g.autos)} {g.autos === 1 ? 'vehículo' : 'vehículos'} · {g.personas.length} {g.personas.length === 1 ? 'persona' : 'personas'}{g.cuit && ` · CUIT ${g.cuit}`}</div>
            </Card>
          ))}
        </div>
      )}
      {edit && <GrupoForm g={edit === 'nuevo' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void reload(); }} />}
      {abierto && <GrupoDetalle g={abierto} onClose={() => setAbierto(null)} onEdit={() => { setEdit(abierto); setAbierto(null); }} onChange={reload} />}
    </section>
  );
}

function GrupoDetalle({ g, onClose, onEdit, onChange }: { g: Grupo; onClose: () => void; onEdit: () => void; onChange: () => void }) {
  const vs = useLoad<{ vehiculos: Vehiculo[] }>(`/api/admin/grupos/${g.id}/vehiculos`);
  const [personas, setPersonas] = useState(g.personas);
  const [rol, setRol] = useState<'encargado' | 'chofer'>('encargado');
  const [vehiculo, setVehiculo] = useState<Vehiculo | 'nuevo' | null>(null);
  const [error, setError] = useState('');
  return (
    <Modal title={g.nombre} onClose={onClose} wide footer={<Button variant="secondary" onClick={onEdit}>Editar datos</Button>}>
      <div className="flex flex-col gap-5">
        <div className="text-sm text-muted">{[TIPOS_GRUPO[g.tipo], g.contactoNombre, g.telefono, g.contactoEmail, g.direccion].filter(Boolean).join(' · ')}</div>
        <div className="flex flex-col gap-2">
          <h4 className="text-[19px] font-bold">Personas</h4>
          <p className="text-sm text-muted">Los encargados ven la flota desde Mi Lubricentro con su WhatsApp.</p>
          <ul className="flex flex-wrap gap-2">
            {personas.map((p) => (
              <li key={p.id} className="inline-flex items-center gap-1 rounded-full border border-line bg-field py-1 pl-3 pr-1 text-sm">
                {p.nombre} <span className="text-muted">· {p.rol}</span>
                <IconButton label={`Sacar a ${p.nombre}`} className="h-6 w-6" onClick={async () => {
                  await api(`/api/admin/grupos/${g.id}/personas/${p.id}`, 'DELETE', {}); setPersonas(personas.filter((x) => x.id !== p.id)); onChange();
                }}><X size={12} /></IconButton>
              </li>
            ))}
          </ul>
          <div className="grid gap-2 sm:grid-cols-[1fr_14rem] sm:items-end">
            <ClienteBuscador label="Sumar persona" onPick={async (c) => {
              try { await api(`/api/admin/grupos/${g.id}/personas`, 'POST', { clienteId: c.id, rol }); setPersonas([...personas.filter((x) => x.id !== c.id), { id: c.id, nombre: c.nombre, rol }]); onChange(); setError(''); }
              catch (e) { setError((e as Error).message); }
            }} />
            <Segmented value={rol} onChange={setRol} options={[{ value: 'encargado', label: 'Encargado' }, { value: 'chofer', label: 'Chofer' }]} />
          </div>
          <ErrorText>{error}</ErrorText>
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h4 className="text-[19px] font-bold">Flota</h4>
            <Button size="sm" variant="secondary" onClick={() => setVehiculo('nuevo')}><Plus size={16} />Agregar vehículo</Button>
          </div>
          {vs.loading && !vs.data ? <Spinner /> : !vs.data?.vehiculos.length ? <Empty>Sin vehículos.</Empty> : vs.data.vehiculos.map((v) => (
            <Card key={v.id} onClick={() => setVehiculo(v)} className="flex items-center justify-between gap-2">
              <span><span className="font-mono text-sm">{v.patente}</span> · {[v.marca, v.modelo].filter(Boolean).join(' ')} · {miles(v.kmActual)} km</span>
              <EstadoBadge estado={v.estado} />
            </Card>
          ))}
        </div>
      </div>
      {vehiculo && <VehiculoModal grupoId={g.id} v={vehiculo === 'nuevo' ? null : vehiculo} onClose={() => setVehiculo(null)} onSaved={() => { setVehiculo(null); void vs.reload(); onChange(); }} />}
    </Modal>
  );
}

function GrupoForm({ g, onClose, onSaved }: { g: Grupo | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ nombre: g?.nombre ?? '', tipo: g?.tipo ?? 'flota', cuit: g?.cuit ?? '', contactoNombre: g?.contactoNombre ?? '', contactoEmail: g?.contactoEmail ?? '', telefono: g?.telefono ?? '', direccion: g?.direccion ?? '', notas: g?.notas ?? '', activa: g ? !!g.activa : true });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setLoading(true);
    try { if (g) await api(`/api/admin/grupos/${g.id}`, 'PATCH', f); else await api('/api/admin/grupos', 'POST', f); onSaved(); }
    catch (err) { setError((err as Error).message); } finally { setLoading(false); }
  }
  return (
    <Modal title={g ? 'Editar grupo' : 'Nuevo grupo'} onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit" form="grupo" loading={loading}>Guardar</Button></>}>
      <form id="grupo" onSubmit={guardar} className="grid grid-cols-2 gap-3">
        <Field label="Nombre" required className="col-span-2" value={f.nombre} onChange={set('nombre')} />
        <Select label="Tipo" value={f.tipo} onChange={set('tipo')}>{Object.entries(TIPOS_GRUPO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Field label="CUIT" value={f.cuit} onChange={set('cuit')} />
        <Field label="Contacto" value={f.contactoNombre} onChange={set('contactoNombre')} />
        <Field label="Teléfono" type="tel" value={f.telefono} onChange={set('telefono')} />
        <Field label="Email" type="email" className="col-span-2" value={f.contactoEmail} onChange={set('contactoEmail')} />
        <Field label="Dirección" className="col-span-2" value={f.direccion} onChange={set('direccion')} />
        <TextArea label="Notas" className="col-span-2" value={f.notas} onChange={set('notas')} />
        {g && <div className="col-span-2"><Toggle label="Activa" checked={f.activa} onChange={(v) => setF({ ...f, activa: v })} /></div>}
        <div className="col-span-2"><ErrorText>{error}</ErrorText></div>
      </form>
    </Modal>
  );
}
