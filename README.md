# Brewday

A local-first Progressive Web App that decides which coffee to brew each day from the bags you have at home. Everything lives on the device in IndexedDB: no server, no accounts, no network calls in the MVP.

The app is built in waves from the briefs in `docs/briefs/`. **Owner decisions in `docs/decisions.md` override the briefs.** Agents start with `AGENTS.md`.

## Requirements

- Node 22.23.5 (`.nvmrc`; `engines` allows `>=22.22.2`).
- pnpm 11.29.1, pinned in `package.json` `packageManager`. With Corepack: `corepack enable`, then any `pnpm` command uses the pinned version.

## Layout

```
apps/web/          @brewday/web, the PWA (Vite, React, Tailwind CSS v4, Dexie, vite-plugin-pwa)
  src/contracts/   shared types and interfaces (changes need the owner)
  src/core/        pure decision functions
  src/data/        Dexie database, live hooks, commands, planner service
  src/app/         app shell
  src/features/    onboarding, today, rotation, stock, settings
  src/worker/      planner Web Worker (wave 3)
  src/fixtures/    sample data for tests and design work
  e2e/             Playwright + axe tests
  public/          icons, Fraunces font
packages/ui/       @brewday/ui, the design system (tokens now, components from wave 1)
  src/styles/      globals.css (Tailwind entry) and tokens.css (themes)
tools/             repo scripts (contrast report, boundary and Tailwind proofs)
docs/              briefs and owner decisions
.claude/ .build/ scripts/   build harness (see its README)
```

## Commands

Run every command from the repo root.

| Command          | What it does                                                                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install`   | Install all workspaces.                                                                                                                                             |
| `pnpm dev`       | Dev server for the app on http://localhost:5173.                                                                                                                    |
| `pnpm build`     | Production build into `apps/web/dist` (with `manifest.webmanifest` and `sw.js`).                                                                                    |
| `pnpm preview`   | Serve the production build on http://localhost:4173.                                                                                                                |
| `pnpm test`      | Unit tests (Vitest, both workspaces, one run).                                                                                                                      |
| `pnpm test:e2e`  | Playwright smoke test with axe. Builds and previews the app first. Needs a Chromium for Playwright (`pnpm --filter @brewday/web exec playwright install chromium`). |
| `pnpm lint`      | ESLint, then import boundaries (dependency-cruiser), then Prettier check.                                                                                           |
| `pnpm typecheck` | `tsc --noEmit` in every workspace.                                                                                                                                  |
| `pnpm check`     | lint + typecheck + test. **Run before every pull request.**                                                                                                         |
| `pnpm format`    | Prettier, write mode.                                                                                                                                               |
| `pnpm contrast`  | WCAG contrast report for every text token in all four theme/mode combinations.                                                                                      |

Proof scripts (wave 0, kept so they can be rerun):

- `bash tools/prove-boundaries.sh`: adds deliberate import violations, shows `pnpm lint:deps` fails, deletes them, shows it passes.
- `bash tools/tailwind-proof.sh`: shows a class used only in `apps/web` and one used only in `packages/ui` both reach the built CSS.
- `bash tools/dev-smoke.sh`: starts `pnpm dev`, checks the page and the token CSS are served, stops the server.

## Themes

`<html data-theme="green-bean">` or `data-theme="guava-plum"`, plus class `dark` for dark mode (the app follows the system setting). Tokens are in `packages/ui/src/styles/tokens.css`; Tailwind names them `bg-bg`, `bg-surface`, `text-text`, `text-text-muted`, `bg-accent`, `text-accent-text`, `rounded-sm|md|lg|pill`, `text-display-xl` and so on. Glass utilities: `glass`, `glass-action`, `glass-surface`, `glass-solid`.

## Build harness

`.claude/`, `.build/` and `scripts/` are the build harness. Its own README explains the run ledger and the evidence script (`python3 scripts/evidence.py`).
