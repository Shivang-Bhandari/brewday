# Coffee app build brief: wave 0, foundations and contracts

> Owner decisions in docs/decisions.md override this brief.

2026-12-12 · Shivang

**Hand this whole doc to one agent.** Nothing else in the coffee app can start until this wave is merged, because every later agent builds against the types, folders and interfaces defined here. Tags: [Certain] = verified or arithmetic. [Likely] = probably true, not verified. [Guessing] = an assumption to test.

## 1. What the app is (read this first)

A Progressive Web App (PWA) that decides which coffee to brew each day from the bags a person has at home. It puts each bag in the days when it tastes best (freshness), gives the best coffees to the person's hardest days, keeps some variety, and tracks how much of each bag is left. Built first for one daily specialty-coffee brewer who keeps 6 or more bags in rotation, then for others like him.

**The MVP has no server, no accounts and no network calls.** Everything lives on the phone in IndexedDB. Later phases add a photo scanner, a roaster scraper, an evening nudge and sync, each with its own server piece. Do not build any of those now, but do not make choices that block them.

Source documents (the owner can share them with you):

- Build plan: "Coffee scheduling app: stress test and build plan" (sections 3 to 9). This brief is the plan turned into build instructions; where they disagree, this brief wins for wave 0.
- Architecture whiteboard: "Coffee app architecture".
- Design canvas: "Coffee app: calm liquid glass wireframes" (version 3, Cocoa Rose Dust palette).

## 2. Architecture rules every agent follows

Pattern: **a functional core with an imperative shell, on a local-first data layer, organised by feature.**

1. **Decision core** (`src/core`): pure TypeScript. No React, no Dexie, no `Date.now()`, no `Math.random()`, no I/O. Every function takes what it needs as arguments and returns a value. Same input, same output, always.
2. **Data layer** (`src/data`): the only code that touches IndexedDB (through Dexie). Everything else reads and writes through the interfaces in `src/contracts`.
3. **UI** (`src/ui`, `src/features`, `src/app`): React renders and collects input. Screens read data with live queries, so there is no second copy of the data in a global store. Zustand is allowed only for short-lived screen state (which onboarding step, whether a sheet is open).
4. **Imports only point down:** `app → features → ui, data, core → contracts`. `core` imports only `contracts`. `data` imports `contracts` and `core`. `features` never import each other. This is enforced by lint in this wave.
5. **IndexedDB is the single source of truth.** Never cache database rows in React state or Zustand.
6. **Sync-ready from day one:** every record has a UUID `id`, `createdAt` and `updatedAt`. User actions go into an append-only log.

## 3. Your job in wave 0

You set up the repository and write the contracts. You write almost no feature logic. Deliverables:

1. The project scaffold and tooling (section 4).
2. The folder layout with ownership (section 5).
3. `src/contracts`: all shared types and interfaces (section 6), copied exactly unless you find a real error, in which case note it in your PR.
4. Stubs: every core function and data hook from the contracts exists and throws `NotImplementedError`, so other agents' code compiles from the first day.
5. Fixtures: a realistic sample rotation for tests and design work (section 7).
6. Dexie schema version 1 (section 8).
7. Design tokens (section 9).
8. A `README.md` and `AGENTS.md` (section 10).

## 4. Scaffold and tooling

