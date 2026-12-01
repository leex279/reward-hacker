# ADR 0002: Use the existing fake DOM for render tests

- **Status:** accepted
- **Date:** 2026-12-01

## Context

The renderer needs a regression test for level dimensions. The app tests already boot the module entry declared in `index.html`. [Issue #6](https://github.com/leex279/reward-hacker/issues/6)

## Decision

Use Vitest and the existing fake DOM in `src/ui/app.test.ts` for tests that exercise the rendered UI. Boot through the HTML entry so the tests exercise the level loader and renderer together. This gives DOM tests one harness using the project's current dependencies.

## Consequences

- Model the effects of the DOM APIs the shipped code uses and make the resulting state available to tests. The simulation has its own DOM-free TypeScript check.
- Measure the 40 px cell minimum at a 375 px viewport and other layout behavior in a real browser. If layout regressions warrant automation, propose a Playwright smoke test in a new ADR.
