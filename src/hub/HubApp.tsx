import { useCallback, useEffect, useState } from 'react';
import { Building2, Car, Copy, LogOut, MessageCircle, Plus, User, Users, X } from 'lucide-react';
import { formatArPhone } from '../../shared/domain';
import { api, ApiError, fechaCorta, fechaLarga, miles } from '../lib/api';
import { Button, Card, Empty, ErrorText, EstadoBadge, Field, Logo, Modal, Spinner, Tabs, ThemeToggle, ToastProvider, btnCls, useToast } from '../ui/ui';
import { Login } from '../ui/Login';
import { ServicioItem } from '../admin/ClienteModal';
import type { Servicio, Vehiculo } from '../admin/types';

interface Me {
  telefono: string; comercio: { nombre: string; whatsapp: string };
  cliente: { id: string; nombre: string; email: string; dni: string } | null; needsRegistration: boolean;
  puntos?: number; vehiculos?: Vehiculo[]; recompensas?: { id: string; nombre: string; descripcion: string; puntos: number }[];
  familia?: { id: string; nombre: string; esTitular: boolean; miembros: { id: string; nombre: string }[] } | null;
  empresas?: { id: string; nombre: string }[];
}
type Tab = 'autos' | 'familia' | 'datos' | 'empresa';
const INVITE_KEY = 'jl_invite';

export function HubApp({ invite }: { invite: string | null }) {
  return <ToastProvider><Hub invite={invite} /></ToastProvider>;
}

function Hub({ invite }: { invite: string | null }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const cargar = useCallback(async () => {
    try { setMe(await api<Me>('/api/hub/me')); } catch (e) { if (e instanceof ApiError && e.status === 401) setMe(null); else throw e; }
  }, []);
  useEffect(() => {
    if (invite) sessionStorage.setItem(INVITE_KEY, invite);
    void cargar();
    const out = () => setMe(null);
    window.addEventListener('jl:logout', out);
    return () => window.removeEventListener('jl:logout', out);
  }, [cargar, invite]);

  if (me === undefined) return <div className="grid min-h-dvh place-items-center"><Spinner /></div>;
  if (me === null) {
    return (
      <>
        {sessionStorage.getItem(INVITE_KEY) && <p className="fixed inset-x-4 top-4 z-10 mx-auto max-w-[400px] rounded-card border border-line bg-surface p-3 text-sm shadow-sheet">Te invitaron a una familia. Entrá con tu WhatsApp para sumarte.</p>}
        <Login rol="cliente" titulo="Mi Lubricentro" onDone={() => void cargar()} />
      </>
    );
  }
  if (me.needsRegistration) return <Shell><Registro onDone={cargar} /></Shell>;
  return <Panel me={me} reload={cargar} />;
}

function Shell({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-surface md:bg-bg md:py-2.5">
      <div className="mx-auto min-h-dvh max-w-3xl md:min-h-[calc(100dvh-20px)] md:rounded-sheet md:border md:border-line md:bg-surface md:shadow-sheet">
        <header className="sticky top-0 z-20 bg-surface/90 backdrop-blur md:rounded-t-sheet">
          <div className="flex h-16 items-center justify-between px-4 md:px-8">
            <a href="/MiLubricentro" aria-label="Inicio"><Logo className="h-8" /></a>
            <div className="flex items-center gap-1">{right}<ThemeToggle /></div>
          </div>
        </header>
        <main className="px-4 pb-12 pt-2 md:px-8 md:pt-4">{children}</main>
      </div>
    </div>
  );
}

function Registro({ onDone }: { onDone: () => void }) {
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function enviar(e: React.FormEvent) {
    e.preventDefault(); setLoading(true);
    try { await api('/api/hub/registro', 'POST', { nombre, email }); onDone(); } catch (err) { setError((err as Error).message); } finally { setLoading(false); }
  }
  return (
    <form onSubmit={enviar} className="mx-auto flex max-w-sm flex-col gap-4">
      <h1 className="text-[34px] font-bold leading-none">¿Cómo te llamás?</h1>
      <Field label="Nombre y apellido" required autoComplete="name" autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} />
      <Field label="Email" type="email" placeholder="Opcional" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <ErrorText>{error}</ErrorText>
      <Button type="submit" loading={loading}>Crear cuenta</Button>
    </form>
  );
}