- **Package manager:** pnpm. Node: current LTS at build time; pin it in `.nvmrc` and `package.json` `engines`.
- **App:** Vite + React + TypeScript, `strict: true`, `noUncheckedIndexedAccess: true`. Single-page app; no server rendering.
- **Routing:** React Router (data router not required).
- **Styling and components:** Tailwind CSS and shadcn/ui (Radix primitives). Install the shadcn CLI and its base config only; package 4 in wave 1 adds the components.
- **PWA:** `vite-plugin-pwa` installed with a basic web app manifest (name "Coffee", short name "Coffee", `display: standalone`, theme and background colours from the tokens, placeholder icons at 192 and 512 px plus a maskable icon). Service worker strategy is finished in wave 3; just make the build produce one.
- **Data:** `dexie` and `dexie-react-hooks`. **State:** `zustand`. **Worker bridge:** `comlink` (installed now, used in wave 3). **Drag and drop:** `@dnd-kit/core` and `@dnd-kit/sortable` (keyboard support needed for ranking).
- **IDs:** `crypto.randomUUID()` through one helper `newId()` in `src/contracts/ids.ts`.
- **Tests:** Vitest (unit, jsdom where needed), React Testing Library, `fake-indexeddb` for data tests, `fast-check` for property tests in the core, Playwright with `@axe-core/playwright` (configured, one smoke test).
- **Lint and format:** ESLint (typescript-eslint, react-hooks, jsx-a11y) and Prettier. Add an import-boundary rule (`eslint-plugin-boundaries` or `dependency-cruiser`) that encodes rule 4 in section 2. Add a test fixture file that deliberately breaks the rule and prove in CI or a script that lint catches it, then delete or exclude the fixture.
- **Scripts in ****`package.json`****:** `dev`, `build`, `preview`, `test`, `test:e2e`, `lint`, `typecheck`, and `check` (= lint + typecheck + test). Every later agent must run `pnpm check` before opening a pull request.
- **No other dependencies.** Later agents must ask the owner before adding any package not listed here.

Continuous integration on every push is one of the "missing basics" the owner has not decided yet. Do not add a CI workflow unless the owner says so; the `check` script is the gate for now.

## 5. Folder layout and who owns what

Agents may only edit files in folders they own. Shared files change only through a pull request the owner approves.

| Folder | What lives there | Owner |
|---|---|---|
| `src/contracts/` | Shared types, interfaces, ids, errors | Wave 0; later changes need owner approval |
| `src/core/` | Pure decision functions | Wave 1, package 2 |
| `src/data/` | Dexie database, repositories, live hooks, planner service | Wave 1, package 3 |
| `src/ui/` | Design tokens, components, composite forms | Wave 1, package 4 |
| `src/app/` | App shell, router, providers, tab bar | Wave 1, package 4 |
| `src/features/onboarding/` | First-time flow | Wave 2, package 5 |
| `src/features/today/` | Today screen and swap sheet | Wave 2, package 6 |
| `src/features/rotation/` | Rotation view and week planner | Wave 2, package 7 |
| `src/features/stock/` and `src/features/settings/` | Stock list, bag editing, settings | Wave 2, package 8 |
| `src/worker/`, `vite.config.ts` PWA section | Web Worker and service worker | Wave 3, package 9 |
| `tests/e2e/` | Playwright tests | Wave 3, package 9 |
| `src/fixtures/` | Sample data | Wave 0; others may add files, not edit existing ones |

Each feature folder holds `screens/`, `components/`, `hooks/` and `index.ts` exporting its routes. Feature routes are registered by the app shell (package 4) from each feature's `index.ts`, so feature agents never edit `src/app`.

## 6. Contracts (`src/contracts`)

Write these as written. Comments are part of the contract.

### 6.1 Basics (`types.ts`)

