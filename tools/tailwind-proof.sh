#!/usr/bin/env bash
# Proves Tailwind scans both workspaces: a class written only in apps/web and a
# class written only in packages/ui must both end up in the built CSS.
# Adds two probe files with unique classes, runs `pnpm build`, greps
# apps/web/dist/assets/*.css, deletes the probes and rebuilds.
# Run from the repo root: bash tools/tailwind-proof.sh
set -u
cd "$(dirname "$0")/.."

cleanup() {
  rm -f apps/web/src/__tailwind_probe__.tsx
  rm -f packages/ui/src/__tailwind_probe__.tsx
}
trap cleanup EXIT

# Arbitrary colours that appear nowhere else in the repo.
echo "export const webProbe = 'bg-[#0a0b0c]';" > apps/web/src/__tailwind_probe__.tsx
echo "export const uiProbe = 'bg-[#0d0e0f]';" > packages/ui/src/__tailwind_probe__.tsx

pnpm build > /dev/null || { echo "build failed"; exit 1; }

status=0
for colour in 0a0b0c 0d0e0f; do
  hits=$(cat apps/web/dist/assets/*.css | grep -o "bg-\\\\\[\\\\#${colour}\\\\\]" | head -1)
  if [ -n "$hits" ]; then
    echo "found class for #${colour}: ${hits}"
  else
    echo "MISSING class for #${colour}"
    status=1
  fi
done

cleanup
pnpm build > /dev/null || { echo "clean rebuild failed"; exit 1; }
if [ "$status" -eq 0 ]; then echo "TAILWIND PROOF: PASS (apps/web class and packages/ui class both in built CSS)"; else echo "TAILWIND PROOF: FAIL"; fi
exit "$status"
