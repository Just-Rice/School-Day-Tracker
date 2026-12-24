import { Fragment, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { ClassInfo, ClassRoom, MapRoom, SchoolId } from '../types';
import { Big, Button, Card, EmptyState, Page, Spinner } from '../components/ui';
import { useDeleteClass } from '../components/classes/useDeleteClass';
import MeetingTimes from '../components/classes/MeetingTimes';
import { floorName } from '../components/classes/RoomPicker';
import { useReceipt } from '../components/Receipt';
import { settleSoon } from '../lib/settle';
import { useData } from '../data/DataProvider';
import { useNow, useSchedule } from '../hooks/useSchedule';
import { isOverdue } from '../lib/homework';
import { cycleText } from '../lib/bells';
import { midSentence } from '../lib/week';
import { bellTime, dayWord, formatDate, formatTime, minutesNow, relativeDay, toMinutes, todayISO } from '../lib/dates';
import { roomMapElsewhere, roomMapKey, useSchoolMap, type SchoolMapState } from '../lib/mapData';
import {
  TERM_LABELS,
  classAssignments,
  describeDays,
  describePeriods,
  duplicateClass,
  hostOf,
  matchMapRoom,
  meetingSummary,
  nextMeeting,
  roomLabel,
  safeHref,
  telHref,
  withClassDefaults,
} from '../lib/classes';
import { SCHOOLS } from '../schools';
import type { ClassNavState } from './ClassEditPage';
import './classes.css';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function ClassDetailPage() {
  const { id } = useParams();
  const { classes, loading } = useData();
  const found = classes.find((c) => c.id === id);
  const last = useRef(found);
  if (found) last.current = found;
  const [leaving, setLeaving] = useState(false);
  const cls = found ?? (leaving ? last.current : undefined);

  if (loading)
    return (
      <Page title="Class">
        <Spinner />
      </Page>
    );
  if (!cls)
    return (
      <Page title="Class not found">
        <Card>
          <EmptyState
            title="This class doesn’t exist"
            action={
              <Link to="/classes" className="btn btn-primary">
                All classes
              </Link>
            }
          >
            It may have been deleted, or the link is wrong.
          </EmptyState>
        </Card>
      </Page>
    );
  return <ClassDetail key={cls.id} cls={withClassDefaults(cls)} onLeaving={setLeaving} />;
}

/** A room, linked to the map (show it / walk there) when it's on the school's map. */
function RoomInfo({ room, schoolId, map }: { room: ClassRoom; schoolId: SchoolId; map: SchoolMapState }) {
  const school = SCHOOLS[schoolId];
  // picked on another school's map: its key or label may name a different room on this one
  const elsewhere = roomMapElsewhere(room, schoolId);
  let mapRoom: MapRoom | undefined;
  let key: string | undefined;
  if (school.hasMap) {
    const linked = roomMapKey(room, schoolId);
    mapRoom = linked ? map.byKey.get(linked) : undefined;
    // rooms typed before the map loaded, or keys that no longer exist, by their label
    if (!mapRoom && !map.loading && !elsewhere) mapRoom = matchMapRoom(map.rooms, room.label);
    key = mapRoom?.key ?? (map.loading ? linked : undefined);
  }
  return (
    <div className="room-info">
      <div>
        <strong className="room-title">{mapRoom?.title ?? roomLabel(room)}</strong>
        {mapRoom && <span className="muted">, {floorName(schoolId, mapRoom.level)}</span>}
      </div>
      {room.where && <div className="muted">{room.where}</div>}
      {key ? (
        <div className="links">
          <Link to={`/map?to=${encodeURIComponent(key)}`}>
            Show on map
          </Link>
          <Link to={`/map?from=entrance&to=${encodeURIComponent(key)}`}>
            Directions from the front entrance
          </Link>
        </div>
      ) : (
        school.hasMap &&
        !map.loading && <div className="muted small">{elsewhere ? `Linked to a room on the ${SCHOOLS[elsewhere].short} map, not the ${school.short} one. Edit the class to pick it again.` : `Not on the ${school.short} map.`}</div>
      )}
    </div>
  );
}

function Pre({ children }: { children: ReactNode }) {
  return <div className="pre-line">{children}</div>;
}

function ExtLink({ href, children }: { href: string | undefined; children: ReactNode }) {
  if (!href) return <>{children}</>;
  const external = /^https?:/.test(href);
  return (
    <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {children}
    </a>
  );
}

function ClassDetail({ cls, onLeaving }: { cls: ClassInfo; onLeaving: (leaving: boolean) => void }) {
  const { profile, assignments, saveClass } = useData();
  const { schedule, loading: scheduleLoading, error: scheduleError, getDay } = useSchedule();
  const map = useSchoolMap(profile.schoolId);
  const navigate = useNavigate();
  const now = useNow(30000);
  const [busy, setBusy] = useState(false);
  const say = useReceipt();
  const clock = profile.clock;
  const today = todayISO(now);
  const schoolId = profile.schoolId;

  const next = schedule ? nextMeeting(cls, getDay, today, minutesNow(now)) : undefined;
  const hw = classAssignments(assignments, cls.id);
  const t = cls.teacher;
  const hasTeacher = !!(t.name || t.email || t.phone || t.website || t.office || t.officeHours);
  // a class whose rooms were picked on another school's map is that school's, and so is its
  // teacher's office: '214' typed there isn't this school's Room 214
  const otherSchool = [cls.room, ...(cls.altRooms ?? []).map((a) => a.room)].some((r) => roomMapElsewhere(r, schoolId));
  const officeRoom = t.office && SCHOOLS[schoolId].hasMap && !otherSchool ? matchMapRoom(map.rooms, t.office) : undefined;
  const hasCourse = !!(cls.grade || cls.materials || cls.gradingPolicy);
  const editState: ClassNavState = { fromDetail: cls.id };

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch {
      // the bar says what didn't work
    } finally {
      setBusy(false);
    }
  };
  const name = cls.name || 'Untitled class';
  const duplicate = () =>
    act(async () => {
      const copy = duplicateClass(cls);
      await settleSoon(saveClass(copy));
      navigate(`/classes/${copy.id}/edit`);
    });
  const toggleArchive = () =>
    act(async () => {
      const put = (archived?: true) => settleSoon(saveClass({ ...cls, archived }));
      const was = cls.archived ? true : undefined;
      await put(was ? undefined : true);
      const away = { title: `${name} is archived`, detail: 'Hidden from Today and Week' };
      const back = { title: `${name} is back`, detail: 'On Today and Week again' };
      say({ ...(was ? back : away), undo: () => put(was), redo: () => put(was ? undefined : true), undone: was ? away : back });
    });
  const remove = useDeleteClass(cls, {
    onDeleting: () => onLeaving(true),
    onDeleted: () => navigate('/classes', { replace: true }),
    // the page follows the class again
    onStopped: () => onLeaving(false),
  });

  const missing = [!hasTeacher && 'teacher', cls.links.length === 0 && 'links', !hasCourse && 'materials and grading', !cls.notes && 'notes'].filter(Boolean) as string[];

  // the answer this page opens with: how long is left, or when it's next
  let big: ReactNode = null;
  if (next) {
    const where = next.room.label ? `, in ${next.room.label}` : '';
    const cycle = next.day.cycleDay && schedule?.cycle.mode !== 'weekday' ? `, ${cycleText(next.day, schedule ?? null)}` : '';
    const left = Math.max(1, Math.ceil(toMinutes(next.slot.end) - minutesNow(now)));
    big = next.now ? (
      <Big as="h2" size={112} n={left}>
        {left === 1 ? 'minute' : 'minutes'} left{where}
      </Big>
    ) : (
      <Big as="h2" size={112} n={bellTime(next.slot.start, clock)}>
        {cap(dayWord(next.date, today))}
        {cycle}
        {where}
      </Big>
    );
  }
  const about = [
    cls.level && cls.level !== 'Other' && cls.level,
    cls.level && cls.level !== 'Other' ? midSentence(TERM_LABELS[cls.term] ?? cls.term) : (TERM_LABELS[cls.term] ?? cls.term),
    cls.courseCode && `course ${cls.courseCode}`,
    cls.section && `section ${cls.section}`,
    cls.credits !== undefined && `${cls.credits} ${cls.credits === 1 ? 'credit' : 'credits'}`,
  ].filter(Boolean);

  return (
    <Page
      title={name}
      subtitle={about.join(', ')}
      actions={
        <Link to={`/classes/${cls.id}/edit`} state={editState} className="btn">
          Edit
        </Link>
      }
    >
      {big}
      {cls.archived && (
        <div className="banner cls-banner row">
          <span>This class is archived, so it’s hidden from Today and Week.</span>
          <span className="spacer" />
          <Button small onClick={toggleArchive} disabled={busy}>
            Bring it back
          </Button>
        </div>
      )}
      <div className="detail-grid">
        <Card title="When" className="detail-when">
          {cls.periods.length === 0 ? (
            <p className="muted">
              No period yet. <Link to={`/classes/${cls.id}/edit`} state={editState}>Add one</Link> to see this class on your Today and Week pages.
            </p>
          ) : schedule ? (
            <>
              <p className="when-summary">{meetingSummary(cls, schedule)}</p>
              <MeetingTimes schedule={schedule} cls={cls} clock={clock} />
            </>
          ) : scheduleLoading ? (
            <Spinner label="Loading the bell schedule…" />
          ) : (
            <>
              <p className="when-summary">
                {describePeriods(cls.periods, null)}
                {cls.days?.length ? `, ${describeDays(cls.days, null)}` : ''}
              </p>
              <p className="muted small">{scheduleError ?? 'There’s no bell schedule, so times aren’t shown.'}</p>
            </>
          )}
        </Card>

        <Card title="Where">
          {cls.room.label ? (
            <RoomInfo room={cls.room} schoolId={schoolId} map={map} />
          ) : (
            <p className="muted">
              No room yet. <Link to={`/classes/${cls.id}/edit`} state={editState}>Add it</Link>
              {SCHOOLS[schoolId].hasMap ? ' to get directions on the map.' : '.'}
            </p>
          )}
          {cls.altRooms && cls.altRooms.length > 0 && (
            <ul className="list alt-rooms">
              {cls.altRooms.map((a, i) => (
                <li key={i}>
                  <div className="muted small">On {describeDays(a.days, schedule)}</div>
                  <RoomInfo room={a.room} schoolId={schoolId} map={map} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Homework"
          actions={
            <Link to={`/homework/new?classId=${encodeURIComponent(cls.id)}`}>
              Add homework
            </Link>
          }
        >
          {hw.open.length === 0 ? (
            <p className="muted">Nothing due for this class{hw.done ? `, ${hw.done} done` : ''}.</p>
          ) : (
            <>
              <ul className="list cd-hw-list">
                {hw.open.slice(0, 8).map((a) => {
                  // due-time aware, like the Homework page and Today's card
                  const overdue = isOverdue(a, today, minutesNow(now));
                  return (
                    <li key={a.id} className="cd-hw-row">
                      <Link to={`/homework/${a.id}`} className="cd-hw-title">
                        {a.title || 'Untitled'}
                      </Link>
                      <span className={'small nowrap ' + (overdue ? 'cd-hw-overdue' : 'muted')}>
                        {overdue ? 'Was due ' : ''}
                        {a.dueDate ? (overdue ? relativeDay(a.dueDate, today).replace(/^(Today|Yesterday)$/, (d) => d.toLowerCase()) : relativeDay(a.dueDate, today)) : 'No due date'}
                        {a.dueTime ? `, ${formatTime(a.dueTime, clock)}` : ''}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {(hw.open.length > 8 || hw.done > 0) && (
                <p className="muted small cd-hw-foot">
                  {hw.open.length > 8 && <Link to={`/homework?class=${encodeURIComponent(cls.id)}`}>{hw.open.length - 8} more</Link>}
                  {hw.open.length > 8 && hw.done > 0 && ', '}
                  {hw.done > 0 && `${hw.done} done`}
                </p>
              )}
            </>
          )}
        </Card>

        {hasTeacher && (
          <Card title="Teacher">
            <dl className="kv">
              {t.name && (
                <>
                  <dt>Name</dt>
                  <dd>{t.name}</dd>
                </>
              )}
              {t.email && (
                <>
                  <dt>Email</dt>
                  <dd>
                    <a href={`mailto:${t.email}`}>{t.email}</a>
                  </dd>
                </>
              )}
              {t.phone && (
                <>
                  <dt>Phone</dt>
                  <dd>
                    <ExtLink href={telHref(t.phone)}>{t.phone}</ExtLink>
                  </dd>
                </>
              )}
              {t.website && (
                <>
                  <dt>Website</dt>
                  <dd>
                    <ExtLink href={safeHref(t.website)}>{hostOf(t.website)}</ExtLink>
                  </dd>
                </>
              )}
              {t.office && (
                <>
                  <dt>Office</dt>
                  <dd>
                    {t.office}
                    {officeRoom && (
                      <>
                        {', '}
                        <Link to={`/map?from=entrance&to=${encodeURIComponent(officeRoom.key)}`}>directions</Link>
                      </>
                    )}
                  </dd>
                </>
              )}
              {t.officeHours && (
                <>
                  <dt>Extra help</dt>
                  <dd>
                    <Pre>{t.officeHours}</Pre>
                  </dd>
                </>
              )}
            </dl>
          </Card>
        )}

        {cls.links.length > 0 && (
          <Card title="Links">
            <ul className="list link-list">
              {cls.links.map((l, i) => {
                const href = safeHref(l.url);
                return (
                  <li key={i}>
                    <ExtLink href={href}>{l.label || hostOf(l.url)}</ExtLink>
                    {l.label && <span className="muted">, {hostOf(l.url)}</span>}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}

        {hasCourse && (
          <Card title="Course details">
            <dl className="kv">
              {cls.grade && (
                <>
                  <dt>Current grade</dt>
                  <dd className="grade">{cls.grade}</dd>
                </>
              )}
              {cls.materials && (
                <>
                  <dt>Materials</dt>
                  <dd>
                    <Pre>{cls.materials}</Pre>
                  </dd>
                </>
              )}
              {cls.gradingPolicy && (
                <>
                  <dt>Grading</dt>
                  <dd>
                    <Pre>{cls.gradingPolicy}</Pre>
                  </dd>
                </>
              )}
            </dl>
          </Card>
        )}

        {cls.notes && (
          <Card title="Notes">
            <Pre>{cls.notes}</Pre>
          </Card>
        )}

        {cls.customFields.length > 0 && (
          <Card title="More details">
            <dl className="kv">
              {cls.customFields.map((f, i) => (
                <Fragment key={i}>
                  <dt>{f.key}</dt>
                  <dd>{/^https?:\/\/\S+$/.test(f.value) ? <ExtLink href={safeHref(f.value)}>{f.value}</ExtLink> : <Pre>{f.value || 'Not filled in'}</Pre>}</dd>
                </Fragment>
              ))}
            </dl>
          </Card>
        )}
      </div>

      {missing.length > 0 && (
        <p className="muted small">
          You can also add {missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}` : missing[0]}.{' '}
          <Link to={`/classes/${cls.id}/edit`} state={editState}>
            Edit class
          </Link>
        </p>
      )}

      <div className="detail-actions">
        <Button onClick={duplicate} disabled={busy}>
          Duplicate
        </Button>
        <Button onClick={toggleArchive} disabled={busy}>
          {cls.archived ? 'Bring back' : 'Archive'}
        </Button>
        <Button variant="danger" onClick={remove.start} disabled={busy || remove.busy}>
          Delete
        </Button>
        <span className="spacer" />
        <span className="muted small">
          Added {formatDate(todayISO(new Date(cls.createdAt)), { weekday: false })}
          {cls.updatedAt - cls.createdAt > 60000 ? `, edited ${formatDate(todayISO(new Date(cls.updatedAt)), { weekday: false })}` : ''}
        </span>
      </div>

      {remove.dialog}
    </Page>
  );
}
