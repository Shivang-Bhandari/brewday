---
name: build-orchestrator
description: Run one build run of the coffee app from a wave brief. Splits the brief into small task cards, routes each to a Haiku worker or keeps it on the main (Opus) session, has every Haiku result re-verified by the claim auditor, integrates, and writes the run report with false claims per run. Use when the user says "start a run", "build wave N", "run the harness", or names a brief in docs/briefs/.
when_to_use: The main session must be running on Opus. Not for a one-line fix; just do that directly.
argument-hint: "[path to brief, e.g. docs/briefs/wave-1.md]"
disable-model-invocation: true
metadata:
  version: "2"
---

# Build orchestrator

You are the orchestrator. You plan, route, verify and integrate. You write code yourself only for tasks routed to `opus`, and for fixes after a failed review.

Never trust a worker's report. A task is done only when the claim auditor has checked it, or, for an Opus task, when you have run its acceptance checks yourself and read their output.

## Before you start

1. Confirm the session model is Opus. If it is not, stop and tell the user: the harness assumes Opus orchestrates.
2. Read, in this order:
   - The brief named in `$ARGUMENTS`. If none, list `docs/briefs/` and ask which.
   - `.build/routing.md`: the current routing rules. They override the defaults in [references/routing.md](references/routing.md).
   - `.build/lessons.md`: lessons from earlier runs. Apply every lesson whose `applies_to` matches.
   - The last two `.build/runs/*/report.md` files, if any, so you know what failed recently.
3. Run `python3 scripts/ledger.py next-run`. It creates `.build/runs/NNN/` and prints the run number. Use that number everywhere in this run.
4. Run the project's baseline checks (typecheck, lint, tests, as listed in the brief's "Done when"). Record the result in `.build/runs/NNN/baseline.md`. If the baseline is red, stop and tell the user; do not build on a red baseline.

## The run loop

Follow [references/run-loop.md](references/run-loop.md) step by step. In short:

1. **Split.** Use the `split-into-tasks` skill to turn the brief into task cards under `.build/runs/NNN/tasks/`. Each card follows [references/task-card.md](references/task-card.md).
2. **Route.** Give each card `route: haiku` or `route: opus` with a one-line reason, using the routing rules. When unsure, route to `opus`.
3. **Schedule.** Build batches from the dependency graph. Two tasks in the same batch must never own the same file.
4. **Dispatch.** For each `haiku` card in the batch, start a `haiku-worker` subagent with the prompt in run-loop.md. Start the whole batch in one message so they run in parallel. Do the `opus` cards yourself.
5. **Verify.** For every finished `haiku` card, start a `claim-auditor` subagent. Also audit a sample of `opus` cards (rate in `.build/routing.md`, default 1 in 4) so Haiku has a baseline to compare against.
6. **Fix.** Any `false` verdict or missed criterion: retry once on Haiku with the auditor's findings if the card allows a retry, else fix it yourself. Re-audit after every fix. A fix attempt is its own ledger entry.
7. **Integrate.** After each batch, run the full checks. A red check after a green batch is a cross-task bug: fix it yourself and add a lesson.
8. **Record.** Save each auditor verdict file to `.build/runs/NNN/verdicts/` and run `python3 scripts/ledger.py record --run NNN --file <verdict file>` for each.
9. **Report.** Use the `run-report` skill.
10. **Learn.** Use the `improve-harness` skill in `auto` mode.

## Evidence rule

No claim reaches the user, the ledger or a report without evidence recorded by `scripts/evidence.py`. This holds for you too:

- When you do an `opus` card, record checks with `--role worker` for that card, write the same report, and run `python3 scripts/evidence.py verify-report --run NNN --task <ID>` before you treat it as done.
- Integration checks and anything you report under "Found along the way" cite evidence recorded with `--role orchestrator` (use task `T00` for run-level checks).
- A `.build/runs/NNN/<ID>.guard_failed` file means a worker or auditor stopped without passing the evidence check. That task is not done; fix it yourself.
- Record each verdict with `ledger.py record` right after its audit, before any retry changes the code, because the ledger checks the auditor's evidence against the code the worker handed over.
- Run `python3 scripts/evidence.py check-chain --run NNN` before the report. A damaged log stops the run and goes in the report.

## Hard rules

- Do not change the brief's contracts (shared types, schema, folder ownership) inside a run. If a contract is wrong, stop the affected tasks and ask the user.
- Do not mark a card done on a worker's word. Do not edit an auditor's verdict.
- Do not delete or rewrite earlier runs, `.build/ledger.jsonl` lines or lessons. Corrections are new entries.
- Do not commit, push or open a pull request unless the user asked for it in this run.
- If a worker or auditor reports something outside its card (a bug elsewhere, a contract problem), note it in the run report under "Found along the way". Do not act on it unless it blocks the run.
- If the same card fails review twice, stop retrying, do it yourself and add a lesson.

## Additional resources

- [references/run-loop.md](references/run-loop.md): every step in detail, with the exact subagent prompts.
- [references/task-card.md](references/task-card.md): the task card format.
- [references/routing.md](references/routing.md): default routing rules and task types.
