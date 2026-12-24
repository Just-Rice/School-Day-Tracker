// The main screens with the real data layer (saved in this browser) and the real HSN bells:
// what each change says, that Undo takes it back, and what shows when a save or the signal fails.
import fs from 'node:fs';
import path from 'node:path';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, createRoutesFromElements, Route, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Assignment, ClassInfo, Profile, SchoolSchedule } from '../types';

const read = (f: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../public/schools', f), 'utf8'));
vi.mock('../schools', async (load) => ({
  ...(await load<typeof import('../schools')>()),
  loadSchoolSchedule: async (id: string) => read(`${id}/schedule.json`) as SchoolSchedule,
  loadSchoolMap: async (id: string) => read(`${id}/map.json`),
}));

const NAMES = ['AP Biology', 'Algebra II', 'US History II', 'English III'];
const ROOMS = ['A101', '214', 'A104', 'A107'];
const CLASSES: ClassInfo[] = NAMES.map((name, i) => ({
  id: `c${i + 1}`, name, periods: [String(i + 1)], room: { label: ROOMS[i], mapKey: ROOMS[i], mapSchool: 'hsn' }, teacher: { name: 'Ms. Lee' },
  term: 'full', color: '#2e7d32', icon: '🧬', links: [], customFields: [], createdAt: 1, updatedAt: 1,
}));
const hw = (id: string, title: string, dueDate: string, classId: string | null, estimatedMinutes?: number): Assignment => ({
  id, title, dueDate, classId, estimatedMinutes, type: 'homework', priority: 'medium', status: 'todo', links: [], subtasks: [], createdAt: 1, updatedAt: 1,
});
const HOMEWORK = [hw('h1', 'Problem set 7.3', '2026-12-23', 'c2', 35), hw('h2', 'Essay draft', '2026-12-23', 'c4', 40), hw('h3', 'Vocab list', '2027-01-04', null)];

const KEY = 'sdt:v1:local:';
const saved = <T,>(k: string) => JSON.parse(localStorage.getItem(KEY + k) ?? 'null') as T;

/** opens the app on Tuesday, December 22, 2026 (a B day) */
async function open(route: string, time: string, { classes = CLASSES, homework = HOMEWORK }: { classes?: ClassInfo[]; homework?: Assignment[] } = {}) {
  vi.setSystemTime(new Date(`2026-12-22T${time}:00`));
  const profile: Profile = { schoolId: 'hsn', theme: 'light', clock: '12h', dayOverrides: {}, onboarded: true };
  localStorage.setItem(KEY + 'profile', JSON.stringify(profile));
  localStorage.setItem(KEY + 'classes', JSON.stringify(classes));
  localStorage.setItem(KEY + 'assignments', JSON.stringify(homework));
  vi.resetModules();
  const [{ AuthProvider }, { DataProvider }, { ReceiptProvider }, { default: Layout }, Today, Bells, Signal, Classes, ClassPage, Homework] = await Promise.all([
    import('../auth/AuthProvider'), import('../data/DataProvider'), import('../components/Receipt'), import('../components/Layout'),
    import('./TodayPage'), import('./BellsPage'), import('./SignalPage'), import('./ClassesPage'), import('./ClassDetailPage'), import('./HomeworkPage'),
  ]);
  const router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<Layout />}>
        <Route index element={<Today.default />} />
        <Route path="bells" element={<Bells.default />} />
        <Route path="signal" element={<Signal.default />} />
        <Route path="classes" element={<Classes.default />} />
        <Route path="classes/:id" element={<ClassPage.default />} />
        <Route path="homework" element={<Homework.default />} />
      </Route>,
    ),
    { initialEntries: [route] },
  );
  render(
    <AuthProvider>
      <DataProvider>
        <ReceiptProvider>
          <RouterProvider router={router} />
        </ReceiptProvider>
      </DataProvider>
    </AuthProvider>,
  );
  return router;
}

