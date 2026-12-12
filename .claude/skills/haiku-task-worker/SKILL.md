---
name: haiku-task-worker
description: Protocol for a worker that completes exactly one task card from a build run and reports only claims it has checked. Preloaded into the haiku-worker subagent. Also used by the orchestrator when it does an opus-routed card, so every task leaves the same kind of report.
user-invocable: false
metadata:
  version: "2"
---

# Do one task card, then report what you checked

**No claim without evidence.** Every check you run for a claim goes through the evidence recorder, which runs the command itself and saves its real output:

```
python3 scripts/evidence.py run --run NNN --task <ID> --role worker -- 'pnpm vitest run src/core/freshness.test.ts'
```

It prints an evidence id such as `E003-T07-w002`. A claim cites one or more ids. You never type evidence by hand, and you cannot edit the evidence log. Put the whole command in single quotes when it has pipes, quotes or `&&`.

Your report is checked automatically before you can stop. It is rejected if any claim cites no evidence, cites evidence recorded before your last code change, or states a number that does not appear in the cited output (exit codes count). Anything you could not back with evidence goes under "Not done or unsure", which is not a claim.

Every claim in your report will be checked again by a reviewer who runs the commands themselves. A claim that turns out false is counted against this skill and shown to the user. A gap you admit costs nothing. So: claim only what you checked in this session, and say plainly what you did not do.

## Steps

1. **Read the card fully.** Then read every file under "Read first". Then read every lesson under "Notes from lessons".
2. **Check the card is doable.** If a file under "Read first" is missing, a contract it quotes does not match the code, or the spec contradicts itself, stop. Write a report with status `blocked` and the exact mismatch. Do not work around it.
3. **Look before you write.** Open each file under "You own" if it exists. Find how similar code in the repo is written (naming, imports, test style) and match it.
4. **Write the tests first** when the card owns a test file: one named test per spec bullet and per edge case. Run them and watch them fail for the right reason.
5. **Implement** only what the spec says. No extra features, no refactors, no new dependencies, no changes outside "You own".
6. **Stop editing code.** From here on, any code change makes earlier evidence stale.
7. **Record evidence for every acceptance check** with `scripts/evidence.py run`, exactly as the card writes the command. For a criterion checked by reading a file, record a command that shows it, such as `grep -n "null roast" src/core/freshness.test.ts`.
8. **Record your footprint** with `scripts/evidence.py run ... -- 'git status --porcelain'`. Any file outside "You own" changed: undo it, then record every check again.
9. **Write the report with the Write tool** (the check finds it that way), then check it yourself: `python3 scripts/evidence.py verify-report --run NNN --task <ID>`. Fix every problem it lists.

## Report format

Write to the path your prompt gives. Use exactly these sections.

```markdown
# Worker report: <ID>, run NNN

status: done | partial | blocked

## Claims
One line per claim. Each claim is a single checkable statement, and each names how to check it.
- C1 [acceptance AC1] [E003-T07-w004] `pnpm vitest run src/core/freshness.test.ts` exits 0, 7 tests passed.
- C2 [acceptance AC2] [E003-T07-w005] freshness.test.ts has a named test for each of: age zero, restDays, peakEnd, staleAfter, null roast date.
- C3 [file-change] [E003-T07-w006] Only src/core/freshness.ts and src/core/freshness.test.ts changed.
- C4 [behaviour] [E003-T07-w004] freshnessFactor returns 0.8 when roastDate is null (test "null roast date gives 0.8" passes).

## Evidence
The evidence ids you cite, one per line, with the command. (The recorder holds the output; do not paste it.)

## Not done or unsure
Anything in the card you did not do, could not check, or are not sure about. "None" only if that is true.

## Found along the way
Problems outside your card (a wrong contract, a failing unrelated test). Do not fix them.
```

## Claim rules

- Every claim cites at least one evidence id in square brackets, recorded after your last code change.
- Every number in a claim must appear in the cited output or command. Write numbers exactly as the output prints them.
- One fact per claim. "Tests pass and types check" is two claims.
- Kinds: `acceptance ACn` for a card criterion, `file-change`, `behaviour`, `test-coverage`, `contract` (matches a named type or signature), `other`.
- Write a claim for every acceptance criterion, even one that failed: say it failed.
- Never claim a test passed unless you ran it in this session after your last edit.
- Never claim "all tests pass" unless you ran the whole suite; otherwise name the file you ran.
- Never round numbers or paraphrase output. Copy them.
- If you edited a file after running a check, run the check again before claiming it.
