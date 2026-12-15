#!/usr/bin/env bash
# Reproduces every number in evidence/002. Needs Node 24, global Playwright 1.63 with Chromium and WebKit installed.
# Run from experiments/002:  PLAYWRIGHT_ROOT="$(npm root -g)" ./reproduce.sh
set -euo pipefail
cd "$(dirname "$0")"
: "${PLAYWRIGHT_ROOT:?set PLAYWRIGHT_ROOT=\$(npm root -g)}"
EVID=../../evidence/002/data
mkdir -p "$EVID" out
npm ci --ignore-scripts --silent
{
  echo "date: $(date -u +%Y-%m-%dT%H:%MZ)"; echo "node: $(node -v)"; echo "npm: $(npm -v)"
  echo "playwright: $(node -p "require('$PLAYWRIGHT_ROOT/playwright/package.json').version")"
  echo "os: $(sw_vers -productName 2>/dev/null || uname -s) $(sw_vers -productVersion 2>/dev/null || uname -r) $(uname -m)"
} > "$EVID/environment.txt"
npm run --silent tables
npm run --silent collect 2>&1 | tee out/collect.log | tail -1
gzip -9 -c out/browser.json > "$EVID/browser-raw.json.gz"
npm run --silent analyze > /dev/null
npm run --silent verify | tee "$EVID/verify-shaper.txt"
npm run --silent payload > /dev/null
npm run --silent specimen > /dev/null
{
  for defect in wrong-weight kern-on ""; do
    echo "== DEFECT=${defect:-none}"
    rc=0
    DEFECT="$defect" node src/check.mjs || rc=$?
    echo "exit=$rc"
    if [[ -n "$defect" ]]; then test "$rc" -eq 1; else test "$rc" -eq 0; fi
  done
} | tee "$EVID/negative-control.txt"
