# Live routing rules

This file is the project's current routing. It overrides the defaults in
`.claude/skills/build-orchestrator/references/routing.md`.

`scripts/ledger.py` reads the JSON block below. Keep it valid JSON.
Demotions are written here automatically by the improve-harness skill.
Promotions need the user's yes.

```json
{
  "haiku_types": [
    "pure-function",
    "unit-tests",
    "presentational-component",
    "component-story",
    "fixture-data"
  ],
  "opus_audit_every": 4,
  "demote_rate": 0.20,
  "window": 10,
  "min_sample": 3,
  "promote_min_clean": 8
}
```

## Change log

- Run 0: starting rules, copied from the defaults.
