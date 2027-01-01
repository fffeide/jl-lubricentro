import { useEffect, useState } from 'react';
import { BarChart3, Boxes, Building2, ExternalLink, Gift, House, LogOut, Menu, MessageCircle, ShoppingCart, UserCog, Users } from 'lucide-react';
import { api } from '../lib/api';
import { Login } from '../ui/Login';
import { IconTile, Logo, Spinner, TINT, ThemeToggle, cx, type Color } from '../ui/ui';
import { Clientes } from './Clientes';
import { Estadisticas } from './Estadisticas';
import { Productos } from './Productos';
import { Caja } from './Caja';
import { WhatsApp } from './WhatsApp';
import { Familias } from './Familias';
import { Grupos } from './Grupos';
import { Fidelidad } from './Fidelidad';
import { Equipo } from './Equipo';

type Tab = 'clientes' | 'caja' | 'whatsapp' | 'estadisticas' | 'productos' | 'familias' | 'grupos' | 'fidelidad';
type Item = { value: Tab; label: string; short: string; icon: typeof Users; color: Color };
const NAV: Item[] = [
  { value: 'clientes', label: 'Clientes', short: 'Clientes', icon: Users, color: 'blue' },
  { value: 'caja', label: 'Caja', short: 'Caja', icon: ShoppingCart, color: 'red' },
  { value: 'whatsapp', label: 'Avisos de service', short: 'Avisos', icon: MessageCircle, color: 'green' },
  { value: 'estadisticas', label: 'Números', short: 'Números', icon: BarChart3, color: 'violet' },
  { value: 'productos', label: 'Productos', short: 'Productos', icon: Boxes, color: 'amber' },
  { value: 'fidelidad', label: 'Puntos y premios', short: 'Puntos', icon: Gift, color: 'pink' },
  { value: 'familias', label: 'Familias', short: 'Familias', icon: House, color: 'teal' },
  { value: 'grupos', label: 'Empresas', short: 'Empresas', icon: Building2, color: 'blue' },
];
const DOCK: Tab[] = ['clientes', 'whatsapp', 'caja', 'estadisticas'];

interface Me { admin: { id: string; nombre: string; rol: 'dueno' | 'empleado' }; comercio: { nombre: string; whatsapp: string } }
const iniciales = (t: string) => t.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'JL';

