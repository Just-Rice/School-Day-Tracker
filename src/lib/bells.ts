// "The bells changed": the four things a school day can turn into, how they're said, and the day
// override each one writes. Pure, like the rest of lib/.
import type { Bell, DayInfo, DayOverride, ISODate, SchoolSchedule } from '../types';
import { bellTime, dayWord, toMinutes, weekday } from './dates';
import { cleanOverride, nextSchoolDay, resolveDay, slotKind, WEEKDAY_IDS } from './schedule';

export type BellKind = 'regular' | 'delay' | 'early' | 'off';
type Overrides = Record<ISODate, DayOverride>;

export const KIND_NAMES: Record<BellKind, string> = { regular: 'Regular', delay: 'Delay', early: 'Early out', off: 'No school' };

function bellFor(schedule: SchoolSchedule, kind: BellKind): Bell | undefined {
  const [regular, ...rest] = schedule.bells;
  if (kind === 'regular') return regular;
  if (kind === 'delay') return rest.find((b) => b.id === 'delay') ?? rest.find((b) => /delay|late (start|open)/i.test(b.name));
  if (kind === 'early') return rest.find((b) => b.id === 'early') ?? rest.find((b) => /early|half day/i.test(b.name));
  return undefined;
}

/** the choices this school has bells for, in the order they're shown */
export function bellKinds(schedule: SchoolSchedule): BellKind[] {
  return (['regular', 'delay', 'early', 'off'] as const).filter((k) => k === 'off' || bellFor(schedule, k));
}

/** which choice a day already is; undefined for another bell (a Z day) */
export function kindOfDay(schedule: SchoolSchedule, day: DayInfo): BellKind | undefined {
  if (!day.isSchoolDay) return 'off';
  return (['regular', 'delay', 'early'] as const).find((k) => bellFor(schedule, k)?.id === day.bell?.id && day.bell);
}

const without = (o: Overrides, date: ISODate): Overrides => Object.fromEntries(Object.entries(o).filter(([d]) => d !== date));

/**
 * The overrides with `date` changed to `kind`. A letter day the student set for that date stays;
 * nothing is stored when the school's own calendar already says the same.
 */
export function withKind(schedule: SchoolSchedule, overrides: Overrides, date: ISODate, kind: BellKind): Overrides {
  const others = without(overrides, date);
  const base = resolveDay(schedule, date, others);
  const prev = overrides[date];
  const next: DayOverride = {};
  if (prev?.school) next.school = prev.school;
  if (prev?.cycleDay) next.cycleDay = prev.cycleDay;
  if (kind === 'off') {
    if (base.isSchoolDay) next.noSchool = true;
  } else {
    const bell = bellFor(schedule, kind);
    // school on a day off: a make-up day
    if (!base.isSchoolDay) next.noSchool = false;
    if (bell && bell.id !== (base.bell ?? schedule.bells[0])?.id) next.bell = bell.id;
  }
  const clean = cleanOverride(next);
  if (!clean) return others;
  return { ...others, [date]: next.school ? { ...clean, school: next.school } : clean };
}

/** 'B day' (rotation), or 'Monday schedule' when a weekday school runs another weekday's day */
export function cycleText(day: DayInfo, schedule: SchoolSchedule | null): string {
  if (!day.cycleDay || !schedule) return '';
  if (schedule.cycle.mode === 'weekday') return day.cycleDay.id === WEEKDAY_IDS[weekday(day.date)] ? '' : `${day.cycleDay.name} schedule`;
  return day.cycleDay.name.replace(/\bDay\b/, 'day');
}

/** 'regular bells', 'delayed bells', 'early out', or the bell's own name */
export function bellText(day: DayInfo, schedule: SchoolSchedule): string {
  const k = kindOfDay(schedule, day);
  if (k === 'off') return 'no school';
  if (k === 'regular') return 'regular bells';
  if (k === 'delay') return 'delayed bells';
  if (k === 'early') return 'early out';
  return day.bell?.name ?? 'no bells';
}

