// Homework answers "how much is left for tomorrow?". The rest of the list follows, one line adds
// to it, and sorting, filters and finished work are one link away.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Assignment, DayInfo, ISODate } from '../types';
import { Big, Button, Card, EmptyState } from '../components/ui';
import AssignmentRow, { type AssignmentRowProps } from '../components/homework/AssignmentRow';
import HomeworkToolbar, { NO_CLASS, type HomeworkView } from '../components/homework/HomeworkToolbar';
import QuickAdd from '../components/homework/QuickAdd';
import { useToggleDone } from '../components/homework/bits';
import { useReceipt } from '../components/Receipt';
import { NoSignal } from '../components/Signal';
import { useData } from '../data/DataProvider';
import { useNow, useSchedule } from '../hooks/useSchedule';
import { addDays, dayWord, formatDate, hoursMinutes, minutesNow, todayISO, toISODate } from '../lib/dates';
import {
  completedTime,
  doneOlderThan,
  filterAssignments,
  groupAssignments,
  groupByClass,
  hasActiveFilters,
  isAssignmentType,
  isOverdue,
  isPriority,
  normalizeAssignment,
  sortAssignments,
  sortDone,
  workload,
  type AssignmentFilters,
} from '../lib/homework';
import './homework.css';

const CLEAR_AFTER_DAYS = 30;
const DONE_PAGE = 50;

function readView(p: URLSearchParams): HomeworkView {
  const v = p.get('view');
  return v === 'class' || v === 'done' ? v : 'upcoming';
}

function readFilters(p: URLSearchParams): AssignmentFilters {
  const c = p.get('class');
  const t = p.get('type');
  const pr = p.get('priority');
  return {
    classId: c === NO_CLASS ? null : (c ?? ''),
    type: isAssignmentType(t) ? t : '',
    priority: isPriority(pr) ? pr : '',
    q: p.get('q') ?? '',
  };
}

function writeParams(view: HomeworkView, f: AssignmentFilters): URLSearchParams {
  const p = new URLSearchParams({ find: '1' });
  if (view !== 'upcoming') p.set('view', view);
  if (f.classId === null) p.set('class', NO_CLASS);
  else if (f.classId) p.set('class', f.classId);
  if (f.type) p.set('type', f.type);
  if (f.priority) p.set('priority', f.priority);
  if (f.q) p.set('q', f.q);
  return p;
}

type RowProps = Pick<AssignmentRowProps, 'today' | 'nowMinutes' | 'clock' | 'onToggle'>;

export default function HomeworkPage() {
  const [params] = useSearchParams();
  const now = useNow(60000);
  const { profile } = useData();
  const done = useToggleDone();
  const rowProps: RowProps = { today: todayISO(now), nowMinutes: minutesNow(now), clock: profile.clock, onToggle: (a, d) => void done.toggle(a, d) };
  // what's shown lives in the URL, so Back from an assignment (and old links to a filtered list) works
  const finding = ['find', 'view', 'class', 'type', 'priority', 'q'].some((k) => params.has(k));
  return finding ? <Find now={now} rowProps={rowProps} pinned={done.pinned} unpinAll={done.unpinAll} /> : <Tonight now={now} rowProps={rowProps} pinned={done.pinned} />;
}

/** 'After break, Monday, January 4' when four or more days off come right before it */
function dayTitle(date: ISODate, today: ISODate, getDay: (d: ISODate) => DayInfo): string {
  let off = 0;
  while (off < 4 && addDays(date, -off - 1) > today && !getDay(addDays(date, -off - 1)).isSchoolDay) off++;
  const word = dayWord(date, today);
  const name = word === 'tomorrow' ? 'Tomorrow' : formatDate(date, { long: true });
  return off >= 4 ? `After break, ${name}` : name;
}

