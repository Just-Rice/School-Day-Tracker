import type { SchoolId } from '../../types';
import { SCHOOL_LIST } from '../../schools';

const BLURB: Record<SchoolId, string> = {
  hsn: 'Grades 9 to 12. Bells, room map and walking directions.',
  cms: 'Grades 6 to 8. Bells, room map and walking directions.',
  other: 'You add the bell times. No map.',
};

/** School choice as big radio rows (keyboard: arrow keys move between them). */
export default function SchoolPicker({ value, onChange, name = 'school', compact }: { value: SchoolId; onChange: (id: SchoolId) => void; name?: string; compact?: boolean }) {
  return (
    <div className={'school-options' + (compact ? ' school-options-compact' : '')} role="radiogroup" aria-label="School">
      {SCHOOL_LIST.map((s) => (
        <label key={s.id} className={'school-option' + (value === s.id ? ' is-selected' : '')}>
          <input type="radio" name={name} value={s.id} checked={value === s.id} onChange={() => onChange(s.id)} />
          <span className="school-text">
            <strong>{s.id === 'other' ? 'Another school' : s.name}</strong>
            {!compact && s.address && <span className="muted">{s.address}</span>}
            <span className="muted">{BLURB[s.id]}</span>
          </span>
        </label>
      ))}
    </div>
  );
}
