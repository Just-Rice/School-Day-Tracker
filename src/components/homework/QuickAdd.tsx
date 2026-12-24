import { useMemo, useRef, useState, type FormEvent } from 'react';
import type { ClassInfo, DayInfo, ISODate } from '../../types';
import { useData } from '../../data/DataProvider';
import { dayWord } from '../../lib/dates';
import { emptyAssignment, nextMeetingDate } from '../../lib/homework';
import { parseQuickAdd } from '../../lib/quickAdd';
import { useReceipt } from '../Receipt';
import { Button } from '../ui';

interface Props {
  classes: ClassInfo[];
  today: ISODate;
  getDay: (d: ISODate) => DayInfo;
  /** the class the list is filtered to, used when the line doesn't name one */
  classId?: string;
}

/**
 * One line: "Math worksheet, Wednesday". What it understood (class, date, time) shows underneath
 * as you type and can be corrected before Add.
 */
export default function QuickAdd({ classes, today, getDay, classId: within }: Props) {
  const { saveAssignment, deleteAssignment } = useData();
  const say = useReceipt();
  const active = useMemo(() => classes.filter((c) => !c.archived), [classes]);
  const [text, setText] = useState('');
  // corrections made by hand; they win over what the line says
  const [fix, setFix] = useState<{ classId?: string | null; dueDate?: ISODate; minutes?: string }>({});
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const read = useMemo(() => parseQuickAdd(text, classes, today, getDay), [text, classes, today, getDay]);
  const inList = within && active.some((c) => c.id === within) ? within : null;
  const classId = fix.classId !== undefined ? fix.classId : (read.classId ?? inList);
  const meeting = classId ? nextMeetingDate(classId, today, getDay, classes) : null;
  const due = fix.dueDate ?? (read.dated ? read.dueDate : (meeting ?? read.dueDate));
  const minutes = fix.minutes ?? (read.minutes ? String(read.minutes) : '');
  const cls = active.find((c) => c.id === classId);
  const ready = !!read.title && !busy;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    const n = Math.round(Number(minutes));
    const a = emptyAssignment({ title: read.title, classId, type: read.type, dueDate: due, ...(n > 0 && { estimatedMinutes: n }) });
    setBusy(true);
    try {
      await saveAssignment(a);
      setText('');
      setFix({});
      say({
        title: `${a.title} is on the list`,
        detail: `${cls ? `${cls.name}, d` : 'D'}ue ${dayWord(due, today)}`,
        undo: () => deleteAssignment(a.id),
        redo: () => saveAssignment(a),
        undone: { title: `${a.title} is off the list` },
      });
    } catch {
      // the line stays as typed; the bar says why it didn't save
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  }

  return (
    <form className="hw-quick" onSubmit={submit} aria-label="Add homework">
      <label className="sr-only" htmlFor="hw-quick-title">
        Add homework
      </label>
      <input
        id="hw-quick-title"
        ref={input}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (!e.target.value.trim()) setFix({});
        }}
        placeholder="Add: math worksheet, Wednesday"
        autoComplete="off"
        enterKeyHint="done"
        maxLength={200}
      />
      {text.trim() && (
        <div className="hw-quick-read">
          <label className="field hw-quick-class">
            <span className="field-label">Class</span>
            <select value={classId ?? ''} onChange={(e) => setFix((f) => ({ ...f, classId: e.target.value || null }))}>
              <option value="">No class</option>
              {active.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Due {dayWord(due, today)}</span>
            <input type="date" value={due} onChange={(e) => setFix((f) => ({ ...f, dueDate: e.target.value || undefined }))} required />
          </label>
          <label className="field">
            <span className="field-label">Minutes</span>
            <input type="number" inputMode="numeric" min={0} max={1440} step={5} value={minutes} placeholder="None" onChange={(e) => setFix((f) => ({ ...f, minutes: e.target.value }))} />
          </label>
          <Button type="submit" variant="primary" className="btn-big" disabled={!ready}>
            {read.title ? `Add ${read.title}` : 'Type what it is'}
          </Button>
        </div>
      )}
    </form>
  );
}