export default function AdminApp() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>(() => (NAV.find((t) => t.value === location.hash.slice(1))?.value ?? 'clientes'));
  const [equipo, setEquipo] = useState(false);
  const [mas, setMas] = useState(false);

  const cargar = () => api<Me>('/api/admin/me').then(setMe).catch(() => setMe(null));
  useEffect(() => {
    void cargar();
    const out = () => setMe(null);
    const hash = () => { const t = NAV.find((x) => x.value === location.hash.slice(1)); if (t) setTab(t.value); };
    window.addEventListener('jl:logout', out);
    window.addEventListener('hashchange', hash);
    return () => { window.removeEventListener('jl:logout', out); window.removeEventListener('hashchange', hash); };
  }, []);
  useEffect(() => { history.replaceState(null, '', `#${tab}`); document.getElementById('hoja')?.scrollTo({ top: 0 }); window.scrollTo({ top: 0 }); }, [tab]);

  if (me === undefined) return <div className="grid min-h-dvh place-items-center"><Spinner /></div>;
  if (me === null) return <Login rol="admin" titulo="Panel" onDone={() => void cargar()} />;

  const salir = async () => { await api('/api/auth/admin/logout', 'POST', {}).catch(() => {}); setMe(null); };
  const ir = (t: Tab) => { setTab(t); setMas(false); };
  const dueno = me.admin.rol === 'dueno';

  return (
    <div className="min-h-dvh bg-bg md:grid md:h-dvh md:grid-cols-[232px_minmax(0,1fr)] md:overflow-hidden lg:grid-cols-[248px_minmax(0,1fr)]">
      {/* Barra lateral (escritorio) */}
      <aside className="hidden h-dvh flex-col gap-2 px-3 pb-3 pt-3.5 md:flex">
        <div className="grid gap-1.5 rounded-card border border-line bg-surface p-2 shadow-sheet">
          <div className="flex items-center gap-2.5 p-1">
            <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] bg-[#17110d] dark:ring-1 dark:ring-line-2"><img src="/logo-jl.png" alt="" className="w-[26px]" /></span>
            <b className="min-w-0 flex-1 truncate text-[15px] font-bold">{me.comercio.nombre}</b>
          </div>
          <a href="/MiLubricentro" target="_blank" rel="noopener" className="inline-flex min-h-9 items-center justify-center gap-2 rounded-[10px] bg-field text-[13px] font-semibold transition-colors hover:bg-soft">
            <ExternalLink size={14} />Ver como cliente
          </a>
        </div>
        <nav aria-label="Secciones" className="mt-1 flex min-h-0 flex-1 flex-col gap-px overflow-y-auto">
          {NAV.map((it) => {
            const on = tab === it.value;
            return (
              <button key={it.value} type="button" onClick={() => ir(it.value)} aria-current={on ? 'page' : undefined}
                className={cx('flex min-h-[40px] items-center gap-2.5 rounded-ctl border px-2 text-left text-[14.5px] cursor-pointer transition-colors duration-150',
                  on ? 'border-line bg-surface font-semibold text-ink shadow-sheet' : 'border-transparent font-medium text-ink-2 hover:bg-ink/[.045] hover:text-ink')}>
                <IconTile color={it.color} className="h-7 w-7 rounded-[8px]"><it.icon size={15} strokeWidth={2.2} /></IconTile>{it.label}
              </button>
            );
          })}
        </nav>
        <div className="grid gap-2">
          {dueno && <button type="button" onClick={() => setEquipo(true)} className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-[10px] border border-line bg-surface text-[12.5px] font-semibold transition-colors hover:bg-field cursor-pointer"><UserCog size={14} />Equipo</button>}
          <div className="flex min-w-0 items-center gap-2.5 px-1.5 pt-1">
            <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-ink text-[12.5px] font-bold text-on-ink">{iniciales(me.admin.nombre)}</span>
            <span className="grid min-w-0 flex-1 leading-tight"><b className="truncate text-[13.5px] font-bold">{me.admin.nombre}</b><small className="text-xs text-muted">{dueno ? 'Titular' : 'Empleado'}</small></span>
            <ThemeToggle className="h-8 w-8" />
            <button type="button" onClick={salir} aria-label="Salir" title="Salir" className="grid h-8 w-8 place-items-center rounded-[9px] text-muted hover:bg-ink/[.06] hover:text-ink cursor-pointer"><LogOut size={16} /></button>
          </div>
        </div>
      </aside>

      {/* Contenido: hoja con borde en escritorio, a pantalla completa en el celular */}
      <main id="hoja" className="min-h-dvh bg-surface px-4 pb-[calc(104px+env(safe-area-inset-bottom))] pt-4 md:my-2.5 md:mr-2.5 md:min-h-0 md:overflow-y-auto md:rounded-sheet md:border md:border-line md:px-8 md:pb-16 md:pt-8 md:shadow-sheet lg:px-11">
        <div className="mb-4 flex items-center justify-between md:hidden">
          <Logo className="h-7" />
          <span className="grid h-9 w-9 place-items-center rounded-full bg-ink text-[12px] font-bold text-on-ink" aria-label={me.admin.nombre}>{iniciales(me.admin.nombre)}</span>
        </div>
        <div className="enter mx-auto max-w-[1180px]" key={tab}>
          {tab === 'clientes' && <Clientes />}
          {tab === 'estadisticas' && <Estadisticas />}
          {tab === 'productos' && <Productos />}
          {tab === 'caja' && <Caja />}
          {tab === 'whatsapp' && <WhatsApp />}
          {tab === 'familias' && <Familias />}
          {tab === 'grupos' && <Grupos />}
          {tab === 'fidelidad' && <Fidelidad />}
        </div>
      </main>

      {/* Barra de abajo (celular): cuatro lugares, la Caja al medio, el resto en Más */}
      <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface px-2 pb-[calc(6px+env(safe-area-inset-bottom))] pt-1.5 shadow-[0_-8px_24px_-18px_rgb(23_17_13/.35)] md:hidden">
        {[...DOCK.slice(0, 2), DOCK[2], ...DOCK.slice(3)].map((v) => {
          const it = NAV.find((n) => n.value === v)!;
          const on = tab === v;
          const caja = v === 'caja';
          return (
            <button key={v} type="button" onClick={() => ir(v)} aria-current={on ? 'page' : undefined}
              className={cx('flex min-h-[54px] min-w-0 flex-1 flex-col items-center justify-center gap-[3px] text-[10.5px] font-semibold cursor-pointer transition-colors', on ? 'text-ink' : 'text-muted')}>
              <span className={cx('grid place-items-center transition-[background-color,transform] duration-200 active:scale-[.92]',
                caja ? '-mt-[22px] h-[52px] w-[52px] rounded-full bg-brand text-white shadow-[0_8px_18px_-8px_rgb(220_38_38/.8),0_0_0_5px_var(--cream)]' : cx('h-7 w-11 rounded-full', on && TINT[it.color]))}>
                <it.icon size={caja ? 22 : 19} />
              </span>
              {it.short}
            </button>
          );
        })}
        <button type="button" onClick={() => setMas(true)} className={cx('flex min-h-[54px] min-w-0 flex-1 flex-col items-center justify-center gap-[3px] text-[10.5px] font-semibold cursor-pointer', !DOCK.includes(tab) ? 'text-ink' : 'text-muted')}>
          <span className={cx('grid h-7 w-11 place-items-center rounded-full', !DOCK.includes(tab) && 'bg-soft')}><Menu size={19} className={!DOCK.includes(tab) ? 'text-brand-ink' : undefined} /></span>Más
        </button>
      </nav>

      {mas && (
        <div className="fixed inset-0 z-50 flex items-end md:hidden">
          <button type="button" aria-label="Cerrar" className="fade absolute inset-0 bg-[rgb(23_17_13/.35)]" onClick={() => setMas(false)} />
          <div role="dialog" aria-modal="true" aria-label="Más secciones" className="sheet-up relative grid w-full gap-0.5 rounded-t-[24px] border-t border-line bg-surface px-3 pb-[calc(16px+env(safe-area-inset-bottom))] pt-2">
            <div className="mx-auto mb-2 mt-0.5 h-1 w-[38px] rounded-full bg-line-2" aria-hidden />
            {NAV.filter((n) => !DOCK.includes(n.value)).map((it) => (
              <button key={it.value} type="button" onClick={() => ir(it.value)} className={cx('flex min-h-[50px] items-center gap-3 rounded-[14px] px-3 text-left text-[15px] font-semibold cursor-pointer active:bg-field', tab === it.value && 'bg-field')}>
                <IconTile color={it.color} className="h-8 w-8"><it.icon size={17} /></IconTile>{it.label}
              </button>
            ))}
            <hr className="mx-3 my-1.5 border-line" />
            {dueno && <button type="button" onClick={() => { setMas(false); setEquipo(true); }} className="flex min-h-[50px] items-center gap-3 rounded-[14px] px-3 text-[15px] font-semibold cursor-pointer active:bg-field"><UserCog size={19} className="text-muted" />Equipo</button>}
            <a href="/MiLubricentro" target="_blank" rel="noopener" className="flex min-h-[50px] items-center gap-3 rounded-[14px] px-3 text-[15px] font-semibold active:bg-field"><ExternalLink size={19} className="text-muted" />Ver como cliente</a>
            <div className="flex items-center justify-between px-3 pt-1">
              <span className="text-[13.5px] text-muted">{me.admin.nombre}</span>
              <div className="flex gap-1"><ThemeToggle /><button type="button" onClick={salir} className="inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-[13.5px] font-semibold text-bad cursor-pointer hover:bg-bad/10"><LogOut size={16} />Salir</button></div>
            </div>
          </div>
        </div>
      )}
      {equipo && <Equipo onClose={() => setEquipo(false)} yo={iniciales(me.admin.nombre)} />}
    </div>
  );
}