function Tonight({ now, rowProps, pinned }: { now: Date; rowProps: RowProps; pinned: ReadonlySet<string> }) {
  const { assignments, classes } = useData();
  const { getDay } = useSchedule();
  const { today, nowMinutes } = rowProps;
  const all = useMemo(() => assignments.map(normalizeAssignment), [assignments]);
  const classById = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const load = useMemo(() => workload(all, today, getDay), [all, today, getDay]);
  const by = dayWord(load.until, today);

  // finished today, for the same day: it stays, struck through
  const finished = (a: Assignment) => a.status === 'done' && (pinned.has(a.id) || toISODate(new Date(completedTime(a))) === today);
  const soon = sortAssignments(all.filter((a) => a.dueDate <= load.until && (a.status !== 'done' || (finished(a) && (a.dueDate >= today || pinned.has(a.id))))));
  const later = sortAssignments(all.filter((a) => a.dueDate > load.until && (a.status !== 'done' || pinned.has(a.id))));
  const days = [...new Set(later.map((a) => a.dueDate))];
  const left = load.due.length;
  const overdue = load.due.filter((a) => isOverdue(a, today, nowMinutes)).length;

  const row = (a: Assignment) => <AssignmentRow key={a.id} a={a} cls={a.classId ? classById.get(a.classId) : undefined} {...rowProps} />;

  let big;
  if (left === 0) big = soon.length > 0 ? <Big n="Done">Close the laptop. You are free.</Big> : <Big n="0">due {by === 'tomorrow' || by === 'today' ? by : `by ${by}`}</Big>;
  else if (load.minutes !== null) big = <Big n={hoursMinutes(load.minutes)}>left to do for {by}</Big>;
  else big = <Big n={left}>left to do for {by}</Big>;

  return (
    <div className="page page-wide hw-page">
      <div className="split">
        <div>
          <header className="top">
            <span>{now.toLocaleDateString(undefined, { weekday: 'long' })}</span>
            <span className="links">
              <NoSignal />
              <Link to="/homework?find=1">Find or sort</Link>
            </span>
          </header>
          <div className="hw-big">{big}</div>
          {overdue > 0 && left > 0 && <p className="big-note">{overdue === left ? (left === 1 ? 'It’s overdue.' : 'All of it is overdue.') : `${overdue} of ${left} ${overdue === 1 ? 'is' : 'are'} overdue.`}</p>}
        </div>
        <div className="hw-lists">
          {soon.length > 0 && <ul className="hw-list">{soon.map(row)}</ul>}
          {days.map((d) => (
            <section key={d}>
              <h2 className="hw-day">{dayTitle(d, today, getDay)}</h2>
              <ul className="hw-list">{later.filter((a) => a.dueDate === d).map(row)}</ul>
            </section>
          ))}
          {soon.length === 0 && later.length === 0 && (
            <p className="hw-hint">
              Type what you were given and when it’s due, in one line. {classes.length ? 'Add “30 min” and this page adds up your evening.' : 'With your classes in, it knows the class and the next time it meets.'}
            </p>
          )}
          <QuickAdd classes={classes} today={today} getDay={getDay} />
        </div>
      </div>
    </div>
  );
}

