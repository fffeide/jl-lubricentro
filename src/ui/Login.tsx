import { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { cleanCode, lastLoginId, parseLoginId, rememberLoginId } from '../lib/loginId';
import { Button, ErrorText, Field } from './ui';

export function Login({ rol, titulo, onDone }: { rol: 'cliente' | 'admin'; titulo: string; onDone: (r: { needsRegistration?: boolean }) => void }) {
  const [telefono, setTelefono] = useState(lastLoginId());
  const [phone, setPhone] = useState<string | null>(null);
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [espera, setEspera] = useState(0);

  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  async function pedir(e?: React.FormEvent) {
    e?.preventDefault();
    const p = parseLoginId(telefono);
    if (!p.ok) return setError(p.error);
    setError(''); setLoading(true);
    try {
      const r = await api<{ resendIn: number; devCode?: string }>(`/api/auth/${rol}/send-code`, 'POST', { telefono: p.phone });
      rememberLoginId(p.phone);
      setPhone(p.phone); setEspera(r.resendIn || 60);
      if (r.devCode) setCodigo(r.devCode);
    } catch (err) { setError((err as Error).message); } finally { setLoading(false); }
  }

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (codigo.length !== 6 || !phone) return setError('Son 6 números.');
    setError(''); setLoading(true);
    try {
      onDone(await api(`/api/auth/${rol}/verify-code`, 'POST', { telefono: phone, codigo }));
    } catch (err) {
      setError((err as Error).message);
      if (err instanceof ApiError && err.data.attemptsLeft === 0) setCodigo('');
    } finally { setLoading(false); }
  }

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-sm flex-col justify-center gap-8 px-5 py-10">
      <div className="flex flex-col items-center gap-4">
        <img src="/logo-jl.png" alt="JL Lubricentro" className="h-16 w-auto" />
        <h1 className="font-display text-3xl font-bold uppercase tracking-tight">{titulo}</h1>
      </div>
      {!phone ? (
        <form onSubmit={pedir} className="flex flex-col gap-4">
          <Field label="Tu WhatsApp" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="11 2345 6789"
            value={telefono} onChange={(e) => setTelefono(e.target.value)} autoFocus />
          <ErrorText>{error}</ErrorText>
          <Button type="submit" loading={loading}>Pedir código</Button>
        </form>
      ) : (
        <form onSubmit={entrar} className="flex flex-col gap-4">
          <Field label={`Código que llegó al ${telefono}`} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" maxLength={6}
            className="[&_input]:text-center [&_input]:text-2xl [&_input]:tracking-[0.4em] [&_input]:tabular-nums"
            value={codigo} onChange={(e) => setCodigo(cleanCode(e.target.value))} autoFocus />
          <ErrorText>{error}</ErrorText>
          <Button type="submit" loading={loading}>Entrar</Button>
          <div className="flex justify-between text-sm">
            <button type="button" className="text-muted hover:text-text cursor-pointer" onClick={() => { setPhone(null); setCodigo(''); setError(''); }}>Cambiar número</button>
            <button type="button" disabled={espera > 0 || loading} className="text-text disabled:text-muted cursor-pointer disabled:cursor-default" onClick={() => pedir()}>
              {espera > 0 ? `Reenviar en ${espera}s` : 'Reenviar'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
