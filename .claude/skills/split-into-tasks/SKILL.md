---
name: split-into-tasks
description: Turn a coffee app wave brief into many small, closed, checkable task cards with routes and a dependency graph. Used by build-orchestrator in step 1 of a run. Use directly when the user asks to "split", "break down" or "plan tasks for" a brief without running them.
argument-hint: "[path to brief] [run number]"
user-invocable: true
metadata:
  version: "1"
---

# Split a brief into task cards

The goal is as many small, independent, well-defined tasks as the brief honestly allows. Small means a worker can finish it without a single design decision. Independent means it owns its files and needs only verified work from earlier batches.

Card format: `.claude/skills/build-orchestrator/references/task-card.md`. Routing rules: `.build/routing.md`, then `.claude/skills/build-orchestrator/references/routing.md`.

## Steps

1. **Read the whole brief twice.** First for structure, then for every number, name, type and "must". List them in `.build/runs/NNN/plan.md` under "Facts from the brief", each with the brief section it came from. Cards copy facts from this list, never from memory.
2. **List the contracts.** Every shared type, schema, function signature and folder rule the brief defines. Any contract that does not exist in the repo yet becomes an `opus` card of type `contract` in batch 1. Nothing else may start before its contracts exist.
3. **List the units.** Walk the brief section by section and write one line per smallest unit that can be built and tested alone: a function, a hook, a command, a component, a screen, a test file, a fixture set. For each unit, note the files it would own.
4. **Split anything too big.** A unit is too big if it owns more than three files, would change more than about 150 lines, or has more than six acceptance criteria. Split by function, then by behaviour, then into "implement" and "tests" cards (the tests card can come first, written from the spec, so the implement card has a fixed target).
5. **Close every open choice.** For each unit, list any name, number, error message, edge case or behaviour the brief does not settle. Decide each one, write the decision in `plan.md` under "Decisions made while splitting" with your reason, and put the decision in the card. If a choice changes what the user sees or a contract, do not decide it: list it under "Questions for the user" and leave that unit out of this run.
6. **Write acceptance criteria.** At least one runnable check per criterion. Always include: the card's own tests pass, typecheck passes for its files, and no file outside "You own" changed.
7. **Route.** Apply the routing rules. Write `route` and `route_reason`.
8. **Build the graph.** Fill `depends_on`, then compute batches as described in the run loop. Check that no two cards in a batch own the same file, and say so in `plan.md`.
9. **Add lessons.** For each card, copy every lesson from `.build/lessons.md` whose `applies_to` matches the card's type or files into "Notes from lessons", word for word.
10. **Self-check before you hand over.** For every card, answer in `plan.md` under "Card check":
    - Could someone with only this card and its listed files finish it? If not, what is missing?
    - Is every acceptance criterion checkable by a command or by reading a named file?
    - Is every number copied from "Facts from the brief"?
    Fix any card that fails before dispatch.

## Output

- `.build/runs/NNN/tasks/<ID>.md` for each card.
- `.build/runs/NNN/plan.md` with: facts from the brief, contracts, decisions made while splitting, questions for the user, the task table, the batches, the ownership check and the card check.

If the "Questions for the user" list is not empty, the orchestrator tells the user before dispatching and runs only the cards that do not depend on those answers.
