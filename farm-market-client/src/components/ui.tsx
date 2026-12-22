import { useEffect, useId, useRef, useSyncExternalStore } from 'react';
import type { ButtonHTMLAttributes, ComponentProps, InputHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CircleAlert, CircleCheck, Info, LoaderCircle, X } from 'lucide-react';
import { cropImage, cropLook } from '../lib/crops';
import { toastStore } from '../lib/toast';
import { photoUrl } from '../services/api';
import type { Ad } from '../types';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { look?: 'solid' | 'plain' | 'quiet' | 'danger'; busy?: boolean; small?: boolean };

export function Button({ look = 'solid', busy, small, children, className = '', disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={`btn btn-${look} ${small ? 'btn-small' : ''} ${className}`} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
      {busy && <LoaderCircle className="spin" size={16} aria-hidden="true" />}
      {children}
    </button>
  );
}

export function ButtonLink({ look = 'solid', small, className = '', ...rest }: ComponentProps<typeof Link> & { look?: ButtonProps['look']; small?: boolean }) {
  return <Link className={`btn btn-${look} ${small ? 'btn-small' : ''} ${className}`} {...rest} />;
}

type FieldProps = { label: string; hint?: string; suffix?: string } & InputHTMLAttributes<HTMLInputElement>;

export function Field({ label, hint, suffix, id, ...rest }: FieldProps) {
  const own = useId();
  const input = id || own;
  return (
    <div className="field">
      <label htmlFor={input}>{label}</label>
      <span className="field-box">
        <input id={input} aria-describedby={hint ? `${input}-hint` : undefined} {...rest} />
        {suffix && <span className="field-suffix" aria-hidden="true">{suffix}</span>}
      </span>
      {hint && <small id={`${input}-hint`}>{hint}</small>}
    </div>
  );
}

export const ErrorNote = ({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) => (children ? (
  <div className="error-note" role="alert">
    <CircleAlert size={18} aria-hidden="true" />
    <span>{children}</span>
    {onRetry && <Button look="quiet" small onClick={onRetry}>Try again</Button>}
  </div>
) : null);

export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => (
  <div className="empty">
    <h2>{title}</h2>
    {children && <p>{children}</p>}
    {action}
  </div>
);

const TONES: Record<string, string> = {
  waiting: 'wait', pending: 'wait', countered: 'wait', applied: 'wait', confirmed: 'wait', dispatched: 'move', reviewed: 'move',
  verified: 'good', accepted: 'good', delivered: 'good', paid: 'good',
  rejected: 'bad', withdrawn: 'off', cancelled: 'off', closed: 'off', 'sold out': 'off', unpaid: 'off',
};
export const Badge = ({ status, children }: { status: string; children?: ReactNode }) => (
  <span className={`badge badge-${TONES[status] || 'off'}`}>{children || (status === 'rejected' && 'Sent back') || status[0].toUpperCase() + status.slice(1)}</span>
);

export function CropPicture({ ad, eager, decorative }: { ad: Pick<Ad, 'cropName'> & { images?: string[] }; eager?: boolean; decorative?: boolean }) {
  const photo = ad.images?.[0];
  return (
    <img
      className="crop-picture" width={400} height={500} loading={eager ? undefined : 'lazy'} sizes="(max-width: 760px) 92vw, 400px"
      {...(photo ? { src: photoUrl(photo) } : cropImage(ad.cropName))} alt={photo && !decorative ? `${ad.cropName}, photo from the farmer` : ''}
    />
  );
}

/** The picture of a listing on its pastel. A studio picture gives way to a full crate of the crop on hover, a farmer's photo stays. */
export function CropTile({ ad }: { ad: Pick<Ad, 'cropName'> & { images?: string[] } }) {
  const { tint, tile } = cropLook(ad.cropName);
  return (
    <span className="crop-tile" style={{ background: tint }}>
      {!ad.images?.[0] && tile && <img src={tile} width={720} height={900} loading="lazy" alt="" />}
      <CropPicture ad={ad} />
    </span>
  );
}

export const Skeletons = ({ count = 3, className }: { count?: number; className: string }) => (
  <div role="status" className={className}>
    <span className="sr-only">Loading</span>
    {Array.from({ length: count }, (_, i) => <div key={i} className="skeleton" />)}
  </div>
);

/** The browser's own dialog: it traps focus and closes with Escape by itself. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return (
    // Escape is the keyboard way to close, a click on the backdrop is the pointer way.
    <dialog
      ref={ref} className="dialog" aria-labelledby={heading}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
    >
      <div className="dialog-body">
        <header>
          <h2 id={heading}>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={20} /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

const TOAST_ICONS = { good: CircleCheck, bad: CircleAlert, info: Info };

export function Toasts() {
  const toasts = useSyncExternalStore(toastStore.subscribe, toastStore.get);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => {
        const Icon = TOAST_ICONS[t.kind];
        return (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            <Icon size={18} aria-hidden="true" />
            {t.link ? <Link to={t.link} onClick={() => toastStore.remove(t.id)}>{t.text}</Link> : <span>{t.text}</span>}
            <button type="button" aria-label="Dismiss" onClick={() => toastStore.remove(t.id)}><X size={16} /></button>
          </div>
        );
      })}
    </div>
  );
}
