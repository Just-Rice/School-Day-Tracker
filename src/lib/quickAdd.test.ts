import { describe, expect, it } from 'vitest';
import type { ClassInfo, DayInfo, ISODate } from '../types';
import { classAliases, shortClassName } from './classNames';
import { addDays, isWeekend } from './dates';
import { parseQuickAdd } from './quickAdd';

const cls = (id: string, name: string, period: string): ClassInfo => ({ id, name, periods: [period], teacher: { name: '' }, room: { label: '' }, term: 'full', color: '#123456', links: [], customFields: [], createdAt: 0, updatedAt: 0 });
const classes = [cls('alg', 'Algebra II', '1'), cls('bio', 'AP Biology', '2'), cls('hist', 'US History II', '3'), cls('cs', 'AP Comp Sci A', '4')];
const getDay = (date: ISODate): DayInfo =>
  isWeekend(date) ? { date, isSchoolDay: false, slots: [], notes: [] } : { date, isSchoolDay: true, slots: ['1', '2', '3', '4'].map((p, i) => ({ period: p, start: `0${8 + (i % 2)}:00`, end: `0${8 + (i % 2)}:50` })), notes: [] };
const TODAY = '2026-10-06'; // a Tuesday
const read = (s: string, list = classes, today = TODAY) => parseQuickAdd(s, list, today, getDay);

describe('parseQuickAdd', () => {
  it('fills in the class and the date from one line', () => {
    expect(read('Math worksheet, Wednesday')).toMatchObject({ title: 'Math worksheet', classId: 'alg', dueDate: '2026-10-07', type: 'homework', dated: true });
  });

  it('reads the ways people write a day', () => {
    const due = (s: string) => read('Vocab ' + s).dueDate;
    expect(due('tomorrow')).toBe('2026-10-07');
    expect(due('due tonight')).toBe('2026-10-06');
    expect(due('fri')).toBe('2026-10-09');
    expect(due('on Friday')).toBe('2026-10-09');
    // the same weekday as today is a week away
    expect(due('tuesday')).toBe('2026-10-13');
    expect(due('next friday')).toBe('2026-10-16');
    expect(due('10/21')).toBe('2026-10-21');
    expect(due('Oct 21st')).toBe('2026-10-21');
    // after New Year, still this school year
    expect(due('1/4')).toBe('2027-01-04');
    expect(due('january 4')).toBe('2027-01-04');
  });

  it("doesn't mistake other words for a date", () => {
    expect(read('SAT practice test')).toMatchObject({ title: 'SAT practice test', dated: false });
    expect(read('Study SAT')).toMatchObject({ title: 'Study SAT', dated: false });
    expect(read('Draw the sun cycle')).toMatchObject({ title: 'Draw the sun cycle', dated: false });
    expect(read('Problems 13/45').dated).toBe(false);
  });

  it('reads the time it takes', () => {
    expect(read('Bio quiz friday 20 min')).toMatchObject({ title: 'Bio quiz', classId: 'bio', minutes: 20, type: 'quiz', dueDate: '2026-10-09' });
    expect(read('History essay, 1.5 hours')).toMatchObject({ title: 'History essay', classId: 'hist', minutes: 90, type: 'essay' });
  });

  it("without a date uses the class's next meeting, or tomorrow", () => {
    const friday = '2026-10-09';
    expect(read('cs linked list lab', classes, friday)).toMatchObject({ classId: 'cs', dueDate: addDays(friday, 3), type: 'lab', dated: false });
    expect(read('Return library book', classes, friday)).toMatchObject({ classId: null, dueDate: addDays(friday, 1) });
  });

  it('takes a class name before a colon out of the title', () => {
    expect(read('AP Biology: read chapter 4')).toMatchObject({ title: 'Read chapter 4', classId: 'bio', type: 'reading' });
  });

  it('leaves the class open when it could be two', () => {
    const two = [...classes, cls('stat', 'AP Statistics', '5')];
    expect(read('math worksheet', two).classId).toBeNull();
    expect(read('stats worksheet', two).classId).toBe('stat');
  });

  it('ignores archived classes and survives an empty line', () => {
    expect(read('math worksheet', [{ ...classes[0], archived: true }]).classId).toBeNull();
    expect(read('  ')).toMatchObject({ title: '', classId: null });
  });
});

describe('class names', () => {
  it('shortens a class for a narrow column', () => {
    expect(['AP Biology', 'US History II', 'AP Comp Sci A', 'PE / Health', 'Marine Ecology', 'Honors'].map(shortClassName)).toEqual(['Bio', 'Hist', 'CS', 'PE', 'Marine', 'Honors']);
  });
  it('knows how people say a class', () => {
    expect(classAliases('Algebra II')).toEqual(expect.arrayContaining(['algebra ii', 'algebra', 'math']));
  });
});
