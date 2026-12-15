#!/usr/bin/env bash
# Regenerates everything under evidence/001/{img,data} from the checked-in sources.
set -euo pipefail
cd "$(dirname "$0")/.."
npm ci --no-audit --no-fund >/dev/null
rm -rf ../../evidence/001/img ../../evidence/001/data
mkdir -p ../../evidence/001/data
node src/run.mjs > ../../evidence/001/data/run.log
node src/sensitivity.mjs > /dev/null
node src/stack-probe.mjs > /dev/null
{ for i in 1 2 3; do node src/cold.mjs elk; node src/cold.mjs dagre; done; } > ../../evidence/001/data/cold-start.jsonl
npm test > ../../evidence/001/data/test.log 2>&1
./scripts/negative-control.sh > /dev/null
echo "done: see evidence/001/data"
