/*
 * The swap sheet (wave 2 brief 2.3): choose another bag for a cup, then optionally say why.
 * Every other bag is listed: ready ones, resting ones, and the ones that cannot be used today
 * with the reason.
 * Closing it (Escape, Close, backdrop or a swipe down) changes nothing.
 */
import { Button } from '@brewday/ui/components/button';
import { ChipGroup } from '@brewday/ui/components/chip-group';
import { freshnessText } from '@brewday/ui/components/freshness-bar';
import { ListGroup, ListRow } from '@brewday/ui/components/list-row';
import { Sheet } from '@brewday/ui/components/sheet';
import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';

import type { BagState, Id, SwapReason } from '../../../contracts';
import type { SwapOptions } from '../hooks/useTodayView';
import { initialSwapState, swapReducer, type SwapAction } from './swapReducer';
import { blockedText, plural, SWAP_REASONS, swapEffect } from './words';

export interface SwapSheetProps {
  /** Name of the bag the cup has now. */
  currentName: string;
  /** Bags to offer, and the ones that cannot be used today. */
  options: SwapOptions;
  /** The minutes set for today, to say why a coffee does not fit. */
  brewMinutes: number;
  /** The button that opens the sheet. Focus returns to it when the sheet closes. */
  trigger: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Saves the swap. The sheet closes when it resolves and stays open if it throws. */
  onConfirm: (bagId: Id, bagName: string, reason: SwapReason | undefined) => Promise<void>;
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

/** One group of coffees that can be picked; nothing when it is empty. */
function SwapGroup({
  label,
  states,
  dispatch,
}: {
  label: string;
  states: readonly BagState[];
  dispatch: (action: SwapAction) => void;
}) {
  if (states.length === 0) return null;
  return (
    <ListGroup label={label}>
      {states.map((s) => (
        <ListRow
          key={s.bag.id}
          title={s.bag.name}
          subtitle={rowSubtitle(s)}
          onPress={() => dispatch({ type: 'CHOOSE', bagId: s.bag.id })}
        />
      ))}
    </ListGroup>
  );
}

export function SwapSheet({
  currentName,
  options,
  brewMinutes,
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

  const candidates = [...options.ready, ...options.resting];
  const chosen =
    state.step === 'reason' ? candidates.find((c) => c.bag.id === state.bagId) : undefined;
  const effect = state.step === 'reason' ? swapEffect(state.reason, currentName) : undefined;

  const confirm = async (reason: SwapReason | undefined) => {
    if (state.step !== 'reason' || !chosen) return;
    setSaving(true);
    setFailed(false);
    try {
      await onConfirm(state.bagId, chosen.bag.name, reason);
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
        <div ref={list} className="flex flex-col gap-4 pb-2">
          {candidates.length === 0 ? (
            <p className="pt-2 text-body text-text">
              {options.blocked.length === 0
                ? 'There is no other coffee to swap to.'
                : 'No other coffee can be brewed today.'}
            </p>
          ) : null}
          <SwapGroup label="Other coffees" states={options.ready} dispatch={dispatch} />
          <SwapGroup label="Still resting" states={options.resting} dispatch={dispatch} />
          {options.blocked.length > 0 ? (
            <ListGroup label="Not today">
              {options.blocked.map(({ state: s, why }) => (
                <ListRow
                  key={s.bag.id}
                  title={s.bag.name}
                  subtitle={blockedText(why, brewMinutes)}
                />
              ))}
            </ListGroup>
          ) : null}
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
          <p role="status" className="text-subhead text-text empty:sr-only">
            {effect ?? ''}
          </p>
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
