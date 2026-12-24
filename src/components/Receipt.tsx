// The receipt bar: after every change it says what happened and what that means, with Undo. There
// is one bar, always in the same place (just above the tabs), and the newest change replaces the
// last one. It stays until you move to another screen, so nobody has to race a timer.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useData } from '../data/DataProvider';
import { settleSoon } from '../lib/settle';

export interface Receipt {
  /** what happened: 'Problem set 7.3 is done' */
  title: string;
  /** what it means: '35 minutes off your list' */
  detail?: string;
  undo?: () => Promise<unknown>;
  /** offered after Undo */
  redo?: () => Promise<unknown>;
  /** what the bar says after Undo */
  undone?: { title: string; detail?: string };
}

interface Shown {
  receipt: Receipt;
  phase: 'done' | 'undone';
  at: number;
}

interface ReceiptState {
  shown: Shown | null;
  say(r: Receipt): void;
  flip(): Promise<void>;
  clear(): void;
}

const noop = () => undefined;
const ReceiptContext = createContext<ReceiptState>({ shown: null, say: noop, flip: async () => undefined, clear: noop });

export function ReceiptProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const latest = useRef<Shown | null>(null);
  latest.current = shown;

  const say = useCallback((receipt: Receipt) => setShown({ receipt, phase: 'done', at: Date.now() }), []);
  const clear = useCallback(() => setShown(null), []);
  const flip = useCallback(async () => {
    const s = latest.current;
    const run = s && (s.phase === 'done' ? s.receipt.undo : s.receipt.redo);
    if (!s || !run) return;
    await settleSoon(run());
    // a newer change may have replaced this receipt meanwhile
    if (latest.current === s) setShown({ receipt: s.receipt, phase: s.phase === 'done' ? 'undone' : 'done', at: Date.now() });
  }, []);

  const value = useMemo(() => ({ shown, say, flip, clear }), [shown, say, flip, clear]);
  return <ReceiptContext.Provider value={value}>{children}</ReceiptContext.Provider>;
}

/** `say(receipt)` puts a change in the bar */
export function useReceipt() {
  return useContext(ReceiptContext).say;
}

/** a page that closes right after its change (delete, save) keeps its receipt through the move */
const KEEP_MS = 1500;

const FORMS = /^\/(classes\/(new|[^/]+\/edit)|homework\/[^/]+)$/;

export function ReceiptBar() {
  const { shown, flip, clear } = useContext(ReceiptContext);
  const { failed } = useData();
  const { pathname } = useLocation();
  const [busy, setBusy] = useState(false);
  const last = useRef(shown);
  last.current = shown;

  useEffect(() => {
    if (last.current && Date.now() - last.current.at > KEEP_MS) clear();
  }, [pathname, clear]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch {
      // a failed save replaces this bar with its own message
    } finally {
      setBusy(false);
    }
  };

  // the edit forms say it themselves, next to what you typed
  if (failed && !FORMS.test(pathname)) {
    return (
      <div className="receipt-spot">
        <div className="receipt" role="alert">
          <span className="receipt-text">
            <strong>{failed.title}</strong>
            <span>{failed.message}</span>
          </span>
          {failed.retry ? (
            <button type="button" disabled={busy} onClick={() => void act(failed.retry!)}>
              Try again
            </button>
          ) : (
            <button type="button" onClick={failed.dismiss}>
              Close
            </button>
          )}
        </div>
      </div>
    );
  }

  const r = shown?.receipt;
  const undone = shown?.phase === 'undone';
  const text = undone ? (r?.undone ?? { title: 'Put back the way it was' }) : r;
  const action = undone ? r?.redo && 'Redo' : r?.undo && 'Undo';
  // the live region stays mounted so screen readers hear each receipt
  return (
    <div className="receipt-spot" role="status">
      {shown && text && (
        <div className="receipt" key={shown.at}>
          <span className="receipt-text">
            <strong>{text.title}</strong>
            {text.detail && <span>{text.detail}</span>}
          </span>
          {action && (
            <button type="button" disabled={busy} onClick={() => void act(flip)}>
              {action}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
