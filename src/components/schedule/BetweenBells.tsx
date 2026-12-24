// The walk between two bells: the whole screen in the school color, the next room as big as it
// goes, how long the walk is, and the real floor plan with the route on it.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import type { ClassRoom, MapRoom, SchoolId, SchoolSchedule } from '../../types';
import { SCHOOLS } from '../../schools';
import { bellTime } from '../../lib/dates';
import { buildDirections, spokenName, toMap, type Directions } from '../../lib/directions';
import { roomMapKey, useSchoolMap, type SchoolMapState } from '../../lib/mapData';
import type { NavRoute } from '../../lib/nav';
import type { Meeting } from '../../lib/schedule';
import { entranceLabels, parseFrom, routeQuery } from '../map/endpoints';
import { FloorPlan } from '../map/FloorPlan';
import { fitView, pointsBox, rectBox, unionBox, type Box } from '../map/geometry';
import { useRoute } from '../map/routeClient';
import { NoSignal } from '../Signal';
import { useTakeover } from '../useTakeover';
import '../../pages/map.css';
import { directionsPath, meetingTitle } from './bits';

interface Props {
  next: Meeting;
  /** the class after `next`, when `next` is lunch or a free period */
  then?: Meeting;
  /** the room of the last class; undefined when the day hasn't had one */
  from?: ClassRoom;
  minutesUntil: number;
  clockNow: string;
  clock: '12h' | '24h';
  schedule: SchoolSchedule;
  schoolId: SchoolId;
  onWholeDay(): void;
}

/** the biggest size a room's name fits at on a 390px wide phone */
export function roomSize(label: string): number {
  return Math.round(Math.min(204, Math.max(64, 342 / (0.56 * Math.max(1, label.length)))));
}

/** 'Turn right into the Main Hall, then turn left into the 100s Hallway.' */
export function walkSentence(d: Directions): string {
  const turns = d.steps.filter((s) => s.kind === 'turn' || s.kind === 'stairs').map((s) => s.text.replace(/ and (walk|continue) .*$/, ''));
  if (!turns.length) return '';
  const [a, b] = turns;
  return a + (b ? `, then ${b.charAt(0).toLowerCase()}${b.slice(1)}` : '') + '.';
}

const bellIn = (minutes: number) => {
  const m = Math.ceil(minutes);
  return m <= 1 ? 'The bell is about to ring.' : `The bell is in ${m}.`;
};

export default function BetweenBells({ next, then, from, minutesUntil, clockNow, clock, schedule, schoolId, onWholeDay }: Props) {
  useTakeover(true);
  const map = useSchoolMap(schoolId);
  const o = SCHOOLS[schoolId].mapOrientation;
  const toKey = next.cls ? roomMapKey(next.room, schoolId) : undefined;
  const fromKey = roomMapKey(from, schoolId);
  const to = toKey ? (map.byKey.get(toKey) ?? null) : null;
  const same = !!toKey && toKey === fromKey;
  const start = useMemo(() => (map.data && fromKey ? parseFrom(fromKey, map.data, map.byKey, entranceLabels(map.data, o)) : null), [map, fromKey, o]);
  const query = start && to && !same ? routeQuery(start, to) : null;
  const { route } = useRoute(schoolId, map.data, query, `${fromKey}>${toKey}`);
  const directions = useMemo(
    () =>
      route && map.data && to && start?.kind === 'room'
        ? buildDirections(route, map.data, map.rooms, { fromLabel: start.label, fromRoom: start.room, toRoom: to, floorNames: SCHOOLS[schoolId].floorNames, orientation: o })
        : null,
    [route, map, to, start, schoolId, o],
  );

  const title = meetingTitle(next, schedule);
  const label = next.cls ? next.room?.label : undefined;
  const walk = directions?.minutes;
  const path = next.cls ? directionsPath(from, next.room, schoolId) : null;
  let line = bellIn(minutesUntil);
  if (same) line = `Same room. ${line}`;
  else if (walk) line = `A ${walk} minute walk. ${line}${walk > minutesUntil ? ' Go now.' : ''}`;

  return (
    <div className="bell">
      <header className="top">
        <span>{label ? `Next, ${title}` : 'Next'}</span>
        <span className="links">
          <NoSignal />
          <time>{clockNow}</time>
        </span>
      </header>
      <h1 className="big" style={{ '--size': roomSize(label ?? title) } as CSSProperties}>
        <span className="big-n bell-room">{label ?? title}</span> <span className="big-line">{line}</span>
      </h1>
      {to && map.data && <WalkMap map={map} to={to} from={start?.kind === 'room' ? start.room : null} route={route} schoolId={schoolId} />}
      <div className="bell-foot">
        {directions && <p>{walkSentence(directions)}</p>}
        {!next.cls && then?.cls && (
          <p>
            Then {then.cls.name} at {bellTime(then.slot.start, clock)}
            {then.room?.label && ` in ${then.room.label}`}.
          </p>
        )}
        {path && !same && fromKey && (
          <Link className="btn btn-big bell-go" to={path}>
            Start walking
          </Link>
        )}
        <button type="button" className="link" onClick={onWholeDay}>
          See the whole day
        </button>
      </div>
    </div>
  );
}

