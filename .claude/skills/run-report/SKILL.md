---
name: run-report
description: Write the end-of-run report for the user, led by the false-claim count for this run and the trend across all runs. Used by build-orchestrator at step 9. Use directly when the user asks "how did run N go", "false claims per run" or "show the run history".
argument-hint: "[run number, or 'all']"
metadata:
  version: "2"
---

# Run report

All counts come from `scripts/ledger.py`, never from reading verdicts by eye. If the script and a verdict file disagree, the script is wrong or the record step was skipped: fix that, then report.

Every statement in the report is backed by evidence: counts come from the ledger script's output (paste it, do not retype numbers), and every item under "Found along the way" or "Questions" cites an evidence id. A statement you cannot back is left out, or listed under "Not checked" with what would check it.

## Steps

0. Run `python3 scripts/evidence.py check-chain --run NNN`. If it fails, the report opens with that.

1. Run `python3 scripts/ledger.py report --run NNN`. It prints this run's table, every false claim, and the all-runs trend.
2. Run `python3 scripts/ledger.py routing` for the per-type false-claim rates.
3. Read `plan.md`, `integration.md` and any "Found along the way" sections in worker reports and verdicts.
4. Write `.build/runs/NNN/report.md` in the format below.
5. Show the user the "For you" section and the false-claims table in chat, and give the path to the full report.

## Report format

```markdown
# Run NNN report

## For you
- False claims this run: X of Y audited claims (Z%). Haiku: a of b. Opus (sampled): c of d.
- Cards: verified / total. Blocked or skipped: list with one-line reasons.
- Full checks at the end: green or red (what is red).
- Questions that need your answer: list, or "None".
- Harness changes made automatically this run: list (lessons added, types demoted), or "None".
- Harness changes proposed for your approval: list, or "None".

## False claims per run
(the trend table from the script, every run so far)

## False claims this run
(the list from the script: task, attempt, claim, category, auditor evidence)

## Cards
(ID, title, type, route, attempts, accepted, notes)

## Found along the way
(problems outside the cards, each with the evidence id that shows it)

## Not checked
(anything worth knowing that no evidence backs, with the check that would settle it)
```

Write in plain sentences. Do not soften a false claim; quote it and the evidence.
