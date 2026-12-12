# Run loop in detail

`NNN` is the run number from `scripts/ledger.py next-run`. All run files live in `.build/runs/NNN/`:

```
.build/runs/NNN/
  baseline.md          checks before any change
  plan.md              task list, routes, batches, dependency graph
  tasks/T01.md ...     task cards
  worker-reports/T01.md ...   what each worker said it did
  verdicts/T01-a1.json ...    what the auditor found (one file per audit)
  evidence/log.jsonl   every check run through scripts/evidence.py, hash-chained
  evidence/E*.out      the full output of each check
  integration.md       full-check results after each batch
  report.md            the run report for the user
```

## 1. Split

Use the `split-into-tasks` skill. Output: the cards and `plan.md`.

`plan.md` holds a table: ID, title, type, route, reason, depends_on, batch. Then the batches in order, and a line confirming no two cards in one batch own the same file.

## 2. Route

Apply the rules in order: `.build/routing.md`, then the defaults in routing.md. Write `route` and `route_reason` on each card. Count the Haiku cards. If fewer than a third of the cards are Haiku, look again for cards that could be split smaller so a part becomes Haiku-safe, but never split only to raise the count.

## 3. Schedule

Topologically sort by `depends_on`. Each batch holds cards whose dependencies are all verified. Cards that own the same file go in different batches. Keep batches to at most 6 parallel workers.

## 4. Dispatch

For each Haiku card, start the `haiku-worker` subagent with exactly this prompt, filled in:

```
Run NNN, task <ID>.
Your task card is .build/runs/NNN/tasks/<ID>.md. Read it fully before you start.
Follow the haiku-task-worker skill exactly.
Record every check with: python3 scripts/evidence.py run --run NNN --task <ID> --role worker -- '<command>'
Write your report with the Write tool to .build/runs/NNN/worker-reports/<ID>.md in the format the skill gives. Every claim cites evidence ids.
Lessons that apply to this card are in the card's "Notes from lessons" section.
Change only the files under "You own". If you cannot finish within the card, stop and say so in the report; do not guess.
```

Start all Haiku cards of a batch in one message. While they run, do the batch's Opus cards yourself, following the same card and writing the same report format to `worker-reports/<ID>.md`, so every task leaves the same record.

## 5. Verify

For each finished Haiku card, and for the sampled Opus cards, start the `claim-auditor` subagent with exactly this prompt:

```
Run NNN, audit of task <ID>, attempt <A>.
Task card: .build/runs/NNN/tasks/<ID>.md
Worker report: .build/runs/NNN/worker-reports/<ID>.md
Follow the verify-claims skill exactly.
Write the verdict file to .build/runs/NNN/verdicts/<ID>-a<A>.json.
Do not edit any source file. Record every check yourself with: python3 scripts/evidence.py run --run NNN --task <ID> --role auditor -- '<command>'
Every verdict and missed criterion cites your own evidence ids.
```

Audits of different cards can run in parallel. An audit never runs while a worker still edits files it checks.

Sampling Opus cards: audit every Nth Opus card in plan order, where N is `opus_audit_every` in `.build/routing.md`. Also audit any Opus card whose acceptance checks you could not run.

## 6. Fix

Read every verdict file.

- All claims `true`, no missed criteria: the card is verified.
- Any `false` claim or missed criterion:
  - If `retry_allowed: true` and this was attempt 1, start `haiku-worker` again with the same prompt plus: `A previous attempt failed review. Findings: .build/runs/NNN/verdicts/<ID>-a1.json. Fix every finding.` Then audit again as attempt 2.
  - Otherwise fix it yourself, then audit again with the next attempt number.
- `unverifiable` claims: decide whether the claim matters. If it does, make it checkable (add a test or a command) and re-audit. Note your decision in `plan.md`.

## 7. Integrate

After every batch is verified, run the full checks from the brief (typecheck, lint, all tests, build). Append the commands and results to `integration.md`. If something is red that each card's own checks missed, fix it yourself, write down which cards interacted, and add a lesson.

## 8. Record

For each verdict file: `python3 scripts/ledger.py record --run NNN --file .build/runs/NNN/verdicts/<ID>-a<A>.json`. The script refuses malformed files; fix the file format, never the verdicts.

## 9. Report and 10. Learn

Use the `run-report` skill, then `improve-harness` with argument `auto`.
