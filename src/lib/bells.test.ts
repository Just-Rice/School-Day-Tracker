import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DayOverride, ISODate, SchoolSchedule } from '../types';
import { bellKinds, describeBells, kindOfDay, withKind } from './bells';
import { resolveDay } from './schedule';

const load = (id: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../../public/schools/${id}/schedule.json`), 'utf8')) as SchoolSchedule;
const hsn = load('hsn');
const cms = load('cms');
const TUE = '2026-12-22'; // a regular B day at HSN
const EARLY = '2026-12-23'; // early dismissal on the calendar
const HOLIDAY = '2026-12-28';

const kindAfter = (s: SchoolSchedule, o: Record<ISODate, DayOverride>, d: ISODate) => kindOfDay(s, resolveDay(s, d, o));

describe('the four bell choices', () => {
  it('are offered only when the school has those bells', () => {
    expect(bellKinds(hsn)).toEqual(['regular', 'delay', 'early', 'off']);
    expect(bellKinds({ ...hsn, bells: hsn.bells.slice(0, 1) })).toEqual(['regular', 'off']);
  });

  it.each([['hsn', hsn], ['cms', cms]] as const)('each make the day what was picked at %s, on school days and days off', (_, s) => {
    for (const d of [TUE, EARLY, HOLIDAY]) for (const k of bellKinds(s)) expect([d, k, kindAfter(s, withKind(s, {}, d, k), d)]).toEqual([d, k, k]);
  });

  it('store nothing when the calendar already says the same', () => {
    expect(withKind(hsn, { [TUE]: { bell: 'delay' } }, TUE, 'regular')).toEqual({});
    expect(withKind(hsn, { [EARLY]: { noSchool: true } }, EARLY, 'early')).toEqual({});
    expect(withKind(hsn, { [HOLIDAY]: { noSchool: false } }, HOLIDAY, 'off')).toEqual({});
  });

  it('keep a letter day set by hand, and leave other dates alone', () => {
    const letter = hsn.cycle.days[0].id;
    const o = { [TUE]: { cycleDay: letter }, [EARLY]: { noSchool: true } };
    expect(withKind(hsn, o, TUE, 'delay')).toEqual({ [EARLY]: { noSchool: true }, [TUE]: { cycleDay: letter, bell: expect.any(String) } });
  });
});

describe('describeBells', () => {
  const say = (k: 'delay' | 'early' | 'off' | 'regular', today = TUE) => describeBells(hsn, withKind(hsn, {}, TUE, k), TUE, today, '12h', resolveDay(hsn, TUE, {}));

  it('leads with the bell that matters', () => {
    expect(say('delay')).toMatchObject({ big: '9:10', line: 'is the first bell, 90 minutes late' });
    expect(say('early').line).toBe('is the last bell today');
    expect(say('off')).toMatchObject({ big: 'No', title: 'Today is cleared' });
  });
  it('says tomorrow when the change is for tomorrow', () => {
    expect(say('delay', '2026-12-21').line).toBe('is the first bell tomorrow, 90 minutes late');
  });
});
