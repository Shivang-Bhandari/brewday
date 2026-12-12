#!/usr/bin/env bash
# Proves the import-boundary rule catches violations (wave 0 brief section 4).
# Adds three deliberately bad files, runs `pnpm lint` (whose dependency-cruiser
# step must fail), deletes the files, then checks the boundary step passes again.
# Exit 0 means: lint failed on the violations and passes without them.
# Run from the repo root: bash tools/prove-boundaries.sh
set -u
cd "$(dirname "$0")/.."

cleanup() {
  rm -f apps/web/src/core/__boundary_violation__.ts
  rm -f apps/web/src/features/today/__boundary_violation__.ts
  rm -f packages/ui/src/__boundary_violation__.ts
}
trap cleanup EXIT

cat > apps/web/src/core/__boundary_violation__.ts <<'TS'
// Deliberate violation: core imports React and Dexie.
import { useState } from 'react';
import { Dexie } from 'dexie';
export const bad = [useState, Dexie];
TS
cat > apps/web/src/features/today/__boundary_violation__.ts <<'TS'
// Deliberate violation: one feature imports another.
export * from '../stock';
TS
cat > packages/ui/src/__boundary_violation__.ts <<'TS'
// Deliberate violation: the design system imports app code.
export * from '../../../apps/web/src/contracts';
TS

echo "== pnpm lint:deps WITH the three violation files (must fail) =="
pnpm lint:deps
with_status=$?
echo "== exit status: $with_status =="

cleanup
echo "== pnpm lint:deps after deleting them (must pass) =="
pnpm lint:deps
without_status=$?
echo "== exit status: $without_status =="

if [ "$with_status" -ne 0 ] && [ "$without_status" -eq 0 ]; then
  echo "BOUNDARY PROOF: PASS (violations caught, clean tree passes)"
  exit 0
fi
echo "BOUNDARY PROOF: FAIL"
exit 1
