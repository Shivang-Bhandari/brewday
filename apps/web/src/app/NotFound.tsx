import { Button } from '@brewday/ui/components/button';
import { EmptyState } from '@brewday/ui/components/empty-state';
import { PageHeader } from '@brewday/ui/components/page-header';
import { Link } from 'react-router';

/** Any path no feature claims. */
export function NotFound() {
  return (
    <>
      <PageHeader title="Not found" />
      <EmptyState
        message="There is nothing at this address."
        action={
          <Button asChild variant="primary">
            <Link to="/">Go to Today</Link>
          </Button>
        }
      />
    </>
  );
}
