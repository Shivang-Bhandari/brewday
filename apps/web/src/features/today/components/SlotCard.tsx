/*
 * One cup of today (wave 2 brief 2.2): the pick on a BrewCard with Brewed it and Swap,
 * then "Brewed" with an optional thumbs up or down. A cup with no pick says why, in
 * plain words, with a link to the tab that can fix it.
 */
import { BrewCard } from '@brewday/ui/components/brew-card';
import { Button } from '@brewday/ui/components/button';
import { Card } from '@brewday/ui/components/card';
import { FreshnessBar, freshnessText } from '@brewday/ui/components/freshness-bar';
import { IconButton } from '@brewday/ui/components/icon-button';
import { useToast } from '@brewday/ui/components/toast';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';

import type { BagState, Id, ISODate, SwapReason } from '../../../contracts';
import { useTodayDeps } from '../hooks/deps';
import type { SlotView } from '../hooks/useTodayView';
import { SwapSheet } from './SwapSheet';
import { ThumbDownIcon, ThumbUpIcon } from './ThumbIcons';
import { methodAndDose, stockLine } from './words';

export interface SlotCardProps {
  view: SlotView;
  today: ISODate;
  cupsPerDay: number;
  candidates: BagState[];
}

const SAVE_FAILED = "That didn't save. Try again.";

export function SlotCard({ view, today, cupsPerDay, candidates }: SlotCardProps) {
  const { commands } = useTodayDeps();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const brewButton = useRef<HTMLButtonElement>(null);
  const brewedStatus = useRef<HTMLParagraphElement>(null);
  const ratedStatus = useRef<HTMLParagraphElement>(null);

  const brewed = view.brewEntryId !== undefined;
  // Focus moves to the new content: "Brewed" after brewing, the button again after Undo,
  // the rating's note after a thumb. Never on first render, so opening the screen
  // leaves focus where the shell put it.
  const wasBrewed = useRef(brewed);
  useEffect(() => {
    if (wasBrewed.current === brewed) return;
    wasBrewed.current = brewed;
    if (brewed) brewedStatus.current?.focus();
    else brewButton.current?.focus();
  }, [brewed]);
  const wasRated = useRef(view.rated);
  useEffect(() => {
    if (wasRated.current === view.rated) return;
    wasRated.current = view.rated;
    if (view.rated) ratedStatus.current?.focus();
  }, [view.rated]);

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

  const undo = async (entryId: Id) => {
    try {
      await commands.undoBrewed(entryId);
    } catch {
      toast.show({ message: SAVE_FAILED });
    }
  };

  const brew = async () => {
    setBusy(true);
    try {
      const entry = await commands.logBrewed(today, view.slot, bag.id);
      toast.show({
        message: 'Brewed.',
        actionLabel: 'Undo',
        actionAltText: `Undo brewing ${bag.name}`,
        duration: 8000,
        onAction: () => void undo(entry.id),
      });
    } catch {
      toast.show({ message: SAVE_FAILED });
    } finally {
      setBusy(false);
    }
  };

  const rate = async (thumbs: 'up' | 'down') => {
    try {
      await commands.rate(bag.id, today, thumbs);
    } catch {
      toast.show({ message: SAVE_FAILED });
    }
  };

  const swap = async (bagId: Id, reason: SwapReason | undefined) => {
    await commands.swap(today, view.slot, bagId, reason);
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
              candidates={candidates}
              open={swapOpen}
              onOpenChange={setSwapOpen}
              onConfirm={swap}
              trigger={
                <Button variant="onCard" disabled={busy}>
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
        {brewed ? (
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <p
              ref={brewedStatus}
              tabIndex={-1}
              className="text-headline font-semibold text-card-text outline-none"
            >
              Brewed
            </p>
            {view.rated ? (
              <p
                ref={ratedStatus}
                tabIndex={-1}
                className="text-subhead text-card-sub outline-none"
              >
                {view.rated === 'up' ? 'You liked it.' : 'Not one for you today.'}
              </p>
            ) : (
              <div role="group" aria-label="How was it? Optional" className="flex gap-2">
                <IconButton
                  variant="onCard"
                  label="I liked it"
                  icon={<ThumbUpIcon />}
                  onClick={() => void rate('up')}
                />
                <IconButton
                  variant="onCard"
                  label="Not for me"
                  icon={<ThumbDownIcon />}
                  onClick={() => void rate('down')}
                />
              </div>
            )}
          </div>
        ) : null}
      </div>
    </BrewCard>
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
