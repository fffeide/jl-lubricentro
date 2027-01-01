import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { formatArPhone } from '../../shared/domain';
import { waLink } from '../../shared/mensajes';
import { api, fechaCorta, miles } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { Badge, Card, Empty, PageHead, Segmented, Spinner, avatarTone, btnCls } from '../ui/ui';

interface Rec { servicioId: string; proxFecha: string | null; proxKm: number | null; recordatorioAt: string | null; patente: string; marca: string; modelo: string; kmActual: number; nombre: string; telefono: string | null; vencido: boolean; mensaje: string }

export function WhatsApp() {
  const { data, loading, reload } = useLoad<{ recordatorios: Rec[]; automatico: boolean }>('/api/admin/whatsapp');
  const [vista, setVista] = useState<'vencidos' | 'proximos'>('vencidos');
  const lista = (data?.recordatorios ?? []).filter((r) => (vista === 'vencidos' ? r.vencido : !r.vencido));
  const n = (v: boolean) => (data?.recordatorios ?? []).filter((r) => r.vencido === v).length;

  async function enviar(r: Rec) {
    if (!r.telefono) return;
    window.open(waLink(r.telefono, r.mensaje), '_blank', 'noopener');
    await api(`/api/admin/whatsapp/${r.servicioId}/enviado`, 'POST', {}).catch(() => {});
    void reload();
  }

  return (
    <section className="flex flex-col gap-4">
      <PageHead title="Avisos de service" chip={data ? n(true) + n(false) : undefined} />
      {data?.automatico && <p className="text-sm text-muted">Los avisos de 7 días antes salen solos todas las mañanas.</p>}
      <Segmented value={vista} onChange={setVista} options={[{ value: 'vencidos', label: `Vencidos (${n(true)})` }, { value: 'proximos', label: `Próximos 15 días (${n(false)})` }]} />
      {loading && !data ? <Spinner /> : !lista.length ? <Empty>No hay avisos pendientes.</Empty> : (
        <div className="flex flex-col gap-2">
          {lista.map((r) => (
            <Card key={r.servicioId} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-[13px] font-bold ${avatarTone(r.nombre)}`}>{r.nombre.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>
                <div className="min-w-0">
                <div className="font-semibold">{r.nombre} <span className="ml-1 rounded-[6px] border border-line-2 px-1.5 text-[12px] font-semibold tracking-wider text-ink-2 tnum">{r.patente}</span></div>
                <div className="text-sm text-muted">
                  {[r.marca, r.modelo].filter(Boolean).join(' ')} · {[r.proxFecha && fechaCorta(r.proxFecha), r.proxKm && `${miles(r.proxKm)} km (hoy ${miles(r.kmActual)})`].filter(Boolean).join(' · ')}
                </div>
                {r.recordatorioAt && <div className="mt-1"><Badge tone="ok">Avisado el {fechaCorta(r.recordatorioAt)}</Badge></div>}
                </div>
              </div>
              {r.telefono ? (
                <button type="button" onClick={() => enviar(r)} className={btnCls('brand', 'sm', 'bg-c-green border-c-green hover:bg-c-green hover:border-c-green hover:brightness-110')}>
                  <MessageCircle size={16} />{r.recordatorioAt ? 'Reenviar' : 'Avisar'}
                </button>
              ) : <span className="text-sm text-muted">Sin WhatsApp</span>}
              {r.telefono && <span className="sr-only">{formatArPhone(r.telefono)}</span>}
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
