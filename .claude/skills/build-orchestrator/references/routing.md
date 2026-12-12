# Default routing rules

These are the starting rules. `.build/routing.md` holds the live rules for this project, and wins wherever the two differ. The `improve-harness` skill updates `.build/routing.md` from the ledger.

## Route to `haiku` only when every one of these holds

1. The card's `type` is on the Haiku list in `.build/routing.md` and is not currently demoted.
2. The card is size S or M.
3. Every acceptance criterion is checked by a command or by reading one named file.
4. The card owns at most three files, and none of them is a shared file (contracts, Dexie schema, app shell, router, tokens, package.json, config files).
5. The card leaves no design choice open.
6. The card does not touch security, privacy, money, storage migrations or anything that deletes user data.

If any one fails, route to `opus`. Default is `opus`.

## Task types

| type | Description | Default route |
|---|---|---|
| pure-function | A pure function in src/core with its unit tests | haiku |
| unit-tests | Tests for code that already exists, no source changes | haiku |
| presentational-component | A UI component with props only, no data access | haiku |
| component-story | A /dev/kit showcase entry for an existing component | haiku |
| fixture-data | Test fixtures, seed data, recorded pages | haiku |
| data-command | A Dexie command or hook in src/data | opus |
| feature-screen | A screen that wires data hooks to components | opus |
| reducer-flow | A typed reducer for a multi-step flow | opus |
| contract | Shared types, schema, folder ownership | opus, never haiku |
| integration | Wiring across modules, worker, PWA, routing | opus, never haiku |
| e2e-test | Playwright end-to-end tests | opus |
| server | Cloudflare Worker code, D1 schema | opus |
| fix | A fix after a failed review | opus, unless retry_allowed and first retry |

## Promotion and demotion

`scripts/ledger.py routing` computes, per task type, the false-claim rate over the last 10 audited Haiku tasks of that type.

- **Demote** a type to `opus` when, over at least 3 audited first attempts, more than 20% of its tasks had a false claim, or at once when any false claim was about a test or check that was not run or does not pass.
- **Offer promotion** of an `opus` type to `haiku` when the last 8 audited Opus tasks of that type had no false claims and the type meets rules 2 to 6 in general. Promotion is a proposal to the user, never automatic.
- Demotion is automatic and is written to `.build/routing.md` with the run number and the numbers that triggered it.
