import { useEffect, useState } from 'react';
import { BarChart3, Boxes, Gift, LogOut, MessageCircle, Building2, Users, ShoppingCart, House, UserCog } from 'lucide-react';
import { api } from '../lib/api';
import { Login } from '../ui/Login';
import { IconButton, Spinner, Tabs } from '../ui/ui';
import { Clientes } from './Clientes';
import { Estadisticas } from './Estadisticas';
import { Productos } from './Productos';
import { Caja } from './Caja';
import { WhatsApp } from './WhatsApp';
import { Familias } from './Familias';
import { Grupos } from './Grupos';
import { Fidelidad } from './Fidelidad';
import { Equipo } from './Equipo';

type Tab = 'clientes' | 'estadisticas' | 'productos' | 'caja' | 'whatsapp' | 'familias' | 'grupos' | 'fidelidad';
const TABS: { value: Tab; label: string; icon: React.ReactNode }[] = [
  { value: 'clientes', label: 'Clientes', icon: <Users size={16} /> },
  { value: 'estadisticas', label: 'Estadísticas', icon: <BarChart3 size={16} /> },
  { value: 'productos', label: 'Productos', icon: <Boxes size={16} /> },
  { value: 'caja', label: 'Caja', icon: <ShoppingCart size={16} /> },
  { value: 'whatsapp', label: 'WhatsApp', icon: <MessageCircle size={16} /> },
  { value: 'familias', label: 'Familias', icon: <House size={16} /> },
  { value: 'grupos', label: 'Grupos', icon: <Building2 size={16} /> },
  { value: 'fidelidad', label: 'Fidelidad', icon: <Gift size={16} /> },
];

interface Me { admin: { id: string; nombre: string; rol: 'dueno' | 'empleado' }; comercio: { nombre: string; whatsapp: string } }

export default function AdminApp() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>(() => (TABS.find((t) => t.value === location.hash.slice(1))?.value ?? 'clientes'));
  const [equipo, setEquipo] = useState(false);

  const cargar = () => api<Me>('/api/admin/me').then(setMe).catch(() => setMe(null));
  useEffect(() => {
    void cargar();
    const out = () => setMe(null);
    const hash = () => { const t = TABS.find((x) => x.value === location.hash.slice(1)); if (t) setTab(t.value); };
    window.addEventListener('jl:logout', out);
    window.addEventListener('hashchange', hash);
    return () => { window.removeEventListener('jl:logout', out); window.removeEventListener('hashchange', hash); };
  }, []);
  useEffect(() => { history.replaceState(null, '', `#${tab}`); }, [tab]);

  if (me === undefined) return <Spinner />;
  if (me === null) return <Login rol="admin" titulo="Panel" onDone={() => void cargar()} />;

  return (
    <div className="mx-auto min-h-[100dvh] w-full max-w-6xl px-4 pb-16">
      <header className="sticky top-0 z-30 -mx-4 border-b border-line bg-bg/95 px-4 pt-3 backdrop-blur">
        <div className="flex items-center justify-between gap-3 pb-3">
          <div className="flex items-center gap-3">
            <img src="/logo-jl.png" alt="JL Lubricentro" className="h-8 w-auto" />
            <span className="font-display text-lg font-bold uppercase tracking-tight text-muted">Panel</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="hidden text-sm text-muted sm:inline">{me.admin.nombre}</span>
            {me.admin.rol === 'dueno' && <IconButton label="Equipo" onClick={() => setEquipo(true)}><UserCog size={18} /></IconButton>}
            <IconButton label="Salir" onClick={async () => { await api('/api/auth/admin/logout', 'POST', {}).catch(() => {}); setMe(null); }}><LogOut size={18} /></IconButton>
          </div>
        </div>
        <div className="pb-3"><Tabs value={tab} items={TABS} onChange={setTab} /></div>
      </header>
      <main className="pt-5">
        {tab === 'clientes' && <Clientes />}
        {tab === 'estadisticas' && <Estadisticas />}
        {tab === 'productos' && <Productos />}
        {tab === 'caja' && <Caja />}
        {tab === 'whatsapp' && <WhatsApp />}
        {tab === 'familias' && <Familias />}
        {tab === 'grupos' && <Grupos />}
        {tab === 'fidelidad' && <Fidelidad />}
      </main>
      {equipo && <Equipo onClose={() => setEquipo(false)} yo={me.admin.id} />}
    </div>
  );
}
