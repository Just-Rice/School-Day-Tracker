// "The bells changed": one tap says what kind of day it is, the day re-lists at once, and the
// receipt bar says what that means and takes it back.
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import DayLine from '../components/schedule/DayLine';
import { ScheduleMissing } from '../components/schedule/bits';
import { useReceipt } from '../components/Receipt';
import { Big } from '../components/ui';
import { useData } from '../data/DataProvider';
import { classesOnDay, useNow, useSchedule } from '../hooks/useSchedule';
import { bellKinds, cycleText, describeBells, KIND_NAMES, kindOfDay, withKind, type BellKind } from '../lib/bells';
import { bellTime, dayWord, formatDate, todayISO } from '../lib/dates';
import { isISODate, nextSchoolDay, overridesFor } from '../lib/schedule';
import type { DayOverride, ISODate } from '../types';
import './schedule.css';

export default function BellsPage() {
  const { profile, classes, saveProfile } = useData();
  const { schedule, loading, error, getDay } = useSchedule();
  const [params] = useSearchParams();
  const say = useReceipt();
  const today = todayISO(useNow(30000));
  const asked = params.get('d');
  const date = isISODate(asked) ? asked : today;
  const clock = profile.clock;
  // this school's day changes; those kept from another school (before switching) are left alone
  const overrides = useMemo(() => overridesFor(profile.dayOverrides, profile.schoolId), [profile.dayOverrides, profile.schoolId]);
  const day = getDay(date);
  const meetings = useMemo(() => classesOnDay(day, classes), [day, classes]);

  const head = (
    <header className="top">
      <span>{formatDate(date, { long: true })}</span>
      {schedule && <span className="accent">{day.isSchoolDay ? cycleText(day, schedule) : ''}</span>}
    </header>
  );
  if (!schedule) {
    return (
      <div className="page">
        {head}
        <ScheduleMissing loading={loading} error={error} />
      </div>
    );
  }

  const kind = kindOfDay(schedule, day);
  const words = describeBells(schedule, overrides, date, today, clock);

  const write = (o: Record<ISODate, DayOverride>) => {
    const kept = Object.fromEntries(Object.entries(profile.dayOverrides).filter(([d]) => !(d in overrides)));
    return saveProfile({ dayOverrides: { ...kept, ...o } });
  };
  const pick = async (k: BellKind) => {
    if (k === kind) return;
    const next = withKind(schedule, overrides, date, k);
    const after = describeBells(schedule, next, date, today, clock, day);
    const back = describeBells(schedule, overrides, date, today, clock);
    try {
      await write(next);
    } catch {
      return; // the bar says it didn't save
    }
    say({ title: after.title, detail: after.detail, undo: () => write(overrides), redo: () => write(next), undone: { title: back.title, detail: back.detail } });
  };

  const upcoming = day.isSchoolDay ? undefined : nextSchoolDay(getDay, date);
  const first = upcoming && classesOnDay(upcoming, classes)[0];
  const out = upcoming?.slots.at(-1)?.end;
  return (
    <div className="page page-wide">
      <div className="split">
        <div className="stack bells">
          {head}
          <Big n={words.big} size={112}>
            {words.line}
          </Big>
          <div className="bells-kinds" role="group" aria-label={`Bells ${date === today ? 'today' : `on ${formatDate(date)}`}`}>
            {bellKinds(schedule).map((k) => (
              <button key={k} type="button" aria-pressed={k === kind} onClick={() => void pick(k)}>
                {KIND_NAMES[k]}
              </button>
            ))}
          </div>
        </div>
        <div className="stack">
          {day.isSchoolDay ? (
            <DayLine meetings={meetings} schedule={schedule} clock={clock} schoolId={profile.schoolId} classes={classes} compact />
          ) : (
            <p className="bells-off">
              Nothing to be late for.
              {upcoming && first && out && (
                <>
                  {' '}
                  {cap(dayWord(upcoming.date, today))} is {schedule.cycle.mode === 'rotation' && upcoming.cycleDay ? `the ${cycleText(upcoming, schedule)}` : 'the next school day'}: {first.cls?.name ?? 'first bell'} at{' '}
                  {bellTime(first.slot.start, clock)}
                  {first.room?.label && ` in ${first.room.label}`}, out at {bellTime(out, clock)}.
                </>
              )}
            </p>
          )}
          <p className="links">
            <Link to="/">Back to Today</Link>
            <Link to="/schedule">Another date or letter day</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
