/**
 * Step 5's writes (wave 2 brief 1.2), run when the person leaves step 4. Nothing from
 * steps 2 to 4 is written before this, so someone who quits early leaves no half-made
 * rotation.
 *
 * Each data command is its own transaction, so a failure can leave some bags saved. Every
 * saved bag is reported back (onBagSaved) and recorded on its draft, so a retry skips it
 * and never adds a bag twice.
 *
 * onboardingDone is NOT set here: the app shell's guard sends every /onboarding path to /
 * as soon as it is true, which would hide the reveal. It is set when the person presses
 * Start on the reveal.
 */
import {
  DEFAULT_ROAST_LEVEL,
  type DataCommands,
  type Id,
  type ISODate,
  type NewBagInput,
  type PlannerService,
} from '../../../contracts';
import type { DraftBag, OnboardingState } from './flowState';

/** Busyness and importance of a day nobody marked (data layer default, wave 1 brief 3.6). */
export const ORDINARY_DAY = { busyness: 3, important: false } as const;
/** A day marked heavy in step 4 (wave 2 brief 1.2). */
export const HARD_DAY = { busyness: 5, important: true } as const;

export interface CommitArgs {
  state: OnboardingState;
  commands: Pick<DataCommands, 'addBag' | 'setRanks' | 'setDayPlan' | 'requestPersistentStorage'>;
  planner: Pick<PlannerService, 'replan'>;
  /** Ids of bags already in the database that no draft made, in their current rank order. */
  otherActiveBagIds: readonly Id[];
  /** The days step 4 showed; marks outside them are dropped. */
  window: readonly ISODate[];
  onBagSaved: (key: string, savedId: Id) => void;
  onHardDaysSaved: (dates: ISODate[]) => void;
}

export function toNewBag(draft: DraftBag): NewBagInput {
  const input: NewBagInput = {
    name: draft.name.trim(),
    roastLevel: draft.roastLevel ?? DEFAULT_ROAST_LEVEL,
  };
  if (draft.age === 'frozen') input.storage = 'frozen';
  else input.storage = 'sealed';
  if (draft.roastDate) input.roastDate = draft.roastDate;
  else if (draft.age && draft.age !== 'frozen') input.ageChip = draft.age;
  else input.ageChip = 'unknown';
  return input;
}

export async function commitOnboarding({
  state,
  commands,
  planner,
  otherActiveBagIds,
  window,
  onBagSaved,
  onHardDaysSaved,
}: CommitArgs): Promise<void> {
  // 1. Bags, in the ranked order, skipping any a previous try already saved.
  const savedIds: Id[] = [];
  for (const draft of state.draftBags) {
    if (draft.savedId !== undefined) {
      savedIds.push(draft.savedId);
      continue;
    }
    const bag = await commands.addBag(toNewBag(draft));
    onBagSaved(draft.key, bag.id);
    savedIds.push(bag.id);
  }

  // 2. Ranks: the drafts as ranked, then any other bag that was already there.
  const mine = new Set(savedIds);
  await commands.setRanks([...savedIds, ...otherActiveBagIds.filter((id) => !mine.has(id))]);

  // 3. Hard days, and any day marked on an earlier pass and unmarked since.
  const inWindow = new Set(window);
  const hard = state.hardDays.filter((d) => inWindow.has(d));
  for (const date of hard) await commands.setDayPlan(date, HARD_DAY);
  for (const date of state.savedHardDays) {
    if (!hard.includes(date)) await commands.setDayPlan(date, ORDINARY_DAY);
  }
  onHardDaysSaved(hard);

  // 4. Ask the browser to keep the data. A refusal is not a failure.
  await commands.requestPersistentStorage();

  // 5. The first plan, so the reveal has picks to show.
  await planner.replan('manual');
}