```ts
export type Id = string;            // UUID v4 from newId()
export type ISODate = string;       // 'YYYY-MM-DD', the user's local calendar date
export type ISODateTime = string;   // full ISO 8601 with offset

export interface BaseRecord {
  id: Id;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type BagStorage = 'sealed' | 'open' | 'frozen';
export type BagStatus = 'resting' | 'in_rotation' | 'finished';
export type AgeChip = 'this_week' | 'two_weeks' | 'three_to_four_weeks' | 'older' | 'unknown';

/** Days are counted from roast date, minus days spent frozen. */
export interface FreshnessCurve {
  restDays: number;      // before this, too fresh (factor rises from 0.6 to 1)
  peakEndDay: number;    // from restDays to here, factor = 1
  fadeEndDay: number;    // from peakEndDay to here, factor falls to floor
  floor: number;         // factor after fadeEndDay, e.g. 0.3
}

export interface Bag extends BaseRecord {
  name: string;
  roaster?: string;
  origin?: string;
  process?: string;
  roastLevel?: 'light' | 'medium' | 'dark';
  roastDate?: ISODate;          // exact, from the calendar picker
  ageChip?: AgeChip;            // used only when roastDate is missing
  sourceUrl?: string;           // optional link to the coffee's page
  gramsTotal: number;           // default 250
  doseGrams: number;            // default from settings
  rank: number;                 // 1 = favourite; unique among non-finished bags
  methodIds: Id[];              // methods this bag suits; empty = all methods
  freshness: FreshnessCurve;    // defaults from core.defaultCurve()
  storage: BagStorage;
  frozenDays: number;           // total days spent frozen so far
  status: BagStatus;
}
// gramsLeft is NOT stored. It is derived from the action log (see 6.3).

export interface BrewMethod extends BaseRecord {
  name: string;      // 'Pour-over', 'AeroPress', 'Espresso', ...
  minutes: number;   // typical hands-on time
}

export interface DayPlan extends BaseRecord {
  date: ISODate;                 // unique
  busyness: 1 | 2 | 3 | 4 | 5;   // default 3
  important: boolean;            // default false
  brewMinutes: number;           // default settings.defaultBrewMinutes
  source: 'manual' | 'default';
}

export interface Assignment extends BaseRecord {
  date: ISODate;
  slot: number;        // 0-based cup of the day
  bagId: Id;
  methodId: Id;
  locked: boolean;     // true when the user chose it; the solver never moves it
  reason: string;      // one plain sentence shown to the user
  generatedAt: ISODateTime;
}

export type SwapReason = 'prefer' | 'no_time' | 'ran_out' | 'someone_else' | 'mood';

export interface Settings extends BaseRecord {
  planDays: number;            // default 7
  cupsPerDay: number;          // default 1, max 3
  maxBagsInRotation: number;   // default 6
  noRepeatGap: number;         // slots before a bag may repeat, default 1
  varietyWeight: number;       // 0 to 1, default 0.3
  defaultBrewMinutes: number;  // default 10
  defaultDoseGrams: number;    // default 15
  defaultMethodId?: Id;
  onboardingDone: boolean;
}
```

### 6.2 Action log (`log.ts`)

Append-only. Never update or delete a log entry; correct mistakes with a new entry.

```ts
interface LogBase extends BaseRecord { at: ISODateTime; }

export type LogEntry =
  | (LogBase & { type: 'bag_added'; bagId: Id; grams: number })
  | (LogBase & { type: 'brewed'; bagId: Id; date: ISODate; slot: number; grams: number })
  | (LogBase & { type: 'unbrewed'; brewedEntryId: Id })            // undo of a brewed tap
  | (LogBase & { type: 'swapped'; date: ISODate; slot: number; recommendedBagId: Id; chosenBagId: Id; reason?: SwapReason })
  | (LogBase & { type: 'rated'; bagId: Id; date: ISODate; thumbs: 'up' | 'down' })
  | (LogBase & { type: 'grams_corrected'; bagId: Id; gramsLeft: number })
  | (LogBase & { type: 'finished'; bagId: Id })
  | (LogBase & { type: 'storage_changed'; bagId: Id; from: BagStorage; to: BagStorage });
```

### 6.3 Core API (`core-api.ts`) — implemented by wave 1, package 2

