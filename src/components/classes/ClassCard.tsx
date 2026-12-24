import { Link } from 'react-router-dom';
import type { ClassInfo, SchoolSchedule } from '../../types';
import { TERM_LABELS, meetingSummary } from '../../lib/classes';

/** A class in the list: its name, when it meets and with whom, and its room. */
export default function ClassCard({ cls, schedule, openCount }: { cls: ClassInfo; schedule: SchoolSchedule | null; openCount: number }) {
  const meta = [
    meetingSummary(cls, schedule) || 'No period yet',
    cls.teacher.name,
    cls.term && cls.term !== 'full' && TERM_LABELS[cls.term],
    openCount > 0 && `${openCount} due`,
    cls.archived && 'Archived',
  ].filter(Boolean);
  return (
    <Link to={`/classes/${cls.id}`} className="cls-row">
      <span className="cls-row-main">
        <strong>{cls.name || 'Untitled class'}</strong>
        <span className="muted">{meta.join(', ')}</span>
      </span>
      {cls.room.label && (
        <span className="cls-room">
          <span className="sr-only">Room </span>
          {cls.room.label}
        </span>
      )}
    </Link>
  );
}
