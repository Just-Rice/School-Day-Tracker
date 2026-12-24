import { useEffect } from 'react';
import { Link, useRouteError } from 'react-router-dom';
import { Button, Page } from './ui';

/**
 * Shown in place of a page that crashed while rendering (e.g. on data it didn't expect), so one
 * bad record doesn't take down the whole app: inside the layout the nav still works.
 */
export default function PageError({ full }: { full?: boolean }) {
  const error = useRouteError();
  useEffect(() => {
    console.error(error);
  }, [error]);
  const body = (
    <Page title="This page broke">
      <p>That’s on the app, not you. Your classes and homework are safe, and the other pages still work.</p>
      <div className="row">
        <Link className="btn btn-primary" to="/">
          Go to Today
        </Link>
        <Button onClick={() => window.location.reload()}>Try this page again</Button>
      </div>
    </Page>
  );
  return full ? <div className="main">{body}</div> : body;
}
