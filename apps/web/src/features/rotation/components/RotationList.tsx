/*
 * The rotation: one row per bag that is not finished, in rank order, with where it stands
 * in its freshness window and how many doses are left. A row opens the bag (/stock/:bagId,
 * owned by the stock feature; linked by path only).
 *
 * Reorder switches the list to the kit's SortableList (drag, keyboard or Move buttons).
 * The new order is kept as a list of ids until Save, which calls setRanks; Cancel drops it.
 */
import { Button } from '@brewday/ui/components/button';
import { FreshnessBar } from '@brewday/ui/components/freshness-bar';
import { AlertIcon, ChevronRightIcon } from '@brewday/ui/components/icons';
import { ListGroup } from '@brewday/ui/components/list-row';
import { SortableList } from '@brewday/ui/components/sortable-list';
import { Tile } from '@brewday/ui/components/tile';
import { useCallback, useId, useRef, useState, type RefCallback } from 'react';
import { Link } from 'react-router';

import type { BagState, Id, ISODate, PlanWarning } from '../../../contracts';
import { bagStatus, dosesLeftText, staleText } from './words';

export interface RotationListProps {
  /** Bags that are not finished. Shown in rank order. */
  states: readonly BagState[];
  warnings: readonly PlanWarning[];
  today: ISODate;
  /** Open in reorder mode, as when the person comes to rank a coffee they just added. */
  startReorder?: boolean;
  /** Saves the new order. Rejects when the save fails. */
  onSaveRanks: (orderedIds: Id[]) => Promise<void>;
}

type Mode = { kind: 'view' } | { kind: 'reorder'; order: Id[]; saving: boolean; failed: boolean };

/** The draft order, kept in step with the live bags: new bags go last, gone bags drop out. */
function currentOrder(draft: readonly Id[], ranked: readonly BagState[]): Id[] {
  const live = new Set(ranked.map((s) => s.bag.id));
  const kept = draft.filter((id) => live.has(id));
  const added = ranked.map((s) => s.bag.id).filter((id) => !kept.includes(id));
  return [...kept, ...added];
}

/** Focuses `el` when it is the element focus was waiting for, then clears the wait. */
function focusIfNext<T extends string>(
  next: { current: T | null },
  target: T,
  el: HTMLElement | null,
): void {
  if (el && next.current === target) {
    next.current = null;
    el.focus();
  }
}

export function RotationList({
  states,
  warnings,
  today,
  startReorder: reorderFirst = false,
  onSaveRanks,
}: RotationListProps) {
  const headingId = useId();
  const [mode, setMode] = useState<Mode>(() =>
    reorderFirst && states.length > 1
      ? {
          kind: 'reorder',
          order: [...states].sort((a, b) => a.bag.rank - b.bag.rank).map((s) => s.bag.id),
          saving: false,
          failed: false,
        }
      : { kind: 'view' },
  );
  // Where focus goes once the next view mounts. Focus is moved in ref callbacks, which run
  // while React commits, so it lands on the new content before anything else can run.
  const focusNext = useRef<'intro' | 'button' | null>(mode.kind === 'reorder' ? 'intro' : null);
  const reorderButton = useCallback((el: HTMLButtonElement | null) => {
    focusIfNext(focusNext, 'button', el);
  }, []);
  const reorderIntro = useCallback((el: HTMLParagraphElement | null) => {
    focusIfNext(focusNext, 'intro', el);
  }, []);

  const ranked = [...states].sort((a, b) => a.bag.rank - b.bag.rank);
  const stale = new Map<Id, number>();
  for (const w of warnings) if (w.type === 'will_go_stale') stale.set(w.bagId, w.dosesWasted);

  const startReorder = () => {
    focusNext.current = 'intro';
    setMode({ kind: 'reorder', order: ranked.map((s) => s.bag.id), saving: false, failed: false });
  };
  const stopReorder = () => {
    focusNext.current = 'button';
    setMode({ kind: 'view' });
  };

  const save = async (order: Id[]) => {
    setMode({ kind: 'reorder', order, saving: true, failed: false });
    try {
      await onSaveRanks(order);
      stopReorder();
    } catch {
      setMode({ kind: 'reorder', order, saving: false, failed: true });
    }
  };

  const byId = new Map(ranked.map((s) => [s.bag.id, s]));

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id={headingId} className="text-title-s text-text">
          Your coffees
        </h2>
        {mode.kind === 'view' ? (
          <Button ref={reorderButton} onClick={startReorder} disabled={ranked.length < 2}>
            Reorder
          </Button>
        ) : null}
      </div>

      {mode.kind === 'view' ? (
        <ListGroup aria-labelledby={headingId}>
          {ranked.map((state) => (
            <RotationRow
              key={state.bag.id}
              state={state}
              today={today}
              staleDoses={stale.get(state.bag.id)}
            />
          ))}
        </ListGroup>
      ) : (
        <ReorderPanel
          introRef={reorderIntro}
          order={currentOrder(mode.order, ranked)}
          names={(id) => byId.get(id)?.bag.name ?? 'Coffee'}
          saving={mode.saving}
          failed={mode.failed}
          onReorder={(order) => setMode({ ...mode, order, failed: false })}
          onSave={save}
          onCancel={stopReorder}
        />
      )}
    </section>
  );
}

