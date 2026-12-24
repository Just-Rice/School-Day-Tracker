// What still works with no signal, and what's waiting to be sent. Reached from "No signal" at the
// top of Today and from the sync line on computers.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { changes } from '../components/Signal';
import { Big } from '../components/ui';
import { useData } from '../data/DataProvider';
import { useOnline } from '../hooks/useOnline';
import { useNow, useSchedule } from '../hooks/useSchedule';
import { bellTime, formatDate, fromMinutes, minutesNow } from '../lib/dates';
import { SCHOOLS } from '../schools';
import type { SchoolId } from '../types';

/** whether this school's map is stored on this device; null while finding out */
function useMapStored(schoolId: SchoolId): boolean | null {
  const [stored, setStored] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    const url = `${import.meta.env.BASE_URL}schools/${schoolId}/map.json`;
    const look = typeof caches === 'undefined' ? Promise.resolve(undefined) : caches.match(url);
    look.then(
      (r) => live && setStored(!!r),
      () => live && setStored(false),
    );
    return () => {
      live = false;
    };
  }, [schoolId]);
  return stored;
}

export default function SignalPage() {
  const { user } = useAuth();
  const { profile, assignments, pending } = useData();
  const { schedule } = useSchedule();
  const online = useOnline();
  const now = useNow(15000);
  const school = SCHOOLS[profile.schoolId];
  const mapStored = useMapStored(profile.schoolId);
  const open = assignments.filter((a) => a.status !== 'done').length;
  const lastDay = schedule?.calendar.lastDay;

  const rows: { title: string; text: string; ok: boolean }[] = [
    { title: 'Your day', text: schedule ? `Every bell${lastDay ? ` through ${formatDate(lastDay, { long: true, weekday: false })}` : ''}` : 'The bell schedule isn’t on this device yet', ok: !!schedule },
    ...(school.hasMap && mapStored !== null
      ? [{ title: 'The map', text: mapStored ? 'Both floors, with directions' : 'Not on this device yet. Open the Map tab once with signal and it stays.', ok: mapStored }]
      : []),
    { title: 'Homework', text: open ? `All ${open}, still editable` : 'Nothing open. New work still saves.', ok: true },
  ];
  const missing = rows.some((r) => !r.ok);

  let foot: string;
  if (!user) foot = 'Everything you add is saved on this device. It doesn’t need a signal.';
  else if (pending > 0) foot = online ? `${changes(pending)} on the way to your account.` : pending === 1 ? 'One change is waiting. It sends itself the next time you have signal.' : `${pending} changes are waiting. They send themselves the next time you have signal.`;
  else foot = online ? 'Your account has everything on this device.' : 'Nothing is waiting to be sent. What you change now is kept here until you have signal.';

  return (
    <div className="page">
      <header className="top">
        <span>{bellTime(fromMinutes(Math.floor(minutesNow(now))), profile.clock)}</span>
        <span className="accent">{online ? 'Online' : 'No signal'}</span>
      </header>
      {online ? (
        <Big n={user ? pending : 0}>{!user ? 'things that need a signal' : pending ? `${pending === 1 ? 'change' : 'changes'} on the way` : 'changes waiting. You’re all synced.'}</Big>
      ) : (
        <Big n="0">{missing ? 'bars, and most of it still works' : 'bars, and nothing is missing'}</Big>
      )}
      <ul className="list signal-list">
        {rows.map((r) => (
          <li key={r.title}>
            <strong>{r.title}</strong>
            <span className="muted">{r.text}</span>
          </li>
        ))}
      </ul>
      <p>{foot}</p>
      <p className="links">
        <Link to="/">Back to Today</Link>
      </p>
    </div>
  );
}
