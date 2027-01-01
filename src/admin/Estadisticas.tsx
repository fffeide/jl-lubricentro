import { Banknote, Boxes, Car, ShoppingCart, UserPlus, Users, Wrench } from 'lucide-react';
import { TIPOS_SERVICIO, type TipoServicio } from '../../shared/domain';
import { miles, pesos } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { Card, Empty, ErrorText, IconTile, PageHead, SOLID, Spinner, Stats, type Color } from '../ui/ui';

interface Est {
  porMes: { mes: string; servicios: number; monto: number }[]; porTipo: { tipo: string; n: number }[]; ventasMes: { mes: string; ventas: number; total: number }[];
  marcas: { marca: string; n: number }[]; topProductos: { nombre: string; cantidad: number; total: number }[]; clientesNuevos: { mes: string; n: number }[];
  totales: { servicios_mes: number; monto_servicios_mes: number; ventas_mes: number; clientes_mes: number };
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const mesCorto = (m: string) => MESES[Number(m.slice(5, 7)) - 1] ?? m;

function Barras({ datos, titulo, color }: { datos: { label: string; value: number; hint: string }[]; titulo: string; color: Color }) {
  const max = Math.max(1, ...datos.map((d) => d.value));
  return (
    <Card>
      <h3 className="mb-4 flex items-center gap-2 text-[15px] font-semibold"><i className={`h-2.5 w-2.5 rounded-full ${SOLID[color]}`} aria-hidden />{titulo}</h3>
      {!datos.length ? <p className="text-sm text-muted">Sin datos todavía.</p> : (
        <div className="flex h-40 items-end gap-1.5" role="img" aria-label={titulo}>
          {datos.map((d) => (
            <div key={d.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5" title={d.hint}>
              <span className="text-[11px] font-semibold text-muted tnum">{d.value ? (d.value >= 1000 ? `${Math.round(d.value / 1000)}k` : d.value) : ''}</span>
              <div className={`w-full max-w-7 rounded-full ${SOLID[color]}`} style={{ height: `${(d.value / max) * 85}%`, minHeight: d.value ? 6 : 0 }} />
              <span className="text-[11px] text-muted">{d.label}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function Lista({ titulo, filas, color, icon }: { titulo: string; filas: { label: string; value: string }[]; color: Color; icon: React.ReactNode }) {
  return (
    <Card>
      <h3 className="mb-3 flex items-center gap-2 text-[15px] font-semibold"><IconTile color={color} className="h-7 w-7 rounded-[8px] [&>svg]:h-4 [&>svg]:w-4">{icon}</IconTile>{titulo}</h3>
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
      <PageHead title="Números" chip="Este mes" />
      <Stats items={[
        { label: 'Services', value: miles(t.servicios_mes), color: 'red', icon: <Wrench /> },
        { label: 'Facturado en services', value: pesos(t.monto_servicios_mes), color: 'green', icon: <Banknote /> },
        { label: 'Vendido en caja', value: pesos(t.ventas_mes), color: 'blue', icon: <ShoppingCart /> },
        { label: 'Clientes atendidos', value: miles(t.clientes_mes), color: 'violet', icon: <Users /> },
      ]} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Barras color="red" titulo="Services por mes" datos={data.porMes.map((m) => ({ label: mesCorto(m.mes), value: m.servicios, hint: `${m.servicios} services · ${pesos(m.monto)}` }))} />
        <Barras color="blue" titulo="Ventas de caja por mes" datos={data.ventasMes.map((m) => ({ label: mesCorto(m.mes), value: m.total, hint: `${m.ventas} ventas · ${pesos(m.total)}` }))} />
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Lista color="red" icon={<Wrench />} titulo="Tipo de service" filas={data.porTipo.map((x) => ({ label: TIPOS_SERVICIO[x.tipo as TipoServicio] ?? x.tipo, value: miles(x.n) }))} />
        <Lista color="teal" icon={<Car />} titulo="Marcas" filas={data.marcas.map((x) => ({ label: x.marca, value: miles(x.n) }))} />
        <Lista color="amber" icon={<Boxes />} titulo="Más vendidos" filas={data.topProductos.map((x) => ({ label: x.nombre, value: `${miles(x.cantidad)} u.` }))} />
        <Lista color="violet" icon={<UserPlus />} titulo="Clientes nuevos" filas={data.clientesNuevos.slice(-6).reverse().map((x) => ({ label: mesCorto(x.mes) + ' ' + x.mes.slice(0, 4), value: miles(x.n) }))} />
      </div>
    </section>
  );
}
