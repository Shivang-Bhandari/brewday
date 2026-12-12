# Coffee app build brief: wave 1, core, data layer and UI kit

> Owner decisions in docs/decisions.md override this brief.

2026-12-12 · Shivang

**Three agents work in parallel in this wave, one per package.** Give each agent this whole doc plus the wave 0 brief, and tell it which package is its own. Start only after the wave 0 pull request is merged. Tags: [Certain] = verified or arithmetic. [Likely] = probably true, not verified. [Guessing] = a starting value to tune, not a known fact.

## 0. Decisions already made (do not reopen)

- **State:** IndexedDB through Dexie is the only store of saved data. Screens read it with `useLiveQuery`. Zustand holds only short-lived screen state. No TanStack Query for local data, no XState, no Redux, no OPFS.
- **No sync across devices and no accounts** in this or any MVP wave. Keep the sync-ready fields from wave 0 (UUIDs, `createdAt`, `updatedAt`, append-only log), nothing more.
- **No server and no network calls** in the MVP. Coffee details lookup and the weekly roaster refresh come in phase 2, with their own brief.
- **Multi-step flows** (first-time setup, adding a coffee) use a typed `useReducer`, not a state machine library.
- The wave 0 contracts in `src/contracts` are fixed. If your package cannot work with them, stop and raise it in your pull request; do not edit them.

## 1. Who owns what in this wave

| Package | Agent owns | Must not touch |
|---|---|---|
| 2. Decision core | `src/core/**` and its tests | Everything else |
| 3. Data layer | `src/data/**` and its tests | `src/core`, `src/ui`, `src/app`, features |
| 4. UI kit and app shell | `src/ui/**`, `src/app/**`, placeholder `index.ts` in each feature folder | `src/core`, `src/data` internals |

The three packages only meet through `src/contracts`. Package 3 must not wait for package 2: it takes the core as an injected `CoreApi` and tests with a fake (section 3.6). Package 4 must not wait for package 3: it builds against the `DataHooks` types and uses fixtures in stories and tests.

Every agent runs `pnpm check` before opening its pull request, adds no package that wave 0 did not install, and titles its pull request "Wave 1, package N: name".

## 2. Package 2: decision core (`src/core`)

### 2.1 Goal

Implement `CoreApi` from `src/contracts/core-api.ts` as pure functions. No React, no Dexie, no `Date.now()`, no `Math.random()`, no I/O. The same input always gives the same output, including the order of slots and warnings.

### 2.2 Files

- `src/core/freshness.ts`: `defaultCurve`, `estimateRoastDate`, `ageDays`, `freshnessFactor`
- `src/core/days.ts`: `dayWeight`
- `src/core/stock.ts`: `gramsLeft`, `dosesLeft`
- `src/core/plan/` : `index.ts` (`plan`), `score.ts`, `seed.ts`, `improve.ts`, `warnings.ts`, `reasons.ts`
- `src/core/index.ts`: exports one `core: CoreApi` object and each function

### 2.3 Freshness

**Default curves by roast level** (days from roast, minus frozen days). All values are [Guessing]; keep them in one table so they are easy to tune.

| Roast level | restDays | peakEndDay | fadeEndDay | floor |
|---|---|---|---|---|
| light | 7 | 35 | 56 | 0.3 |
| medium (also when missing) | 5 | 28 | 49 | 0.3 |
| dark | 3 | 21 | 42 | 0.3 |

**`estimateRoastDate(chip, today)`** maps the age chip to a date: `this_week` → today minus 4 days, `two_weeks` → minus 14, `three_to_four_weeks` → minus 24, `older` → minus 42, `unknown` → `null`. [Guessing on each value]

**`ageDays(bag, today)`**: if `roastDate` is set, `diffDays(today, roastDate) - bag.frozenDays`; else if `ageChip` gives a date, the same from that date; else `null`. Never below 0.

