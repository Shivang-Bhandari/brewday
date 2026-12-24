/*
 * A list row for one coffee. It opens the bag's page; a sample has no page, so its row is
 * plain text.
 */
import { Link } from 'react-router';

import { ChevronRightIcon } from '@brewday/ui/components/icons';
import { ListRow } from '@brewday/ui/components/list-row';

export interface BagLinkRowProps {
  bagId: string;
  title: string;
  subtitle: string;
  sample: boolean;
}

export function BagLinkRow({ bagId, title, subtitle, sample }: BagLinkRowProps) {
  const wrapped = <span className="block whitespace-normal">{subtitle}</span>;
  if (sample) return <ListRow title={title} subtitle={wrapped} trailing="Sample" />;
  return (
    <ListRow asChild title={title} subtitle={wrapped} trailing={<ChevronRightIcon size={18} />}>
      <Link to={`/stock/${bagId}`} />
    </ListRow>
  );
}
