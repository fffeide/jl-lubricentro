import { useState } from 'react';
import { Plus } from 'lucide-react';
import { CATEGORIAS, type Categoria } from '../../shared/domain';
import { api, miles, pesos } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { Badge, Button, Card, Empty, ErrorText, Field, Modal, PageHead, SOLID, Select, Spinner, TINT, TextArea, cx, type Color } from '../ui/ui';

export interface Producto { id: string; nombre: string; categoria: Categoria; marca: string; descripcion: string; precio: number; stock: number; codigoBarras: string }

export const CAT_COLOR: Record<string, Color> = {
  lubricantes: 'amber', refrigerantes: 'teal', filtros: 'blue', liquido_frenos: 'red', aditivos_limpieza: 'violet', herramientas: 'green', accesorios: 'pink',
};

export function CategoriaBadge({ categoria }: { categoria: string }) {
  const c = CAT_COLOR[categoria] ?? 'blue';
  return <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-[11.5px] font-semibold ${TINT[c]}`}>{CATEGORIAS[categoria as keyof typeof CATEGORIAS] ?? categoria}</span>;
}

export function CategoriaChips({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="scroll-x -mx-4 flex gap-2 px-4 sm:mx-0 sm:flex-wrap sm:px-0">
      {[['todos', 'Todos'], ...Object.entries(CATEGORIAS)].map(([k, v]) => (
        <button key={k} type="button" onClick={() => onChange(k)} aria-pressed={value === k}
          className={cx('min-h-9 shrink-0 rounded-full border px-3.5 text-[13.5px] font-semibold cursor-pointer transition-colors duration-150', value === k ? 'border-ink bg-ink text-on-ink' : 'border-line bg-surface text-ink-2 hover:bg-field')}>
          {k !== 'todos' && <i className={`mr-1.5 inline-block h-2 w-2 rounded-full align-middle ${SOLID[CAT_COLOR[k]]}`} aria-hidden />}{v}
        </button>
      ))}
    </div>
  );
}

export function Productos() {
  const { data, loading, reload } = useLoad<{ productos: Producto[] }>('/api/admin/productos');
  const [cat, setCat] = useState('todos');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Producto | 'nuevo' | null>(null);
  const lista = (data?.productos ?? []).filter((p) => (cat === 'todos' || p.categoria === cat) && (!q || `${p.nombre} ${p.marca} ${p.codigoBarras}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <section className="flex flex-col gap-4">
      <PageHead title="Productos" chip={data ? data.productos.length : undefined} actions={<Button onClick={() => setEdit('nuevo')}><Plus size={17} />Agregar producto</Button>} />
      <Field aria-label="Buscar producto" type="search" placeholder="Buscar producto o código" value={q} onChange={(e) => setQ(e.target.value)} />
      <CategoriaChips value={cat} onChange={setCat} />
      {loading && !data ? <Spinner /> : !lista.length ? <Empty>No hay productos.</Empty> : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map((p) => (
            <Card key={p.id} onClick={() => setEdit(p)} className="flex flex-col gap-1">
              <div className="flex justify-between gap-2"><span className="font-semibold">{p.nombre}</span><span className="font-semibold tnum">{pesos(p.precio)}</span></div>
              <div className="mt-1 flex items-center justify-between gap-2 text-sm text-muted">
                <span className="flex min-w-0 items-center gap-2"><CategoriaBadge categoria={p.categoria} />{p.marca && <span className="truncate">{p.marca}</span>}</span>
                <Badge tone={p.stock <= 0 ? 'bad' : p.stock <= 3 ? 'warn' : 'ok'}>Stock {miles(p.stock)}</Badge>
              </div>
            </Card>
          ))}
        </div>
      )}
      {edit && <ProductoModal p={edit === 'nuevo' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void reload(); }} />}
    </section>
  );
}

function ProductoModal({ p, onClose, onSaved }: { p: Producto | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ nombre: p?.nombre ?? '', categoria: p?.categoria ?? 'lubricantes', marca: p?.marca ?? '', descripcion: p?.descripcion ?? '', precio: String(p?.precio ?? ''), stock: String(p?.stock ?? '10'), codigoBarras: p?.codigoBarras ?? '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setLoading(true);
    const body = { ...f, precio: Number(f.precio.replace(/\D/g, '')) || 0, stock: Number(f.stock.replace(/\D/g, '')) || 0 };
    try { if (p) await api(`/api/admin/productos/${p.id}`, 'PATCH', body); else await api('/api/admin/productos', 'POST', body); onSaved(); }
    catch (err) { setError((err as Error).message); } finally { setLoading(false); }
  }
  async function borrar() { if (p && confirm(`¿Sacar ${p.nombre} del catálogo?`)) { await api(`/api/admin/productos/${p.id}`, 'DELETE', {}); onSaved(); } }
  return (
    <Modal title={p ? 'Editar producto' : 'Nuevo producto'} onClose={onClose}
      footer={<>{p && <Button variant="danger" className="mr-auto" onClick={borrar}>Borrar</Button>}<Button variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit" form="producto" loading={loading}>Guardar</Button></>}>
      <form id="producto" onSubmit={guardar} className="grid grid-cols-2 gap-3">
        <Field label="Nombre" required className="col-span-2" value={f.nombre} onChange={set('nombre')} />
        <Select label="Categoría" value={f.categoria} onChange={set('categoria')}>{Object.entries(CATEGORIAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Field label="Marca" value={f.marca} onChange={set('marca')} />
        <Field label="Precio" inputMode="numeric" value={f.precio} onChange={set('precio')} />
        <Field label="Stock" inputMode="numeric" value={f.stock} onChange={set('stock')} />
        <Field label="Código de barras" className="col-span-2" value={f.codigoBarras} onChange={set('codigoBarras')} />
        <TextArea label="Descripción" className="col-span-2" value={f.descripcion} onChange={set('descripcion')} />
        <div className="col-span-2"><ErrorText>{error}</ErrorText></div>
      </form>
    </Modal>
  );
}