**`freshnessFactor(bag, onDate, today)`** uses the age on `onDate` (age today plus the days between today and `onDate`; a frozen bag does not age while it stays frozen, so for `storage === 'frozen'` use today's age for every future date):

- age `null`: return 0.8 [Guessing]
- age < restDays: rise linearly from 0.6 at day 0 to 1.0 at restDays
- restDays ≤ age ≤ peakEndDay: 1.0
- peakEndDay < age ≤ fadeEndDay: fall linearly from 1.0 to floor
- age > fadeEndDay: floor

### 2.4 Day weight and stock

- **`dayWeight(day)`** = `(busyness - 1) / 4`, plus 0.3 when `important`, capped at 1. [Certain from the plan; the 0.3 is Guessing]
- **`gramsLeft(bag, log)`**: walk the log entries for this bag in order of `at`, then `id` for ties. Start at `gramsTotal`. `brewed` subtracts its grams. `unbrewed` adds back the grams of the brewed entry it names (ignore it if that entry is missing or already undone). `grams_corrected` sets the running value to its `gramsLeft`. `finished` sets it to 0. Clamp at 0.
- **`dosesLeft`** = `floor(gramsLeft / bag.doseGrams)`.

### 2.5 The planner: what it optimises

**Slots:** `settings.planDays × settings.cupsPerDay`, ordered by date, then slot. Locked assignments in `input.locked` fill their slots first and use up doses from their bag.

**Value of putting bag b in a slot on day d:**

- `prefer(b)` = 1.0 for rank 1, falling linearly to 0.5 for the lowest rank among non-finished bags. With one bag, 1.0.
- `Q(b, d)` = `prefer(b) × freshnessFactor(b, d, today)`
- `value` = `(1 + dayWeight(d)) × Q(b, d)`

The plan says `D × Q`. This brief uses `(1 + D) × Q` so that easy days (D = 0) still prefer fresh coffee over stale. Flag this in your pull request so the owner can confirm. [Guessing]

**Total score of a plan** = sum of slot values, minus `wastePenalty × doses that will go stale`, minus `varietyWeight × varietyPenalty`.

- **Stale doses for a bag:** doses still left after its last useful day, where the last useful day is the date its age reaches `fadeEndDay`. If that date is inside the planning window, count doses not assigned before it. If it is after the window, project: `max(0, dosesLeftAfterPlan - daysBetween(windowEnd, lastUsefulDay) × cupsPerDay)`. Frozen bags never count as stale. `wastePenalty` = 0.5 per dose [Guessing].
- **Variety penalty:** 1.0 for every pair of slots holding the same bag within `noRepeatGap` slots of each other, plus 0.25 for every two neighbouring slots sharing a non-empty `origin` or `process` [Guessing on both].

**Hard constraints** (a plan that breaks one is invalid, never just penalised):

1. A bag never gets more slots than its `dosesLeft` (locked slots count).
2. A slot's method must take no more minutes than that day's `brewMinutes`, and must be in the bag's `methodIds` (empty means every method).
3. Bags with `status === 'finished'` and frozen bags are never assigned. A frozen bag can only appear in a warning.
4. Locked slots never move.

**Method choice for a slot:** among methods that pass constraint 2, take `settings.defaultMethodId` if it qualifies, otherwise the one with the most minutes (the slowest method that fits is usually the best cup) [Guessing], ties by name.

### 2.6 The planner: algorithm

Greedy alone is not enough, because freshness changes with the date and variety links neighbouring slots [Certain, from the plan]. Use a seed and then a local search. A 7-day, 3-cup window is 21 slots, so this runs in milliseconds [Likely].

1. **Seed, in the plan's rule order:**
   1. Urgent bags first: urgency = `dosesLeft / days left before peakEndDay` (use 1 day if 0 or less). Taking bags from most urgent down, give each bag in turn its earliest valid slots until its urgency would drop to 1 or below, or it runs out of doses.
   2. Fill remaining slots from the highest `dayWeight` day down, giving each the highest-`Q` valid bag that does not break `noRepeatGap` if any bag avoids it.
   3. Ties: oldest roast date first, then lowest `id` as text.
2. **Improve:** repeat until a full pass finds no improvement, or 2,000 moves have been tried. Try, in a fixed order, (a) swapping the bags of two unlocked slots and (b) replacing one unlocked slot's bag with any other valid bag. Keep a move only if it raises the total score by more than 1e-9. Visit slots and bags in a fixed order so the result never depends on chance.
3. **Empty slots:** if no bag can fill a slot, leave it out of `slots` and add a `runs_out` warning (no doses) or a `no_time` warning (doses exist but no method fits).

### 2.7 Warnings

- `will_go_stale` for each non-frozen bag with stale doses above 0, with that count. Sort by count, largest first.
- `runs_out` and `no_time` as above, sorted by date and slot.
- `small_rotation` when fewer than 2 non-finished, non-frozen bags exist.

### 2.8 Reasons

Every planned slot gets one plain sentence, chosen by the first rule that applies:

1. Locked: "You picked this one."
2. Urgent seed: "{name} is at its best now and has {n} cups left to use."
3. Heavy day (`dayWeight` ≥ 0.75) and the bag is the highest `Q` that day: "{weekday} looks heavy, so it gets your favourite that's at its best."
4. Resting bag held back is not a reason; do not mention bags that are absent.
5. Otherwise: "{name} is in its best days and keeps the week varied."

Use the bag name and the weekday name only. No numbers other than cups. Keep the wording in `reasons.ts` so the UI agents never write their own.

### 2.9 Tests

- Unit tests for every function in 2.3 and 2.4, including frozen bags, missing roast dates, and the `unbrewed` and `grams_corrected` paths.
- Planner tests on `rotation6` and `rotation1` from `src/fixtures`: the plan is valid, Thursday (busyness 5, important) gets the highest-value bag that fits its brew time, and a bag with too many doses before its window closes is seeded first.
- Property tests with `fast-check` on random rotations of 1 to 10 bags: never more slots than doses for any bag, locked slots unchanged, no method longer than the day's minutes, the same input twice gives deeply equal output, and the improved plan's score is never below the seed's.
- A baseline test that the planner's score is at least as high as the plain rule "brew the bag closest to the end of its window" on `rotation6`. This is the plan's phase 0 question in code.
- Performance: 14 days × 3 cups with 10 bags finishes under 50 ms in Vitest on a laptop [Guessing on the bar].

### 2.10 Done when

- Every `CoreApi` function is implemented and exported; no `NotImplementedError` left in `src/core`.
- Coverage of `src/core` is at least 90% of lines.
- Lint proves `src/core` imports only `src/contracts`.

## 3. Package 3: data layer (`src/data`)

### 3.1 Goal

Implement `DataHooks`, `DataCommands` and `PlannerService` from `src/contracts/data-api.ts` on Dexie. This is the only code that touches IndexedDB.

### 3.2 Files

- `db.ts`: the Dexie class and schema
- `repositories/`: one file per table with plain async functions (no React)
- `hooks.ts`: the `DataHooks`, each a thin `useLiveQuery` call
- `commands.ts`: the `DataCommands`
- `planner.ts`: `createPlannerService(core: CoreApi, db)`
- `seed.ts`: first-open defaults
- `export.ts`: `exportAll`
- `index.ts`: exports `data` (hooks and commands) and `planner`

### 3.3 Schema

Version 1 has not shipped yet, so add one table to the wave 0 skeleton before it does:

```ts
db.version(1).stores({
  bags: 'id, status, rank, updatedAt',
  methods: 'id, updatedAt',
  dayPlans: 'id, &date, updatedAt',
  assignments: 'id, [date+slot], date, bagId, updatedAt',
  log: 'id, at, type, bagId, date',
  settings: 'id',
  planMeta: 'id',   // one row, id 'latest': { warnings, score, generatedAt }
});
```

`planMeta` exists so `useWarnings()` can be a live query instead of a copy in memory. After this pull request merges, version 1 is frozen; any change needs `db.version(2)` with an upgrade function and a test that opens a version 1 database and upgrades it.

### 3.4 Rules for every command

- Run inside one Dexie transaction that covers every table it touches.
- Set `updatedAt` to now on every row it changes, and `createdAt` and `id` (from `newId()`) on every row it creates.
- Never update or delete a `log` row.
- After it commits, call `planner.replan('data_changed')`. The planner debounces (section 3.6), so commands may call it freely.
- Validate input at the edge: reject negative grams, ranks that are not a full 1..n sequence, busyness outside 1 to 5, and unknown ids, with a typed error from `src/contracts/errors.ts`.

### 3.5 Command details

| Command | What it writes |
|---|---|
| `addBag` | Bag with defaults (`gramsTotal` 250, `doseGrams` from settings, `rank` = last + 1, `freshness` from `core.defaultCurve`, `storage` 'sealed' unless given, `frozenDays` 0, `status` 'in_rotation' if its age is past `restDays`, otherwise 'resting'), plus a `bag_added` log entry |
| `setRanks` | Rewrites `rank` for the given bags 1..n in one transaction |
| `logBrewed` | A `brewed` log entry with the bag's `doseGrams`. If grams left reaches 0, also a `finished` entry and status 'finished'. Locks that slot's assignment |
| `undoBrewed` | An `unbrewed` entry. If the bag was finished only by that brew, set it back to 'in_rotation' |
| `swap` | A `swapped` entry, then sets the slot's assignment to the chosen bag with `locked: true`. For reason `ran_out`, also finish the recommended bag. For `no_time`, lower that day's `brewMinutes` to the chosen bag's method minutes |
| `rate` | A `rated` entry. No score changes in the MVP; learning comes later |
| `correctGrams` | A `grams_corrected` entry |
| `finishBag` | A `finished` entry and status 'finished'; frees its rank and renumbers the others |
| `setStorage` | A `storage_changed` entry. Moving out of 'frozen' adds the days it was frozen to `frozenDays`; record the freeze start in the log so this can be computed |
| `setDayPlan` | Upserts the `DayPlan` for that date with `source: 'manual'` |
| `setLock` | Sets `locked` on the slot's assignment |
| `updateSettings`, `upsertMethod` | As named |
| `exportAll` | JSON blob: `{ format: 'coffee-export', version: 1, exportedAt, tables: {...every table...} }`. Import is not in scope yet |
| `requestPersistentStorage` | Returns `navigator.storage.persist()` when available, otherwise `false` |

### 3.6 Planner service

- `createPlannerService(core, db)` takes the core as an argument so tests can pass a fake.
- `replan(trigger)`: read settings, methods, non-finished bags with their grams left (via `core.gramsLeft` over the log), day plans for the window (missing days get defaults with `source: 'default'`), and locked assignments from today on. Call `core.plan`. In one transaction, delete unlocked assignments from today on, write the new ones with `generatedAt`, and write `planMeta`.
- Never change assignments before today.
- Debounce `data_changed` by 300 ms and run at most one plan at a time; if a call arrives while one runs, run once more after it [Likely enough for a few bags].
- Wave 3 moves `core.plan` into a Web Worker. Keep the call behind one function, `runPlan(input)`, so that move touches one line.

### 3.7 Hooks

- Each hook is one `useLiveQuery` with the right dependency array, and returns `undefined` while loading. Do not turn `undefined` into an empty array; package 4's loading pattern depends on the difference.
- `useBagStates` computes grams left with `core.gramsLeft`. Read the log once per query, not once per bag.
- `useDayPlans(from, count)` returns exactly `count` entries, filling defaults for missing days without writing them.

### 3.8 Seed on first open

If `settings` is empty: write default settings (`onboardingDone: false`, other values from the wave 0 contract comments) and two methods, Pour-over (12 minutes) and AeroPress (5 minutes). Run once, inside a transaction, safe if two tabs open at the same time.

### 3.9 Tests

- Every command against `fake-indexeddb`, checking rows, log entries and `updatedAt`.
- Live query tests: a hook re-renders after a command commits, using React Testing Library and `fake-indexeddb`.
- Planner tests with a fake `CoreApi`: locked slots survive, past days never change, debouncing merges bursts, and a failed plan leaves the old assignments in place.
- Export round trip: export, parse, and check every table and the version field.

### 3.10 Done when

- No `NotImplementedError` left in `src/data`.
- Lint proves nothing outside `src/data` imports `dexie`.
- Coverage of `src/data` is at least 85% of lines.

## 4. Package 4: UI kit and app shell (`src/ui`, `src/app`)

### 4.1 Goal

The shared components every screen uses, and the shell that holds the screens. Wave 2 agents build screens only from these components, so they need to be complete, accessible and documented.

### 4.2 Look and feel

- Design canvas "Coffee app: calm liquid glass wireframes", version 3, Cocoa Rose Dust palette, through the tokens from wave 0.
- Calm, mobile first, one main action per screen. Glass (blur) only on the tab bar and sheets, with a solid fallback when `prefers-reduced-transparency` is set or blur is unsupported.
- Respect `prefers-reduced-motion` and `prefers-color-scheme`.

### 4.3 Components (`src/ui/components`)

Build each from shadcn/ui and Radix where one exists. Each component gets a typed props interface, a short comment saying when to use it, and tests for keyboard use and accessible names.

| Component | Notes |
|---|---|
| `Button`, `IconButton` | Variants: primary, secondary, quiet, danger. Minimum 44 × 44 px touch target |
| `Card` | Solid surface, used for today's pick and bag rows |
| `Sheet` | Bottom sheet with focus trap and swipe or Escape to close. Used for swap and bag editing |
| `Dialog` | For confirmations only |
| `ListRow` | Title, subtitle, trailing slot; whole row tappable when given `onPress` |
| `ChipGroup` | Single-select chips with radio semantics; used for age chips and swap reasons |
| `Segmented` | 1 to 5 picker for busyness, with labels read out ("1, light" to "5, very heavy") |
| `Toggle` | Switch with label |
| `NumberField` | Steppers plus typing, min, max, unit suffix (g, min) |
| `DateField` | Native date input styled to the tokens; never in the future for roast dates |
| `SortableList` | dnd-kit sortable list with keyboard reordering (Space to lift, arrows to move, Space to drop) and spoken announcements |
| `FreshnessBar` | Shows resting, peak and fading parts with today's marker; text equivalent for screen readers ("In its best days, 12 days left") |
| `Banner` | Info or warning, with an optional action |
| `EmptyState` | Icon, one sentence, one action |
| `Skeleton` and `Loading` | The shared loading pattern below |
| `Toast` | Polite live region; used for "Brewed. Undo" |

**Loading pattern:** export `<Loaded value={x} fallback={<Skeleton .../>}>{(x) => ...}</Loaded>`. It shows the fallback while `x` is `undefined` and renders children otherwise. Every screen uses it for data hooks, so no screen shows an empty state while data is still loading.

### 4.4 App shell (`src/app`)

- **Routes:** `/onboarding/*`, `/` (Today), `/plan` (rotation and week), `/stock`, `/stock/:bagId`, `/settings`.
- **Tab bar:** Today, Plan, Stock, Settings. Hidden during onboarding. Uses `nav` with `aria-current` on the active tab.
- **Feature registration:** each feature's `index.ts` exports `routes: FeatureRoute[]`, where `FeatureRoute = { path: string; element: ReactNode; tab?: 'today' | 'plan' | 'stock' | 'settings' }`. Put that type in `src/app/types.ts`. Create a placeholder `index.ts` in each feature folder that exports one route showing "Coming in wave 2". Wave 2 agents replace only their own feature's file.
- **Onboarding guard:** while `useSettings()` is `undefined`, show the splash. If `onboardingDone` is false, send every route to `/onboarding`. If true, send `/onboarding` to `/`.
- **Providers:** call `planner.replan('open')` once on start, and `replan('day_changed')` when the page becomes visible on a new local date (check on `visibilitychange` and on a timer set for local midnight).
- **Error boundary** per route with a calm message and a reload button. No error reporting service; that is one of the undecided basics.
- **Short-lived state:** if the shell needs any, put it in a small Zustand store in `src/app/state.ts`. Never put database rows in it.

### 4.5 Showcase

A route `/dev/kit`, only in development builds, showing every component in every state with fixture data. Wave 2 agents use it as their reference.

### 4.6 Tests

- React Testing Library tests for each component's keyboard and screen reader behaviour.
- Shell tests: the onboarding guard in all three states, tab navigation, and the day-change trigger with a fake clock.
- One Playwright test that opens `/dev/kit` and runs axe with zero violations.

### 4.7 Done when

- Every component in 4.3 exists, is used on `/dev/kit`, and passes axe.
- The shell routes to placeholder screens for all four tabs and onboarding.
- No text colour fails WCAG AA on its surface.

## 5. Out of scope for all three packages

Screens and feature logic (wave 2), the Web Worker, service worker caching and end-to-end flows (wave 3), learning from swaps, the coffee details lookup and the weekly roaster refresh (phase 2), sign-in, sync, analytics, error tracking, CI workflows, and the six "missing basics" the owner has not decided yet.

## 6. Questions to raise in your pull request, not to guess

- Package 2: the `(1 + D) × Q` change from the plan, and any default in 2.3 that gives obviously wrong plans on the fixtures.
- Package 3: any command that needs a contract change, and whether `planMeta` should become part of the contracts.
- Package 4: any component the design canvas shows that is missing from 4.3.
