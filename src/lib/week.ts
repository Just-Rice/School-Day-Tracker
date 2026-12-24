// The one sentence at the top of a week: what's different about it.
import type { DayInfo, SchoolSchedule } from '../types';
import { kindOfDay } from './bells';
import { bellTime, weekdayName } from './dates';

/** 'Winter recess' -> 'winter recess' mid-sentence; names ('Labor Day', 'NJEA Convention') stay */
export function midSentence(s: string): string {
  const [a, b] = s.split(' ');
  return b && /^[a-z]/.test(b) && /^[A-Z][a-z]+$/.test(a) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

const join = (xs: string[]) => (xs.length < 3 ? xs.join(' and ') : `${xs[0]} to ${xs[xs.length - 1]}`);

/** 'Out at 12:05 on Wednesday, then winter recess' */
export function weekHeadline(days: DayInfo[], schedule: SchoolSchedule, clock: '12h' | '24h'): string {
  const school = days.filter((d) => d.isSchoolDay);
  if (school.length === 0) {
    const reason = days.find((d) => d.reason && d.reason !== 'Weekend')?.reason;
    return `No school all week${reason && reason !== 'No school' ? `: ${midSentence(reason)}` : ''}`;
  }
  const parts: string[] = [];
  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    const on = weekdayName(d.date);
    if (!d.isSchoolDay) {
      if (d.reason === 'Weekend') continue;
      const run = [d];
      while (days[i + 1] && !days[i + 1].isSchoolDay && days[i + 1].reason === d.reason) run.push(days[++i]);
      const toEnd = i === days.length - 1 && run.length > 1;
      const named = d.reason && d.reason !== 'No school' ? midSentence(d.reason.replace(/\s*\(.*\)$/, '')) : '';
      if (toEnd && named && parts.length) parts.push(named);
      else parts.push(`no school ${join(run.map((x) => weekdayName(x.date)))}${named ? ` (${named})` : ''}`);
      continue;
    }
    const kind = kindOfDay(schedule, d);
    if (kind === 'early') parts.push(`out at ${bellTime(d.slots.reduce((a, s) => (s.end > a ? s.end : a), ''), clock)} on ${on}`);
    else if (kind === 'delay' && d.slots[0]) parts.push(`first bell ${bellTime(d.slots[0].start, clock)} on ${on}`);
    else if (kind === undefined && d.bell) parts.push(`${d.bell.name.replace(/\s*\(.*\)$/, '')} on ${on}`);
  }
  if (!parts.length) return `${school.length} full ${school.length === 1 ? 'day' : 'days'} of school`;
  const s = parts.join(', then ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
