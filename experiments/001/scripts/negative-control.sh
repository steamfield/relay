#!/usr/bin/env bash
# Negative control: inject a precise defect (the ELK adapter drops the Orders ->
# Payments link, e11, from its output), show the acceptance tests fail, restore
# the file byte for byte and show they pass again. Log: evidence/001/data/negative-control.log
set -uo pipefail
cd "$(dirname "$0")/.."
F=src/engines/elk.mjs
LOG=../../evidence/001/data/negative-control.log
ORIG=$(shasum -a 256 "$F" | cut -d' ' -f1)
cp "$F" "$F.bak"
trap 'mv -f "$F.bak" "$F" 2>/dev/null || true' EXIT
{
  echo "# negative control $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "original $F sha256=$ORIG"
  sed -i '' 's/out.edges.filter((e) => !e.id.startsWith("inv"))/out.edges.filter((e) => !e.id.startsWith("inv") \&\& e.id !== "e11")/' "$F"
  echo "defect injected sha256=$(shasum -a 256 "$F" | cut -d' ' -f1)"
  grep -n 'e.id !== "e11"' "$F" || { echo "INJECTION FAILED"; exit 2; }
  echo "## run with defect (expect failure)"
  node --test test/*.test.mjs 2>&1 | grep -E '^(✔|✖|ℹ (pass|fail))|lost edges' ; DEFECT_RC=${PIPESTATUS[0]}
  echo "exit=$DEFECT_RC"
  mv -f "$F.bak" "$F"
  RESTORED=$(shasum -a 256 "$F" | cut -d' ' -f1)
  echo "restored sha256=$RESTORED match=$([ "$RESTORED" = "$ORIG" ] && echo yes || echo NO)"
  echo "## run after restore (expect pass)"
  node --test test/*.test.mjs 2>&1 | grep -E '^(✔|✖|ℹ (pass|fail))' ; PASS_RC=${PIPESTATUS[0]}
  echo "exit=$PASS_RC"
  [ "$DEFECT_RC" -ne 0 ] && [ "$PASS_RC" -eq 0 ] && [ "$RESTORED" = "$ORIG" ] && echo "RESULT: negative control behaved as expected" || { echo "RESULT: unexpected"; exit 1; }
} | tee "$LOG"
