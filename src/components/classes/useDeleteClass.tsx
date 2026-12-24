import { useState } from 'react';
import type { ClassInfo } from '../../types';
import { useData } from '../../data/DataProvider';
import { errorText, settleSoon } from '../../lib/settle';
import { useReceipt } from '../Receipt';
import { Button, Modal } from '../ui';

/**
 * Deletes a class, with Undo in the receipt bar. A class with homework first asks what happens to
 * the homework; one without goes straight away.
 */
export function useDeleteClass(
  cls: ClassInfo | undefined,
  { onDeleting, onDeleted, onStopped }: { /** before anything is deleted */ onDeleting: () => void; onDeleted: () => void; /** it failed, or the user changed their mind */ onStopped: () => void },
) {
  const { assignments, deleteClass, saveClass, deleteAssignment, saveAssignment } = useData();
  const say = useReceipt();
  const [asking, setAsking] = useState(false);
  const [mode, setMode] = useState<'keep' | 'delete'>('keep');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const linked = cls ? assignments.filter((a) => a.classId === cls.id) : [];
  const n = linked.length;
  const name = cls?.name || 'Untitled class';

  const run = async () => {
    if (!cls) return;
    setBusy(true);
    setError(null);
    onDeleting();
    const gone = linked;
    const remove = async () => {
      // homework first, so none is left pointing at a deleted class if something fails
      await settleSoon(Promise.all(gone.map((a) => (mode === 'delete' ? deleteAssignment(a.id) : saveAssignment({ ...a, classId: null })))));
      await settleSoon(deleteClass(cls.id));
    };
    try {
      await remove();
      const homework = n === 0 ? undefined : mode === 'delete' ? `Its ${n === 1 ? 'homework' : `${n} assignments`} went with it` : `Its homework is still on your list`;
      say({
        title: `${name} is deleted`,
        detail: homework,
        undo: async () => {
          await settleSoon(saveClass(cls));
          await settleSoon(Promise.all(gone.map((a) => saveAssignment(a))));
        },
        redo: remove,
        undone: { title: `${name} is back`, detail: n > 0 ? 'With its homework' : undefined },
      });
      onDeleted();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
      onStopped();
    }
  };

  const close = () => {
    setAsking(false);
    setError(null);
    onStopped();
  };

  return {
    busy,
    /** why a delete that asked nothing didn't work, for the form (elsewhere the bar says it) */
    error: asking ? null : error,
    start: () => (n > 0 ? setAsking(true) : void run()),
    dialog: (
      <Modal
        open={asking}
        onClose={busy ? () => {} : close}
        title={`Delete ${name}?`}
        footer={
          <>
            <Button onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={run} disabled={busy}>
              {busy ? 'Deleting…' : mode === 'delete' ? `Delete class and ${n} ${n === 1 ? 'assignment' : 'assignments'}` : 'Delete class'}
            </Button>
          </>
        }
      >
        <fieldset className="cls-fieldset">
          <legend>What should happen to its {n === 1 ? 'assignment' : `${n} assignments`}?</legend>
          <label className="check">
            <input type="radio" name="del-mode" checked={mode === 'keep'} onChange={() => setMode('keep')} />
            <span>Keep {n === 1 ? 'it' : 'them'} in Homework, without a class</span>
          </label>
          <label className="check">
            <input type="radio" name="del-mode" checked={mode === 'delete'} onChange={() => setMode('delete')} />
            <span>Delete {n === 1 ? 'it' : 'them'} too</span>
          </label>
        </fieldset>
        {error && (
          <p className="form-error" role="alert">
            That didn’t work. {error} The class is still here.
          </p>
        )}
      </Modal>
    ),
  };
}
