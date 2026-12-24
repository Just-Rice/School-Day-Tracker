import { Link } from 'react-router-dom';
import { useData } from '../../data/DataProvider';
import { activeCustomSchedule, useSchedule } from '../../hooks/useSchedule';
import { todayISO } from '../../lib/dates';
import { overridesFor } from '../../lib/schedule';
import { SCHOOLS } from '../../schools';
import { Card } from '../ui';

export default function ScheduleCard() {
  const { profile } = useData();
  const { schedule } = useSchedule();
  const custom = !!activeCustomSchedule(profile);
  const school = SCHOOLS[profile.schoolId];
  const today = todayISO();
  const dates = Object.keys(overridesFor(profile.dayOverrides ?? {}, profile.schoolId));
  const upcoming = dates.filter((d) => d >= today).length;
  const year = schedule?.schoolYear ? ` ${schedule.schoolYear}` : '';

  return (
    <Card title="Schedule" className="acct-card">
      <div className="stack">
        <p>
          {custom ? (
            <>
              Using <strong>your own bell schedule</strong>
              {year && <span className="muted"> ({year.trim()})</span>}.
            </>
          ) : profile.schoolId === 'other' ? (
            <>No school bell schedule yet: set one up to see what’s happening each period.</>
          ) : (
            <>
              Using {school.short}’s published{year} bell schedule and calendar.
            </>
          )}
        </p>
        {dates.length > 0 && (
          <p className="muted">
            You’ve changed {dates.length} {dates.length === 1 ? 'day' : 'days'}
            {upcoming > 0 && `, ${upcoming} still to come`}.
          </p>
        )}
        <div className="row">
          <Link to="/schedule" className="btn">
            Bell schedule and day changes
          </Link>
        </div>
      </div>
    </Card>
  );
}
