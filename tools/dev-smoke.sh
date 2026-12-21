#!/usr/bin/env bash
# Starts `pnpm dev` on port 5173, checks the page and the compiled token CSS are
# served, then stops the dev server it started. Exit 0 means both checks passed.
# Run from the repo root: bash tools/dev-smoke.sh
set -u
cd "$(dirname "$0")/.."
PORT=5173

pnpm dev --port "$PORT" --strictPort > .scratch-dev.log 2>&1 &
DEV_PID=$!
# pnpm runs scripts in their own process groups, so collect every descendant of
# the dev command and stop exactly those processes (and nothing else).
descendants() {
  local child
  for child in $(ps -o pid= --ppid "$1"); do
    descendants "$child"
    echo "$child"
  done
}
stop() {
  local pids
  pids="$(descendants "$DEV_PID") $DEV_PID"
  kill $pids 2>/dev/null
  sleep 1
  kill -9 $pids 2>/dev/null
  rm -f .scratch-dev.log
  echo "dev server stopped (pids: $(echo $pids))"
}
trap stop EXIT

for _ in $(seq 1 60); do
  curl -sf -m 5 "http://localhost:$PORT/" > /dev/null && break
  sleep 0.5
done

status=0
html=$(curl -sf -m 10 "http://localhost:$PORT/")
if echo "$html" | grep -q "<title>Brewday</title>" && echo "$html" | grep -q 'data-theme="mono"'; then
  echo "page: served, title Brewday, data-theme mono"
else
  echo "page: FAIL"; status=1
fi

css=$(curl -sf -m 10 "http://localhost:$PORT/@fs$PWD/packages/ui/src/styles/globals.css?direct")
for needle in '--bg: #f4f1e8' '--bg: #142a1d' '--bg: #faf0f2' '--bg: #1c1219' '--bg: #f6f5f3' '--bg: #141312' '.bg-bg' '.text-text-muted' '.font-display' '.text-display-xl'; do
  if echo "$css" | grep -qF -- "$needle"; then echo "css: has $needle"; else echo "css: MISSING $needle"; status=1; fi
done

if [ "$status" -eq 0 ]; then echo "DEV SMOKE: PASS"; else echo "DEV SMOKE: FAIL"; cat .scratch-dev.log; fi
exit "$status"