function WalkMap({ map, to, from, route, schoolId }: { map: SchoolMapState; to: MapRoom; from: MapRoom | null; route: NavRoute | null; schoolId: SchoolId }) {
  const school = SCHOOLS[schoolId];
  const o = school.mapOrientation;
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 390, h: 296 });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (r.width && r.height) setSize({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const level = to.level;
  const dest = rectBox(o, to.R);
  let box: Box = dest;
  if (route) box = unionBox(box, pointsBox(route.points.map((p) => toMap(o, p.x, p.z)))!);
  const v = fitView(box, size.w, size.h, { top: 36, right: 40, bottom: 36, left: 40 }, 7);
  const line = (on: boolean) => {
    // consecutive points on the destination's floor (solid) or on the other one (dotted)
    const runs: string[] = [];
    let run: string[] = [];
    route?.points.forEach((p, i, all) => {
      const [x, y] = toMap(o, p.x, p.z);
      if ((p.level === level) === on) run.push(`${x.toFixed(2)},${y.toFixed(2)}`);
      if ((p.level === level) !== on || i === all.length - 1) {
        if (run.length > 1) runs.push('M' + run.join('L'));
        run = [];
      }
    });
    return runs.join('');
  };
  const at = route?.points[0];
  const a = at && toMap(o, at.x, at.z);
  const px = (n: number) => n / v.k;
  const mid = (b: Box): [number, number] => [(b.u0 + b.u1) / 2, (b.v0 + b.v1) / 2];
  const [du, dv] = mid(dest);
  const floor = school.floorNames?.[level];
  return (
    <svg ref={ref} className="bell-map" role="img" aria-label={`Floor plan${floor ? `, ${floor}` : ''}: ${from ? `the walk from ${spokenName(from)} to ${spokenName(to)}` : `where ${spokenName(to)} is`}`}>
      <g transform={`translate(${v.tx} ${v.ty}) scale(${v.k})`}>
        <FloorPlan data={map.data!} rooms={map.rooms} level={level} orientation={o} hatchId="none" />
        <rect className="bell-dest" x={dest.u0} y={dest.v0} width={dest.u1 - dest.u0} height={dest.v1 - dest.v0} />
        <path className="bell-route bell-route-other" d={line(false)} />
        <path className="bell-route" d={line(true)} />
        {a && <circle className="bell-start" cx={a[0]} cy={a[1]} r={px(9)} />}
        <text className="bell-label" x={du} y={dest.v0 - px(8) < (0 - v.ty) / v.k + px(16) ? dest.v1 + px(18) : dest.v0 - px(8)} fontSize={px(14)}>
          {to.label || to.name}
        </text>
        {from && a && (
          <text className="bell-label" x={a[0]} y={a[1] + (a[1] > dv ? px(28) : px(-16))} fontSize={px(14)}>
            {from.label || from.name}
          </text>
        )}
      </g>
    </svg>
  );
}
