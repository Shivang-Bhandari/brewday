/*
 * The swap sheet (wave 2 brief 2.3): choose another bag for a cup, then optionally say why.
 * Closing it (Escape, Close, backdrop or a swipe down) changes nothing.
 */
import { Button } from '@brewday/ui/components/button';
import { ChipGroup } from '@brewday/ui/components/chip-group';
import { freshnessText } from '@brewday/ui/components/freshness-bar';
import { ListGroup, ListRow } from '@brewday/ui/components/list-row';
import { Sheet } from '@brewday/ui/components/sheet';
import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';

import type { BagState, Id, SwapReason } from '../../../contracts';
import { initialSwapState, swapReducer } from './swapReducer';
import { plural, SWAP_REASONS } from './words';

export interface SwapSheetProps {
  /** Name of the bag the cup has now. */
  currentName: string;
  /** Bags to offer, best first. */
  candidates: BagState[];
  /** The button that opens the sheet. Focus returns to it when the sheet closes. */
  trigger: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Saves the swap. The sheet closes when it resolves and stays open if it throws. */
  onConfirm: (bagId: Id, reason: SwapReason | undefined) => Promise<void>;
}

function rowSubtitle(s: BagState): string {
  const f = s.bag.freshness;
  const fresh = freshnessText({
    restDays: f.restDays,
    peakEndDay: f.peakEndDay,
    fadeEndDay: f.fadeEndDay,
    ageDays: s.ageDays,
    frozen: s.bag.storage === 'frozen',
  });
  return `${fresh}. ${plural(s.dosesLeft, 'dose')} left`;
}

export function SwapSheet({
  currentName,
  candidates,
  trigger,
  open,
  onOpenChange,
  onConfirm,
}: SwapSheetProps) {
  const [state, dispatch] = useReducer(swapReducer, initialSwapState);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const reasonHeading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const step = state.step;

  // Focus follows each step, so keyboard and screen reader users land on the new content.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (step === 'reason') reasonHeading.current?.focus();
    else list.current?.querySelector('button')?.focus();
  }, [step]);

  const close = (next: boolean) => {
    if (!next) {
      dispatch({ type: 'RESET' });
      setFailed(false);
    }
    onOpenChange(next);
  };

  const chosen =
    state.step === 'reason' ? candidates.find((c) => c.bag.id === state.bagId) : undefined;

  const confirm = async (reason: SwapReason | undefined) => {
    if (state.step !== 'reason') return;
    setSaving(true);
    setFailed(false);
    try {
      await onConfirm(state.bagId, reason);
      close(false);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      title="Swap this cup"
      description={`Instead of ${currentName}.`}
      trigger={trigger}
      open={open}
      onOpenChange={close}
      footer={
        state.step === 'reason' ? (
          <>
            <Button
              variant="primary"
              fullWidth
              disabled={saving}
              onClick={() => void confirm(state.reason)}
            >
              {`Swap to ${chosen?.bag.name ?? 'this coffee'}`}
            </Button>
            <Button variant="quiet" disabled={saving} onClick={() => dispatch({ type: 'BACK' })}>
              Back
            </Button>
          </>
        ) : undefined
      }
    >
      {state.step === 'choose' ? (
        <div ref={list}>
          {candidates.length === 0 ? (
            <p className="py-4 text-body text-text">No other coffee fits today&apos;s brew time.</p>
          ) : (
            <ListGroup label="Other coffees">
              {candidates.map((c) => (
                <ListRow
                  key={c.bag.id}
                  title={c.bag.name}
                  subtitle={rowSubtitle(c)}
                  onPress={() => dispatch({ type: 'CHOOSE', bagId: c.bag.id })}
                />
              ))}
            </ListGroup>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <h2
            ref={reasonHeading}
            tabIndex={-1}
            className="text-headline font-semibold text-text outline-none"
          >
            {`${chosen?.bag.name ?? 'This coffee'} it is. Why the change?`}
          </h2>
          <ChipGroup
            label="Reason (optional)"
            options={SWAP_REASONS}
            value={state.reason}
            onValueChange={(reason) => dispatch({ type: 'SET_REASON', reason })}
            disabled={saving}
          />
          <div>
            <Button
              variant="secondary"
              className="min-h-11 rounded-sm px-3.5 text-subhead"
              disabled={saving}
              onClick={() => void confirm(undefined)}
            >
              Skip
            </Button>
          </div>
          {failed ? (
            <p role="alert" className="text-subhead text-text">
              That didn&apos;t save. Try again.
            </p>
          ) : null}
        </div>
      )}
    </Sheet>
  );
}
