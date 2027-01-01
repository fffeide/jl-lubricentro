import { useEffect, useState } from 'react';
import { CalendarCheck, Car, ChevronRight, Download, Plus, Search, SlidersHorizontal, Users } from 'lucide-react';
import { api, fechaCorta, miles } from '../lib/api';
import { useDebounced, useLoad } from '../lib/useLoad';
import { Button, Chips, Empty, Field, List, Modal, PageHead, Row, Segmented, Select, Spinner, Stats, avatarTone, btnCls } from '../ui/ui';
import { ClienteModal, NuevoClienteModal } from './ClienteModal';
import type { ClienteFila } from './types';

interface Resumen { clientes: number; autos: number; hoy: number; marcas: string[] }
type Tipo = 'todos' | 'aviso' | 'empresa' | 'puntos';
type Orden = 'ultima' | 'puntos' | 'nombre';

export function Clientes() {
  const resumen = useLoad<Resumen>('/api/admin/resumen');
  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState<Tipo>('todos');
  const [filtros, setFiltros] = useState({ marca: '', orden: 'ultima' as Orden, puntosMin: '' });
  const [verFiltros, setVerFiltros] = useState(false);
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<ClienteFila[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const dq = useDebounced(q);
  const params = new URLSearchParams({ q: dq, marca: filtros.marca, tipo, orden: filtros.orden, puntosMin: filtros.puntosMin });
  const activos = [filtros.marca, filtros.orden !== 'ultima', filtros.puntosMin].filter(Boolean).length;

  async function cargar(p = 0) {
    setLoading(true);
    try {
      const r = await api<{ clientes: ClienteFila[]; total: number }>(`/api/admin/clientes?${params}&page=${p}`);
      setRows((prev) => (p === 0 ? r.clientes : [...prev, ...r.clientes]));
      setTotal(r.total); setPage(p);
    } finally { setLoading(false); }
  }
  useEffect(() => { void cargar(0); }, [dq, tipo, filtros]); // eslint-disable-line react-hooks/exhaustive-deps
  const refrescar = () => { void cargar(0); void resumen.reload(); };

  return (
    <section className="flex flex-col gap-5">
      <PageHead title="Clientes" chip={resumen.data ? miles(resumen.data.clientes) : undefined}
        actions={<>
          <a href={`/api/admin/clientes.csv?${params}`} download className={btnCls('secondary')}><Download size={16} /><span className="max-sm:sr-only">Exportar</span></a>
          <Button onClick={() => setNuevo(true)}><Plus size={17} />Agregar cliente</Button>
        </>} />

      <Stats items={[
        { label: 'Clientes', value: miles(resumen.data?.clientes), color: 'blue', icon: <Users /> },
        { label: 'Autos', value: miles(resumen.data?.autos), color: 'teal', icon: <Car /> },
        { label: 'Hoy', value: miles(resumen.data?.hoy), color: 'green', icon: <CalendarCheck /> },
      ]} />

      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-faint" aria-hidden />
            <Field aria-label="Buscar" type="search" placeholder="Nombre, patente o teléfono" value={q} onChange={(e) => setQ(e.target.value)} className="[&_input]:pl-10" />
          </div>
          <button type="button" onClick={() => setVerFiltros(true)} className={btnCls('secondary', 'md', 'min-h-11 px-4')}>
            <SlidersHorizontal size={16} /><span className="max-sm:sr-only">Filtrar</span>
            {activos > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] font-bold text-white">{activos}</span>}
          </button>
        </div>
        <Chips value={tipo} onChange={setTipo} options={[
          { value: 'todos', label: 'Todos' }, { value: 'aviso', label: 'Les toca service' }, { value: 'puntos', label: 'Con puntos' }, { value: 'empresa', label: 'Empresas' },
        ]} />
      </div>

      <div className="flex flex-col gap-3">
        {!!rows.length && (
          <List>
            {rows.map((c) => (
              <Row key={c.id} onClick={() => setAbierto(c.id)}>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-[13px] font-bold ${avatarTone(c.nombre)}`}>{c.nombre.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <b className="truncate text-[15px] font-semibold">{c.nombre}</b>
                  <small className="truncate text-[13px] text-muted">{c.vehiculos || 'Sin autos'}</small>
                </span>
                <span className="hidden shrink-0 text-right text-[13px] text-muted sm:grid">
                  <span>Última visita</span><b className="font-semibold text-ink-2">{fechaCorta(c.ultima_visita)}</b>
                </span>
                {c.puntos > 0 && <span className="shrink-0 rounded-full bg-c-pink/12 px-2.5 py-1 text-[12.5px] font-bold text-c-pink tnum">{miles(c.puntos)} pts</span>}
                <ChevronRight size={18} className="shrink-0 text-faint" />
              </Row>
            ))}
          </List>
        )}
        {loading && <Spinner />}
        {!loading && !rows.length && <Empty>No hay clientes con esos filtros.</Empty>}
        {!loading && rows.length < total && <Button variant="secondary" onClick={() => cargar(page + 1)}>Ver más</Button>}
      </div>

      {verFiltros && <FiltrosModal marcas={resumen.data?.marcas ?? []} value={filtros} onClose={() => setVerFiltros(false)} onApply={(f) => { setFiltros(f); setVerFiltros(false); }} />}
      {abierto && <ClienteModal id={abierto} onClose={() => setAbierto(null)} onChange={refrescar} />}
      {nuevo && <NuevoClienteModal onClose={() => setNuevo(false)} onCreated={(id) => { setNuevo(false); refrescar(); setAbierto(id); }} />}
    </section>
  );
}

function FiltrosModal({ marcas, value, onClose, onApply }: { marcas: string[]; value: { marca: string; orden: Orden; puntosMin: string }; onClose: () => void; onApply: (v: { marca: string; orden: Orden; puntosMin: string }) => void }) {
  const [f, setF] = useState(value);
  return (
    <Modal title="Filtrar" onClose={onClose} footer={<>
      <Button variant="ghost" onClick={() => onApply({ marca: '', orden: 'ultima', puntosMin: '' })}>Limpiar</Button>
      <Button onClick={() => onApply(f)}>Ver clientes</Button>
    </>}>
      <div className="flex flex-col gap-4">
        <Segmented label="Ordenar por" value={f.orden} onChange={(orden) => setF({ ...f, orden })} options={[{ value: 'ultima', label: 'Última visita' }, { value: 'puntos', label: 'Puntos' }, { value: 'nombre', label: 'Nombre' }]} />
        <Select label="Marca" value={f.marca} onChange={(e) => setF({ ...f, marca: e.target.value })}>
          <option value="">Todas</option>
          {marcas.map((m) => <option key={m}>{m}</option>)}
        </Select>
        <Field label="Puntos mínimos" inputMode="numeric" placeholder="0" value={f.puntosMin} onChange={(e) => setF({ ...f, puntosMin: e.target.value.replace(/\D/g, '') })} />
      </div>
    </Modal>
  );
}
