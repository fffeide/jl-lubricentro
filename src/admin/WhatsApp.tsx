import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { formatArPhone } from '../../shared/domain';
import { waLink } from '../../shared/mensajes';
import { api, fechaCorta, miles } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { Card, Empty, Segmented, Spinner } from '../ui/ui';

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
      {data?.automatico && <p className="text-sm text-muted">Los avisos de 7 días antes salen solos todas las mañanas.</p>}
      <Segmented value={vista} onChange={setVista} options={[{ value: 'vencidos', label: `Vencidos (${n(true)})` }, { value: 'proximos', label: `Próximos 15 días (${n(false)})` }]} />
      {loading && !data ? <Spinner /> : !lista.length ? <Empty>No hay avisos pendientes.</Empty> : (
        <div className="flex flex-col gap-2">
          {lista.map((r) => (
            <Card key={r.servicioId} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="font-semibold">{r.nombre} · <span className="font-mono text-sm">{r.patente}</span></div>
                <div className="text-sm text-muted">
                  {[r.marca, r.modelo].filter(Boolean).join(' ')} · {[r.proxFecha && fechaCorta(r.proxFecha), r.proxKm && `${miles(r.proxKm)} km (hoy ${miles(r.kmActual)})`].filter(Boolean).join(' · ')}
                </div>
                {r.recordatorioAt && <div className="text-sm text-ok">Avisado el {fechaCorta(r.recordatorioAt)}</div>}
              </div>
              {r.telefono ? (
                <button type="button" onClick={() => enviar(r)} className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl bg-brand px-3 text-sm font-semibold text-white hover:bg-brand-hover cursor-pointer active:scale-[0.97] transition-transform">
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
