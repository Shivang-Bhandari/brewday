# Coffee app build brief: wave 2, the four feature screens

> Owner decisions in docs/decisions.md override this brief.

2026-12-12 · Shivang

**Four agents work in parallel in this wave, one per package.** Give each agent this whole doc, the wave 0 brief and the wave 1 brief, and tell it which package is its own. Start only after all three wave 1 pull requests are merged. Tags: [Certain] = verified or arithmetic. [Likely] = probably true, not verified. [Guessing] = a starting value to test.

## 0. Rules for every wave 2 agent

- **Edit only your own feature folder.** `src/features/<yours>/` holds `screens/`, `components/`, `hooks/` and `index.ts`. Replace the placeholder `index.ts` from wave 1 with your real routes. Never import another feature.
- **Read data only with the hooks** in `src/data` (`DataHooks`) and change it only with `DataCommands`. Never import Dexie. Never copy rows into React state or Zustand.
- **Every screen wraps each hook in ****`<Loaded>`** from the UI kit, so nothing shows an empty state while data loads.
- **Build only from ****`src/ui`**** components.** If you need one that is missing, build it inside your feature's `components/` folder and list it in your pull request so it can move to the kit later.
- **Short-lived state:** a typed `useReducer` for multi-step flows; a Zustand store in your feature folder only if two screens of your feature share it. No database rows in either.
- **Words on screen:** plain, calm, no streaks, no guilt ("You skipped yesterday" is out). Reasons for picks come from `PlannedSlot.reason`; never write your own.
- **Accessibility:** every control has a visible label or an accessible name; everything works by keyboard; focus moves to the new content after each step; axe shows zero violations.
- **Tests:** React Testing Library for screens with `fake-indexeddb` and the real data layer, plus fixtures from `src/fixtures`. Run `pnpm check` before the pull request. Title it "Wave 2, package N: name".
- **Out of scope for everyone:** learning from swaps (scores, Elo), the coffee details lookup, the weekly roaster refresh, photo scanning, the evening nudge, sign-in, sync, analytics, and the six undecided "missing basics".

## 1. Package 5: first-time flow (`src/features/onboarding`)

### 1.1 Goal

A new user sees their own first pick within about two minutes, before being asked for anything optional [Guessing on two minutes; it is a target to measure].

### 1.2 Flow and state

One route per step under `/onboarding`, driven by a typed reducer: `{ step: 'brew' | 'coffees' | 'rank' | 'days' | 'reveal'; draftBags: DraftBag[]; ... }` with actions `NEXT`, `BACK`, `ADD_BAG`, `REMOVE_BAG`, `UPDATE_BAG`, `REORDER`. Save the reducer state to `sessionStorage` after each action so a reload mid-flow resumes at the same step [Likely enough; a full reload loses nothing typed].

| Step | What the user does | What gets saved, and when |
|---|---|---|
| 1. How you brew | Cups a day (1, 2, 3) with `ChipGroup`, usual method from the seeded methods, or add one with name and minutes | `updateSettings({ cupsPerDay, defaultMethodId, defaultBrewMinutes: method.minutes })` on Next |
| 2. Add your coffees | One row per coffee: name (required) and an age chip (this week, 2 weeks, 3 to 4 weeks, older, frozen). Optional exact roast date behind "Add exact date". Next unlocks at 2 coffees | Nothing yet; drafts stay in the reducer |
| 3. Rank them | Drag into order of preference with `SortableList`, keyboard supported | Nothing yet |
| 4. Mark the hard days | Tap the days this week that look heavy (busyness 5, important). Skip button | Nothing yet |
| 5. The reveal | Tomorrow's coffee in large type, the week below, one reason per pick | On entering: `addBag` for each draft (storage 'frozen' for the frozen chip, else 'sealed'), `setRanks`, `setDayPlan` for each hard day, `updateSettings({ onboardingDone: true })`, `requestPersistentStorage()`, then wait for `planner.replan('manual')` |