interface RotationRowProps {
  state: BagState;
  today: ISODate;
  staleDoses: number | undefined;
}

function RotationRow({ state, today, staleDoses }: RotationRowProps) {
  const { bag, ageDays, dosesLeft } = state;
  const frozen = bag.storage === 'frozen';
  return (
    <li>
      <Link
        to={`/stock/${bag.id}`}
        className="flex min-h-11 w-full cursor-pointer items-start gap-3 rounded-sm py-3 text-left transition-colors duration-150 hover:bg-chip/40 active:bg-chip/60"
      >
        <Tile tone={bag.rank === 1 ? 'accent' : 'chip'} accessibleLabel={`Rank ${bag.rank}`}>
          {String(bag.rank)}
        </Tile>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-headline text-text">{bag.name}</span>
          {/* The bar repeats the status line below, so it is hidden from screen readers. */}
          <span aria-hidden className="block py-1">
            <FreshnessBar
              restDays={bag.freshness.restDays}
              peakEndDay={bag.freshness.peakEndDay}
              fadeEndDay={bag.freshness.fadeEndDay}
              ageDays={ageDays}
              frozen={frozen}
              hideText
            />
          </span>
          <span className="text-footnote text-text-muted">
            {bagStatus(state, today)} · {dosesLeftText(dosesLeft)}
          </span>
          {staleDoses !== undefined && staleDoses > 0 ? (
            <span className="flex items-start gap-1.5 text-footnote text-text">
              <AlertIcon size={16} className="mt-px shrink-0 text-danger" />
              <span>
                <span className="sr-only">Warning: </span>
                {staleText(staleDoses)}
              </span>
            </span>
          ) : null}
        </span>
        <ChevronRightIcon size={18} className="mt-1 shrink-0 text-text-muted" />
      </Link>
    </li>
  );
}

interface ReorderPanelProps {
  introRef: RefCallback<HTMLParagraphElement>;
  order: Id[];
  names: (id: Id) => string;
  saving: boolean;
  failed: boolean;
  onReorder: (order: Id[]) => void;
  onSave: (order: Id[]) => void;
  onCancel: () => void;
}

function ReorderPanel({
  introRef,
  order,
  names,
  saving,
  failed,
  onReorder,
  onSave,
  onCancel,
}: ReorderPanelProps) {
  return (
    <div className="flex flex-col gap-3">
      <p ref={introRef} tabIndex={-1} className="text-subhead text-text-muted outline-none">
        Put your favourite first. Drag a coffee, or use its Move up and Move down buttons.
      </p>
      <SortableList
        label="Your coffees, favourite first"
        items={order.map((id) => ({ id, label: names(id) }))}
        onReorder={onReorder}
      />
      {failed ? (
        <p role="alert" className="text-subhead text-text">
          The new order didn&apos;t save. Please try again.
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="quiet" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button onClick={() => onSave(order)} disabled={saving}>
          {saving ? 'Saving' : 'Save order'}
        </Button>
      </div>
    </div>
  );
}
