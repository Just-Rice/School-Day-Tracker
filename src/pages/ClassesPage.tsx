import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Big, EmptyState } from '../components/ui';
import ClassCard from '../components/classes/ClassCard';
import { NoSignal } from '../components/Signal';
import { useData } from '../data/DataProvider';
import { useSchedule } from '../hooks/useSchedule';
import { matchesQuery, orderPeriods, sortByPeriod, withClassDefaults } from '../lib/classes';
import type { ClassInfo, SchoolSchedule } from '../types';
import './classes.css';

type Row = { cls: ClassInfo } | { period: SchoolSchedule['periods'][number] };

export default function ClassesPage() {
  const { classes, assignments } = useData();
  const { schedule } = useSchedule();
  const [query, setQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const { active, archived } = useMemo(() => {
    const periodIds = schedule?.periods.map((p) => p.id) ?? [];
    const all = sortByPeriod(classes.map(withClassDefaults), periodIds);
    return { active: all.filter((c) => !c.archived), archived: all.filter((c) => c.archived) };
  }, [classes, schedule]);

  const openCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of assignments) if (a.classId && a.status !== 'done') m.set(a.classId, (m.get(a.classId) ?? 0) + 1);
    return m;
  }, [assignments]);

  // the day in order: each class at its first period, and Add beside every period without one
  const rows = useMemo<Row[]>(() => {
    if (!schedule) return active.map((cls) => ({ cls }));
    const known = new Set(schedule.periods.map((p) => p.id));
    const firstOf = (c: ClassInfo) => orderPeriods(c.periods, schedule)[0];
    return [
      ...schedule.periods.flatMap<Row>((p) => {
        const here = active.filter((c) => firstOf(c) === p.id);
        if (here.length) return here.map((cls) => ({ cls }));
        const empty = (p.kind ?? 'class') === 'class' && !active.some((c) => c.periods.includes(p.id));
        return empty ? [{ period: p }] : [];
      }),
      ...active.filter((c) => !known.has(firstOf(c) ?? '')).map((cls) => ({ cls })),
    ];
  }, [schedule, active]);

  const q = query.trim();
  const shown = q ? active.filter((c) => matchesQuery(c, q, schedule)).map((cls): Row => ({ cls })) : rows;
  const shownArchived = showArchived ? (q ? archived.filter((c) => matchesQuery(c, q, schedule)) : archived) : [];
  const total = schedule?.periods.filter((p) => (p.kind ?? 'class') === 'class').length ?? 0;
  const empty = rows.filter((r) => 'period' in r).length;

  return (
    <div className="page page-wide">
      <div className="split">
        <div>
          <header className="top">
            <span>Your classes</span>
            <span className="links">
              <NoSignal />
              <Link to="/classes/new">Add a class</Link>
            </span>
          </header>
          {total === 0 ? (
            <Big n={active.length}>{active.length === 1 ? 'class' : 'classes'}</Big>
          ) : active.length === 0 ? (
            <Big n="0">of {total} classes. The bells are in.</Big>
          ) : (
            <Big n={total - empty}>
              of {total} periods have a class{empty === 0 ? '. That’s all of them.' : ''}
            </Big>
          )}
        </div>
        <div className="cls-lists">
          {classes.length > 4 && (
            <input type="search" placeholder="Search classes, teachers, rooms" aria-label="Search classes" value={query} onChange={(e) => setQuery(e.target.value)} />
          )}
          {shown.length > 0 && (
            <ul className="cls-rows" aria-label="Classes">
              {shown.map((r) =>
                'cls' in r ? (
                  <li key={r.cls.id}>
                    <ClassCard cls={r.cls} schedule={schedule} openCount={openCounts.get(r.cls.id) ?? 0} />
                  </li>
                ) : (
                  <li key={`p-${r.period.id}`}>
                    <Link to={`/classes/new?period=${encodeURIComponent(r.period.id)}`} className="cls-row cls-row-add" aria-label={`Add a class in ${r.period.name}`}>
                      <span className="cls-row-main">{r.period.name}</span>
                      <span className="cls-add">Add</span>
                    </Link>
                  </li>
                ),
              )}
            </ul>
          )}
          {q && shown.length === 0 && shownArchived.length === 0 && (
            <EmptyState title={`No class matches “${q}”`}>
              Search looks at names, teachers, rooms, periods and your extra details.
              {!showArchived && archived.length > 0 ? ' Archived classes are hidden.' : ''}
            </EmptyState>
          )}
          {shownArchived.length > 0 && (
            <section>
              <h2 className="cls-section">Archived</h2>
              <ul className="cls-rows" aria-label="Archived classes">
                {shownArchived.map((c) => (
                  <li key={c.id}>
                    <ClassCard cls={c} schedule={schedule} openCount={openCounts.get(c.id) ?? 0} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {archived.length > 0 && (
            <p>
              <button type="button" className="link" aria-expanded={showArchived} onClick={() => setShowArchived((v) => !v)}>
                {showArchived ? 'Hide archived classes' : `Show ${archived.length} archived`}
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
