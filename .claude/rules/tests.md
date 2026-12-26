---
paths:
  - "tests/**"
  - "apps/landing/e2e/**"
  - "apps/landing/src/**/*.test.ts"
---

# Tests

Follow the `ce:writing-tests` skill when it's available. What matters most here:

- Test what an author or a reader can observe, through a public entry (`@steamfield/relay/...`) or the built page. Library tests run against `dist/`, so build first.
- One test per behavior, named for the behavior. Look for an existing test of the same thing before adding one.
- Put a case in the file for its subject, also when it comes from a review. Don't add `-regressions` files: the name doesn't say what they test. When you edit one that exists, move its cases to the file for their subject if that stays under about 500 lines.
- Watch each new test fail: break the rule it covers, see the failure you expect, put the code back.
- Write expected values as literals. A test that computes them with the code under test can't fail.
- Use `tests/fixtures.mjs` and the documents in `Examples/`. Changing an example affects many tests and the release candidate.
- Browser tests wait for a condition, never for a fixed time, and close the browser in `after`.
- Landing page specs import `test` from `e2e/support/test`, which fails any page that logs an error. Tag a case `@desktop` when a phone can't change its result.