Write everything in step 5 so a user who quits early leaves no half-made rotation. If any write fails, stay on step 4 with a retry banner and keep the drafts.

### 1.3 The reveal

- Show "Tomorrow" (or "Today" if it is before noon local time [Guessing on the cut-off]) with the bag name, method and its reason.
- The 7-day list below: weekday, bag, method, reason in smaller text.
- Warnings from `useWarnings()` as `Banner`s, worded for a first look ("Two of your coffees will pass their best before you finish them").
- With one coffee (`small_rotation`), say plainly that with one coffee there is little to sort and offer to add more; still finish onboarding.
- On iPhone in the browser (not installed), show a short card: "Add Coffee to your Home Screen so Safari doesn't clear your coffees after a week away", with the Share then Add to Home Screen steps. Detect iOS Safari not in standalone mode [Likely: `navigator.standalone === false` on iOS Safari]. No nudge or notification offer in the MVP.
- Button: "Start" goes to `/`.

### 1.4 Tests

- The full flow with 2 coffees and with 6 coffees ends on `/` with `onboardingDone` true, bags ranked as dragged and hard days saved.
- Keyboard-only run of the rank step.
- Reload on step 3 resumes on step 3 with drafts intact.
- A write failure on step 5 keeps the user on step 4 with drafts intact.
- Playwright timing check is wave 3's job; do not add one here.

## 2. Package 6: today screen (`src/features/today`)

### 2.1 Goal

One glance tells the user what to brew and how; one tap logs it.

### 2.2 Screen (`/`)

- For each slot today (1 to 3 cups), a `Card`: bag name large, roaster small, method and dose ("AeroPress, 15 g"), the reason, and a `FreshnessBar`.
- Primary button **Brewed it**: calls `logBrewed(date, slot, bagId)`, then shows a `Toast` "Brewed. Undo" for 8 seconds; Undo calls `undoBrewed` with the returned entry id.
- After brewing, the card shows "Brewed" with a quiet thumbs up and thumbs down that call `rate`. Optional, never asked twice.
- Secondary button **Swap** opens the swap sheet.
- Below the cards: tomorrow's pick in one line, and any warnings as `Banner`s with a link to Plan.
- Empty or broken states: no assignment for a slot (show the matching `runs_out` or `no_time` warning in plain words and a link to Stock or Plan); all bags finished (EmptyState with "Add a coffee" linking to Stock).

### 2.3 Swap sheet

1. Lists the other in-rotation bags that fit today's brew time, ordered by the planner's preference (rank, then freshness). Each row shows name, days left at its best, and doses left.
2. After choosing, one optional `ChipGroup`: prefer this one, no time, ran out, someone else is drinking, just felt like it. A "Skip" button is as large as the chips.
3. Confirm calls `swap(date, slot, chosenBagId, reason)`. The data layer locks the slot and re-plans; the card updates through the live query.

Use a small typed reducer for the sheet (`choose` then `reason`). Close on Escape or swipe down without changing anything.

### 2.4 Tests

- Brewed it, then Undo, leaves grams left unchanged.
- Brewing the last dose finishes the bag and the next plan no longer uses it.
- Swap with each reason writes the right log entry; "ran out" finishes the recommended bag; "no time" lowers today's brew minutes.
- Every empty state renders with its link.

## 3. Package 7: rotation and week planner (`src/features/rotation`, route `/plan`)

### 3.1 Goal

Show where each bag stands in its window, and let the user rate the next 7 days in about 30 seconds a week [Guessing on 30 seconds].

### 3.2 Rotation view (top of `/plan`)

- One row per non-finished bag, in rank order: name, `FreshnessBar`, a status line ("Resting, best from Tuesday", "At its best, 12 days left", "Fading, use soon", "Frozen"), and doses left.
- `will_go_stale` warnings sit on the matching row in plain words with the dose count.
- **Reorder** button switches the list to a `SortableList`; Save calls `setRanks`.
- Tapping a row opens `/stock/:bagId` (owned by package 8). Link to it by path only; do not import package 8's code.

