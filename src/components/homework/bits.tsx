// Small pieces shared by the homework pages.
import { useCallback, useId, useRef, useState, type ReactNode } from 'react';
import type { Assignment } from '../../types';
import { useData } from '../../data/DataProvider';
import { setDone } from '../../lib/homework';
import { useReceipt } from '../Receipt';

/** A large, round "done" checkbox (a real checkbox underneath, so it works with the keyboard). */
export function DoneCheck({ checked, onChange, label }: { checked: boolean; onChange: (done: boolean) => void; label: string }) {
  return (
    <label className="hw-check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span className="hw-check-box" aria-hidden>
        <svg viewBox="0 0 16 16" width="14" height="14">
          <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </label>
  );
}

/** A labelled group for controls that can't sit inside a <label> (segmented buttons, chips). */
export function FieldGroup({ label, hint, children, wide }: { label: ReactNode; hint?: ReactNode; children: ReactNode; wide?: boolean }) {
  const id = useId();
  return (
    <div className={'field' + (wide ? ' field-wide' : '')} role="group" aria-labelledby={id}>
      <span className="field-label" id={id}>
        {label}
      </span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

/** Segmented buttons for picking one of a few values. */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: readonly { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="segmented hw-segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Checks work off and back on, with a receipt either way. Remembers what was checked here, so a
 * list can keep showing it (checked, struck through) until the user leaves.
 */
export function useToggleDone() {
  const { assignments, saveAssignment } = useData();
  const say = useReceipt();
  const [pinned, setPinned] = useState<ReadonlySet<string>>(() => new Set());
  const latest = useRef(assignments);
  latest.current = assignments;
  const toggle = useCallback(
    async (a: Assignment, done: boolean) => {
      if (done) setPinned((prev) => new Set(prev).add(a.id));
      // only its status goes back and forth, whatever else has changed in the meantime
      const put = (v: boolean) => {
        const now = latest.current.find((x) => x.id === a.id) ?? a;
        return saveAssignment(v === (a.status === 'done') ? { ...now, status: a.status, completedAt: a.completedAt } : setDone(now, v));
      };
      try {
        await put(done);
      } catch {
        return; // the bar says it didn't save
      }
      const title = a.title.trim() || 'Untitled';
      const on = { title: `${title} is done`, detail: a.estimatedMinutes ? `${a.estimatedMinutes} minutes off your list` : 'Off your list' };
      const off = { title: `${title} is back`, detail: a.estimatedMinutes ? `${a.estimatedMinutes} minutes back on your list` : 'Back on your list' };
      say({ ...(done ? on : off), undo: () => put(!done), redo: () => put(done), undone: done ? off : on });
    },
    [saveAssignment, say],
  );
  const unpinAll = useCallback(() => setPinned(new Set()), []);
  return { pinned, toggle, unpinAll };
}
