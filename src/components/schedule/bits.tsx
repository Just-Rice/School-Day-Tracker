// Small pieces shared by the Today, Week and Bell schedule pages.
import { Link } from 'react-router-dom';
import type { ClassRoom, SchoolId, SchoolSchedule } from '../../types';
import { Card, Spinner } from '../ui';
import { roomMapKey } from '../../lib/mapData';
import { slotKind, slotName, type Meeting } from '../../lib/schedule';

/** 'Room 214' for numbered rooms, otherwise the label as written ('Gym') */
export function roomText(room: ClassRoom | undefined): string {
  if (!room?.label) return '';
  return /^[A-Z]?\d/i.test(room.label) ? `Room ${room.label}` : room.label;
}

/**
 * '/map?from=…&to=…' when the destination is on the school's map and isn't where you already
 * are; from the entrance when where you are isn't on that map
 */
export function directionsPath(from: ClassRoom | undefined, to: ClassRoom | undefined, schoolId: SchoolId): string | null {
  const t = roomMapKey(to, schoolId);
  if (!t) return null;
  const f = roomMapKey(from, schoolId) ?? 'entrance';
  if (f === t) return null;
  return `/map?${new URLSearchParams({ from: f, to: t })}`;
}

/** what a timeline row is called: the class, or the slot ('Lunch', 'Period 4') */
export function meetingTitle(m: Meeting, schedule: SchoolSchedule | null): string {
  return m.cls?.name ?? slotName(schedule, m.slot);
}

/** lunch, homeroom and breaks (not class periods), when no class is in them */
export function isBreakLike(m: Meeting, schedule: SchoolSchedule | null): boolean {
  return !m.cls && slotKind(schedule, m.slot) !== 'class';
}

/** Shown instead of a schedule while it loads or when it couldn't be loaded. */
export function ScheduleMissing({ loading, error }: { loading: boolean; error: string | null }) {
  if (loading)
    return (
      <Card>
        <Spinner label="Loading the bell schedule…" />
      </Card>
    );
  return (
    <Card>
      <p role="alert">{error ?? 'There is no bell schedule yet.'}</p>
      <p>You can type in your school’s periods and times yourself. It takes a few minutes, once.</p>
      <p>
        <Link className="btn btn-primary" to="/schedule">
          Set up the bell schedule
        </Link>
      </p>
    </Card>
  );
}
