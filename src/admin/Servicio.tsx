import { useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { TIPOS_SERVICIO, sumarDias, type TipoServicio } from '../../shared/domain';
import { mensajeBienvenida, mensajeServicio, waLink } from '../../shared/mensajes';
import { api, hoy, miles } from '../lib/api';
import { Atendio, ultimoAtendio } from './Atendio';
import { Button, ErrorText, Field, Modal, Segmented, Select, TextArea, Toggle, btnCls } from '../ui/ui';
import type { Vehiculo } from './types';

const PASOS = ['Datos', 'Fluidos y filtros', 'Próximo y cobro'];

export function NuevoServicioModal({ vehiculo, cliente, onClose, onSaved }: {
  vehiculo: Vehiculo; cliente: { nombre: string; telefono: string | null } | null; onClose: () => void; onSaved: () => void;
}) {
  const [paso, setPaso] = useState(0);
  const [f, setF] = useState({
    fecha: hoy(), km: vehiculo.kmActual ? String(vehiculo.kmActual) : '', tipo: 'cambio_aceite' as TipoServicio, tipoCaja: 'manual' as 'manual' | 'automatica',
    aceite: vehiculo.aceiteRecomendado, litros: '4', aceiteCaja: '', notas: '', monto: '',
    proxKm: vehiculo.kmActual ? String(vehiculo.kmActual + 10000) : '', proxFecha: sumarDias(hoy(), 365),
  });
  const [filtros, setFiltros] = useState({ aceite: true, aire: true, combustible: false, habitaculo: true });
  const [otros, setOtros] = useState<string[]>([]);
  const [atendio, setAtendio] = useState(ultimoAtendio);
  const [otro, setOtro] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [hecho, setHecho] = useState<{ puntos: number; mensaje: string } | null>(null);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const v = e.target.value;
    setF((p) => {
      const n = { ...p, [k]: v };
      if (k === 'km') n.proxKm = v ? String((Number(v.replace(/\D/g, '')) || 0) + 10000) : ''; // +10.000 km como siempre
      return n;
    });
  };

  function siguiente() {
    if (paso === 0 && !f.km) return setError('Poné el kilometraje.');
    setError(''); setPaso((p) => p + 1);
  }

  async function guardar() {
    setLoading(true); setError('');
    try {
      const km = Number(f.km.replace(/\D/g, '')) || 0;
      const proxKm = f.proxKm ? Number(f.proxKm.replace(/\D/g, '')) : null;
      const r = await api<{ puntos: number; primerServicio: boolean }>(`/api/admin/vehiculos/${vehiculo.id}/servicios`, 'POST', {
        ...f, km, proxKm, litros: Number(f.litros) || 0, monto: Number(f.monto.replace(/\D/g, '')) || 0, filtros, otros, atendio,
      });
      const link = `${location.origin}/MiLubricentro`;
      const auto = { marca: vehiculo.marca, modelo: vehiculo.modelo, patente: vehiculo.patente };
      const nombre = cliente?.nombre || 'Cliente';
      setHecho({
        puntos: r.puntos,
        mensaje: r.primerServicio ? mensajeBienvenida(nombre, auto, link) : mensajeServicio(nombre, auto, { tipo: f.tipo, aceite: f.aceite, km, proxKm, proxFecha: f.proxFecha || null }, link),
      });
      onSaved();
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }

  if (hecho) {
    return (
      <Modal title="Service guardado" onClose={onClose} footer={<>
        <Button variant="ghost" onClick={onClose}>Listo</Button>
        {cliente?.telefono && <a href={waLink(cliente.telefono, hecho.mensaje)} target="_blank" rel="noopener noreferrer" className={btnCls('primary')}><MessageCircle size={18} />Enviar WhatsApp</a>}
      </>}>
        <div className="flex flex-col gap-3">
          {hecho.puntos > 0 && <p>Sumó <strong>{hecho.puntos} puntos</strong>.</p>}
          <pre className="whitespace-pre-wrap rounded-ctl border border-line bg-field p-3 font-sans text-sm">{hecho.mensaje}</pre>
          {!cliente?.telefono && <p className="text-sm text-muted">El cliente no tiene WhatsApp cargado.</p>}
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={`Service ${vehiculo.patente}`} onClose={onClose} footer={<>
      {paso > 0 && <Button variant="ghost" className="mr-auto" onClick={() => setPaso(paso - 1)}>Atrás</Button>}
      {paso < 2 ? <Button onClick={siguiente}>Seguir</Button> : <Button loading={loading} onClick={guardar}>Guardar</Button>}
    </>}>
      <ol className="mb-4 grid grid-cols-3 gap-1" aria-label="Pasos">
        {PASOS.map((p, i) => (
          <li key={p} aria-current={i === paso ? 'step' : undefined} className={`h-1 rounded-full ${i <= paso ? 'bg-brand' : 'bg-line'}`}><span className="sr-only">{p}</span></li>
        ))}
      </ol>
      <p className="mb-3 text-sm text-muted">{PASOS[paso]}</p>
      {paso === 0 && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Fecha" type="date" value={f.fecha} onChange={set('fecha')} />
          <Field label="Kilometraje" inputMode="numeric" required value={f.km} onChange={set('km')} autoFocus />
          <Select label="Tipo" className="col-span-2" value={f.tipo} onChange={set('tipo')}>
            {Object.entries(TIPOS_SERVICIO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <div className="col-span-2">
            <Segmented label="Caja" value={f.tipoCaja} onChange={(v) => setF({ ...f, tipoCaja: v })} options={[{ value: 'manual', label: 'Manual' }, { value: 'automatica', label: 'Automática' }]} />
          </div>
        </div>
      )}
      {paso === 1 && (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-[1fr_6rem] gap-3">
            <Field label="Aceite" placeholder="Shell 10W40" value={f.aceite} onChange={set('aceite')} />
            <Field label="Litros" inputMode="decimal" value={f.litros} onChange={set('litros')} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Toggle label="Filtro de aceite" checked={filtros.aceite} onChange={(v) => setFiltros({ ...filtros, aceite: v })} />
            <Toggle label="Filtro de aire" checked={filtros.aire} onChange={(v) => setFiltros({ ...filtros, aire: v })} />
            <Toggle label="Filtro de combustible" checked={filtros.combustible} onChange={(v) => setFiltros({ ...filtros, combustible: v })} />
            <Toggle label="Filtro de habitáculo" checked={filtros.habitaculo} onChange={(v) => setFiltros({ ...filtros, habitaculo: v })} />
          </div>
          {f.tipoCaja === 'automatica' && <Field label="Aceite de caja" value={f.aceiteCaja} onChange={set('aceiteCaja')} />}
          <div className="flex items-end gap-2">
            <Field label="Otros productos" placeholder="Refrigerante" value={otro} onChange={(e) => setOtro(e.target.value)} className="flex-1"
              onKeyDown={(e) => { if (e.key === 'Enter' && otro.trim()) { e.preventDefault(); setOtros([...otros, otro.trim()]); setOtro(''); } }} />
            <Button variant="secondary" onClick={() => { if (otro.trim()) { setOtros([...otros, otro.trim()]); setOtro(''); } }}>Sumar</Button>
          </div>
          {otros.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {otros.map((o, i) => (
                <li key={i} className="inline-flex items-center gap-1 rounded-full border border-line bg-field py-1 pl-3 pr-1 text-sm">
                  {o}<button type="button" aria-label={`Quitar ${o}`} className="rounded-full p-1 text-muted hover:text-ink cursor-pointer" onClick={() => setOtros(otros.filter((_, j) => j !== i))}><X size={14} /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {paso === 2 && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Próximo service (km)" inputMode="numeric" value={f.proxKm} onChange={set('proxKm')} hint={f.proxKm ? `${miles(Number(f.proxKm))} km` : undefined} />
          <Field label="o fecha" type="date" value={f.proxFecha} onChange={set('proxFecha')} />
          <Field label="Monto" inputMode="numeric" placeholder="0" className="col-span-2" value={f.monto} onChange={set('monto')} />
          <TextArea label="Notas del técnico" className="col-span-2" value={f.notas} onChange={set('notas')} />
          <div className="col-span-2"><Atendio value={atendio} onChange={setAtendio} /></div>
        </div>
      )}
      <div className="mt-3"><ErrorText>{error}</ErrorText></div>
    </Modal>
  );
}
