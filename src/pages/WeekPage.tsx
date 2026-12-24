import { useMemo, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { NoSignal } from '../components/Signal';
import { ScheduleMissing } from '../components/schedule/bits';
import { useData } from '../data/DataProvider';
import { classesOnDay, useNow, useSchedule } from '../hooks/useSchedule';
import { cycleLetter, dayText } from '../lib/bells';
import { shortClassName } from '../lib/classNames';
import { addDays, bellTime, formatDate, isWeekend, parseISODate, startOfWeek, todayISO, toMinutes } from '../lib/dates';
import { isISODate, slotKind, slotName } from '../lib/schedule';
import { weekHeadline } from '../lib/week';
import type { ClassInfo, DayInfo, ISODate, SchoolSchedule } from '../types';
import './schedule.css';

interface DayProps {
  day: DayInfo;
  today: ISODate;
  schedule: SchoolSchedule;
  classes: ClassInfo[];
  clock: '12h' | '24h';
  /** minutes after midnight at the top of every column */
  from: number;
  /** when the school's usual day ends, so an early one can say when you're out */
  usualEnd: number;
}

function WeekDay({ day, today, schedule, classes, clock, from, usualEnd }: DayProps) {
  const meetings = useMemo(() => classesOnDay(day, classes), [day, classes]);
  const isToday = day.date === today;
  const date = parseISODate(day.date);
  const letter = cycleLetter(day, schedule) || String(date.getDate());
  const end = Math.max(0, ...day.slots.map((s) => toMinutes(s.end)));
  const early = day.isSchoolDay && end > 0 && end < usualEnd - 20;
  return (
    <section className={'wk-day' + (isToday ? ' is-today' : '')} aria-label={`${formatDate(day.date, { long: true })}${isToday ? ', today' : ''}`}>
      <Link className="wk-head" to={`/bells?d=${day.date}`} aria-label={`${date.toLocaleDateString(undefined, { weekday: 'long' })}, ${day.isSchoolDay ? dayText(day, schedule) : 'no school'}. Change the bells`}>
        <span className="wk-name">{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
        <span className="wk-letter">{day.isSchoolDay ? letter : '–'}</span>
      </Link>
      <ul className="wk-col">
        {!day.isSchoolDay && (
          <li className="wk-off">
            No school<span className="wk-why">{day.reason && day.reason !== 'No school' ? day.reason : ''}</span>
          </li>
        )}
        {meetings.map((m, i) => {
          const a = toMinutes(m.slot.start);
          const style = { '--at': a - from, '--len': toMinutes(m.slot.end) - a } as CSSProperties;
          const label = slotName(schedule, m.slot);
          const time = bellTime(m.slot.start, clock);
          return (
            <li key={`${m.slot.period}-${m.slot.start}-${i}`} className={'wk-slot' + (toMinutes(m.slot.end) - a < 52 ? ' is-short' : '')} style={style}>
              {m.cls ? (
                <Link className="wk-block" to={`/classes/${m.cls.id}`} aria-label={`${time}, ${m.cls.name}${m.room?.label ? `, ${m.room.label}` : ''}`}>
                  <strong className="wk-short">{shortClassName(m.cls.name)}</strong>
                  <strong className="wk-full">{m.cls.name}</strong>
                  <span>{m.room?.label}</span>
                  <span className="wk-time">{time}</span>
                </Link>
              ) : (
                <span className={'wk-block wk-empty' + (slotKind(schedule, m.slot) === 'class' ? ' wk-free' : '')}>{label}</span>
              )}
            </li>
          );
        })}
        {early && (
          <li className="wk-out" style={{ '--at': end - from } as CSSProperties}>
            Out at {bellTime(day.slots.reduce((x, s) => (s.end > x ? s.end : x), ''), clock)}
          </li>
        )}
      </ul>
    </section>
  );
}

export default function WeekPage() {
  const { profile, classes } = useData();
  const { schedule, loading, error, getDay } = useSchedule();
  const today = todayISO(useNow(60000));
  const [params, setParams] = useSearchParams();

  // on weekends "this week" is the coming one
  const thisWeek = isWeekend(today) ? addDays(startOfWeek(today), 7) : startOfWeek(today);
  const w = params.get('w');
  const start = isISODate(w) ? startOfWeek(w) : thisWeek;
  const go = (s: ISODate) => setParams(s === thisWeek ? {} : { w: s }, { replace: true });
  // Mon-Fri, plus Saturday/Sunday when they're school days (a make-up day), so the rotation reads right
  const days = [0, 1, 2, 3, 4, 5, 6]
    .map((i) => addDays(start, i))
    .filter((d, i) => i < 5 || getDay(d).isSchoolDay)
    .map(getDay);
  const [a, b] = [days[0].date, days[days.length - 1].date];
  const sameMonth = a.slice(0, 7) === b.slice(0, 7);
  const range = `${formatDate(a, { long: true, weekday: false })} to ${sameMonth ? parseISODate(b).getDate() : formatDate(b, { long: true, weekday: false })}`;

  if (!schedule) {
    return (
      <div className="page">
        <header className="top">
          <h1 className="top-title">Week</h1>
          <NoSignal />
        </header>
        <ScheduleMissing loading={loading} error={error} />
      </div>
    );
  }

  // every column shares one scale: the regular day, stretched if a day this week runs longer
  const regular = Object.values(schedule.bells[0]?.days ?? {}).flat();
  const all = [...regular, ...days.flatMap((d) => d.slots)].filter((s) => s.start && s.end);
  const from = all.length ? Math.min(...all.map((s) => toMinutes(s.start))) : 480;
  const to = all.length ? Math.max(...all.map((s) => toMinutes(s.end))) : 900;
  const usualEnd = regular.length ? Math.max(...regular.map((s) => toMinutes(s.end || '00:00'))) : to;

  return (
    <div className="page page-wide">
      <header className="top">
        <span>{range}</span>
        <span className="links" role="group" aria-label="Change week">
          <NoSignal />
          <button type="button" className="link" onClick={() => go(addDays(start, -7))}>
            Last week
          </button>
          {start !== thisWeek && (
            <button type="button" className="link" onClick={() => go(thisWeek)}>
              This week
            </button>
          )}
          <button type="button" className="link" onClick={() => go(addDays(start, 7))}>
            Next week
          </button>
        </span>
      </header>
      <h1 className="wk-title" aria-live="polite">
        {weekHeadline(days, schedule, profile.clock)}
      </h1>
      <div className="wk-grid" style={{ '--days': days.length, '--span': to - from } as CSSProperties}>
        {days.map((d) => (
          <WeekDay key={d.date} day={d} today={today} schedule={schedule} classes={classes} clock={profile.clock} from={from} usualEnd={usualEnd} />
        ))}
      </div>
      <p className="links">
        <Link to="/classes">Your classes</Link>
        <Link to="/schedule">Bell schedule</Link>
      </p>
    </div>
  );
}