```ts
export interface BagState { bag: Bag; gramsLeft: number; dosesLeft: number; ageDays: number | null }

export interface PlanInput {
  today: ISODate;
  days: DayPlan[];              // exactly settings.planDays entries, from today
  bags: BagState[];             // non-finished bags only
  methods: BrewMethod[];
  locked: Assignment[];         // fixed; plan around them
  settings: Settings;
}

export type PlanWarning =
  | { type: 'will_go_stale'; bagId: Id; dosesWasted: number }
  | { type: 'runs_out'; date: ISODate }                          // no bag can fill a slot
  | { type: 'no_time'; date: ISODate; slot: number }              // no bag's method fits brewMinutes
  | { type: 'small_rotation'; bagCount: number };                 // fewer than 2 bags

export interface PlannedSlot { date: ISODate; slot: number; bagId: Id; methodId: Id; reason: string; locked: boolean }
export interface PlanResult { slots: PlannedSlot[]; warnings: PlanWarning[]; score: number }

export interface CoreApi {
  defaultCurve(roastLevel?: Bag['roastLevel']): FreshnessCurve;
  estimateRoastDate(chip: AgeChip, today: ISODate): ISODate | null;
  ageDays(bag: Bag, today: ISODate): number | null;
  freshnessFactor(bag: Bag, onDate: ISODate, today: ISODate): number;   // 0 to 1
  dayWeight(day: DayPlan): number;                                      // 0 to 1
  gramsLeft(bag: Bag, log: LogEntry[]): number;                         // never below 0
  plan(input: PlanInput): PlanResult;                                   // deterministic
}
```

### 6.4 Data API (`data-api.ts`) — implemented by wave 1, package 3

```ts
export interface DataHooks {
  useSettings(): Settings | undefined;                 // undefined while loading
  useBags(filter?: { status?: BagStatus[] }): Bag[] | undefined;
  useBag(id: Id): Bag | undefined;
  useBagStates(): BagState[] | undefined;              // non-finished bags with grams left
  useMethods(): BrewMethod[] | undefined;
  useDayPlans(from: ISODate, count: number): DayPlan[] | undefined;   // fills defaults for missing days
  useAssignments(from: ISODate, count: number): Assignment[] | undefined;
  useWarnings(): PlanWarning[] | undefined;            // from the latest plan
  useLog(filter?: { bagId?: Id; since?: ISODate }): LogEntry[] | undefined;
}

export interface DataCommands {
  addBag(input: NewBagInput): Promise<Bag>;
  updateBag(id: Id, patch: Partial<Omit<Bag, keyof BaseRecord>>): Promise<void>;
  setRanks(orderedBagIds: Id[]): Promise<void>;
  logBrewed(date: ISODate, slot: number, bagId: Id): Promise<LogEntry>;
  undoBrewed(brewedEntryId: Id): Promise<void>;
  swap(date: ISODate, slot: number, chosenBagId: Id, reason?: SwapReason): Promise<void>; // logs + locks
  rate(bagId: Id, date: ISODate, thumbs: 'up' | 'down'): Promise<void>;
  correctGrams(bagId: Id, gramsLeft: number): Promise<void>;
  finishBag(bagId: Id): Promise<void>;
  setStorage(bagId: Id, to: BagStorage): Promise<void>;
  setDayPlan(date: ISODate, patch: Partial<Pick<DayPlan, 'busyness' | 'important' | 'brewMinutes'>>): Promise<void>;
  setLock(date: ISODate, slot: number, locked: boolean): Promise<void>;
  updateSettings(patch: Partial<Omit<Settings, keyof BaseRecord>>): Promise<void>;
  upsertMethod(input: { id?: Id; name: string; minutes: number }): Promise<BrewMethod>;
  exportAll(): Promise<Blob>;                           // JSON, versioned
  requestPersistentStorage(): Promise<boolean>;
}

export interface NewBagInput {
  name: string; roaster?: string; roastDate?: ISODate; ageChip?: AgeChip;
  storage?: BagStorage; gramsTotal?: number; sourceUrl?: string; methodIds?: Id[];
}

export interface PlannerService {
  /** Reads current data, runs core.plan, saves unlocked assignments. Safe to call often. */
  replan(trigger: 'open' | 'data_changed' | 'day_changed' | 'manual'): Promise<PlanResult>;
}
```