function Find({ now, rowProps, pinned, unpinAll }: { now: Date; rowProps: RowProps; pinned: ReadonlySet<string>; unpinAll(): void }) {
  const { assignments, classes, deleteAssignment, saveAssignment } = useData();
  const { getDay } = useSchedule();
  const say = useReceipt();
  const { today, nowMinutes } = rowProps;
  const [params, setParams] = useSearchParams();
  const view = readView(params);
  const filters = useMemo(() => readFilters(params), [params]);
  const [doneShown, setDoneShown] = useState(DONE_PAGE);

  const all = useMemo(() => assignments.map(normalizeAssignment), [assignments]);
  const classById = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const filtered = useMemo(() => filterAssignments(all, filters, classes), [all, filters, classes]);
  const open = useMemo(() => filtered.filter((a) => a.status !== 'done' || pinned.has(a.id)), [filtered, pinned]);
  const done = useMemo(() => sortDone(filtered), [filtered]);
  const old = useMemo(() => doneOlderThan(all, CLEAR_AFTER_DAYS, now.getTime()), [all, now]);
  const filtering = hasActiveFilters(filters);
  const unfinished = all.filter((a) => a.status !== 'done').length;

  const setView = (v: HomeworkView) => {
    unpinAll();
    setDoneShown(DONE_PAGE);
    setParams(writeParams(v, filters), { replace: true });
  };
  const setFilters = (f: AssignmentFilters) => setParams(writeParams(view, f), { replace: true });
  const row = (a: Assignment, extra: Partial<AssignmentRowProps> = {}) => <AssignmentRow key={a.id} a={a} cls={a.classId ? classById.get(a.classId) : undefined} showDue {...rowProps} {...extra} />;

  async function clearOld() {
    const gone = old;
    const n = `${gone.length} old ${gone.length === 1 ? 'assignment' : 'assignments'}`;
    const run = () => Promise.all(gone.map((a) => deleteAssignment(a.id)));
    try {
      await run();
      say({ title: `${n} cleared`, detail: `Finished more than ${CLEAR_AFTER_DAYS} days ago`, undo: () => Promise.all(gone.map((a) => saveAssignment(a))), redo: run, undone: { title: `${n} back in Done` } });
    } catch {
      // the bar says what didn't work
    }
  }

  let body;
  const list = view === 'done' ? done : open;
  if (list.length === 0 && filtering) {
    body = (
      <EmptyState title="Nothing matches" action={<Button onClick={() => setFilters({})}>Clear search and filters</Button>}>
        No {view === 'done' ? 'finished' : 'open'} homework fits that search and those filters.
      </EmptyState>
    );
  } else if (view === 'done') {
    body = done.length === 0 ? (
      <EmptyState title="Nothing checked off yet">What you finish lands here, newest first.</EmptyState>
    ) : (
      <>
        <ul className="hw-list">{done.slice(0, doneShown).map((a) => row(a, { showCompleted: true, showDue: false }))}</ul>
        <div className="row">
          {done.length > doneShown && <Button onClick={() => setDoneShown((n) => n + DONE_PAGE)}>Show {Math.min(DONE_PAGE, done.length - doneShown)} more</Button>}
          {old.length > 0 && <Button onClick={() => void clearOld()}>Clear {old.length} finished over {CLEAR_AFTER_DAYS} days ago</Button>}
        </div>
      </>
    );
  } else if (open.length === 0) {
    body = <EmptyState title="Nothing left to do">New work shows up here as you add it.</EmptyState>;
  } else if (view === 'class') {
    body = groupByClass(open, classes, !filtering).map((g) => (
      <Card
        key={g.cls?.id ?? 'none'}
        title={g.cls ? <Link to={`/classes/${g.cls.id}`}>{g.cls.name}</Link> : 'No class'}
        actions={
          <Link to={g.cls ? `/homework/new?classId=${encodeURIComponent(g.cls.id)}` : '/homework/new'} aria-label={`Add homework${g.cls ? ' for ' + g.cls.name : ''}`}>
            Add
          </Link>
        }
      >
        {g.items.length === 0 ? <p className="muted">Nothing due.</p> : <ul className="hw-list">{g.items.map((a) => row(a, { hideClass: true }))}</ul>}
      </Card>
    ));
  } else {
    body = groupAssignments(open, today, { nowMinutes, pinned }).map((g) => (
      <Card key={g.key} title={g.label}>
        <ul className="hw-list">{g.items.map((a) => row(a, { showDue: g.key === 'week' || g.key === 'later' }))}</ul>
      </Card>
    ));
  }

  return (
    <div className="page hw-page">
      <header className="top">
        <h1 className="top-title">Homework</h1>
        <span className="links">
          <NoSignal />
          <Link to="/homework/new">Full form</Link>
          <Link to="/homework">Back to what’s next</Link>
        </span>
      </header>
      <HomeworkToolbar view={view} onView={setView} counts={{ upcoming: unfinished, done: all.length - unfinished }} filters={filters} onFilters={setFilters} classes={classes} />
      <div className="hw-groups">{body}</div>
      {view !== 'done' && <QuickAdd classes={classes} today={today} getDay={getDay} classId={filters.classId || undefined} />}
    </div>
  );
}
