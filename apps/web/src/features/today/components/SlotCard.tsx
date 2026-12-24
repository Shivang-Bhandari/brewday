/*
 * One cup of today (wave 2 brief 2.2): the pick on a BrewCard with Brewed it and Swap,
 * then "Brewed" with Undo and an optional thumbs up or down. A cup with no pick says why, in
 * plain words, with a link to the tab that can fix it.
 */
import { BrewCard } from '@brewday/ui/components/brew-card';
import { Button } from '@brewday/ui/components/button';
import { Card } from '@brewday/ui/components/card';
import { FreshnessBar, freshnessText } from '@brewday/ui/components/freshness-bar';
import { IconButton } from '@brewday/ui/components/icon-button';
import { useToast } from '@brewday/ui/components/toast';
import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router';

import type { Id, ISODate, SwapReason } from '../../../contracts';
import { useTodayDeps } from '../hooks/deps';
import type { SlotView, SwapOptions } from '../hooks/useTodayView';
import { SwapSheet } from './SwapSheet';
import { ThumbDownIcon, ThumbUpIcon } from './ThumbIcons';
import { methodAndDose, stockLine } from './words';

export interface SlotCardProps {
  view: SlotView;
  today: ISODate;
  cupsPerDay: number;
  brewMinutes: number;
  options: SwapOptions;
}

const SAVE_FAILED = "That didn't save. Try again.";

export function SlotCard({ view, today, cupsPerDay, brewMinutes, options }: SlotCardProps) {
  const { commands } = useTodayDeps();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const brewButton = useRef<HTMLButtonElement>(null);
  const brewedStatus = useRef<HTMLParagraphElement>(null);

  const brewed = view.brewEntryId !== undefined;
  // Focus moves to the new content: "Brewed" after brewing, the button again after Undo.
  // Never on first render, so opening the screen leaves focus where the shell put it.
  const wasBrewed = useRef(brewed);
  useEffect(() => {
    if (wasBrewed.current === brewed) return;
    wasBrewed.current = brewed;
    if (brewed) brewedStatus.current?.focus();
    else brewButton.current?.focus();
  }, [brewed]);

  const cupLabel = cupsPerDay > 1 ? `Cup ${view.slot + 1}` : undefined;

  if (!view.bag) {
    return <EmptyCup view={view} cupLabel={cupLabel} />;
  }

  const bag = view.bag;
  const eyebrow = [cupLabel, bag.roaster].filter(Boolean).join(' · ') || undefined;
  const curve = bag.freshness;
  const freshness = {
    restDays: curve.restDays,
    peakEndDay: curve.peakEndDay,
    fadeEndDay: curve.fadeEndDay,
    ageDays: view.state?.ageDays ?? null,
    frozen: bag.storage === 'frozen',
  };

  // Undo stays on the card for as long as the brew is today's, not just for a few seconds.
  const undo = async (entryId: Id) => {
    setBusy(true);
    try {
      await commands.undoBrewed(entryId);
    } catch {
      toast.show({ message: SAVE_FAILED });
    } finally {
      setBusy(false);
    }
  };

  const brew = async () => {
    setBusy(true);
    try {
      await commands.logBrewed(today, view.slot, bag.id);
    } catch {
      toast.show({ message: SAVE_FAILED });
    } finally {
      setBusy(false);
    }
  };

  const rate = async (thumbs: 'up' | 'down') => {
    if (thumbs === view.rated) return;
    try {
      await commands.rate(bag.id, today, thumbs);
    } catch {
      toast.show({ message: SAVE_FAILED });
    }
  };

  const swap = async (bagId: Id, bagName: string, reason: SwapReason | undefined) => {
    await commands.swap(today, view.slot, bagId, reason);
    toast.show({ message: `Swapped to ${bagName}.` });
  };

  return (
    <BrewCard
      eyebrow={eyebrow}
      title={bag.name}
      details={methodAndDose(view.method?.name, bag.doseGrams)}
      actions={
        brewed ? undefined : (
          <>
            <Button ref={brewButton} variant="onCard" disabled={busy} onClick={() => void brew()}>
              Brewed it
            </Button>
            <SwapSheet
              currentName={bag.name}
              options={options}
              brewMinutes={brewMinutes}
              open={swapOpen}
              onOpenChange={setSwapOpen}
              onConfirm={swap}
              trigger={
                <Button variant="secondary" disabled={busy}>
                  Swap
                </Button>
              }
            />
          </>
        )
      }
    >
      <div className="flex flex-col gap-2">
        {view.assignment && !brewed ? (
          <p className="text-subhead text-card-text">{view.assignment.reason}</p>
        ) : null}
        <div aria-hidden>
          <FreshnessBar {...freshness} hideText />
        </div>
        <p className="text-footnote text-card-sub">{freshnessText(freshness)}</p>
        {view.state ? (
          <p className="text-footnote text-card-sub">
            {stockLine(view.state.gramsLeft, view.state.dosesLeft)}
          </p>
        ) : (
          <p className="text-footnote text-card-sub">This bag is finished.</p>
        )}
        {view.brewEntryId !== undefined ? (
          <BrewedPanel
            statusRef={brewedStatus}
            bagName={bag.name}
            rated={view.rated}
            busy={busy}
            onUndo={() => void undo(view.brewEntryId as Id)}
            onRate={(thumbs) => void rate(thumbs)}
          />
        ) : null}
      </div>
    </BrewCard>
  );
}

