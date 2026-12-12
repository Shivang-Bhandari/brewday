import { Button } from '@brewday/ui/components/button';
import { EmptyState } from '@brewday/ui/components/empty-state';
import { isRouteErrorResponse, useRouteError } from 'react-router';

export interface RouteErrorProps {
  /** True for the top-level boundary, which renders outside the layout's <main>. */
  standalone?: boolean;
}

/**
 * Error boundary for each route: a calm message and a reload button. Nothing is sent
 * anywhere (error reporting is one of the owner's undecided basics); the error is only
 * logged to the console for whoever is debugging.
 */
export function RouteError({ standalone = false }: RouteErrorProps) {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  if (!notFound) console.error(error);
  const body = (
    <>
      <h1 className="sr-only">{notFound ? 'Page not found' : 'Something went wrong'}</h1>
      <EmptyState
        message={
          notFound
            ? 'There is nothing here. Your coffee is safe.'
            : 'This screen hit a snag. Your coffee data is safe on this phone.'
        }
        action={
          <Button variant="primary" onClick={() => window.location.reload()}>
            Reload
          </Button>
        }
      />
    </>
  );
  return standalone ? <main className="mx-auto max-w-lg px-4">{body}</main> : body;
}
