// "Math worksheet, Wednesday, 20 min": reads one typed line into an assignment. Everything it
// guesses is shown and can be corrected before it's saved, so it guesses rather than asks.
import type { AssignmentType, ClassInfo, DayInfo, ISODate } from '../types';
import { classAliases } from './classNames';
import { addDays, daysBetween, startOfWeek, toISODate, weekday } from './dates';
import { defaultDueDate } from './homework';

export interface QuickAdd {
  title: string;
  classId: string | null;
  dueDate: ISODate;
  type: AssignmentType;
  minutes?: number;
  /** the date was typed, not assumed */
  dated: boolean;
}

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_RE = 'sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:s|nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_RE = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const LEAD = '(?:[,;]\\s*|\\s+|^)(?:(?:due|by|on|for)\\s+)*';

const TYPES: [AssignmentType, RegExp][] = [
  ['quiz', /\bquiz(zes)?\b/i],
  ['test', /\b(test|exam|midterm|final)\b/i],
  ['essay', /\b(essay|paper|draft)\b/i],
  ['project', /\b(project|presentation|poster)\b/i],
  ['lab', /\blab\b/i],
  ['reading', /\b(read|reading|chapters?)\b/i],
];

/** month and day (1-12, 1-31) in the school year around `today`; null when there's no such date */
function monthDay(today: ISODate, m: number, d: number): ISODate | null {
  const y = Number(today.slice(0, 4));
  const at = (year: number) => {
    const date = new Date(year, m - 1, d);
    return m >= 1 && m <= 12 && date.getMonth() === m - 1 && date.getDate() === d ? toISODate(date) : null;
  };
  const a = at(y);
  // '1/4' typed in December means next January
  return a && daysBetween(today, a) < -60 ? at(y + 1) : (a ?? at(y + 1));
}

function readDate(text: string, today: ISODate): { date: ISODate; at: number; len: number } | null {
  let best: { date: ISODate; at: number; len: number } | null = null;
  const take = (re: RegExp, read: (m: RegExpMatchArray) => ISODate | null) => {
    for (const m of text.matchAll(re)) {
      const date = read(m);
      if (date && (!best || m.index >= best.at)) best = { date, at: m.index, len: m[0].length };
    }
  };
  take(new RegExp(`${LEAD}(today|tonight|tomorrow|tmrw|tmr)\\b`, 'gi'), (m) => addDays(today, /^to(day|night)$/i.test(m[1]) ? 0 : 1));
  take(new RegExp(`${LEAD}(?:(next|this)\\s+)?(${DAY_RE})\\b\\.?`, 'gi'), (m) => {
    const word = m[2];
    const full = DAYS.includes(word.toLowerCase());
    // 'SAT practice' and 'sun diagram' aren't days: a short form counts after a comma, 'due', 'next' and such, or last
    const last = (m.index ?? 0) + m[0].length >= text.trimEnd().length;
    if (!full && (/^(SAT|SUN)$/.test(word) || !(last || m[1] || /[,;]|\b(due|by|on|for)\s/i.test(m[0])))) return null;
    const day = DAYS.findIndex((d) => d.startsWith(word.toLowerCase().slice(0, 3)));
    if (m[1]?.toLowerCase() === 'next') return addDays(startOfWeek(today), 7 + ((day + 6) % 7));
    return addDays(today, (day - weekday(today) + 7) % 7 || 7);
  });
  take(new RegExp(`${LEAD}(\\d{1,2})\\/(\\d{1,2})\\b(?!\\/)`, 'g'), (m) => monthDay(today, Number(m[1]), Number(m[2])));
  take(new RegExp(`${LEAD}(${MONTH_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'gi'), (m) => monthDay(today, MONTHS.indexOf(m[1].toLowerCase().slice(0, 3)) + 1, Number(m[2])));
  return best;
}

/** the one active class the text names; undefined when none, or when it could be several */
function readClass(text: string, classes: readonly ClassInfo[]): { cls: ClassInfo; alias: string } | undefined {
  const byAlias = new Map<string, ClassInfo[]>();
  for (const c of classes) if (!c.archived && c.name) for (const a of classAliases(c.name)) byAlias.set(a, [...(byAlias.get(a) ?? []), c]);
  const t = text.toLowerCase();
  for (const [alias, list] of [...byAlias].sort((a, b) => b[0].length - a[0].length)) {
    if (list.length > 1) continue;
    const i = t.indexOf(alias);
    if (i < 0) continue;
    const edge = (ch: string | undefined) => !ch || !/[\p{L}\p{N}]/u.test(ch);
    if (edge(t[i - 1]) && edge(t[i + alias.length])) return { cls: list[0], alias };
  }
  return undefined;
}

export function parseQuickAdd(input: string, classes: readonly ClassInfo[], today: ISODate, getDay: (d: ISODate) => DayInfo): QuickAdd {
  let text = input;
  const cut = (at: number, len: number) => (text = `${text.slice(0, at)} ${text.slice(at + len)}`);

  let minutes: number | undefined;
  const time = /(?:[,;]\s*|\s+)~?(\d+(?:\.\d+)?)\s?(m|mins?|minutes?|h|hrs?|hours?)\b\.?/i.exec(text);
  if (time) {
    const n = Number(time[1]) * (/^h/i.test(time[2]) ? 60 : 1);
    if (n > 0 && n <= 1440) {
      minutes = Math.round(n);
      cut(time.index, time[0].length);
    }
  }
  const date = readDate(text, today);
  if (date) cut(date.at, date.len);

  const found = readClass(text, classes);
  let title = text.replace(/\s+/g, ' ').replace(/\s+([,;.])/g, '$1');
  // 'AP Biology: read chapter 4' names the class; 'math worksheet' is the title
  if (found && new RegExp(`^\\s*${found.alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[:,-]\\s*\\S`, 'i').test(title)) title = title.replace(/^[^:,-]*[:,-]\s*/, '');
  title = title.replace(/^[\s,;:-]+|[\s,;:-]+$/g, '').replace(/\s+(due|by|on)$/i, '');
  title = title.charAt(0).toUpperCase() + title.slice(1);

  const classId = found?.cls.id ?? null;
  return {
    title,
    classId,
    dueDate: date?.date ?? defaultDueDate(classId, today, getDay, classes),
    type: TYPES.find(([, re]) => re.test(title))?.[0] ?? 'homework',
    minutes,
    dated: !!date,
  };
}