const click = (name: string | RegExp) => act(async () => fireEvent.click(screen.getByRole('button', { name })));
const bar = () => document.querySelector('.receipt')!;
const big = async () => (await screen.findByRole('heading', { level: 1 })).textContent;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Today', () => {
  it('shows the minutes left, and no emoji or class color', async () => {
    await open('/', '10:20');
    await screen.findByText('AP Biology');
    expect(await big()).toBe('30 minutes left in AP Biology');
    expect(document.body.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(document.body.innerHTML).not.toContain('#2e7d32');
  });

  it('turns into the way to the next room between bells, and back to the day on request', async () => {
    await open('/', '08:42');
    expect(await screen.findByText('Next, English III')).toBeInTheDocument();
    expect(await big()).toMatch(/^A107 /);
    expect(document.documentElement.dataset.screen).toBe('bell');
    // the walk itself is timed by the route
    expect(await screen.findByText(/The bell is in 3/)).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: /from Room A104 to Room A107/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start walking' })).toHaveAttribute('href', '/map?from=A104&to=A107');
    await click('See the whole day');
    expect(document.documentElement.dataset.screen).toBeUndefined();
    expect(await big()).toBe('3 minutes until English III in A107');
  });

  it('starts at 0 classes, with Add beside every period', async () => {
    await open('/', '10:20', { classes: [], homework: [] });
    await screen.findByText('Period 1');
    expect(await big()).toBe('0 of 8 classes. The bells are in.');
    expect(screen.getByRole('link', { name: 'Add the class you’re in now' })).toHaveAttribute('href', '/classes/new?period=1');
    expect(screen.getAllByText('Add')).toHaveLength(6);
  });
});

describe('The bells changed', () => {
  it('re-lists the day from one tap, and Undo puts it back', async () => {
    await open('/bells', '06:30');
    const choices = await screen.findByRole('group', { name: 'Bells today' });
    expect(within(choices).getAllByRole('button').map((b) => b.textContent)).toEqual(['Regular', 'Delay', 'Early out', 'No school']);
    expect(await big()).toBe('7:40 is the first bell, as usual');

    await click('Delay');
    expect(await big()).toMatch(/^9:10 is the first bell/);
    expect(bar()).toHaveTextContent('First bell 9:10');
    expect(saved<Profile>('profile').dayOverrides).toHaveProperty('2026-12-22');

    await click('Undo');
    expect(await big()).toMatch(/^7:40 /);
    expect(saved<Profile>('profile').dayOverrides).toEqual({});
    await click('Redo');
    expect(await big()).toMatch(/^9:10 /);

    await click('No school');
    expect(await big()).toMatch(/^No school/);
    await click('Regular');
    expect(saved<Profile>('profile').dayOverrides).toEqual({});
  });
});

