import { TIPOS_SERVICIO, type TipoServicio } from '../../shared/domain';
import { miles, pesos } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { Card, Empty, ErrorText, Spinner, Stat } from '../ui/ui';

interface Est {
  porMes: { mes: string; servicios: number; monto: number }[]; porTipo: { tipo: string; n: number }[]; ventasMes: { mes: string; ventas: number; total: number }[];
  marcas: { marca: string; n: number }[]; topProductos: { nombre: string; cantidad: number; total: number }[]; clientesNuevos: { mes: string; n: number }[];
  totales: { servicios_mes: number; monto_servicios_mes: number; ventas_mes: number; clientes_mes: number };
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const mesCorto = (m: string) => MESES[Number(m.slice(5, 7)) - 1] ?? m;

function Barras({ datos, titulo }: { datos: { label: string; value: number; hint: string }[]; titulo: string }) {
  const max = Math.max(1, ...datos.map((d) => d.value));
  return (
    <Card>
      <h3 className="mb-4 font-display text-lg font-bold uppercase">{titulo}</h3>
      {!datos.length ? <p className="text-sm text-muted">Sin datos todavía.</p> : (
        <div className="flex h-40 items-end gap-1.5" role="img" aria-label={titulo}>
          {datos.map((d) => (
            <div key={d.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={d.hint}>
              <div className="w-full rounded-t-md bg-brand" style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value ? 4 : 0 }} />
              <span className="text-[11px] text-muted">{d.label}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function Lista({ titulo, filas }: { titulo: string; filas: { label: string; value: string }[] }) {
  return (
    <Card>
      <h3 className="mb-3 font-display text-lg font-bold uppercase">{titulo}</h3>
      {!filas.length ? <p className="text-sm text-muted">Sin datos todavía.</p> : (
        <ul className="flex flex-col gap-2 text-sm">
          {filas.map((f) => <li key={f.label} className="flex justify-between gap-3"><span className="truncate">{f.label}</span><span className="tabular-nums text-muted">{f.value}</span></li>)}
        </ul>
      )}
    </Card>
  );
}

export function Estadisticas() {
  const { data, loading, error } = useLoad<Est>('/api/admin/estadisticas');
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorText>{error}</ErrorText>;
  if (!data) return <Empty>Sin datos.</Empty>;
  const t = data.totales;
  return (
    <section className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Services del mes" value={miles(t.servicios_mes)} />
        <Stat label="Facturado en services" value={pesos(t.monto_servicios_mes)} />
        <Stat label="Vendido en caja" value={pesos(t.ventas_mes)} />
        <Stat label="Clientes atendidos" value={miles(t.clientes_mes)} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Barras titulo="Services por mes" datos={data.porMes.map((m) => ({ label: mesCorto(m.mes), value: m.servicios, hint: `${m.servicios} services · ${pesos(m.monto)}` }))} />
        <Barras titulo="Ventas de caja por mes" datos={data.ventasMes.map((m) => ({ label: mesCorto(m.mes), value: m.total, hint: `${m.ventas} ventas · ${pesos(m.total)}` }))} />
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Lista titulo="Tipo de service" filas={data.porTipo.map((x) => ({ label: TIPOS_SERVICIO[x.tipo as TipoServicio] ?? x.tipo, value: miles(x.n) }))} />
        <Lista titulo="Marcas" filas={data.marcas.map((x) => ({ label: x.marca, value: miles(x.n) }))} />
        <Lista titulo="Más vendidos" filas={data.topProductos.map((x) => ({ label: x.nombre, value: `${miles(x.cantidad)} u.` }))} />
        <Lista titulo="Clientes nuevos" filas={data.clientesNuevos.slice(-6).reverse().map((x) => ({ label: mesCorto(x.mes) + ' ' + x.mes.slice(0, 4), value: miles(x.n) }))} />
      </div>
    </section>
  );
}
