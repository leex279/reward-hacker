# AGENTS.md — Reward Hacker

Guidance for every agent working in this repo, including the Archon Software Factory stages.

## What this is

A browser puzzle game about AI alignment. Players place reward tiles so a literal-minded robot reaches the flag, then watch it exploit every loophole they left open. Phone first (portrait), also desktop.

- **Source of truth for behavior:** [docs/spec.md](docs/spec.md). If a change conflicts with the spec, ask; don't guess.
- **Decisions already made:** [docs/adr/](docs/adr/). Don't reopen an accepted ADR in a code change. Propose a new ADR instead.

## Process rules

1. **No PR without an issue.** All work is tracked through GitHub issues. Every PR links its issue with `Closes #N` in the body. If no issue exists, create one first.
2. **One issue, one concern.** Keep PRs scoped to their issue. Report unrelated problems you notice as new issues; don't fix them in the same PR.
3. **Audit log.** Significant steps (prompts, commands, decisions, setup changes) are recorded in [docs/audit-log.md](docs/audit-log.md). Keep the "Project state" table at the top current when a change alters it.

## Stack and tooling

- **pnpm only.** Never use npm or yarn. Commit `pnpm-lock.yaml`.
- **Plain TypeScript + Vite, no game engine** ([ADR 0001](docs/adr/0001-no-game-engine.md)):
  - The board is a DOM/CSS grid, animated with CSS transforms.
  - `<canvas>` is used only for particles and replay capture.
  - The simulation is pure TS with no DOM access, kept separate from rendering, so it can be unit-tested headless.
- Vitest runs the tests. GitHub Actions runs typecheck, tests and build on pull requests and pushes to `main`.

## Quality bar

- Simulation rules are deterministic and covered by unit tests. A robot-behavior bug gets a failing test first.
- Keep the boot bundle small (target ≤ 1 MB gzip, see ADR 0001).
- UI text: short, one-line captions (max 8 words on the board), no modal tutorials (spec §5).
- **Screenshots on visual changes.** When a change runs screenshot or visual testing of the game (Vitest Browser Mode or Playwright screenshots, or a browser check by the product reviewer), post 1–3 screenshots of the changed screens as a **PR comment**, as GitHub image uploads or images committed to the repo, so they render inline. Give each a one-line caption: level, state, viewport. Changes with no visual testing are exempt.