Also export `NotImplementedError` from `errors.ts`, `newId()` from `ids.ts`, and date helpers `todayLocal(): ISODate`, `addDays(d, n)`, `diffDays(a, b)` from `dates.ts`. Date helpers live in contracts because core and data both need them; they must treat `ISODate` as a calendar date, never through UTC, so a user in India at 1 AM gets the right day.

## 7. Fixtures (`src/fixtures`)

- `rotation6.ts`: six bags with varied roast dates (2 resting, 3 in peak, 1 fading), ranks 1 to 6, one frozen bag, two brew methods (Pour-over 12 minutes, AeroPress 5 minutes), default settings, and 7 day plans where Thursday is busyness 5 and important.
- `rotation1.ts`: a single bag, to test the small-rotation path.
- `log-sample.ts`: two weeks of brewed, swapped and rated entries for `rotation6`.
- Use real-sounding coffee names but no real roaster names.

## 8. Dexie schema version 1 (`src/data/db.ts`, skeleton only)

```ts
db.version(1).stores({
  bags: 'id, status, rank, updatedAt',
  methods: 'id, updatedAt',
  dayPlans: 'id, &date, updatedAt',
  assignments: 'id, [date+slot], date, bagId, updatedAt',
  log: 'id, at, type, bagId, date',
  settings: 'id',
});
```

Package 3 fills in the logic. Any later schema change needs a new `db.version(n)` with an upgrade function; never edit version 1 after it ships.

## 9. Design tokens (`src/ui/tokens.css` and `tailwind.config`)

- Palette: **Cocoa Rose Dust**, from version 3 of the design canvas. Take exact values from the canvas. A separate task is updating it to Apple's liquid glass guidance with light and dark modes; if that work is finished when you start, use its values. If not, ship light-mode values and leave dark-mode variables with the same names and a `TODO(dark)` note.
- Tokens as CSS variables: `--bg`, `--surface`, `--surface-glass`, `--text`, `--text-muted`, `--accent`, `--accent-text`, `--danger`, `--border`, `--focus`, plus radius and spacing scales. Map them in Tailwind.
- Contrast: every text colour must pass WCAG AA (4.5:1 normal, 3:1 large) on a solid `--surface`. The canvas notes that the raw palette failed this and needed darker text [Certain, from the design task]; keep those adjusted values.
- Glass (blur) is allowed only on the tab bar and on sheets, with a solid fallback class.

## 10. Docs for the next agents

- `README.md`: how to run, test and build.
- `AGENTS.md`: sections 2 and 5 of this brief, the `pnpm check` rule, the no-new-dependency rule, and "contracts change only with owner approval".

## 11. Done when

- [ ] `pnpm install && pnpm dev` opens a blank app with the tokens applied.
- [ ] `pnpm build` produces a manifest and a service worker.
- [ ] `pnpm check` passes.
- [ ] Lint fails if `src/core` imports React, Dexie or anything outside `src/contracts` (proven once).
- [ ] Every function and hook in section 6 exists as a typed stub.
- [ ] Fixtures type-check against the contracts.
- [ ] One Playwright smoke test loads the app and runs axe with zero violations.
- [ ] One pull request, titled "Wave 0: foundations and contracts", listing any change you made to section 6 and why.

## 12. Out of scope

Any screen, any real core logic, any real data logic, CI workflows, sign-in or accounts, analytics, error tracking, server code. The owner is still deciding on six "missing basics" (guest-first sign-in, data import and migrations, update prompts and error tracking, legal pages, extra settings, build pipeline); do not build them.

## 13. Questions to raise in your pull request, not to guess

- Anything in section 6 that cannot compile or contradicts itself.
- Any dependency that turns out to be unmaintained or incompatible.
