import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { Loader2, Moon, Sun, X } from 'lucide-react';
import { readTheme, setTheme, type Theme } from '../lib/theme';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/* ── Botones: píldoras como en Tábora. El principal va en tinta; el rojo queda para la marca y lo activo. ── */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'brand';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ink text-on-ink border border-ink hover:bg-ink-2 hover:border-ink-2',
  secondary: 'bg-surface text-ink border border-line-2 hover:bg-field',
  ghost: 'text-ink border border-transparent hover:bg-field',
  danger: 'text-bad border border-bad/30 bg-bad/[.06] hover:bg-bad/10',
  brand: 'bg-brand text-white border border-brand hover:bg-brand-hover hover:border-brand-hover',
};
type Size = 'sm' | 'md' | 'lg';
const SIZES: Record<Size, string> = { sm: 'min-h-[34px] px-3.5 text-[12.5px]', md: 'min-h-[42px] px-5 text-[13.5px]', lg: 'min-h-[48px] px-6 text-[15px]' };

export const btnCls = (variant: Variant = 'primary', size: Size = 'md', className?: string) => cx(
  'inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap cursor-pointer select-none',
  'transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45',
  SIZES[size], VARIANTS[variant], className,
);

export function Button({ variant = 'primary', loading, className, children, disabled, size = 'md', ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; size?: Size }) {
  return (
    <button {...p} type={p.type ?? 'button'} disabled={disabled || loading} className={btnCls(variant, size, className)}>
      {loading && <Loader2 size={16} className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function IconButton({ label, children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" {...p} aria-label={label} title={label}
      className={cx('inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-muted hover:bg-ink/[.06] hover:text-ink cursor-pointer transition-[background-color,color,transform] duration-150 active:scale-[0.94]', className)}>
      {children}
    </button>
  );
}

/* ── Campos: en el tono de la superficie (F1), nunca blancos. ── */
const fieldCls = 'w-full min-h-11 rounded-ctl bg-field border border-line px-3.5 text-ink placeholder:text-faint transition-colors duration-150 focus:bg-surface focus:border-line-2 focus:outline-none disabled:opacity-70';
const labelCls = 'text-xs font-semibold text-muted';

export function Field({ label, hint, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx('flex min-w-0 flex-col gap-1.5', className)}>
      {label && <span className={labelCls}>{label}</span>}
      <input id={id} {...p} className={fieldCls} />
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function TextArea({ label, className, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx('flex min-w-0 flex-col gap-1.5', className)}>
      {label && <span className={labelCls}>{label}</span>}
      <textarea id={id} {...p} className={cx(fieldCls, 'min-h-20 py-2.5')} />
    </label>
  );
}

export function Select({ label, className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx('flex min-w-0 flex-col gap-1.5', className)}>
      {label && <span className={labelCls}>{label}</span>}
      <select id={id} {...p} className={cx(fieldCls, 'pr-9')}>{children}</select>
    </label>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className="flex min-h-11 items-center justify-between gap-3 rounded-ctl border border-line bg-surface px-3.5 text-left cursor-pointer transition-colors duration-150 hover:bg-field">
      <span className="text-[14.5px] font-medium">{label}</span>
      <span className={cx('relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-ok' : 'bg-soft')}>
        <span className={cx('absolute top-[3px] h-4 w-4 rounded-full bg-surface shadow-sm transition-transform duration-200 ease-[var(--ease-out)]', checked ? 'translate-x-[19px]' : 'translate-x-[3px]')} />
      </span>
    </button>
  );
}

/** Opciones en píldoras: la elegida en tinta, como las pestañas de Tábora. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {label && <span className={labelCls}>{label}</span>}
      <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-full bg-field p-1">
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
            className={cx('min-h-9 min-w-0 flex-auto truncate rounded-full px-3 text-[13.5px] font-semibold cursor-pointer transition-[background-color,color] duration-200',
              value === o.value ? 'bg-ink text-on-ink' : 'text-muted hover:text-ink')}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Chips de filtro: la elegida en tinta. */
export function Chips<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="scroll-x -mx-4 flex gap-2 px-4 sm:mx-0 sm:px-0">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={cx('min-h-9 shrink-0 rounded-full border px-3.5 text-[13.5px] font-semibold cursor-pointer transition-colors duration-150',
            value === o.value ? 'border-ink bg-ink text-on-ink' : 'border-line bg-surface text-ink-2 hover:bg-field')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ── Tarjetas y listas ── */
export function Card({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} type={onClick ? 'button' : undefined}
      className={cx('min-w-0 rounded-card border border-line bg-surface p-5 text-left', onClick && 'w-full cursor-pointer transition-[background-color,transform] duration-150 hover:bg-field active:scale-[0.99]', className)}>
      {children}
    </Tag>
  );
}

/** Lista dentro de una tarjeta, filas separadas por líneas. */
export function List({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cx('divide-y divide-line overflow-hidden rounded-card border border-line bg-surface', className)}>{children}</ul>;
}
export function Row({ children, onClick, className }: { children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <li>
      {onClick
        ? <button type="button" onClick={onClick} className={cx('flex w-full items-center gap-3 px-4 py-3.5 text-left cursor-pointer transition-colors duration-150 hover:bg-field', className)}>{children}</button>
        : <div className={cx('flex items-center gap-3 px-4 py-3.5', className)}>{children}</div>}
    </li>
  );
}

/** Encabezado de página: título grande y un chip al lado; acciones a la derecha (F4: sin bajada). */
export function PageHead({ title, chip, actions }: { title: string; chip?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <h1 className="text-[30px] font-bold leading-none md:text-[38px]">{title}</h1>
        {chip !== undefined && chip !== null && <span className="inline-flex min-h-7 items-center rounded-full border border-line bg-field px-3 text-[13px] font-semibold text-muted tnum">{chip}</span>}
      </div>
      {actions && <div className="flex w-full gap-2 sm:w-auto [&>*:last-child]:flex-1 sm:[&>*:last-child]:flex-none">{actions}</div>}
    </div>
  );
}

export function Title({ children, className, aside }: { children: ReactNode; className?: string; aside?: ReactNode }) {
  return (
    <div className={cx('mb-3 flex items-center justify-between gap-3', className)}>
      <h2 className="text-[19px] font-bold">{children}</h2>
      {aside}
    </div>
  );
}

/** Números planos separados por líneas, sin una tarjeta para cada uno. */
export function Stats({ items, className }: { items: { label: string; value: ReactNode; color?: Color; icon?: ReactNode }[]; className?: string }) {
  return (
    <div className={cx('grid overflow-hidden rounded-card border border-line bg-surface', items.length >= 4 ? 'grid-cols-2 lg:grid-cols-4' : items.length === 3 ? 'grid-cols-3' : 'grid-cols-2', className)}>
      {items.map((it, i) => (
        <div key={it.label} className={cx('grid min-w-0 gap-1.5 px-4 py-4 sm:px-5', i > 0 && 'border-l border-line', items.length >= 4 && i === 2 && 'max-lg:border-l-0', items.length >= 4 && i >= 2 && 'max-lg:border-t max-lg:border-line')}>
          <span className="flex min-w-0 items-center gap-2 text-[13px] text-muted">
            {it.icon && it.color && <IconTile color={it.color} className="h-6 w-6 rounded-[7px] [&>svg]:h-3.5 [&>svg]:w-3.5">{it.icon}</IconTile>}
            {!it.icon && it.color && <i className={cx('h-2 w-2 shrink-0 rounded-full', SOLID[it.color])} aria-hidden />}
            <span className="truncate">{it.label}</span>
          </span>
          <b className="truncate text-[26px] font-bold leading-none tracking-[-0.03em] tnum sm:text-[30px]">{it.value}</b>
        </div>
      ))}
    </div>
  );
}
export function Stat({ label, value }: { label: string; value: ReactNode }) { return <Stats items={[{ label, value }]} className="grid-cols-1" />; }

/* ── Colores de apoyo ── */
export type Color = 'red' | 'blue' | 'green' | 'amber' | 'violet' | 'teal' | 'pink';
/** Fondo suave y texto del mismo color, para íconos, avatares y chips. */
export const TINT: Record<Color, string> = {
  red: 'bg-c-red/12 text-c-red', blue: 'bg-c-blue/12 text-c-blue', green: 'bg-c-green/12 text-c-green', amber: 'bg-c-amber/14 text-c-amber',
  violet: 'bg-c-violet/12 text-c-violet', teal: 'bg-c-teal/12 text-c-teal', pink: 'bg-c-pink/12 text-c-pink',
};
export const SOLID: Record<Color, string> = {
  red: 'bg-c-red', blue: 'bg-c-blue', green: 'bg-c-green', amber: 'bg-c-amber', violet: 'bg-c-violet', teal: 'bg-c-teal', pink: 'bg-c-pink',
};
const ORDEN: Color[] = ['blue', 'green', 'amber', 'violet', 'teal', 'pink', 'red'];
/** Color fijo por nombre: la misma persona siempre con el mismo avatar. */
export function avatarTone(nombre: string): string {
  let h = 0;
  for (const ch of nombre) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINT[ORDEN[h % ORDEN.length]];
}
export function IconTile({ color, children, className }: { color: Color; children: ReactNode; className?: string }) {
  return <span className={cx('grid shrink-0 place-items-center rounded-[10px]', TINT[color], className ?? 'h-8 w-8')}>{children}</span>;
}

/* ── Estados ── */
type Tone = 'ok' | 'warn' | 'bad' | 'muted';
const TONES: Record<Tone, string> = { ok: 'bg-ok/12 text-ok', warn: 'bg-warn/12 text-warn', bad: 'bg-bad/10 text-bad', muted: 'bg-soft text-muted' };
export function Badge({ tone = 'muted', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx('inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[11.5px] font-semibold whitespace-nowrap', TONES[tone])}>{children}</span>;
}
const ESTADOS = {
  al_dia: ['Al día', 'ok'], pronto: ['Le toca pronto', 'warn'], vencido: ['Service vencido', 'bad'], sin_historial: ['Sin historial', 'muted'],
} as const;
export function EstadoBadge({ estado }: { estado: keyof typeof ESTADOS }) {
  const [txt, tone] = ESTADOS[estado] ?? ESTADOS.sin_historial;
  return <Badge tone={tone}>{txt}</Badge>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-card border border-dashed border-line-2 px-4 py-10 text-center text-[14.5px] text-muted">{children}</div>;
}
export function Spinner() {
  return <div className="flex justify-center py-10 text-muted"><Loader2 className="animate-spin" aria-label="Cargando" /></div>;
}
export function ErrorText({ children }: { children?: ReactNode }) {
  return children ? <p role="alert" className="text-[13px] font-medium text-bad">{children}</p> : null;
}

/* ── Logo real (P5): tinta en claro, blanco en oscuro. ── */
export function Logo({ className = 'h-8' }: { className?: string }) {
  return (
    <>
      <img src="/logo-jl-ink.png" alt="JL Lubricentro" className={cx('w-auto dark:hidden', className)} />
      <img src="/logo-jl.png" alt="JL Lubricentro" className={cx('hidden w-auto dark:block', className)} />
    </>
  );
}

export function useTheme(): Theme {
  const [t, setT] = useState<Theme>(readTheme);
  useEffect(() => {
    const on = () => setT(readTheme());
    window.addEventListener('jl:tema', on);
    const id = window.setInterval(on, 60_000);
    return () => { window.removeEventListener('jl:tema', on); clearInterval(id); };
  }, []);
  return t;
}
export function ThemeToggle({ className }: { className?: string }) {
  const t = useTheme();
  const dark = t === 'dark';
  return (
    <IconButton label={dark ? 'Pasar a modo claro' : 'Pasar a modo oscuro'} className={className} onClick={() => setTheme(dark ? 'light' : 'dark')}>
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </IconButton>
  );
}

/* ── Hoja modal: centrada en escritorio, desde abajo en el celular. ── */
export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    if (window.matchMedia('(min-width: 640px)').matches) ref.current?.querySelector<HTMLElement>('input, select, textarea')?.focus();
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus(); };
  }, [onClose]);
  return (
    <div className="fade fixed inset-0 z-50 flex items-end justify-center bg-[rgb(23_17_13/.32)] sm:items-center sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title}
        className={cx('sheet-up flex max-h-[92dvh] w-full flex-col rounded-t-[24px] border border-line bg-surface shadow-pop sm:rounded-sheet', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <div className="mx-auto mt-2 h-1 w-[38px] rounded-full bg-line-2 sm:hidden" aria-hidden />
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-3 sm:px-6 sm:pt-5">
          <h3 className="min-w-0 truncate text-[21px] font-bold">{title}</h3>
          <IconButton label="Cerrar" onClick={onClose}><X size={18} /></IconButton>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-5 pt-2 sm:px-6">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6 [&>*]:max-sm:flex-1">{footer}</div>}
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
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 md:bottom-6">
        {msg && <div className="enter rounded-full bg-ink px-4 py-2.5 text-[13.5px] font-semibold text-on-ink shadow-[0_12px_30px_-12px_rgb(23_17_13/.5)]">{msg}</div>}
      </div>
    </ToastCtx.Provider>
  );
}

/** Pestañas en píldoras: la activa en tinta. */
export function Tabs<T extends string>({ value, items, onChange }: { value: T; items: { value: T; label: string; icon?: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <nav className="scroll-x -mx-4 flex gap-1.5 px-4 sm:mx-0 sm:px-0" role="tablist">
      {items.map((it) => (
        <button key={it.value} type="button" role="tab" aria-selected={value === it.value} onClick={() => onChange(it.value)}
          className={cx('flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-[14px] font-semibold max-sm:[&>svg]:hidden cursor-pointer transition-colors duration-200',
            value === it.value ? 'border-ink bg-ink text-on-ink' : 'border-line bg-surface text-ink-2 hover:bg-field')}>
          {it.icon}{it.label}
        </button>
      ))}
    </nav>
  );
}

export { cx };