function Panel({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  const [tab, setTab] = useState<Tab>('autos');
  const toast = useToast();
  useEffect(() => {
    const code = sessionStorage.getItem(INVITE_KEY);
    if (!code) return;
    sessionStorage.removeItem(INVITE_KEY);
    if (location.pathname.startsWith('/invitacion')) history.replaceState(null, '', '/MiLubricentro');
    api('/api/hub/familia/unirse', 'POST', { codigo: code })
      .then(() => { toast('Ya sos parte de la familia'); setTab('familia'); return reload(); })
      .catch((e) => toast((e as Error).message));
  }, [reload, toast]);

  const salir = async () => { await api('/api/auth/cliente/logout', 'POST', {}).catch(() => {}); location.reload(); };
  const items: { value: Tab; label: string; icon: React.ReactNode }[] = [
    { value: 'autos', label: 'Mis autos', icon: <Car size={18} /> },
    { value: 'familia', label: 'Familia', icon: <Users size={18} /> },
    { value: 'datos', label: 'Mis datos', icon: <User size={18} /> },
  ];
  if (me.empresas?.length) items.push({ value: 'empresa', label: 'Empresa', icon: <Building2 size={18} /> });
  const wa = `https://wa.me/${me.comercio.whatsapp}`;

  return (
    <Shell right={<div className="flex items-center gap-1">
      <a href={wa} target="_blank" rel="noopener noreferrer" aria-label="Escribinos por WhatsApp" className="grid h-9 w-9 place-items-center rounded-[10px] text-muted hover:bg-ink/[.06] hover:text-ink"><MessageCircle size={18} /></a>
      <button type="button" onClick={salir} aria-label="Salir" className="grid h-9 w-9 place-items-center rounded-[10px] text-muted hover:bg-ink/[.06] hover:text-ink cursor-pointer"><LogOut size={18} /></button>
    </div>}>
      <h1 className="mb-4 text-[32px] font-bold leading-none md:text-[38px]">Hola, {me.cliente!.nombre.split(' ')[0]}</h1>
      <div className="relative mb-5 overflow-hidden rounded-sheet bg-brand px-6 py-5 text-white">
        <span aria-hidden className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/[.14]" />
        <span className="relative text-[13.5px] font-semibold opacity-90">Tus puntos</span>
        <b className="relative mt-1 block text-[54px] font-bold leading-none tracking-[-0.045em] tnum">{miles(me.puntos)}</b>
      </div>
      <Tour />
      <Tabs value={tab} items={items} onChange={setTab} />
      <div className="enter mt-5" key={tab}>
        {tab === 'autos' && <MisAutos me={me} reload={reload} />}
        {tab === 'familia' && <Familia me={me} reload={reload} />}
        {tab === 'datos' && <MisDatos me={me} reload={reload} />}
        {tab === 'empresa' && <Empresas me={me} />}
      </div>
    </Shell>
  );
}

const PASOS_TOUR = [
  'Acá ves cuándo le toca el próximo service a cada auto.',
  'Cada service suma puntos que canjeás en el local.',
  'En Familia sumás a los tuyos y ven todos los autos juntos.',
];
function Tour() {
  const [paso, setPaso] = useState(() => (localStorage.getItem('jl_tour') ? -1 : 0));
  if (paso < 0) return null;
  const cerrar = () => { localStorage.setItem('jl_tour', '1'); setPaso(-1); };
  return (
    <div className="enter mb-5 flex items-center gap-3 rounded-card bg-field p-4">
      <p className="flex-1 text-[14.5px]">{PASOS_TOUR[paso]}</p>
      {paso < PASOS_TOUR.length - 1
        ? <Button size="sm" variant="secondary" onClick={() => setPaso(paso + 1)}>Seguir</Button>
        : <Button size="sm" variant="secondary" onClick={cerrar}>Entendido</Button>}
      <button type="button" aria-label="Cerrar" onClick={cerrar} className="p-1 text-muted hover:text-ink cursor-pointer"><X size={16} /></button>
    </div>
  );
}

function proximo(v: Vehiculo) {
  if (!v.ultimo) return 'Sin services todavía';
  const p = [v.ultimo.proxKm && `${miles(v.ultimo.proxKm)} km`, v.ultimo.proxFecha && fechaLarga(v.ultimo.proxFecha)].filter(Boolean).join(' o el ');
  return p ? `Próximo service: ${p}` : `Último service: ${fechaCorta(v.ultimo.fecha)}`;
}

function AutoCard({ v, onClick }: { v: Vehiculo; onClick: () => void }) {
  return (
    <Card onClick={onClick} className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[19px] font-bold tracking-[-0.02em]">{[v.marca, v.modelo].filter(Boolean).join(' ') || 'Mi auto'}</div>
          <div className="mt-1 inline-flex rounded-[6px] border border-line-2 px-1.5 text-[12.5px] font-semibold tracking-wider text-ink-2 tnum">{v.patente}{v.de && ` · de ${v.de}`}</div>
        </div>
        <EstadoBadge estado={v.estado} />
      </div>
      <div className="text-sm">{proximo(v)}</div>
      {v.ultimo?.aceite && <div className="text-sm text-muted">Último aceite: {v.ultimo.aceite}</div>}
    </Card>
  );
}

function MisAutos({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  const [hist, setHist] = useState<Vehiculo | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const vs = me.vehiculos ?? [];
  const recs = me.recompensas ?? [];
  return (
    <div className="flex flex-col gap-5">
      {!vs.length ? <Empty>Todavía no tenés autos. Sumá el tuyo con la patente.</Empty> : (
        <div className="grid gap-3 sm:grid-cols-2">{vs.map((v) => <AutoCard key={v.id} v={v} onClick={() => setHist(v)} />)}</div>
      )}
      <Button variant="secondary" onClick={() => setNuevo(true)}><Plus size={18} />Agregar auto</Button>
      {recs.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-[19px] font-bold">Canjeá tus puntos</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {recs.map((r) => {
              const falta = r.puntos - (me.puntos ?? 0);
              return (
                <li key={r.id} className="rounded-card border border-line bg-surface p-4">
                  <div className="flex justify-between gap-2"><span className="font-semibold">{r.nombre}</span><span className="tabular-nums">{miles(r.puntos)} pts</span></div>
                  {r.descripcion && <div className="text-sm text-muted">{r.descripcion}</div>}
                  <div className={`mt-1 text-sm ${falta <= 0 ? 'text-ok' : 'text-muted'}`}>{falta <= 0 ? 'Ya lo podés canjear en el local' : `Te faltan ${miles(falta)}`}</div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {hist && <HistorialHub v={hist} onClose={() => setHist(null)} />}
      {nuevo && <AgregarAuto path="/api/hub/vehiculos" onClose={() => setNuevo(false)} onDone={() => { setNuevo(false); void reload(); }} />}
    </div>
  );
}

function HistorialHub({ v, onClose }: { v: Vehiculo; onClose: () => void }) {
  const [s, setS] = useState<Servicio[] | null>(null);
  useEffect(() => { api<{ servicios: Servicio[] }>(`/api/hub/vehiculos/${v.id}`).then((r) => setS(r.servicios)).catch(() => setS([])); }, [v.id]);
  return (
    <Modal title={`${[v.marca, v.modelo].filter(Boolean).join(' ') || 'Auto'} · ${v.patente}`} onClose={onClose}>
      <div className="mb-3 text-sm text-muted">{miles(v.kmActual)} km{v.aceiteRecomendado && ` · Aceite: ${v.aceiteRecomendado}`}</div>
      {!s ? <Spinner /> : !s.length ? <Empty>Sin services todavía.</Empty> : <ol className="flex flex-col gap-2">{s.map((x) => <ServicioItem key={x.id} s={x} />)}</ol>}
    </Modal>
  );
}

function AgregarAuto({ path, onClose, onDone }: { path: string; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ patente: '', marca: '', modelo: '', anio: '', kmActual: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function guardar(e: React.FormEvent) {
    e.preventDefault(); setLoading(true);
    try { await api(path, 'POST', { ...f, anio: Number(f.anio) || null, kmActual: Number(f.kmActual.replace(/\D/g, '')) || 0 }); onDone(); }
    catch (err) { setError((err as Error).message); } finally { setLoading(false); }
  }
  return (
    <Modal title="Agregar auto" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit" form="auto-hub" loading={loading}>Guardar</Button></>}>
      <form id="auto-hub" onSubmit={guardar} className="grid grid-cols-2 gap-3">
        <Field label="Patente" required autoCapitalize="characters" placeholder="AB123CD" className="col-span-2" value={f.patente} onChange={set('patente')} />
        <Field label="Marca" value={f.marca} onChange={set('marca')} />
        <Field label="Modelo" value={f.modelo} onChange={set('modelo')} />
        <Field label="Año" inputMode="numeric" value={f.anio} onChange={set('anio')} />
        <Field label="Kilómetros" inputMode="numeric" value={f.kmActual} onChange={set('kmActual')} />
        <div className="col-span-2"><ErrorText>{error}</ErrorText></div>
      </form>
    </Modal>
  );
}

function Familia({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  const [nombre, setNombre] = useState('');
  const [codigo, setCodigo] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState('');
  const toast = useToast();
  const f = me.familia;
  const run = async (fn: () => Promise<unknown>) => { try { setError(''); await fn(); await reload(); } catch (e) { setError((e as Error).message); } };

  if (!f) {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <h2 className="text-[19px] font-bold">Crear familia</h2>
          <Field label="Nombre" placeholder={`Familia ${me.cliente!.nombre.split(' ').slice(-1)[0]}`} value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <Button onClick={() => run(() => api('/api/hub/familia', 'POST', { nombre }))}>Crear</Button>
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="text-[19px] font-bold">Tengo un código</h2>
          <Field label="Código" autoCapitalize="characters" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          <Button variant="secondary" onClick={() => run(() => api('/api/hub/familia/unirse', 'POST', { codigo }))}>Unirme</Button>
        </Card>
        <div className="sm:col-span-2"><ErrorText>{error}</ErrorText></div>
      </div>
    );
  }

  async function invitar() {
    try {
      const r = await api<{ codigo: string }>('/api/hub/familia/invitacion', 'POST', {});
      setLink(`${location.origin}/invitacion/${r.codigo}`);
    } catch (e) { setError((e as Error).message); }
  }
  const msg = link ? `Sumate a ${f.nombre} en JL Lubricentro: ${link}` : '';
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <h2 className="text-[19px] font-bold">{f.nombre}</h2>
        <ul className="flex flex-col gap-2">
          {f.miembros.map((m) => (
            <li key={m.id} className="flex items-center justify-between rounded-ctl border border-line bg-field px-3 py-2">
              <span>{m.nombre}{m.id === me.cliente!.id && <span className="text-muted"> · vos</span>}</span>
              {(f.esTitular ? m.id !== me.cliente!.id : m.id === me.cliente!.id) && (
                <button type="button" className="text-sm text-muted hover:text-ink cursor-pointer" onClick={() => {
                  if (confirm(m.id === me.cliente!.id ? '¿Salir de la familia?' : `¿Sacar a ${m.nombre}?`)) void run(() => api(`/api/hub/familia/miembros/${m.id}`, 'DELETE', {}));
                }}>{m.id === me.cliente!.id ? 'Salir' : 'Sacar'}</button>
              )}
            </li>
          ))}
        </ul>
        {f.esTitular && !link && <Button onClick={invitar}>Invitar a alguien</Button>}
        {link && (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted">El link sirve una vez y vence en 7 días.</p>
            <div className="flex gap-2">
              <a className={btnCls('primary', 'md', 'flex-1')} href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} />Mandar por WhatsApp</a>
              <Button variant="secondary" onClick={() => { void navigator.clipboard.writeText(link); toast('Link copiado'); }}><Copy size={18} />Copiar</Button>
            </div>
          </div>
        )}
        <ErrorText>{error}</ErrorText>
      </Card>
    </div>
  );
}

function MisDatos({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  const [f, setF] = useState({ nombre: me.cliente!.nombre, email: me.cliente!.email ?? '', dni: me.cliente!.dni ?? '' });
  const [error, setError] = useState('');
  const toast = useToast();
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    try { await api('/api/hub/datos', 'PATCH', f); toast('Datos guardados'); setError(''); await reload(); } catch (err) { setError((err as Error).message); }
  }
  return (
    <form onSubmit={guardar} className="flex max-w-md flex-col gap-3">
      <Field label="WhatsApp" value={formatArPhone(me.telefono)} disabled />
      <Field label="Nombre" required value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
      <Field label="Email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      <Field label="DNI" inputMode="numeric" value={f.dni} onChange={(e) => setF({ ...f, dni: e.target.value })} />
      <ErrorText>{error}</ErrorText>
      <Button type="submit">Guardar</Button>
    </form>
  );
}

function Empresas({ me }: { me: Me }) {
  const [gid, setGid] = useState(me.empresas![0].id);
  const [data, setData] = useState<{ grupo: { nombre: string }; vehiculos: Vehiculo[] } | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [hist, setHist] = useState<Vehiculo | null>(null);
  const cargar = useCallback(() => { setData(null); api(`/api/hub/empresa/${gid}`).then(setData).catch(() => setData({ grupo: { nombre: '' }, vehiculos: [] })); }, [gid]);
  useEffect(cargar, [cargar]);
  return (
    <div className="flex flex-col gap-4">
      {me.empresas!.length > 1 && (
        <div className="scroll-x flex gap-2">{me.empresas!.map((e) => <Button key={e.id} size="sm" variant={e.id === gid ? 'primary' : 'secondary'} onClick={() => setGid(e.id)}>{e.nombre}</Button>)}</div>
      )}
      {!data ? <Spinner /> : !data.vehiculos.length ? <Empty>La flota no tiene vehículos todavía.</Empty> : (
        <div className="grid gap-3 sm:grid-cols-2">{data.vehiculos.map((v) => <AutoCard key={v.id} v={v} onClick={() => setHist(v)} />)}</div>
      )}
      <Button variant="secondary" onClick={() => setNuevo(true)}><Plus size={18} />Agregar vehículo</Button>
      {hist && <HistorialHub v={hist} onClose={() => setHist(null)} />}
      {nuevo && <AgregarAuto path={`/api/hub/empresa/${gid}/vehiculos`} onClose={() => setNuevo(false)} onDone={() => { setNuevo(false); cargar(); }} />}
    </div>
  );
}
export default HubApp;
