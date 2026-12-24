// Today answers one question: how long until something changes. The number is the answer, the
// line says what it's about, and the day fills beside it.
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Big } from '../components/ui';
import { NoSignal } from '../components/Signal';
import BetweenBells from '../components/schedule/BetweenBells';
import DayLine from '../components/schedule/DayLine';
import { meetingTitle, ScheduleMissing } from '../components/schedule/bits';
import { useData } from '../data/DataProvider';
import { classesOnDay, useNow, useSchedule, type Meeting } from '../hooks/useSchedule';
import { dayText } from '../lib/bells';
import { bellTime, dayWord, daysBetween, formatDate, fromMinutes, hoursMinutes, minutesNow, todayISO, toMinutes } from '../lib/dates';
import { workload } from '../lib/homework';
import { currentAndNext, nextSchoolDay, slotKind, slotName } from '../lib/schedule';
import type { DayInfo, SchoolSchedule } from '../types';
import './schedule.css';

/** a longer gap than this between two bells isn't a walk to class */
const PASSING_MAX = 20;

const plural = (n: number, one: string, many = one + 's') => (n === 1 ? one : many);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const inRoom = (m: Meeting) => (m.cls && m.room?.label ? ` in ${m.room.label}` : '');

/** '23' and 'minutes left', or '1:40' and 'hours left' */
function span(minutes: number): { n: string; unit: string } {
  const m = Math.max(1, Math.ceil(minutes));
  return m >= 100 ? { n: hoursMinutes(m), unit: 'hours' } : { n: String(m), unit: plural(m, 'minute') };
}

/** notes the calendar has for a day, without the ones the day type already says */
function DayNotes({ day }: { day: DayInfo }) {
  const notes = day.notes.filter((n) => n !== day.bell?.name);
  return notes.length ? <p className="big-note">{notes.flatMap((n) => n.split(' · ')).join('. ')}</p> : null;
}