interface BrewedPanelProps {
  statusRef: RefObject<HTMLParagraphElement | null>;
  bagName: string;
  rated: 'up' | 'down' | undefined;
  busy: boolean;
  onUndo: () => void;
  onRate: (thumbs: 'up' | 'down') => void;
}

/** After brewing: "Brewed" with Undo, and an optional rating that can be changed. */
function BrewedPanel({ statusRef, bagName, rated, busy, onUndo, onRate }: BrewedPanelProps) {
  const labelId = useId();
  const picked = 'bg-text! text-surface!';
  return (
    <div className="mt-1 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <p
          ref={statusRef}
          tabIndex={-1}
          className="text-headline font-semibold text-card-text outline-none"
        >
          Brewed
        </p>
        <Button
          variant="secondary"
          disabled={busy}
          aria-label={`Undo brewing ${bagName}`}
          onClick={onUndo}
        >
          Undo
        </Button>
      </div>
      <div role="group" aria-labelledby={labelId} className="flex flex-wrap items-center gap-2">
        <p id={labelId} className="mr-1 text-subhead text-card-text">
          How was it? <span className="text-card-sub">Optional</span>
        </p>
        <IconButton
          label="I liked it"
          aria-pressed={rated === 'up'}
          icon={<ThumbUpIcon />}
          className={rated === 'up' ? picked : undefined}
          onClick={() => onRate('up')}
        />
        <IconButton
          label="Not for me"
          aria-pressed={rated === 'down'}
          icon={<ThumbDownIcon />}
          className={rated === 'down' ? picked : undefined}
          onClick={() => onRate('down')}
        />
      </div>
      <p role="status" className="text-subhead text-card-sub empty:sr-only">
        {rated === 'up' ? 'You liked it.' : rated === 'down' ? 'Not one for you today.' : ''}
      </p>
    </div>
  );
}

function EmptyCup({ view, cupLabel }: { view: SlotView; cupLabel: string | undefined }) {
  const titleId = useId();
  const title = cupLabel ? `${cupLabel}: nothing planned` : 'Nothing planned for this cup';
  let text = 'There is no pick for this cup yet.';
  let link = { to: '/plan', label: 'Open Schedule' };
  if (view.gap === 'runs_out') {
    text = 'There is no coffee left for this cup.';
    link = { to: '/stock', label: 'Add a coffee in Beans' };
  } else if (view.gap === 'no_time') {
    text = 'None of your brew methods fits the time set for today.';
    link = { to: '/plan', label: "Change today's time in Schedule" };
  }
  return (
    <Card asChild>
      <section aria-labelledby={titleId}>
        <h2 id={titleId} className="text-headline font-semibold text-text">
          {title}
        </h2>
        <p className="mt-1 text-body text-text">{text}</p>
        <div className="mt-3">
          <Button asChild variant="secondary">
            <Link to={link.to}>{link.label}</Link>
          </Button>
        </div>
      </section>
    </Card>
  );
}