### 3.3 Week planner (below, or a second segment on `/plan`)

- 7 rows from today (`settings.planDays`): weekday and date, a `Segmented` busyness 1 to 5, an "important" `Toggle`, and brew minutes as a `NumberField` (default from settings).
- Each change calls `setDayPlan` at once; no Save button. Rows with `source: 'default'` look lighter than rows the user set.
- Under each day, the planned bag and method with its reason, and a lock icon button that calls `setLock`. Locked days show the lock filled.
- One line at the top: "Defaults are fine if you skip this."

### 3.4 Tests

- Changing Thursday to busyness 5 and important moves the top-ranked fitting bag to Thursday after re-planning.
- Lowering a day's minutes below every method shows the `no_time` warning for that day.
- Locking a day keeps its bag after another change.
- Keyboard reorder saves the new ranks.

## 4. Package 8: stock and settings (`src/features/stock`, `src/features/settings`)

### 4.1 Stock list (`/stock`)

- Three groups: In rotation and resting, Frozen, Finished (collapsed by default).
- Each row: name, roaster, storage, doses left, and a stale warning if any.
- **Add a coffee** opens the add sheet; finished bags show their finish date.

### 4.2 Add a coffee

A sheet with a typed reducer. Fields: name (required), roaster, roast date (`DateField`) or an age chip, storage (sealed, open, frozen), grams in the bag (default 250), suitable methods (default all). Optional: origin, process, roast level, link to the coffee's page. Saves with `addBag`. Leave a clearly marked spot (a disabled "Fill details from the web" row, hidden behind a feature flag set to off) for the phase 2 lookup, so that brief does not have to redesign this sheet.

### 4.3 Bag detail (`/stock/:bagId`)

- All fields editable with `updateBag`, plus the freshness curve as three `NumberField`s (rest days, best until day, fades by day) with a "Reset to default" button.
- Storage change with `setStorage`, so frozen days are counted.
- **Correct grams** with `correctGrams`; **Finish bag** with `finishBag` behind a `Dialog`.
- The bag's history from `useLog({ bagId })`: brewed, swapped and rated entries in plain words, newest first.

### 4.4 Settings (`/settings`)

- Days to plan (3 to 14), cups a day (1 to 3), coffees in rotation (max), no-repeat gap, variety (a slider from "Stick with favourites" to "Mix it up", mapped to `varietyWeight` 0 to 1), default brew minutes, default dose.
- Brew methods: list, add, rename, change minutes with `upsertMethod`.
- **Export my data** calls `exportAll` and downloads `coffee-export-YYYY-MM-DD.json`. Explain in one line why it matters: data lives only on this device.
- **Keep my data on this device** shows whether persistent storage was granted and lets the user ask again.
- About: app version from the build.

### 4.5 Tests

- Add a coffee with only a name and an age chip; it appears in rotation with default freshness.
- Freezing then unfreezing a bag adds to its frozen days.
- Correcting grams and finishing a bag update the list and the plan.
- Export produces a file whose JSON has every table.
- Changing cups a day to 2 shows two cards on Today after re-planning (test through the data layer, not the Today screen).

## 5. Done when (every package)

- Your routes replace the wave 1 placeholders and appear in the tab bar where marked.
- No import of Dexie, of another feature, or of `src/core` internals (use `src/data` hooks and the reasons the planner gives).
- Axe shows zero violations on each of your screens in every state.
- `pnpm check` passes and coverage of your feature folder is at least 80% of lines.

## 6. Questions to raise in your pull request, not to guess

- Any screen in the design canvas that this brief does not cover.
- Any data you need that no hook gives you. Ask for a hook in `src/data`; do not query around it.
- Any wording that sounds like blame or pressure.
