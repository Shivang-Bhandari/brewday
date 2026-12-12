# Coffee app build brief: wave 3, wiring, release and tests

> Owner decisions in docs/decisions.md override this brief.

2026-12-12 · Shivang

**Hand this whole doc to one agent**, with the wave 0, 1 and 2 briefs. Start only after all four wave 2 pull requests are merged. This agent joins the pieces, makes the app work offline and installable, and proves the whole app works end to end. Tags: [Certain] = verified or arithmetic. [Likely] = probably true, not verified. [Guessing] = a starting value to test.

## 0. Decisions already made (do not reopen)

Dexie on IndexedDB is the only store; screens use live queries; Zustand only for short-lived screen state; no sync, no accounts, no server, no network calls in the MVP. The coffee details lookup and weekly roaster refresh are phase 2 and have their own brief.

## 1. What you own

| Path | What |
|---|---|
| `src/worker/` | The planner Web Worker |
| `vite.config.ts`, PWA section only | Service worker and manifest settings |
| `tests/e2e/` | Playwright tests |
| `src/data/planner.ts`, the one `runPlan` function only | Switching the plan call to the worker |
| `docs/release.md` | How to deploy and how to check a release |

You may make small fixes anywhere when an end-to-end test finds a bug, but each fix outside your paths goes in its own commit naming the package that owns the file, so the owner can review it.

## 2. Planner in a Web Worker

- `src/worker/planner.worker.ts` imports `core` from `src/core` and exposes `plan(input)` with Comlink.
- In `src/data/planner.ts`, change only `runPlan(input)` to call the worker. Create the worker once, lazily.
- `PlanInput` and `PlanResult` must pass through structured cloning: plain objects only. Add a test that clones a fixture input and gets an equal result.
- If the worker fails to start (old browser, blocked by settings), fall back to calling `core.plan` on the main thread and log once to the console [Likely enough for an MVP].
- Check: a 14-day, 3-cup plan with 10 bags does not drop frames while scrolling the Plan screen. Measure with the Performance panel once and write the number in the pull request.

## 3. Offline and install (vite-plugin-pwa)

- **Strategy:** precache the built app shell and assets. There are no runtime network calls in the MVP, so no runtime caching rules are needed.
- **Updates:** use the prompt style of registration, not automatic reload. When a new version is waiting, show a quiet `Banner` "A new version is ready" with a Reload button. This is the smallest form of the "update prompt" basic and is needed so a cached old app does not stay forever [Likely]. Do not add error tracking or analytics.
- **Manifest:** final name "Coffee", icons at 192 px, 512 px and maskable, `display: standalone`, `start_url: '/'`, theme and background colours from the tokens, and `apple-touch-icon` links for iOS.
- **Data safety:** call `requestPersistentStorage()` again after the app is first opened in standalone mode, since some browsers grant it more readily to installed apps [Guessing on browser behaviour]. Show the result in Settings (package 8 already shows the state).
- **Hosting:** a static host's free tier (Cloudflare Pages, to match the phase 2 Worker, unless the owner says otherwise). Single-page fallback so deep links load `index.html`. Write the steps in `docs/release.md`; do not deploy until the owner asks.

## 4. End-to-end tests (`tests/e2e`)

Use Playwright with a mobile viewport (iPhone-sized and a mid-range Android size) in Chromium and WebKit. Each test starts with an empty database unless it says otherwise. Use a fixed clock (`page.clock`) set to a Monday at 7:00 in Asia/Kolkata, so dates are stable.

| Test | Steps | Passes when |
|---|---|---|
| First-time flow | Brew settings, add 3 coffees with age chips, rank, mark Thursday heavy, reveal | Lands on Today with a pick and a reason, in under 2 minutes of scripted time; record the real elapsed time in the report |
| Daily use | Seed `rotation6`, Brewed it, Undo, Brewed it again, thumbs up | Grams left drops by one dose once; the log has brewed, unbrewed, brewed, rated |
| Swap | Swap with reason "no time" | Today shows the chosen bag, the slot is locked, tomorrow's plan still valid |
| Week planner | Set Thursday to 5 and important | Thursday's bag changes to the top-ranked fitting bag |
| Stale warning | Seed a bag with too many doses before its window closes | Warning shows on Today and on its Plan row |
| Day change | Advance the clock past midnight with the app open and visible | Today shows the new day's pick without a reload |
| Offline | Load once, go offline, reload | App opens and works fully |
| Export | Settings, Export my data | A JSON file downloads with every table |
| Update prompt | Serve a new build while the old one is open | Banner appears; Reload brings the new version |

Run axe on every screen visited in these tests; zero violations. Add a keyboard-only run of the first-time flow.

## 5. Accessibility pass

- Screen reader check by hand with VoiceOver on iOS Safari and TalkBack on Android Chrome for the first-time flow and Today. Write what you found in the pull request.
- Check zoom to 200% and the largest system text size on Today and Plan; nothing cut off.
- Check `prefers-reduced-motion` turns off sheet and toast animations.

## 6. Performance budget

- First load on a mid-range phone over a slow 4G profile: interactive in under 3 seconds [Guessing on the bar]. Report the Lighthouse mobile score.
- JavaScript sent on first load under 200 KB compressed [Guessing on the bar]. If over, split the onboarding and Plan routes.

## 7. Done when

- Every test in section 4 passes in Chromium and WebKit, and `pnpm check` passes.
- `pnpm build && pnpm preview` installs as an app on Android Chrome and can be added to the Home Screen on iOS Safari (checked by hand, noted in the pull request).
- The planner runs in the worker, with the main-thread fallback tested.
- `docs/release.md` explains how to build, deploy and check a release.
- One pull request titled "Wave 3: wiring, release and tests", with the performance numbers and the screen reader notes.

## 8. Out of scope

CI workflows, error tracking, analytics, sign-in, sync, the evening nudge, push notifications, the coffee details lookup and weekly refresh, photo scanning, import of exported data, and the rest of the six undecided "missing basics". If a test shows one of them is needed before release, raise it; do not build it.

## 9. Questions to raise in your pull request, not to guess

- Any end-to-end test that fails because of a contract problem rather than a bug.
- Whether the 2-minute first-time target was met, and which step took longest.
- Any browser where persistent storage was refused.
