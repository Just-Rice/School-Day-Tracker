import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { useData } from '../data/DataProvider';
import { useOnline } from '../hooks/useOnline';

export const changes = (n: number) => `${n} ${n === 1 ? 'change' : 'changes'}`;

/** where your data is right now, in a few words; never claims more than the app knows */
export function useSyncLine(): string {
  const { user } = useAuth();
  const { pending = 0, error } = useData();
  const online = useOnline();
  if (!user) return 'Saved on this device';
  if (!online) return pending > 0 ? `No signal, ${changes(pending)} waiting` : 'No signal, all saved here';
  if (pending > 0) return `Sending ${changes(pending)}`;
  if (error) return 'Not syncing right now';
  return 'Synced';
}

/** 'No signal' at the top of a screen, leading to what still works; nothing when online */
export function NoSignal() {
  return useOnline() ? null : <Link to="/signal">No signal</Link>;
}
