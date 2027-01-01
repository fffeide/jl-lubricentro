import { useState } from 'react';
import { Pencil, Plus, Trash2, Wrench, History } from 'lucide-react';
import { TIPOS_SERVICIO, formatArPhone, type TipoServicio } from '../../shared/domain';
import { api, fechaCorta, miles, pesos } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { Button, Card, Empty, ErrorText, EstadoBadge, Field, IconButton, Modal, Spinner, TextArea, useToast } from '../ui/ui';
import { NuevoServicioModal } from './Servicio';
import { VehiculoFields, useVehiculoForm, vehiculoBody, type VehiculoDatos } from './VehiculoForm';
import type { Servicio, Vehiculo } from './types';

interface Detalle {
  cliente: { id: string; nombre: string; telefono: string | null; dni: string; email: string; notas: string; ultima_visita: string | null };
  vehiculos: Vehiculo[]; puntos: number; servicios: Servicio[];
  movimientos: { delta: number; motivo: string; created_at: string }[];
  familia: { id: string; nombre: string } | null; grupos: { id: string; nombre: string; rol: string }[];
}

export function ClienteModal({ id, onClose, onChange }: { id: string; onClose: () => void; onChange: () => void }) {
  const { data, loading, reload } = useLoad<Detalle>(`/api/admin/clientes/${id}`);
  const [editando, setEditando] = useState(false);
  const [vehiculo, setVehiculo] = useState<Vehiculo | 'nuevo' | null>(null);
  const [servicio, setServicio] = useState<Vehiculo | null>(null);
  const [historial, setHistorial] = useState<Vehiculo | null>(null);
  const [borrar, setBorrar] = useState(false);
  const toast = useToast();
  const cambio = () => { void reload(); onChange(); };

  return (
    <Modal title={data?.cliente.nombre ?? 'Cliente'} onClose={onClose} wide>
      {loading && !data ? <Spinner /> : data && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-0.5 text-sm text-muted">
              {data.cliente.telefono && <a className="font-semibold text-ink hover:underline" href={`https://wa.me/${data.cliente.telefono}`} target="_blank" rel="noopener noreferrer">{formatArPhone(data.cliente.telefono)}</a>}
              {data.cliente.dni && <span>DNI {data.cliente.dni}</span>}
              {data.cliente.email && <span>{data.cliente.email}</span>}
              <span>Última visita: {fechaCorta(data.cliente.ultima_visita)}</span>
              {data.familia && <span>Familia: {data.familia.nombre}</span>}
              {data.grupos.map((g) => <span key={g.id}>{g.nombre} ({g.rol})</span>)}
            </div>
            <div className="flex items-center gap-1">
              <div className="mr-2 text-right">
                <div className="text-[30px] font-bold leading-none tracking-[-0.03em] tnum">{miles(data.puntos)}</div>
                <div className="text-xs text-muted">puntos</div>
              </div>
              <IconButton label="Editar" onClick={() => setEditando(true)}><Pencil size={18} /></IconButton>
              <IconButton label="Borrar" onClick={() => setBorrar(true)}><Trash2 size={18} /></IconButton>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h4 className="text-[19px] font-bold">Autos</h4>
              <Button size="sm" variant="secondary" onClick={() => setVehiculo('nuevo')}><Plus size={16} />Agregar auto</Button>
            </div>
            {!data.vehiculos.length && <Empty>Todavía no tiene autos.</Empty>}
            {data.vehiculos.map((v) => (
              <Card key={v.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{[v.marca, v.modelo, v.anio].filter(Boolean).join(' ') || 'Sin datos'}</span>
                    <span className="rounded-md border border-line px-1.5 font-mono text-xs">{v.patente}</span>
                    <EstadoBadge estado={v.estado} />
                  </div>
                  <div className="text-sm text-muted">
                    {miles(v.kmActual)} km{v.aceiteRecomendado && ` · ${v.aceiteRecomendado}`}
                    {v.ultimo && ` · Próximo: ${[v.ultimo.proxKm && `${miles(v.ultimo.proxKm)} km`, v.ultimo.proxFecha && fechaCorta(v.ultimo.proxFecha)].filter(Boolean).join(' o ')}`}
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" onClick={() => setServicio(v)}><Wrench size={16} />Nuevo service</Button>
                  <IconButton label="Historial" onClick={() => setHistorial(v)}><History size={18} /></IconButton>
                  <IconButton label="Editar auto" onClick={() => setVehiculo(v)}><Pencil size={18} /></IconButton>
                </div>
              </Card>
            ))}
          </div>

          <AjustePuntos clienteId={id} onDone={cambio} />

          {data.movimientos.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted">Movimientos de puntos</summary>
              <ul className="mt-2 flex flex-col gap-1">
                {data.movimientos.map((m, i) => (
                  <li key={i} className="flex justify-between"><span>{fechaCorta(m.created_at)} · {m.motivo}</span><span className="tabular-nums">{m.delta > 0 ? '+' : ''}{m.delta}</span></li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
      {editando && data && <EditarCliente c={data.cliente} onClose={() => setEditando(false)} onSaved={() => { setEditando(false); cambio(); toast('Cliente actualizado'); }} />}
      {vehiculo && <VehiculoModal clienteId={id} v={vehiculo === 'nuevo' ? null : vehiculo} onClose={() => setVehiculo(null)} onSaved={() => { setVehiculo(null); cambio(); }} />}
      {servicio && data && <NuevoServicioModal vehiculo={servicio} cliente={data.cliente} onClose={() => setServicio(null)} onSaved={cambio} />}
      {historial && data && <HistorialModal vehiculo={historial} servicios={data.servicios.filter((s) => s.vehiculoId === historial.id)} onClose={() => setHistorial(null)} onChange={cambio} />}
      {borrar && <BorrarCliente id={id} onClose={() => setBorrar(false)} onDone={() => { onChange(); onClose(); }} />}
    </Modal>
  );
}

function AjustePuntos({ clienteId, onDone }: { clienteId: string; onDone: () => void }) {
  const [delta, setDelta] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function guardar(signo: 1 | -1) {
    const n = Number(delta);
    if (!n) return;
    setLoading(true);
    try { await api(`/api/admin/clientes/${clienteId}/puntos`, 'POST', { delta: signo * n }); setDelta(''); setError(''); onDone(); }
    catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <Field label="Ajustar puntos" inputMode="numeric" placeholder="10" value={delta} onChange={(e) => setDelta(e.target.value.replace(/\D/g, ''))} className="flex-1" />
        <Button variant="secondary" loading={loading} onClick={() => guardar(1)}>Sumar</Button>
        <Button variant="secondary" loading={loading} onClick={() => guardar(-1)}>Restar</Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

export function NuevoClienteModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [c, setC] = useState({ nombre: '', telefono: '', dni: '', email: '' });
  const [v, setV] = useVehiculoForm();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setLoading(true);
    try {
      const r = await api<{ id: string }>('/api/admin/clientes', 'POST', { ...c, vehiculo: v.patente ? vehiculoBody(v) : undefined });
      onCreated(r.id);
    } catch (err) { setError((err as Error).message); } finally { setLoading(false); }
  }
  return (
    <Modal title="Nuevo cliente" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit" form="nuevo-cliente" loading={loading}>Guardar</Button></>}>
      <form id="nuevo-cliente" onSubmit={guardar} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nombre" required className="col-span-2" value={c.nombre} onChange={(e) => setC({ ...c, nombre: e.target.value })} />
          <Field label="WhatsApp" type="tel" inputMode="tel" placeholder="11 2345 6789" value={c.telefono} onChange={(e) => setC({ ...c, telefono: e.target.value })} />
          <Field label="DNI" inputMode="numeric" value={c.dni} onChange={(e) => setC({ ...c, dni: e.target.value })} />
          <Field label="Email" type="email" className="col-span-2" value={c.email} onChange={(e) => setC({ ...c, email: e.target.value })} />
        </div>
        <h4 className="text-[19px] font-bold">Auto</h4>
        <VehiculoFields v={v} set={setV} />
        <ErrorText>{error}</ErrorText>
      </form>
    </Modal>
  );
}

function EditarCliente({ c, onClose, onSaved }: { c: Detalle['cliente']; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ nombre: c.nombre, telefono: c.telefono ? formatArPhone(c.telefono) : '', dni: c.dni, email: c.email, notas: c.notas });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setLoading(true);
    try { await api(`/api/admin/clientes/${c.id}`, 'PATCH', f); onSaved(); } catch (err) { setError((err as Error).message); } finally { setLoading(false); }
  }
  return (
    <Modal title="Editar cliente" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit" form="editar-cliente" loading={loading}>Guardar</Button></>}>
      <form id="editar-cliente" onSubmit={guardar} className="grid grid-cols-2 gap-3">
        <Field label="Nombre" required className="col-span-2" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
        <Field label="WhatsApp" type="tel" value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} />
        <Field label="DNI" value={f.dni} onChange={(e) => setF({ ...f, dni: e.target.value })} />
        <Field label="Email" type="email" className="col-span-2" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <TextArea label="Notas" className="col-span-2" value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} />
        <ErrorText>{error}</ErrorText>
      </form>
    </Modal>
  );
}

export function VehiculoModal({ clienteId, grupoId, v, onClose, onSaved }: { clienteId?: string | null; grupoId?: string; v: Vehiculo | null; onClose: () => void; onSaved: () => void }) {
  const inicial: Partial<VehiculoDatos> = v
    ? { patente: v.patente, marca: v.marca, modelo: v.modelo, anio: v.anio ? String(v.anio) : '', motor: v.motor, kmActual: String(v.kmActual || ''), aceiteRecomendado: v.aceiteRecomendado, filtroRecomendado: v.filtroRecomendado, grupoId: v.grupoId ?? '' }
    : { grupoId: grupoId ?? '' };
  const [f, setF] = useVehiculoForm(inicial);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setLoading(true);
    try {
      const body = { ...vehiculoBody(f), clienteId: v ? v.clienteId : clienteId ?? null };
      if (v) await api(`/api/admin/vehiculos/${v.id}`, 'PATCH', body); else await api('/api/admin/vehiculos', 'POST', body);
      onSaved();
    } catch (err) { setError((err as Error).message); } finally { setLoading(false); }
  }
  async function borrar() {
    if (!v || !confirm(`¿Borrar ${v.patente} y su historial?`)) return;
    await api(`/api/admin/vehiculos/${v.id}`, 'DELETE', {}); onSaved();
  }
  return (
    <Modal title={v ? `Editar ${v.patente}` : 'Nuevo auto'} onClose={onClose}
      footer={<>{v && <Button variant="danger" className="mr-auto" onClick={borrar}>Borrar</Button>}<Button variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit" form="vehiculo" loading={loading}>Guardar</Button></>}>
      <form id="vehiculo" onSubmit={guardar} className="flex flex-col gap-3">
        <VehiculoFields v={f} set={setF} />
        <ErrorText>{error}</ErrorText>
      </form>
    </Modal>
  );
}

function HistorialModal({ vehiculo, servicios, onClose, onChange }: { vehiculo: Vehiculo; servicios: Servicio[]; onClose: () => void; onChange: () => void }) {
  async function borrar(s: Servicio) {
    if (!confirm(`¿Borrar el service del ${fechaCorta(s.fecha)}? También se descuentan sus puntos.`)) return;
    await api(`/api/admin/servicios/${s.id}`, 'DELETE', {}); onChange();
  }
  return (
    <Modal title={`Historial ${vehiculo.patente}`} onClose={onClose}>
      {!servicios.length ? <Empty>Sin services todavía.</Empty> : (
        <ol className="flex flex-col gap-2">
          {servicios.map((s) => <ServicioItem key={s.id} s={s} onBorrar={() => borrar(s)} />)}
        </ol>
      )}
    </Modal>
  );
}

export function ServicioItem({ s, onBorrar }: { s: Servicio; onBorrar?: () => void }) {
  const filtros = Object.entries(s.filtros).filter(([, v]) => v).map(([k]) => k === 'habitaculo' ? 'habitáculo' : k);
  return (
    <li className="rounded-ctl border border-line bg-field p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold">{TIPOS_SERVICIO[s.tipo as TipoServicio] ?? s.tipo} · {fechaCorta(s.fecha)}</div>
          <div className="text-muted">{miles(s.km)} km{s.aceite && ` · ${s.aceite}${s.litros ? ` (${s.litros} L)` : ''}`}</div>
        </div>
        <div className="flex items-center gap-1">
          {s.monto ? <span className="tabular-nums">{pesos(s.monto)}</span> : null}
          {onBorrar && <IconButton label="Borrar service" onClick={onBorrar}><Trash2 size={16} /></IconButton>}
        </div>
      </div>
      {filtros.length > 0 && <div className="text-muted">Filtros: {filtros.join(', ')}</div>}
      {s.aceiteCaja && <div className="text-muted">Caja: {s.aceiteCaja}</div>}
      {s.otros.length > 0 && <div className="text-muted">También: {s.otros.join(', ')}</div>}
      {(s.proxKm || s.proxFecha) && <div>Próximo: {[s.proxKm && `${miles(s.proxKm)} km`, s.proxFecha && fechaCorta(s.proxFecha)].filter(Boolean).join(' o ')}</div>}
      {s.notas && <div className="text-muted">{s.notas}</div>}
      {s.atendio && <div className="text-muted">Atendió {s.atendio}</div>}
    </li>
  );
}

function BorrarCliente({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  const [txt, setTxt] = useState('');
  const [error, setError] = useState('');
  return (
    <Modal title="Borrar cliente" onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button variant="danger" disabled={txt !== 'BORRAR'} onClick={async () => { try { await api(`/api/admin/clientes/${id}`, 'DELETE', { confirmar: 'BORRAR' }); onDone(); } catch (e) { setError((e as Error).message); } }}>Borrar</Button></>}>
      <div className="flex flex-col gap-3">
        <p>Se borran el cliente, sus puntos y sus datos de familia. Los autos quedan sin dueño.</p>
        <Field label="Escribí BORRAR" value={txt} onChange={(e) => setTxt(e.target.value)} />
        <ErrorText>{error}</ErrorText>
      </div>
    </Modal>
  );
}
