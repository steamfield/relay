#!/bin/sh
# Starts Playwright's Chromium where the relay command looks for an installed Chrome. Only the test host needs it:
# Ubuntu blocks the sandbox of a Chromium that isn't installed as a package, and the tests open only their own pages.
exec "$(node --input-type=commonjs -p "require('playwright-core').chromium.executablePath()")" --no-sandbox "$@"
