# Owner decisions

These decisions were made by the owner after the wave briefs were written.
**Where a brief in `docs/briefs/` disagrees with this file, this file wins.**
Agents may not change this file; only the owner can.

Last updated: 12 December 2026 (wave 0).

## 1. Layout: plain pnpm workspaces

- The repo is a pnpm workspace with a pnpm catalog. No Turborepo, no Nx, no Changesets, no Storybook.
- `apps/web` is the PWA, package `@brewday/web` (private).
- `packages/ui` is the design system, package `@brewday/ui` (private). It ships as TypeScript and CSS source and is never published.
- `apps/api` (the Cloudflare Worker) is phase 2. Do not create it before then.
- The brief folders map into `apps/web/src/`: `contracts`, `core`, `data`, `app`, `features/{onboarding,today,rotation,stock,settings}`, `worker`, `fixtures`. End-to-end tests live in `apps/web/e2e/` (the briefs say `tests/e2e/`).
- The brief's `src/ui` moves to `packages/ui/src` (tokens now, components from wave 1).
- Every dependency version lives in the catalog in `pnpm-workspace.yaml`; each `package.json` uses `catalog:`. Only wave 0 edits `pnpm-workspace.yaml`.
- Run every command from the repo root (the harness evidence script needs it).

Source: `brewday-notes/monorepo-scope.md`, option (b), approved by the owner.

## 2. Boundary change (approved)

The import rule in wave 0 brief section 2 rule 4 becomes:

```
app -> features -> (@brewday/ui, data, core) -> contracts
```

- `core` imports only `contracts`.
- `data` imports `contracts` and `core`.
- Features never import each other.
- `@brewday/ui` may be imported only from `app` and `features`.
- `@brewday/ui` imports nothing from the app: no contracts, no Dexie, no Zustand, no React Router. Its components take plain presentational props; features map domain types (such as `Bag`) to those props. The tab bar takes a link component as a prop.

## 3. Import-boundary tool: dependency-cruiser

- The rule above is enforced by dependency-cruiser (`.dependency-cruiser.cjs`), run as part of `pnpm lint`.
- Do not add `eslint-plugin-boundaries` or `eslint-import-resolver-typescript`.

## 4. shadcn/ui: Radix, ejected, no CLI dependency

- Run the shadcn CLI with `pnpm dlx` only; it is never a dependency.
- Always pin Radix with `--base radix` (since July 2026 the CLI defaults to Base UI).
- Never run `shadcn init --monorepo` (it scaffolds Turborepo).
- Both `components.json` files (`apps/web`, `packages/ui`) are written by hand from the shadcn monorepo docs.
- The `shadcn` npm package must not be a dependency (`shadcn eject` inlines its CSS).
- Only the wave 1 UI owner runs `shadcn add`, from `apps/web`; the output lands in `packages/ui`.

## 5. Name: Brewday

- The app is called **Brewday**, not "Coffee". The manifest `name` and `short_name` are "Brewday".
- Copy says "Brewday"; the wordmark is "brewday".

## 6. Design system v0.3

- Source of truth for tokens and look: the "Brewday design system" v0.3 artifact (12 Dec 2026), not the "Cocoa Rose Dust" palette the briefs mention.
- Two themes, `green-bean` and `guava-plum`, each with light and dark mode, as CSS variables on `[data-theme=...]` and `.dark` selectors, mapped to Tailwind through `@theme inline`.
- Token names from the brief stay (`--bg`, `--surface`, `--surface-glass`, `--text`, `--text-muted`, `--accent`, `--accent-text`, `--danger`, `--border`, `--focus`), plus radius (s 8, m 12, l 20, pill), spacing 4/8/12/16/24/32 and the type scale.
- **All buttons are Liquid Glass** (clear glass on solid colour cards, theme-tinted glass elsewhere). This overrides the brief's "glass only on the tab bar and sheets".
- Values the design system does not give are marked `TODO(owner)` in `packages/ui/src/styles/tokens.css`; they are placeholders, not decisions.
- Contrast failures are reported, not fixed by changing design-system colours.

## 7. Fonts: no SF Pro files

- Never ship SF Pro font files (Apple licence: mock-ups only). UI text uses a `system-ui, -apple-system, ...` stack.
- Display text uses Fraunces 600, self-hosted only once its licence is confirmed as the SIL Open Font License from the official source.
  Wave 0 confirmed it (OFL 1.1, no Reserved Font Name, from the Fraunces project's own repository, github.com/undercasetype/Fraunces). The latin subset is in `apps/web/public/fonts/` with its licence text.

## 8. Heavy days always get the best bag

- 2026-12-12, owner: "Always the best bag". A day with weight at or above `HEAVY_DAY_WEIGHT` (0.75) gets, in its first cup, the highest-Q bag that fits its brew time and has a dose left. The local search may not move it. Heaviest day picks first, then date order. A cup the user locked on that day wins over the rule.
- This is a hard rule, not a score weight, so a plan can score slightly lower than the objective alone would give.

## 9. Git object format

- 2026-12-12, owner: "Keep SHA-1 for git". The harness keeps SHA-256 for its own evidence hashes.

## 9a. Monotone theme ships (overrides parts of 6 and 7)

- 2026-12-21/22, owner: not happy with the design system; wants "a monotone app with brand colours as highlights". Picked plum as the accent, DM Sans for body text, then "DM Sans titles". Then "Update the live app".
- The app ships with `data-theme="mono"`: warm greys, one plum accent (light `#6e3a5c`, dark `#d9a3c6`) for the main action, the chosen date and today's pick. The selected tab stays in ink. Green bean and guava-plum stay in `tokens.css` and the dev kit.
- No Liquid Glass in mono: `globals.css` draws every glass utility flat in that theme. This overrides "All buttons are Liquid Glass" (section 6) for mono only.
- All mono text, titles included, is DM Sans (OFL 1.1, from github.com/google/fonts, ofl/dmsans), self-hosted as the latin variable subset in `apps/web/public/fonts/`. Fraunces stays for the other themes.
- Source: version 6 on the owner's wireframe canvas.

## 10. Not decided yet (do not build)

- CI workflow: none.
- The six "missing basics" from the briefs.
