import { useEffect } from 'react';
import { useLoad } from '../lib/useLoad';
import { cx } from '../ui/ui';

const KEY = 'jl:atendio';
export const ultimoAtendio = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } };

/** Quién atendió: nombres del equipo en píldoras. Si no hay equipo cargado, no muestra nada. */
export function Atendio({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { data } = useLoad<{ equipo: { id: string; nombre: string }[] }>('/api/admin/equipo');
  const nombres = data?.equipo.map((e) => e.nombre) ?? [];
  useEffect(() => { if (data && value && !nombres.includes(value)) onChange(''); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!nombres.length) return null;
  const elegir = (n: string) => { const v = n === value ? '' : n; onChange(v); try { localStorage.setItem(KEY, v); } catch { /* modo privado */ } };
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-semibold text-muted">Atendió</span>
      <div className="flex flex-wrap gap-1.5">
        {nombres.map((n) => (
          <button key={n} type="button" aria-pressed={value === n} onClick={() => elegir(n)}
            className={cx('min-h-9 rounded-full border px-3.5 text-[13.5px] font-semibold cursor-pointer transition-colors duration-150',
              value === n ? 'border-c-blue bg-c-blue text-white' : 'border-line bg-surface text-ink-2 hover:bg-field')}>
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}
