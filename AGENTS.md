# Agent guide for Brewday

Read this before you change anything. **Owner decisions in `docs/decisions.md` override the briefs in `docs/briefs/`.**

## Ground rules

- Run every command from the repo root.
- Run `pnpm check` (lint + typecheck + test) before every pull request. It must pass.
- **No new dependencies.** Use only packages already in the catalog in `pnpm-workspace.yaml`. Ask the owner before adding any package. Only wave 0 edits `pnpm-workspace.yaml`.
- **Contracts change only with owner approval.** `apps/web/src/contracts/` is the shared language of every wave.
- Edit only folders your package owns (table below). Shared files change only through a pull request the owner approves.
- No CI workflow, no server code, no accounts, no analytics until the owner decides.

## Architecture rules every agent follows

Pattern: **a functional core with an imperative shell, on a local-first data layer, organised by feature.**

1. **Decision core** (`apps/web/src/core`): pure TypeScript. No React, no Dexie, no `Date.now()`, no `Math.random()`, no `new Date()`, no I/O. Every function takes what it needs as arguments and returns a value. Same input, same output, always. (ESLint enforces the clock and randomness bans; dependency-cruiser enforces the imports.)
2. **Data layer** (`apps/web/src/data`): the only code that touches IndexedDB (through Dexie). Everything else reads and writes through the interfaces in `apps/web/src/contracts`.
3. **UI** (`packages/ui`, `apps/web/src/features`, `apps/web/src/app`): React renders and collects input. Screens read data with live queries, so there is no second copy of the data in a global store. Zustand is allowed only for short-lived screen state (which onboarding step, whether a sheet is open).
4. **Imports only point down:** `app -> features -> (@brewday/ui, data, core) -> contracts`.
   - `core` imports only `contracts`. `data` imports `contracts` and `core`.
   - Features never import each other.
   - `@brewday/ui` is imported only from `app` and `features`, and imports nothing from the app (no contracts, Dexie, Zustand, Comlink or React Router). Its components take plain props; features map domain types to them.
   - Enforced by dependency-cruiser (`.dependency-cruiser.cjs`) inside `pnpm lint`.
5. **IndexedDB is the single source of truth.** Never cache database rows in React state or Zustand.
6. **Sync-ready from day one:** every record has a UUID `id` (from `newId()`), `createdAt` and `updatedAt`. User actions go into an append-only log; only `deleteBag` removes entries, together with their bag.

## Folder layout and who owns what

| Folder                                                               | What lives there                                          | Owner                                                |
| -------------------------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------- |
| `apps/web/src/contracts/`                                            | Shared types, interfaces, ids, errors                     | Wave 0; later changes need owner approval            |
| `apps/web/src/core/`                                                 | Pure decision functions                                   | Wave 1, package 2                                    |
| `apps/web/src/data/`                                                 | Dexie database, repositories, live hooks, planner service | Wave 1, package 3                                    |
| `packages/ui/src/`                                                   | Design tokens, components, composite forms                | Wave 1, package 4                                    |
| `apps/web/src/app/`                                                  | App shell, router, providers, tab bar                     | Wave 1, package 4                                    |
| `apps/web/src/features/onboarding/`                                  | First-time flow                                           | Wave 2, package 5                                    |
| `apps/web/src/features/today/`                                       | Today screen and swap sheet                               | Wave 2, package 6                                    |
| `apps/web/src/features/rotation/`                                    | Rotation view and week planner                            | Wave 2, package 7                                    |
| `apps/web/src/features/passport/`                                    | Kaapi passport: map, stamps, regions                      | See `docs/kaapi-passport.md`                         |
| `apps/web/src/features/stock/`, `apps/web/src/features/settings/`    | Stock list, bag editing, settings                         | Wave 2, package 8                                    |
| `apps/web/src/worker/`, the PWA section of `apps/web/vite.config.ts` | Web Worker and service worker                             | Wave 3, package 9                                    |
| `apps/web/e2e/`                                                      | Playwright tests                                          | Wave 3, package 9                                    |
| `apps/web/src/fixtures/`                                             | Sample data                                               | Wave 0; others may add files, not edit existing ones |

Each feature folder holds `screens/`, `components/`, `hooks/` and `index.ts` exporting its routes. Feature routes are registered by the app shell (package 4) from each feature's `index.ts`, so feature agents never edit `apps/web/src/app`.

Every function in `core` and every member of `DataHooks`, `DataCommands` and `PlannerService` exists as a typed stub that throws `NotImplementedError`, so code compiles from day one. Replace stubs; do not change their signatures.

## Design system

- Source of truth: design system v0.3 (see `docs/decisions.md` section 6). Tokens live in `packages/ui/src/styles/tokens.css`; Tailwind maps them in `globals.css`. Only Brewday colours exist in Tailwind (`bg-surface`, `text-text-muted` and so on), not the default palette.
- The app ships with the monotone theme (`data-theme="mono"`, decisions 9a): warm greys, a plum accent only on the main action, the chosen date and today's pick, DM Sans for all text, and no glass (the glass utilities are drawn flat in mono).
- In the green bean and guava-plum themes, all buttons are Liquid Glass: `glass` on solid colour cards, `glass-action` for the one primary button per screen. `glass-surface` for the tab bar and sheets, `glass-solid` as the solid fallback.
- Values marked `TODO(owner)` in `tokens.css` are placeholders the owner has not chosen. Do not treat them as final.
- Never add SF Pro font files. Fraunces 600 is for display text only, never below 20px, and only outside mono.
- Check contrast with `pnpm contrast`.

## shadcn/ui

Run the CLI only with `pnpm dlx shadcn@<version>`, always `--base radix`, never `init --monorepo`, and never add the `shadcn` package as a dependency. Add components from `apps/web`; primitives land in `packages/ui`. Both `components.json` files exist already.

## Evidence

The build harness records proof of each check: `python3 scripts/evidence.py run --run N --task <id> --role worker -- <command>`, from the repo root. See the harness README.
