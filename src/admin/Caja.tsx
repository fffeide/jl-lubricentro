import { useEffect, useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { FORMAS_PAGO, normalizarPatente, type FormaPago } from '../../shared/domain';
import { api, fechaCorta, pesos } from '../lib/api';
import { useDebounced, useLoad } from '../lib/useLoad';
import { Button, Card, Empty, ErrorText, Field, IconButton, PageHead, Segmented, Spinner, useToast } from '../ui/ui';
import { Atendio, ultimoAtendio } from './Atendio';
import { CategoriaBadge, CategoriaChips, type Producto } from './Productos';

interface Venta { id: string; total: number; formaPago: FormaPago; clienteNombre: string; atendio: string; fecha: string; patente: string | null; detalle: string }

export function Caja() {
  const prods = useLoad<{ productos: Producto[] }>('/api/admin/productos');
  const ventas = useLoad<{ ventas: Venta[]; hoy: { formaPago: FormaPago; n: number; total: number }[] }>('/api/admin/ventas');
  const [cart, setCart] = useState<{ p: Producto; cant: number }[]>([]);
  const [cat, setCat] = useState('todos');
  const [q, setQ] = useState('');
  const [formaPago, setFormaPago] = useState<FormaPago>('efectivo');
  const [atendio, setAtendio] = useState(ultimoAtendio);
  const [patente, setPatente] = useState('');
  const [nombre, setNombre] = useState('');
  const [dueno, setDueno] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const toast = useToast();
  const dp = useDebounced(normalizarPatente(patente), 300);

  useEffect(() => {
    if (dp.length < 5) { setDueno(null); return; }
    api<{ vehiculo: { cliente_nombre: string | null; marca: string; modelo: string } | null }>(`/api/admin/patente?patente=${dp}`)
      .then((r) => setDueno(r.vehiculo ? `${r.vehiculo.cliente_nombre ?? 'Sin dueño'} · ${r.vehiculo.marca} ${r.vehiculo.modelo}` : 'No está cargada'))
      .catch(() => setDueno(null));
  }, [dp]);

  const total = cart.reduce((a, i) => a + i.p.precio * i.cant, 0);
  const sumar = (p: Producto, d = 1) => setCart((c) => {
    const ex = c.find((i) => i.p.id === p.id);
    if (!ex) return d > 0 ? [...c, { p, cant: 1 }] : c;
    return c.map((i) => (i.p.id === p.id ? { ...i, cant: Math.max(0, Math.min(p.stock, i.cant + d)) } : i)).filter((i) => i.cant > 0);
  });
  const lista = (prods.data?.productos ?? []).filter((p) => (cat === 'todos' || p.categoria === cat) && (!q || `${p.nombre} ${p.marca} ${p.codigoBarras}`.toLowerCase().includes(q.toLowerCase())));

  async function cobrar() {
    setLoading(true); setError('');
    try {
      const r = await api<{ total: number; puntos: number }>('/api/admin/ventas', 'POST', { items: cart.map((i) => ({ productoId: i.p.id, cantidad: i.cant })), formaPago, patente, clienteNombre: nombre, atendio });
      toast(`Cobrado ${pesos(r.total)}${r.puntos ? ` · +${r.puntos} puntos` : ''}`);
      setCart([]); setPatente(''); setNombre('');
      void prods.reload(); void ventas.reload();
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }

  return (
    <>
    <PageHead title="Caja" chip={cart.length ? `${cart.reduce((a, i) => a + i.cant, 0)} en la venta` : undefined} />
    <section className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-3">
        <Field aria-label="Buscar producto" placeholder="Buscar producto o código de barras" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { const p = lista.find((x) => x.codigoBarras && x.codigoBarras === q.trim()) ?? (lista.length === 1 ? lista[0] : null); if (p) { sumar(p); setQ(''); } } }} />
        <CategoriaChips value={cat} onChange={setCat} />
        {prods.loading && !prods.data ? <Spinner /> : !lista.length ? <Empty>No hay productos.</Empty> : (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
            {lista.map((p) => (
              <Card key={p.id} onClick={p.stock > 0 ? () => sumar(p) : undefined} className={p.stock > 0 ? '' : 'opacity-60'}>
                <div className="mb-2"><CategoriaBadge categoria={p.categoria} /></div>
                <div className="line-clamp-2 font-semibold">{p.nombre}</div>
                <div className="mt-1 flex justify-between text-sm"><span className="font-semibold tnum">{pesos(p.precio)}</span><span className={p.stock > 3 ? 'text-muted' : 'text-warn'}>{p.stock > 0 ? `Stock ${p.stock}` : 'Sin stock'}</span></div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <aside className="flex flex-col gap-3 lg:sticky lg:top-36 lg:self-start">
        <Card className="flex flex-col gap-3">
          <h2 className="text-[19px] font-bold">Venta</h2>
          {!cart.length ? <p className="text-sm text-muted">Tocá un producto para sumarlo.</p> : (
            <ul className="flex flex-col gap-2">
              {cart.map((i) => (
                <li key={i.p.id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{i.p.nombre}</span>
                  <IconButton label="Menos" onClick={() => sumar(i.p, -1)}><Minus size={14} /></IconButton>
                  <span className="w-6 text-center tabular-nums">{i.cant}</span>
                  <IconButton label="Más" onClick={() => sumar(i.p, 1)}><Plus size={14} /></IconButton>
                  <IconButton label="Quitar" onClick={() => setCart(cart.filter((x) => x.p.id !== i.p.id))}><Trash2 size={14} /></IconButton>
                </li>
              ))}
            </ul>
          )}
          <Field label="Patente" placeholder="Opcional" autoCapitalize="characters" value={patente} onChange={(e) => setPatente(e.target.value)} hint={dueno ?? undefined} />
          <Field label="Nombre" placeholder="Opcional" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <Atendio value={atendio} onChange={setAtendio} />
          <Segmented label="Pago" value={formaPago} onChange={setFormaPago} options={Object.entries(FORMAS_PAGO).map(([value, label]) => ({ value: value as FormaPago, label }))} />
          <div className="flex items-baseline justify-between"><span className="text-muted">Total</span><span className="text-[30px] font-bold leading-none tracking-[-0.03em] tnum">{pesos(total)}</span></div>
          <ErrorText>{error}</ErrorText>
          <Button disabled={!cart.length} loading={loading} onClick={cobrar}>Cobrar</Button>
        </Card>

        <Card className="flex flex-col gap-2">
          <h2 className="text-[17px] font-bold">Hoy</h2>
          {!ventas.data?.hoy.length ? <p className="text-sm text-muted">Sin ventas hoy.</p> : ventas.data.hoy.map((h) => (
            <div key={h.formaPago} className="flex justify-between text-sm"><span>{FORMAS_PAGO[h.formaPago]} ({h.n})</span><span className="tabular-nums">{pesos(h.total)}</span></div>
          ))}
          {ventas.data && ventas.data.ventas.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted">Últimas ventas</summary>
              <ul className="mt-2 flex flex-col gap-2">
                {ventas.data.ventas.slice(0, 20).map((v) => (
                  <li key={v.id}><div className="flex justify-between"><span>{fechaCorta(v.fecha)} · {FORMAS_PAGO[v.formaPago]}</span><span className="tabular-nums">{pesos(v.total)}</span></div>
                    <div className="truncate text-muted">{[v.patente, v.clienteNombre, v.detalle, v.atendio && `atendió ${v.atendio}`].filter(Boolean).join(' · ')}</div></li>
                ))}
              </ul>
            </details>
          )}
        </Card>
      </aside>
    </section>
    </>
  );
}
