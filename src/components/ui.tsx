// Small shared UI primitives. Styling lives in styles.css; see the class names there.
import { useCallback, useEffect, useRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { useBlocker, type BlockerFunction } from 'react-router-dom';

export function Page({ title, subtitle, actions, children, wide }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children?: ReactNode; wide?: boolean }) {
  return (
    <div className={'page' + (wide ? ' page-wide' : '')}>
      <header className="page-head">
        <div>
          <h1>{title}</h1>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        {actions && <div className="page-actions">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export function Card({ title, actions, children, className, style }: { title?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <section className={'card' + (className ? ' ' + className : '')} style={style}>
      {(title || actions) && (
        <div className="card-head">
          {title && <h2>{title}</h2>}
          {actions && <div className="card-actions">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; small?: boolean };
export function Button({ variant = 'secondary', small, className, ...rest }: BtnProps) {
  return <button type="button" className={`btn btn-${variant}${small ? ' btn-sm' : ''}${className ? ' ' + className : ''}`} {...rest} />;
}

export function Field({ label, hint, children, wide }: { label: ReactNode; hint?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <label className={'field' + (wide ? ' field-wide' : '')}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

/** The screen's answer: one giant number (or word) and the line that finishes the sentence. */
export function Big({ n, children, size, as: Tag = 'h1' }: { n: ReactNode; children?: ReactNode; /** px at a 390px wide phone */ size?: number; as?: 'h1' | 'h2' }) {
  return (
    <Tag className="big" style={size ? ({ '--size': size } as CSSProperties) : undefined}>
      <span className="big-n">{n}</span>{' '}
      {children && <span className="big-line">{children}</span>}
    </Tag>
  );
}

export function EmptyState({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  );
}

export function Chip({ children, onClick, active, title }: { children: ReactNode; onClick?: () => void; active?: boolean; title?: string }) {
  if (onClick)
    return (
      <button type="button" className={'chip' + (active ? ' chip-active' : '')} onClick={onClick} aria-pressed={active} title={title}>
        {children}
      </button>
    );
  return (
    <span className="chip" title={title}>
      {children}
    </span>
  );
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="spinner" role="status">
      {label}
    </div>
  );
}

/** Accessible modal dialog using <dialog>. Closes on Escape and backdrop click. */
export function Modal({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close?.();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="modal"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="modal-body">
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="link" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </dialog>
  );
}

/**
 * For edit forms: while `dirty`, an in-app navigation away (a tab, a link, Back, swipe-back) is
 * held until the page answers it, so the page can ask "Discard changes?" while `blocked`, then
 * call proceed() or stay(). Closing or reloading the tab gets the browser's own prompt. Call
 * allowLeave() right before leaving on purpose (after saving or deleting).
 */
export function useUnsavedChanges(dirty: boolean) {
  // read when a navigation happens, which can be before an effect would have caught up
  const guard = useRef({ dirty, allowed: false });
  guard.current.dirty = dirty;
  const blocker = useBlocker(
    useCallback<BlockerFunction>(
      ({ currentLocation: from, nextLocation: to }) => guard.current.dirty && !guard.current.allowed && (from.pathname !== to.pathname || from.search !== to.search),
      [],
    ),
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (!guard.current.allowed) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  return {
    blocked: blocker.state === 'blocked',
    /** discard the changes and go where the user was going */
    proceed() {
      guard.current.allowed = true;
      if (blocker.state === 'blocked') blocker.proceed();
    },
    /** keep editing */
    stay() {
      if (blocker.state === 'blocked') blocker.reset();
    },
    allowLeave() {
      guard.current.allowed = true;
    },
  };
}

/**
 * Whether going back stays in the app. The router numbers this tab's history entries from 0, the
 * first page it opened in the app, so at 0 Back would leave the app (or do nothing in an
 * installed app); a replace keeps the number, so it still counts after onboarding's redirects.
 */
export function canGoBack(): boolean {
  const idx = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' && idx > 0;
}
