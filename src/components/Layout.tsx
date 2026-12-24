import { useEffect, type MouseEvent } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { useData } from '../data/DataProvider';
import { SCHOOLS } from '../schools';
import { Spinner } from './ui';
import { ReceiptBar } from './Receipt';
import { useSyncLine } from './Signal';
import { paintStatusBar } from './useTakeover';
import ImportLocalDataBanner from './account/ImportLocalDataBanner';

/** Four tabs that never move. Every other screen belongs to one of them. */
const NAV = [
  { to: '/', label: 'Today', section: /^\/($|bells|signal|settings)/ },
  { to: '/week', label: 'Week', section: /^\/(week|schedule|classes)/ },
  { to: '/homework', label: 'Homework', section: /^\/homework/ },
  { to: '/map', label: 'Map', section: /^\/map/ },
];

/**
 * The skip link focuses <main> itself: with hash routes, following href="#main" would be a
 * navigation to the route /main (an unknown route, so Today).
 */
function skipToMain(e: MouseEvent) {
  e.preventDefault();
  document.getElementById('main')?.focus();
}

/** Applies the theme and school accent to <html> */
export function useAppearance() {
  const { profile } = useData();
  useEffect(() => {
    const root = document.documentElement;
    if (profile.theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', profile.theme);
    root.style.setProperty('--school', SCHOOLS[profile.schoolId]?.color ?? '#1f45a8');
    paintStatusBar();
    if (profile.theme !== 'system' || typeof matchMedia === 'undefined') return;
    const dark = matchMedia('(prefers-color-scheme: dark)');
    dark.addEventListener?.('change', paintStatusBar);
    return () => dark.removeEventListener?.('change', paintStatusBar);
  }, [profile.theme, profile.schoolId]);
}

export default function Layout() {
  const { user, loading: authLoading, firebaseEnabled } = useAuth();
  const { profile, loading, error, failed } = useData();
  const sync = useSyncLine();
  const loc = useLocation();
  useAppearance();
  // a new screen opens at its top; Back keeps the place the browser restores
  const back = useNavigationType() === 'POP';
  useEffect(() => {
    if (!back) document.documentElement.scrollTop = 0;
    // only when the screen changes, not when its filters do
  }, [loc.pathname]);

  if (authLoading || loading) {
    return (
      <div className="center-screen">
        <Spinner />
      </div>
    );
  }
  // a save that failed is the receipt bar's to tell, with Try again
  const notLoading = error && error !== failed?.message;
  // the whole link, query included (a shared #/map?to=214), for onboarding to come back to
  if (!profile.onboarded) return <Navigate to="/welcome" replace state={{ from: loc.pathname + loc.search }} />;

  return (
    <div className="app">
      <a className="skip" href="#main" onClick={skipToMain}>
        Skip to content
      </a>
      <nav className="nav" aria-label="Main">
        <ul>
          {NAV.map((n) => (
            <li key={n.to}>
              <Link to={n.to} className={'nav-link' + (n.section.test(loc.pathname) ? ' active' : '')} aria-current={loc.pathname === n.to ? 'page' : n.section.test(loc.pathname) ? 'true' : undefined}>
                {n.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="nav-foot">{user || !firebaseEnabled ? <Link to="/signal">{sync}</Link> : <Link to="/login">Sign in to sync</Link>}</div>
      </nav>
      <main id="main" className="main" tabIndex={-1}>
        {notLoading && (
          <div className="banner banner-error" role="alert">
            {error}
          </div>
        )}
        <ImportLocalDataBanner />
        <Outlet />
      </main>
      <ReceiptBar />
    </div>
  );
}
