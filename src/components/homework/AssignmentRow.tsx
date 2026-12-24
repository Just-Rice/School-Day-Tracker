import { Link } from 'react-router-dom';
import type { Assignment, ClassInfo, ISODate } from '../../types';
import { formatTime, toISODate } from '../../lib/dates';
import { completedTime, isOverdue, relativeDue, subtaskProgress, typeInfo } from '../../lib/homework';
import { DoneCheck } from './bits';

export interface AssignmentRowProps {
  a: Assignment;
  cls?: ClassInfo;
  today: ISODate;
  nowMinutes: number;
  clock: '12h' | '24h';
  onToggle: (a: Assignment, done: boolean) => void;
  /** leave the class out (lists already grouped by class) */
  hideClass?: boolean;
  /** say when it's due (lists that aren't already about one day) */
  showDue?: boolean;
  /** show when it was finished instead of how long it takes */
  showCompleted?: boolean;
}

/** One assignment: tap the circle when it's done, tap the words to open it. */
export default function AssignmentRow({ a, cls, today, nowMinutes, clock, onToggle, hideClass, showDue, showCompleted }: AssignmentRowProps) {
  const done = a.status === 'done';
  const overdue = isOverdue(a, today, nowMinutes);
  const sub = subtaskProgress(a);
  const title = a.title.trim() || 'Untitled';
  const day = relativeDue(a.dueDate, today);
  const meta = [
    !hideClass && cls?.name,
    a.type !== 'homework' && typeInfo(a.type).label,
    a.priority === 'high' && !done && 'High priority',
    sub.total > 0 && `${sub.done} of ${sub.total} steps`,
    !overdue && (showDue ? `${day === 'Today' || day === 'Tomorrow' ? day.toLowerCase() : day}${a.dueTime ? ` at ${formatTime(a.dueTime, clock)}` : ''}` : a.dueTime && `by ${formatTime(a.dueTime, clock)}`),
  ].filter(Boolean) as string[];
  const text = meta.join(', ');

  return (
    <li className={'hw-row' + (done ? ' hw-is-done' : '')}>
      <DoneCheck checked={done} onChange={(v) => onToggle(a, v)} label={`Done: ${title}`} />
      <Link to={`/homework/${a.id}`} className="hw-row-link">
        <span className="hw-row-main">
          <span className="hw-title">{title}</span>
          <span className="hw-meta">
            {overdue && <strong className="hw-overdue">Was due {day === 'Today' ? `at ${formatTime(a.dueTime!, clock)}` : day === 'Yesterday' ? 'yesterday' : day}</strong>}
            {overdue && text && ', '}
            {text.charAt(0).toUpperCase() + text.slice(1)}
          </span>
        </span>
        <span className="hw-side">{showCompleted ? relativeDue(toISODate(new Date(completedTime(a))), today) : a.estimatedMinutes ? `${a.estimatedMinutes} min` : ''}</span>
      </Link>
    </li>
  );
}