describe('Homework', () => {
  it('counts down as things get done, and Undo brings them back', async () => {
    await open('/homework', '16:00');
    expect(await screen.findByText(/After break, Monday, January 4/)).toBeInTheDocument();
    expect(await big()).toBe('1:15 left to do for tomorrow');
    await act(async () => fireEvent.click(screen.getByLabelText('Done: Problem set 7.3')));
    expect(await big()).toBe('0:40 left to do for tomorrow');
    expect(bar()).toHaveTextContent('Problem set 7.3 is done35 minutes off your list');
    await click('Undo');
    expect(await big()).toBe('1:15 left to do for tomorrow');
    expect(saved<Assignment[]>('assignments').find((a) => a.id === 'h1')).toMatchObject({ status: 'todo' });
  });

  it('counts assignments when one has no time, and says so when you are free', async () => {
    await open('/homework', '16:00', { homework: [hw('a', 'Reading', '2026-12-23', null), hw('b', 'Quiz', '2026-12-23', null, 10)] });
    await screen.findByText('Reading');
    expect(await big()).toBe('2 left to do for tomorrow');
    await act(async () => fireEvent.click(screen.getByLabelText('Done: Reading')));
    await act(async () => fireEvent.click(screen.getByLabelText('Done: Quiz')));
    expect(await big()).toBe('Done Close the laptop. You are free.');
  });

  it('adds from one line, with the class and date open to correction first', async () => {
    await open('/homework', '16:00');
    fireEvent.change(await screen.findByLabelText('Add homework', { selector: 'input' }), { target: { value: 'Algebra worksheet, Wednesday 20 min' } });
    expect(screen.getByLabelText('Class')).toHaveValue('c2');
    expect(screen.getByLabelText('Due tomorrow')).toHaveValue('2026-12-23');
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'c1' } });
    await click('Add Algebra worksheet');
    expect(saved<Assignment[]>('assignments').at(-1)).toMatchObject({ title: 'Algebra worksheet', classId: 'c1', dueDate: '2026-12-23', estimatedMinutes: 20 });
    expect(bar()).toHaveTextContent('Algebra worksheet is on the listAP Biology, due tomorrow');
    await click('Undo');
    expect(saved<Assignment[]>('assignments')).toHaveLength(3);
  });

  it('says what did not save, keeps it as it was, and tries again', async () => {
    await open('/homework', '16:00');
    await screen.findByText('Essay draft');
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    await act(async () => fireEvent.click(screen.getByLabelText('Done: Essay draft')));
    expect(screen.getByRole('alert')).toHaveTextContent('Essay draft didn’t save');
    expect(await big()).toBe('1:15 left to do for tomorrow');
    set.mockRestore();
    await click('Try again');
    expect(await big()).toBe('0:35 left to do for tomorrow');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Classes', () => {
  it('lists the periods in order, with Add beside the empty ones', async () => {
    await open('/classes', '10:20');
    await screen.findByText('Period 5');
    expect(await big()).toBe('4 of 8 periods have a class');
    expect(screen.getByRole('link', { name: 'Add a class in Period 5' })).toHaveAttribute('href', '/classes/new?period=5');
  });

  it('deletes a class with its homework, and Undo brings both back', async () => {
    const router = await open('/classes/c2', '10:20');
    await screen.findByRole('heading', { name: 'Algebra II' });
    await click('Delete');
    fireEvent.click(screen.getByLabelText('Delete it too'));
    await click('Delete class and 1 assignment');
    expect(router.state.location.pathname).toBe('/classes');
    expect(saved<ClassInfo[]>('classes').map((c) => c.id)).toEqual(['c1', 'c3', 'c4']);
    expect(bar()).toHaveTextContent('Algebra II is deletedIts homework went with it');
    await click('Undo');
    expect(saved<ClassInfo[]>('classes').map((c) => c.id).sort()).toEqual(['c1', 'c2', 'c3', 'c4']);
    expect(saved<Assignment[]>('assignments').find((a) => a.id === 'h1')).toMatchObject({ classId: 'c2' });
  });

  it('deletes a class without homework straight away', async () => {
    await open('/classes/c1', '10:20');
    await screen.findByRole('heading', { name: 'AP Biology' });
    await click('Delete');
    expect(bar()).toHaveTextContent('AP Biology is deleted');
    await click('Undo');
    // the emoji and color picked before are still stored
    expect(saved<ClassInfo[]>('classes').find((c) => c.id === 'c1')).toMatchObject({ icon: '🧬', color: '#2e7d32' });
  });
});

describe('No signal', () => {
  it('says so at the top, and what still works', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await open('/', '10:20');
    await screen.findByText('AP Biology');
    await act(async () => fireEvent.click(screen.getByRole('link', { name: 'No signal' })));
    expect(await big()).toMatch(/^0 bars, and most of it still works/);
    expect(screen.getByText(/Every bell through June 17, 2027/)).toBeInTheDocument();
    expect(screen.getByText(/All 3/)).toBeInTheDocument();
  });
});
