import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import type { ClassInfo, SchoolId, SchoolSchedule } from '../../types';
import { bellTime, toMinutes } from '../../lib/dates';
import { slotKind, slotName, slotProgress, type Meeting } from '../../lib/schedule';
import { directionsPath, meetingTitle } from './bits';

interface Props {
  meetings: Meeting[];
  schedule: SchoolSchedule;
  clock: '12h' | '24h';
  schoolId: SchoolId;
  /** minutes after midnight when this is today: the line fills up to now */
  minutes?: number;
  current?: Meeting;
  classes: ClassInfo[];
  /** shorter rows, where the line isn't the point of the screen */
  compact?: boolean;
}

/**
 * The day as one line, about a pixel a minute, filling as time passes. A row opens its class; its
 * room opens the walk there. A period nobody has filled in offers to add the class.
 */
export default function DayLine({ meetings, schedule, clock, schoolId, minutes, current, classes, compact }: Props) {
  const taken = new Set(classes.filter((c) => !c.archived).flatMap((c) => c.periods ?? []));
  return (
    <ol className={'line' + (compact ? ' line-compact' : '')}>
      {meetings.map((m, i) => {
        const { slot, cls, room } = m;
        const done = minutes === undefined ? 0 : slotProgress(slot, minutes);
        const now = m === current;
        const prev = meetings[i - 1];
        const gap = prev ? Math.min(12, Math.max(2, toMinutes(slot.start) - toMinutes(prev.slot.end))) : 0;
        const style = { '--min': Math.max(26, toMinutes(slot.end) - toMinutes(slot.start)), '--gap': gap, '--done': done } as CSSProperties;
        const before = meetings.slice(0, i).reverse().find((x) => x.cls);
        const walk = cls && room ? directionsPath(before?.room, room, schoolId) : null;
        const empty = !cls && slotKind(schedule, slot) === 'class' && !taken.has(slot.period);
        const title = meetingTitle(m, schedule);
        return (
          <li key={`${slot.period}-${slot.start}-${i}`} className={'line-row' + (now ? ' is-now' : done === 1 ? ' is-past' : '')} style={style} aria-current={now ? 'time' : undefined}>
            <span className="line-bar" aria-hidden />
            <time className="line-time" dateTime={slot.start}>
              {bellTime(slot.start, clock)}
            </time>
            {cls ? (
              <Link className="line-name" to={`/classes/${cls.id}`}>
                {title}
              </Link>
            ) : (
              <span className="line-name">{title}</span>
            )}
            {walk ? (
              <Link className="line-room" to={walk} aria-label={`Walk to ${room!.label}`}>
                {room!.label}
              </Link>
            ) : empty ? (
              <Link className="line-room line-add" to={`/classes/new?period=${encodeURIComponent(slot.period)}`} aria-label={`Add your ${slotName(schedule, slot)} class`}>
                Add
              </Link>
            ) : (
              room?.label && <span className="line-room">{room.label}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