/** 'B day, regular bells' */
export function dayText(day: DayInfo, schedule: SchoolSchedule): string {
  const s = [day.isSchoolDay ? cycleText(day, schedule) : '', bellText(day, schedule)].filter(Boolean).join(', ');
  return cap(s);
}

/** the letter on its own for a calendar column: 'B'; '1' for 'Day 1' */
export function cycleLetter(day: DayInfo, schedule: SchoolSchedule | null): string {
  if (!day.cycleDay || schedule?.cycle.mode !== 'rotation') return '';
  return day.cycleDay.name.replace(/\bday\b/i, '').trim() || day.cycleDay.id;
}

export interface BellSay {
  /** the giant number: the bell that matters most */
  big: string;
  line: string;
  /** the receipt: what changed, and what it means */
  title: string;
  detail?: string;
}

/** Everything the bells screen says about `date` under `overrides`. */
export function describeBells(schedule: SchoolSchedule, overrides: Overrides, date: ISODate, today: ISODate, clock: '12h' | '24h', before?: DayInfo): BellSay {
  const day = resolveDay(schedule, date, overrides);
  const kind = kindOfDay(schedule, day);
  const when = dayWord(date, today);
  const on = date === today ? '' : when === 'tomorrow' ? ' tomorrow' : ` on ${when}`;
  if (kind === 'off') {
    const next = nextSchoolDay((d) => resolveDay(schedule, d, overrides), date);
    const letter = next && schedule.cycle.mode === 'rotation' ? next.cycleDay?.name.replace(/\bDay\b/, 'day') : undefined;
    const nextWhen = next && dayWord(next.date, today);
    const reason = day.reason && !/^(no school|weekend)$/i.test(day.reason) ? `${day.reason}.` : 'Go back to sleep.';
    return {
      big: 'No',
      line: `school${on}. ${day.reason === 'Weekend' ? 'It’s the weekend.' : reason}`,
      title: `${cap(when)} is cleared`,
      detail: next && (letter ? `${cap(nextWhen!)} is ${before?.cycleDay && before.cycleDay.id === next.cycleDay?.id ? 'now ' : ''}the ${letter}` : next.slots[0] && `The next bell is ${nextWhen} at ${bellTime(next.slots[0].start, clock)}`),
    };
  }
  const first = day.slots[0];
  const last = day.slots.reduce((a, s) => (!a || s.end > a.end ? s : a), first);
  if (!first) return { big: '0', line: `bell times for ${day.cycleDay?.name ?? when}`, title: 'No bell times for this day' };
  const a = bellTime(first.start, clock);
  const z = bellTime(last.end, clock);
  const classes = day.slots.filter((s) => slotKind(schedule, s) === 'class').length;
  if (kind === 'delay') {
    const regular = schedule.bells[0]?.days;
    const usual = (regular?.[day.cycleDay?.id ?? '*'] ?? regular?.['*'])?.[0];
    const late = usual ? toMinutes(first.start) - toMinutes(usual.start) : 0;
    return {
      big: a,
      line: `is the first bell${on}${late > 0 ? `, ${late} minutes late` : ''}`,
      title: `All ${day.slots.length} blocks moved`,
      detail: `First bell ${a}, last bell ${z}`,
    };
  }
  if (kind === 'early') {
    const hadLunch = !before || before.slots.some((s) => slotKind(schedule, s) === 'lunch');
    const lunch = day.slots.some((s) => slotKind(schedule, s) === 'lunch');
    return {
      big: z,
      line: `is the last bell${on || ' today'}`,
      title: hadLunch && !lunch && schedule.periods.some((p) => p.kind === 'lunch') ? `Lunch is gone, ${classes} classes stay` : `Out at ${z}`,
      detail: hadLunch && !lunch && schedule.periods.some((p) => p.kind === 'lunch') ? `You’re out at ${z}` : `All ${classes} classes, just shorter`,
    };
  }
  if (kind === 'regular') return { big: a, line: `is the first bell${on}, as usual`, title: 'Regular bells again', detail: `First bell ${a}, last bell ${z}` };
  return { big: a, line: `is the first bell${on}. ${day.bell?.name}.`, title: day.bell?.name ?? 'Bells changed', detail: `First bell ${a}, last bell ${z}` };
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
