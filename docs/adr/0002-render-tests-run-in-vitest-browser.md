# ADR 0002: Run layout tests in Vitest Browser Mode

- **Status:** accepted
- **Date:** 2026-12-01

## Context

The board renderer sets dimensions and the shipped stylesheet turns them into grid tracks and cell sizes. A browser can check the rendered dimensions, horizontal fit, and 40 px cell minimum at a 375 px viewport. [Issue #6](https://github.com/leex279/reward-hacker/issues/6)

## Decision

Run layout tests in headless Chromium through Vitest's Playwright provider. Put them in `src/**/*.browser.test.ts`. Check the board with the shipped page markup and stylesheet. The Node Vitest project runs simulation tests and app flow tests, with the existing fake DOM for app flows. [Vitest Browser Mode](https://vitest.dev/guide/browser/)

## Consequences

- `pnpm test` runs both projects. CI installs Chromium's headless shell and its system dependencies before running the tests.
- Playwright and its provider are development dependencies loaded only by Vitest.
- `src/sim/tsconfig.json` enforces the simulation's DOM-free boundary.