export default function TodayPage() {
  const { profile, classes, assignments } = useData();
  const { schedule, loading, error, getDay } = useSchedule();
  const now = useNow(5000);
  const [wholeDay, setWholeDay] = useState<string | null>(null);
  const today = todayISO(now);
  const minutes = minutesNow(now);
  const clock = profile.clock;

  const day = getDay(today);
  const meetings = useMemo(() => classesOnDay(day, classes), [day, classes]);
  const upcoming = useMemo(() => {
    const d = schedule && nextSchoolDay(getDay, today);
    return d ? { day: d, meetings: classesOnDay(d, classes) } : undefined;
  }, [schedule, getDay, today, classes]);
  const load = useMemo(() => workload(assignments, today, getDay), [assignments, today, getDay]);

  const st = currentAndNext(day, minutes);
  const bySlot = (s = st.current) => meetings.find((m) => m.slot === s);
  const current = st.current && bySlot();
  const next = st.next && bySlot(st.next);

  if (st.state === 'passing' && next && schedule && st.minutesUntilNext! <= PASSING_MAX && wholeDay !== next.slot.start && classes.some((c) => !c.archived)) {
    return (
      <BetweenBells
        next={next}
        then={next.cls ? undefined : meetings.find((m) => m.cls && m.slot.start > next.slot.start)}
        from={[...meetings].reverse().find((m) => m.cls && toMinutes(m.slot.end) <= minutes)?.room}
        minutesUntil={st.minutesUntilNext!}
        clockNow={bellTime(fromMinutes(Math.floor(minutes)), clock)}
        clock={clock}
        schedule={schedule}
        schoolId={profile.schoolId}
        onWholeDay={() => setWholeDay(next.slot.start)}
      />
    );
  }

  const header = (shown: DayInfo | null) => (
    <>
      <header className="top">
        <span>{formatDate(today, { long: true })}</span>
        <span className="links">
          <NoSignal />
          <Link to="/settings">Settings</Link>
        </span>
      </header>
      {shown && schedule && (
        <p className="day-type">
          <Link to={shown.date === today ? '/bells' : `/bells?d=${shown.date}`}>
            {shown.date === today ? dayText(shown, schedule) : `${cap(dayWord(shown.date, today))}: ${dayText(shown, schedule)}`}
          </Link>
        </p>
      )}
    </>
  );

  if (!schedule) {
    return (
      <div className="page">
        {header(null)}
        <ScheduleMissing loading={loading} error={error} />
      </div>
    );
  }

  const active = classes.filter((c) => !c.archived);
  // after the last bell and on days off, the next school day is the useful one
  const later = !day.isSchoolDay || (st.state === 'after' && day.slots.length > 0);
  const shown = later ? upcoming : { day, meetings };

  let big: ReactNode;
  let action: ReactNode = null;
  if (active.length === 0 && shown?.day.slots.length) {
    const total = schedule.periods.filter((p) => (p.kind ?? 'class') === 'class').length;
    const nowIn = !later && current && slotKind(schedule, current.slot) === 'class' ? current.slot : undefined;
    const first = shown.day.slots.find((s) => slotKind(schedule, s) === 'class');
    const pick = nowIn ?? first;
    big = <Big n="0">of {total} classes. The bells are in.</Big>;
    action = pick && (
      <Link className="btn btn-primary btn-big" to={`/classes/new?period=${encodeURIComponent(pick.period)}`}>
        {nowIn ? 'Add the class you’re in now' : `Add your ${slotName(schedule, pick)} class`}
      </Link>
    );
  } else if (later) {
    big = !upcoming ? (
      <Big n="0">school days left on this calendar. Enjoy it.</Big>
    ) : day.isSchoolDay ? (
      <AfterSchool upcoming={upcoming} today={today} clock={clock} schedule={schedule} />
    ) : (
      <Big n={daysBetween(today, upcoming.day.date)}>
        {plural(daysBetween(today, upcoming.day.date), 'day')} until school. {day.reason === 'Weekend' ? 'It’s the weekend.' : `${day.reason}.`}
      </Big>
    );
  } else if (day.slots.length === 0) {
    big = <Big n="0">bell times for {day.cycleDay?.name ?? 'today'}</Big>;
    action = (
      <Link className="btn btn-primary btn-big" to="/schedule">
        Add the bell times
      </Link>
    );
  } else if (st.current && current) {
    const { n, unit } = span(st.minutesLeft!);
    big = (
      <Big n={n}>
        {unit} left in {meetingTitle(current, schedule)}
      </Big>
    );
  } else {
    const first = st.state === 'before' ? (meetings.find((m) => m.cls) ?? next!) : next!;
    const until = toMinutes(first.slot.start) - minutes;
    const name = meetingTitle(first, schedule);
    if (until > 99)
      big = (
        <Big n={bellTime(first.slot.start, clock)}>
          {name} is first{inRoom(first)}
        </Big>
      );
    else {
      const { n, unit } = span(until);
      big = (
        <Big n={n}>
          {unit} until {name}
          {inRoom(first)}
        </Big>
      );
    }
  }

  const left = load.due.length;
  const by = dayWord(load.until, today);
  return (
    <div className="page page-wide">
      <div className="split">
        <div>
          {header(shown?.day ?? null)}
          {big}
          {shown && <DayNotes day={shown.day} />}
        </div>
        <div className="today-day">
          {shown && shown.meetings.length > 0 && (
            <DayLine meetings={shown.meetings} schedule={schedule} clock={clock} schoolId={profile.schoolId} classes={classes} minutes={later ? undefined : minutes} current={current} />
          )}
          {action}
          {assignments.length > 0 && (
            <p className="today-homework">
              <Link to="/homework">{left === 0 ? `No homework left for ${by}` : load.minutes !== null ? `${hoursMinutes(load.minutes)} of homework left for ${by}` : `${left} ${plural(left, 'assignment')} left for ${by}`}</Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function AfterSchool({ upcoming: { day, meetings }, today, clock, schedule }: { upcoming: { day: DayInfo; meetings: Meeting[] }; today: string; clock: '12h' | '24h'; schedule: SchoolSchedule }) {
  const when = cap(dayWord(day.date, today));
  const first = meetings.find((m) => m.cls) ?? meetings[0];
  if (!first) return <Big n="Out">School’s out. {when} is the next school day.</Big>;
  return (
    <Big n={bellTime(first.slot.start, clock)}>
      School’s out. {when} starts with {meetingTitle(first, schedule)}
      {inRoom(first)}.
    </Big>
  );
}
