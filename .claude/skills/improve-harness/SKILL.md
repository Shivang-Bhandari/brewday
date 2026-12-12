---
name: improve-harness
description: Make the build harness better from its own results. In auto mode (end of every run) it adds lessons from this run's false claims and demotes task types whose false-claim rate is too high. In review mode it proposes edits to the skills themselves for the user to approve. Use when build-orchestrator reaches step 10, or when the user says "improve the skills", "review the harness" or "what keeps going wrong".
argument-hint: "auto | review"
metadata:
  version: "2"
---

# Improve the harness

The harness improves in two ways, with different safety levels.

| Change | Who decides | Where |
|---|---|---|
| Add a lesson | Automatic, every run | `.build/lessons.md` |
| Demote a task type to Opus | Automatic, from the numbers | `.build/routing.md` |
| Promote a task type to Haiku | Proposal, user approves | report, then `.build/routing.md` |
| Change a skill's text | Proposal, user approves | report, then the skill file and its `metadata.version` |

Never change a skill file without the user's yes in this session. Never delete a lesson; retire it by marking `status: retired` with the reason.

## Mode `auto` (end of each run)

1. Run `python3 scripts/ledger.py report --run NNN` and read every false claim and missed criterion.
2. For each one, ask: what instruction, if a worker or the splitter had followed it, would have prevented this? Prefer, in order:
   - a sharper task card (the splitter's fault): lesson with `applies_to: split-into-tasks`;
   - a worker habit: lesson with `applies_to` set to the task type;
   - a reviewer gap (the auditor missed something you found at integration): lesson with `applies_to: verify-claims`.
3. Before adding, search `.build/lessons.md` for the same cause. If it exists, add this run to its `seen_in` list and increase `count` instead of adding a new one.
4. Add each new lesson in this format:

   ```markdown
   ### L014
   - applies_to: pure-function
   - status: active
   - count: 1
   - seen_in: [run 3 T07]
   - evidence: [E003-T07-a001]
   - category: count-wrong
   - lesson: Copy the test count from the vitest summary line "Tests N passed"; do not count test names in the file.
   ```

   A lesson is one concrete instruction a worker can follow. "Be more careful" is not a lesson. Every lesson cites the auditor evidence ids that show the failure; a lesson with no evidence is not added.
5. Run `python3 scripts/ledger.py routing`. For each type it flags `DEMOTE`, change its route in `.build/routing.md` to `opus`, and log the change at the bottom of that file with the run number and the numbers.
6. If `.build/lessons.md` has more than 40 active lessons, merge duplicates first; if still over, propose (do not apply) which to retire.
7. List what you changed under "Harness changes made automatically" in the run report.

## Mode `review` (every 3 runs, or when the user asks)

1. Run `python3 scripts/ledger.py report --run all` and `python3 scripts/ledger.py routing`.
2. Find lessons with `count` of 3 or more. A lesson that keeps firing means the skill itself should say it: draft the exact edit to the skill file.
3. Find failure categories that grow across runs, and task types whose rate does not fall after lessons were added.
4. For each proposal write: the file, the exact old text and new text, the evidence (ledger output and evidence ids), and what you expect to change in the numbers.
5. Show the proposals to the user and ask which to apply. Apply only the approved ones, bump that skill's `metadata.version`, and mark the lessons they absorb as `status: retired` with `retired_reason: moved into <skill> v<N>`.
6. Check promotions: types `ledger.py routing` flags `PROMOTE?`. Propose them in the same list.

Because the version is recorded on every verdict, the next runs show whether a skill change lowered the false-claim rate. If it did not, say so in the next review and propose reverting.
