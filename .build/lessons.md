# Lessons

Concrete instructions learned from false claims and missed criteria.
Added automatically by the improve-harness skill at the end of each run.
Never delete a lesson. Retire it with `status: retired` and a reason.

Format:

### L001
- applies_to: <task type, or split-into-tasks, or verify-claims>
- status: active
- count: 1
- seen_in: [run N TXX]
- evidence: [E-ids from the auditor's verdict]
- category: <failure category>
- lesson: <one instruction a worker can follow>

(No lessons yet.)

### L001
- applies_to: all tasks
- status: active
- count: 1
- seen_in: [wave 0 setup]
- evidence: [owner instruction, wave 0]
- category: workspace-paths
- lesson: Run every command from the repo root. Use `pnpm --filter @brewday/web ...` or the root scripts to reach a package; the evidence script fingerprints the repo from the current folder.

### L002
- applies_to: all tasks
- status: active
- count: 1
- seen_in: [wave 0 setup]
- evidence: [owner instruction, wave 0]
- category: dependencies
- lesson: Add a dependency to a package only if it is already in the catalog in pnpm-workspace.yaml, and reference it as "catalog:". Anything else needs the owner first.

### L003
- applies_to: all tasks after wave 0
- status: active
- count: 1
- seen_in: [wave 0 setup]
- evidence: [owner instruction, wave 0]
- category: workspace-config
- lesson: Never edit pnpm-workspace.yaml outside wave 0. Ask the owner for any catalog or workspace change.
