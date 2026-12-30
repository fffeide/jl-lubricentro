import { useEffect, useState } from 'react';
import { Download, Plus, Search } from 'lucide-react';
import { formatArPhone } from '../../shared/domain';
import { api, fechaCorta, miles } from '../lib/api';
import { useDebounced, useLoad } from '../lib/useLoad';
import { Button, Card, Empty, Field, Select, Spinner, Stat } from '../ui/ui';
import { ClienteModal, NuevoClienteModal } from './ClienteModal';
import type { ClienteFila } from './types';

interface Resumen { clientes: number; autos: number; hoy: number; marcas: string[] }

export function Clientes() {
  const resumen = useLoad<Resumen>('/api/admin/resumen');
  const [q, setQ] = useState('');
  const [marca, setMarca] = useState('');
  const [tipo, setTipo] = useState('todos');
  const [orden, setOrden] = useState('ultima');
  const [puntosMin, setPuntosMin] = useState('');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<ClienteFila[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const dq = useDebounced(q);
  const dp = useDebounced(puntosMin);
  const params = new URLSearchParams({ q: dq, marca, tipo, orden, puntosMin: dp });

  async function cargar(p = 0) {
    setLoading(true);
    try {
      const r = await api<{ clientes: ClienteFila[]; total: number }>(`/api/admin/clientes?${params}&page=${p}`);
      setRows((prev) => (p === 0 ? r.clientes : [...prev, ...r.clientes]));
      setTotal(r.total); setPage(p);
    } finally { setLoading(false); }
  }
  useEffect(() => { void cargar(0); }, [dq, marca, tipo, orden, dp]); // eslint-disable-line react-hooks/exhaustive-deps

  const refrescar = () => { void cargar(0); void resumen.reload(); };

  return (
    <section className="flex flex-col gap-5">
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Clientes" value={miles(resumen.data?.clientes)} />
        <Stat label="Autos" value={miles(resumen.data?.autos)} />
        <Stat label="Hoy" value={miles(resumen.data?.hoy)} />
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
            <Field aria-label="Buscar" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} className="[&_input]:pl-10" />
          </div>
          <Button onClick={() => setNuevo(true)}><Plus size={18} /><span className="hidden sm:inline">Agregar cliente</span></Button>
          <a href={`/api/admin/clientes.csv?${params}`} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-field px-3 text-[15px] font-semibold hover:border-muted/50" download>
            <Download size={18} /><span className="hidden sm:inline">CSV</span>
          </a>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Select aria-label="Marca" value={marca} onChange={(e) => setMarca(e.target.value)}>
            <option value="">Marca</option>
            {resumen.data?.marcas.map((m) => <option key={m}>{m}</option>)}
          </Select>
          <Select aria-label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="todos">Todos</option>
            <option value="aviso">Les toca service</option>
            <option value="empresa">Empresas</option>
            <option value="puntos">Con puntos</option>
          </Select>
          <Select aria-label="Orden" value={orden} onChange={(e) => setOrden(e.target.value)}>
            <option value="ultima">Última visita</option>
            <option value="puntos">Más puntos</option>
            <option value="nombre">Nombre</option>
          </Select>
          <Field aria-label="Puntos mínimos" placeholder="Puntos mín." inputMode="numeric" value={puntosMin} onChange={(e) => setPuntosMin(e.target.value.replace(/\D/g, ''))} />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted">{miles(total)} {total === 1 ? 'cliente' : 'clientes'}</p>
        {rows.map((c) => (
          <Card key={c.id} onClick={() => setAbierto(c.id)} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="truncate font-semibold">{c.nombre}</div>
              <div className="truncate text-sm text-muted">{c.vehiculos || 'Sin autos'}</div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 text-sm text-muted sm:justify-end">
              {c.telefono && <span>{formatArPhone(c.telefono)}</span>}
              <span>{c.autos} {c.autos === 1 ? 'auto' : 'autos'}</span>
              <span className="text-text">{miles(c.puntos)} pts</span>
              <span>Última: {fechaCorta(c.ultima_visita)}</span>
            </div>
          </Card>
        ))}
        {loading && <Spinner />}
        {!loading && !rows.length && <Empty>No hay clientes con esos filtros.</Empty>}
        {!loading && rows.length < total && <Button variant="secondary" onClick={() => cargar(page + 1)}>Ver más</Button>}
      </div>

      {abierto && <ClienteModal id={abierto} onClose={() => setAbierto(null)} onChange={refrescar} />}
      {nuevo && <NuevoClienteModal onClose={() => setNuevo(false)} onCreated={(id) => { setNuevo(false); refrescar(); setAbierto(id); }} />}
    </section>
  );
}
