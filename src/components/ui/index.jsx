import { useEffect, useId, useRef, useState } from 'react';
import Icon from './Icon';
import { avatarColor, initials } from '../../lib/format';

export { Icon };

export function Button({ variant = '', size = '', block, icon, loading, children, className = '', type = 'button', ...rest }) {
  const cls = ['btn', variant, size, block && 'block', !children && icon && 'icon', className].filter(Boolean).join(' ');
  return (
    <button type={type} className={cls} disabled={loading || rest.disabled} {...rest}>
      {loading ? <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> : icon ? <Icon name={icon} size={children ? 18 : size === 'sm' ? 22 : 24} /> : null}
      {children}
    </button>
  );
}

export function Card({ title, icon, action, children, className = '', ...rest }) {
  return (
    <section className={`card ${className}`} {...rest}>
      {(title || action) && (
        <div className="card-head">
          <h3>{icon && <span className="card-icon"><Icon name={icon} size={18} /></span>}{title}</h3>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export const Badge = ({ color = '', children }) => <span className={`badge ${color}`}>{children}</span>;

export function Avatar({ name, size = '' }) {
  return <span className={`avatar ${size}`} style={{ background: avatarColor(name) }} aria-hidden="true">{initials(name)}</span>;
}

export function ProgressBar({ value, color = '' }) {
  return <div className={`pbar ${color}`} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>;
}

export const Spinner = () => <div className="spinner" role="status" aria-label="Loading" />;
export const PageLoader = () => <div className="skel-box" role="status" aria-label="Loading"><i className="skel" /><i className="skel" /><i className="skel" /></div>;

export function ErrorBox({ error, onRetry }) {
  return (
    <div className="center-box">
      <b style={{ color: 'var(--text)' }}>{error?.message || 'Something went wrong'}</b>
      {onRetry && <Button size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export const Empty = ({ title, children }) => <div className="empty"><b>{title}</b>{children}</div>;

export function Field({ label, icon, hint, error, children }) {
  const id = useId();
  return (
    <div className="field">
      {label && <label htmlFor={id}>{icon && <Icon name={icon} size={17} />}{label}</label>}
      {typeof children === 'function' ? children(id) : children}
      {error ? <span className="err">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

/** Parol maydoni: "ko'z" tugmasi bilan ko'rsatish/yashirish. */
export function PasswordInput({ className = 'input', ...rest }) {
  const [show, setShow] = useState(false);
  return (
    <span className="pw">
      <input {...rest} className={className} type={show ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button type="button" className="pw-eye" onClick={() => setShow((v) => !v)} onMouseDown={(e) => e.preventDefault()} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
        <Icon name={show ? 'eyeOff' : 'eye'} size={20} />
      </button>
    </span>
  );
}

export function Segmented({ value, onChange, options }) {
  return (
    <div className="seg" role="tablist">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} className={value === o.value ? 'active' : ''} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Modal({ open = true, title, icon, onClose, wide, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <Button variant="ghost" icon="x" className="modal-close" onClick={onClose} aria-label="Close" />
        {title && <div className="modal-title">{icon && <span className="card-icon"><Icon name={icon} size={24} /></span>}<h2>{title}</h2></div>}
        {children}
      </div>
    </div>
  );
}

/** Pastga tushuvchi menyu (tashqariga bosilganda yopiladi). */
export function Dropdown({ trigger, children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  return (
    <div style={{ position: 'relative' }} ref={ref}>
      <div onClick={() => setOpen((o) => !o)}>{trigger}</div>
      {open && <div className="menu" onClick={() => setOpen(false)}>{children}</div>}
    </div>
  );
}

export function Ring({ value, size = 150, label, sub }) {
  const r = size / 2 - 10;
  const c = 2 * Math.PI * r;
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent-100)" strokeWidth="12" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent)" strokeWidth="12" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, value) / 100)} style={{ transition: 'stroke-dashoffset .6s' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeContent: 'center', textAlign: 'center' }}>
        <b style={{ fontSize: size / 4.4 }}>{label}</b>
        {sub && <span className="muted xs">{sub}</span>}
      </div>
    </div>
  );
}

export const Skeleton = ({ h = 20, w = '100%' }) => <div className="skeleton" style={{ height: h, width: w }} />;
