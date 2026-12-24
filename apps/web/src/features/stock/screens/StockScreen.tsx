/*
 * Beans (/stock, wave 2 brief section 4.1): every bag in three groups, In rotation and
 * resting, Frozen, and Finished (collapsed by default). Each row opens the bag.
 */
import { useId, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { Button } from '@brewday/ui/components/button';
import { EmptyState } from '@brewday/ui/components/empty-state';
import { freshnessText } from '@brewday/ui/components/freshness-bar';
import {
  AlertIcon,
  BeanIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  PassportIcon,
  PlusIcon,
} from '@brewday/ui/components/icons';
import { ListGroup, ListRow } from '@brewday/ui/components/list-row';
import { Loaded } from '@brewday/ui/components/loaded';
import { PageHeader } from '@brewday/ui/components/page-header';
import { Loading } from '@brewday/ui/components/skeleton';
import { useToast } from '@brewday/ui/components/toast';

import { COFFEE_REGIONS } from '../../../core';
import { AddBagSheet } from '../components/AddBagSheet';
import { dosesLeftText, formatAt, STORAGE_LABEL, staleText } from '../components/words';
import { useStockList, type StockRow } from '../hooks/useStockList';

export function StockScreen() {
  const list = useStockList();
  const [adding, setAdding] = useState(false);
  const toast = useToast();
  const navigate = useNavigate();

  // A new coffee joins at the bottom of the ranking, and the ranking decides what a heavy day
  // gets, so say so and offer the way to move it. The ranking is always there on Schedule too.
  const added = (name: string) => {
    const others = list ? list.active.length + list.frozen.length : 0;
    if (others === 0) toast.show({ message: `${name} added.` });
    else {
      toast.show({
        message: `${name} added, ranked last.`,
        actionLabel: 'Rank it',
        actionAltText: 'Rank it under Your coffees on Schedule',
        onAction: () => void navigate('/plan#rank'),
      });
    }
  };

  const addButton = (variant: 'primary' | 'secondary') => (
    <Button variant={variant} icon={<PlusIcon size={20} />} onClick={() => setAdding(true)}>
      Add a coffee
    </Button>
  );

  return (
    <>
      <PageHeader title="Beans" action={addButton('secondary')} />
      <Loaded value={list} fallback={<Loading label="Loading your coffees" />}>
        {(list) =>
          list.total === 0 ? (
            <EmptyState
              icon={<BeanIcon size={32} />}
              message="No coffees yet. Add the bags you have at home."
              action={addButton('primary')}
            />
          ) : (
            <div className="flex flex-col gap-6 pb-6">
              <ListGroup aria-label="Kaapi passport">
                <ListRow
                  asChild
                  leading={<PassportIcon />}
                  title="Kaapi passport"
                  subtitle={`${list.regionsBrewed} of ${COFFEE_REGIONS.length} Indian regions brewed`}
                  trailing={<ChevronRightIcon size={18} />}
                >
                  <Link to="/passport" />
                </ListRow>
              </ListGroup>
              {list.active.length > 0 ? (
                <ListGroup label="In rotation and resting">
                  {list.active.map((r) => (
                    <BagRow key={r.bag.id} row={r} />
                  ))}
                </ListGroup>
              ) : null}
              {list.frozen.length > 0 ? (
                <ListGroup label="Frozen">
                  {list.frozen.map((r) => (
                    <BagRow key={r.bag.id} row={r} />
                  ))}
                </ListGroup>
              ) : null}
              {list.finished.length > 0 ? <FinishedGroup rows={list.finished} /> : null}
            </div>
          )
        }
      </Loaded>
      <AddBagSheet open={adding} onOpenChange={setAdding} onAdded={(bag) => added(bag.name)} />
    </>
  );
}

function BagRow({ row }: { row: StockRow }) {
  const { bag, ageDays, dosesLeft, dosesWasted, finishedAt } = row;
  const finished = bag.status === 'finished';
  const details = [
    bag.roaster,
    finished
      ? finishedAt
        ? `Finished ${formatAt(finishedAt)}`
        : 'Finished'
      : STORAGE_LABEL[bag.storage],
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <ListRow
      asChild
      title={bag.name}
      subtitle={
        <span className="block whitespace-normal">
          {details}
          {!finished && ageDays !== undefined ? (
            <span className="block">
              {freshnessText({ ...bag.freshness, ageDays, frozen: bag.storage === 'frozen' })}
            </span>
          ) : null}
          {dosesWasted !== undefined && dosesWasted > 0 ? (
            <span className="mt-0.5 flex items-start gap-1 text-text">
              <AlertIcon size={16} className="mt-0.5 shrink-0 text-danger" />
              <span>
                <span className="sr-only">Warning: </span>
                {staleText(dosesWasted)}
              </span>
            </span>
          ) : null}
        </span>
      }
      trailing={
        <span className="flex items-center gap-1">
          {dosesLeft !== undefined ? dosesLeftText(dosesLeft) : null}
          <ChevronRightIcon size={18} />
        </span>
      }
    >
      <Link to={`/stock/${bag.id}`} />
    </ListRow>
  );
}

function FinishedGroup({ rows }: { rows: StockRow[] }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <div>
      <Button
        variant="quiet"
        className="px-1"
        aria-expanded={open}
        aria-controls={listId}
        icon={open ? <ChevronUpIcon size={20} /> : <ChevronDownIcon size={20} />}
        onClick={() => setOpen((o) => !o)}
      >
        Finished ({rows.length})
      </Button>
      <div id={listId} className="mt-2" hidden={!open}>
        {open ? (
          <ListGroup aria-label="Finished">
            {rows.map((r) => (
              <BagRow key={r.bag.id} row={r} />
            ))}
          </ListGroup>
        ) : null}
      </div>
    </div>
  );
}
