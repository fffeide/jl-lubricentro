import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { Loader2, X } from 'lucide-react';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-hover',
  secondary: 'bg-field text-text border border-line hover:border-muted/50',
  ghost: 'text-text hover:bg-field',
  danger: 'bg-field text-brand border border-brand/40 hover:border-brand',
};

export function Button({ variant = 'primary', loading, className, children, disabled, size = 'md', ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; size?: 'sm' | 'md' }) {
  return (
    <button
      {...p}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold cursor-pointer select-none',
        'transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60',
        size === 'sm' ? 'h-9 px-3 text-sm' : 'h-11 px-4 text-[15px]',
        VARIANTS[variant], className,
      )}
    >
      {loading && <Loader2 size={16} className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function IconButton({ label, children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button {...p} aria-label={label} title={label}
      className={cx('inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:text-text hover:bg-field cursor-pointer transition-colors duration-150 active:scale-[0.95]', className)}>
      {children}
    </button>
  );
}

const fieldCls = 'w-full h-11 rounded-xl bg-field border border-line px-3 text-text placeholder:text-muted/70 transition-colors duration-150 focus:border-muted focus:outline-none';

export function Field({ label, hint, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx('flex flex-col gap-1.5', className)}>
      {label && <span className="text-sm text-muted">{label}</span>}
      <input id={id} {...p} className={fieldCls} />
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function TextArea({ label, className, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx('flex flex-col gap-1.5', className)}>
      {label && <span className="text-sm text-muted">{label}</span>}
      <textarea id={id} {...p} className={cx(fieldCls, 'h-auto min-h-20 py-2.5')} />
    </label>
  );
}

export function Select({ label, className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx('flex flex-col gap-1.5', className)}>
      {label && <span className="text-sm text-muted">{label}</span>}
      <select id={id} {...p} className={cx(fieldCls, 'pr-8')}>{children}</select>
    </label>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className={cx('flex h-11 items-center justify-between gap-3 rounded-xl border px-3 text-left cursor-pointer transition-colors duration-150',
        checked ? 'border-ok/50 bg-ok/10' : 'border-line bg-field')}>
      <span className="text-[15px]">{label}</span>
      <span className={cx('relative h-6 w-10 rounded-full transition-colors duration-150', checked ? 'bg-ok' : 'bg-line')}>
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform duration-150 ease-[var(--ease-out)]', checked ? 'translate-x-[18px]' : 'translate-x-0.5')} />
      </span>
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && <span className="text-sm text-muted">{label}</span>}
      <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-line bg-field p-1">
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
            className={cx('h-9 rounded-lg px-2 text-sm font-semibold cursor-pointer transition-colors duration-150', value === o.value ? 'bg-brand text-white' : 'text-muted hover:text-text')}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Card({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} type={onClick ? 'button' : undefined}
      className={cx('rounded-2xl border border-line bg-surface p-4 text-left', onClick && 'w-full cursor-pointer transition-[border-color,transform] duration-150 hover:border-muted/40 active:scale-[0.99]', className)}>
      {children}
    </Tag>
  );
}

export function Title({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cx('font-display text-2xl font-bold uppercase tracking-tight', className)}>{children}</h2>;
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-3">
      <div className="text-sm text-muted">{label}</div>
      <div className="font-display text-3xl font-bold tabular-nums">{value}</div>
    </div>
  );
}

const ESTADOS = {
  al_dia: ['Al día', 'text-ok border-ok/40'],
  pronto: ['Le toca pronto', 'text-warn border-warn/40'],
  vencido: ['Service vencido', 'text-brand border-brand/50'],
  sin_historial: ['Sin historial', 'text-muted border-line'],
} as const;

export function EstadoBadge({ estado }: { estado: keyof typeof ESTADOS }) {
  const [txt, cls] = ESTADOS[estado] ?? ESTADOS.sin_historial;
  return <span className={cx('inline-flex h-6 items-center rounded-full border px-2 text-xs font-semibold', cls)}>{txt}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-muted">{children}</div>;
}

export function Spinner() {
  return <div className="flex justify-center py-10 text-muted"><Loader2 className="animate-spin" aria-label="Cargando" /></div>;
}

export function ErrorText({ children }: { children?: ReactNode }) {
  return children ? <p role="alert" className="text-sm text-brand">{children}</p> : null;
}

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector<HTMLElement>('input, select, textarea, button:not([data-close])')?.focus();
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus(); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title}
        className={cx('enter flex max-h-[92dvh] w-full flex-col rounded-t-3xl border border-line bg-surface sm:rounded-3xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h3 className="font-display text-xl font-bold uppercase tracking-tight">{title}</h3>
          <IconButton label="Cerrar" data-close onClick={onClose}><X size={18} /></IconButton>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}

const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number>(0);
  const show = useCallback((m: string) => { setMsg(m); clearTimeout(timer.current); timer.current = window.setTimeout(() => setMsg(null), 3000); }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4">
        {msg && <div className="enter rounded-xl border border-line bg-field px-4 py-2.5 text-sm shadow-lg">{msg}</div>}
      </div>
    </ToastCtx.Provider>
  );
}

export function Tabs<T extends string>({ value, items, onChange }: { value: T; items: { value: T; label: string; icon?: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <nav className="scroll-x -mx-4 flex gap-1 px-4" role="tablist">
      {items.map((it) => (
        <button key={it.value} role="tab" aria-selected={value === it.value} onClick={() => onChange(it.value)}
          className={cx('flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold cursor-pointer transition-colors duration-150',
            value === it.value ? 'bg-brand text-white' : 'text-muted hover:bg-field hover:text-text')}>
          {it.icon}{it.label}
        </button>
      ))}
    </nav>
  );
}

export { cx };
