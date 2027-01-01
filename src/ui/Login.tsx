import { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { cleanCode, lastLoginId, parseLoginId, rememberLoginId } from '../lib/loginId';
import { Button, ErrorText, Field, Logo, ThemeToggle } from './ui';

export function Login({ rol, titulo, onDone }: { rol: 'cliente' | 'admin'; titulo: string; onDone: (r: { needsRegistration?: boolean }) => void }) {
  const esPanel = rol === 'admin';
  const EMAIL_KEY = 'jl:ultimo-email';
  const [telefono, setTelefono] = useState(() => {
    if (!esPanel) return lastLoginId();
    try { return localStorage.getItem(EMAIL_KEY) ?? ''; } catch { return ''; }
  });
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
    let id: string;
    if (esPanel) {
      id = telefono.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(id)) return setError('Revisá el email.');
    } else {
      const p = parseLoginId(telefono);
      if (!p.ok) return setError(p.error);
      id = p.phone;
    }
    setError(''); setLoading(true);
    try {
      const r = await api<{ resendIn: number; devCode?: string }>(`/api/auth/${rol}/send-code`, 'POST', esPanel ? { email: id } : { telefono: id });
      if (esPanel) { try { localStorage.setItem(EMAIL_KEY, id); } catch { /* modo privado */ } } else rememberLoginId(id);
      setPhone(id); setEspera(r.resendIn || 60);
      if (r.devCode) setCodigo(r.devCode);
    } catch (err) { setError((err as Error).message); } finally { setLoading(false); }
  }

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (codigo.length !== 6 || !phone) return setError('Son 6 números.');
    setError(''); setLoading(true);
    try {
      onDone(await api(`/api/auth/${rol}/verify-code`, 'POST', esPanel ? { email: phone, codigo } : { telefono: phone, codigo }));
    } catch (err) {
      setError((err as Error).message);
      if (err instanceof ApiError && err.data.attemptsLeft === 0) setCodigo('');
    } finally { setLoading(false); }
  }

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center bg-bg px-4 py-10">
      <ThemeToggle className="absolute right-4 top-4" />
      <div className="enter flex w-full max-w-[400px] flex-col gap-7 rounded-sheet border border-line bg-surface px-6 py-8 shadow-sheet sm:px-8 sm:py-10">
      <div className="flex flex-col items-start gap-5">
        <Logo className="h-11" />
        <h1 className="text-[34px] font-bold leading-none">{titulo}</h1>
      </div>
      {!phone ? (
        <form onSubmit={pedir} className="flex flex-col gap-4">
          {esPanel
            ? <Field label="Tu email" type="email" inputMode="email" autoComplete="email" placeholder="nombre@ejemplo.com"
            value={telefono} onChange={(e) => setTelefono(e.target.value)} autoFocus />
            : <Field label="Tu WhatsApp" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="11 2345 6789"
            value={telefono} onChange={(e) => setTelefono(e.target.value)} autoFocus />}
          <ErrorText>{error}</ErrorText>
          <Button type="submit" size="lg" loading={loading}>Pedir código</Button>
        </form>
      ) : (
        <form onSubmit={entrar} className="flex flex-col gap-4">
          <Field label={esPanel ? `Código que llegó a ${phone}` : `Código que llegó al ${telefono}`} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" maxLength={6}
            className="[&_input]:text-center [&_input]:text-2xl [&_input]:tracking-[0.4em] [&_input]:tabular-nums"
            value={codigo} onChange={(e) => setCodigo(cleanCode(e.target.value))} autoFocus />
          <ErrorText>{error}</ErrorText>
          <Button type="submit" size="lg" loading={loading}>Entrar</Button>
          <div className="flex justify-between text-[13.5px] font-semibold">
            <button type="button" className="text-muted hover:text-ink cursor-pointer" onClick={() => { setPhone(null); setCodigo(''); setError(''); }}>{esPanel ? 'Cambiar email' : 'Cambiar número'}</button>
            <button type="button" disabled={espera > 0 || loading} className="text-brand-ink disabled:text-faint cursor-pointer disabled:cursor-default" onClick={() => pedir()}>
              {espera > 0 ? `Reenviar en ${espera}s` : 'Reenviar'}
            </button>
          </div>
        </form>
      )}
      </div>
    </div>
  );
}
