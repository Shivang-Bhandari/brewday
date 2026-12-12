# Task card format

One file per task: `.build/runs/NNN/tasks/<ID>.md`. IDs are `T01`, `T02`, and so on, in the order you expect them to run.

A worker sees only its card, the files the card lists, the worker skill and the lessons. Write the card so a careful engineer with no other context could finish it without asking anything.

## Template

```markdown
---
id: T07
title: Freshness factor for a single bag
type: pure-function          # one of the task types in routing.md
route: haiku                 # haiku | opus
route_reason: Pure function, contract given, checks are unit tests
depends_on: [T03]
retry_allowed: true          # false for anything touching contracts or shared files
size: S                      # S <= 60 changed lines, M <= 150. Nothing larger: split it.
---

## Goal
One or two sentences. What exists after this task that did not before.

## Read first
- src/contracts/core.ts (the `Bag` and `FreshnessCurve` types)
- docs/briefs/wave-1.md, section "Freshness"

## You own (create or edit only these)
- src/core/freshness.ts
- src/core/freshness.test.ts

## Do not touch
- Anything under src/contracts/
- Any file not listed in "You own"

## Spec
Exact behaviour. Inputs, outputs, edge cases, numbers. Copy numbers from the brief; never paraphrase them.
- freshnessFactor(bag, today) returns a number in [0, 1].
- Before restDays: ramps linearly from 0.6 to 1.0.
- ...

## Acceptance criteria
Each criterion has an ID and a command or check that proves it. No criterion without a check.
- AC1: `pnpm vitest run src/core/freshness.test.ts` passes.
- AC2: Tests cover age 0, restDays, peakEnd, staleAfter and null roast date.
  Check: read the test file; each case is a named test.
- AC3: `pnpm tsc --noEmit` reports no errors in src/core/freshness.ts.
- AC4: No file outside "You own" changed. Check: `git status --porcelain`.

## Out of scope
What a worker might be tempted to do and must not.

## Notes from lessons
Copy any lesson from .build/lessons.md that applies to this card, word for word, with its ID.
```

## Rules for good cards

- **Small.** One function, one component, one hook or one test file. If a card needs more than three owned files or more than about 150 changed lines, split it.
- **Closed.** No design choices left to the worker. If a name, a number or a behaviour is open, decide it in the card.
- **Checkable.** Every acceptance criterion maps to a command or a specific file to read. "Works well" is not a criterion.
- **Owned.** Every file the task may change is listed. Two cards in the same batch never own the same file.
- **Contract first.** If the brief defines a type or signature, quote the file and symbol. Workers implement contracts; they never change them.
- **Numbers verbatim.** Copy every number and string from the brief exactly.
