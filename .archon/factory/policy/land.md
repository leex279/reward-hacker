# Land policy: reward-hacker

The owner wants routine changes merged without being asked. A change that our checks approved and the host cleared lands without an ask when every line below holds. When any line does not hold, or you cannot establish it, it is an ask.

## May land without an ask

- **Checks.** Every CI check at the head commit passed, and the head is the commit our checks approved, or the only commits after it are merges with `main` whose conflict resolution changes only tests, fixtures, screenshots, docs or the audit log. A catch-up that changes game code (`src/` outside tests and fixtures) needs our checks again.
- **Approved.** Review and product review approved it, and no finding is open or disputed. Test gaps that were taken as is and filed as a follow-up issue count as closed.
- **It merges.** It merges cleanly with `main`, or its only conflicts are in `docs/audit-log.md`. The land stage resolves those by keeping both histories.
- **Linked.** The pull request body closes its issue (`Closes #N`).
- **Size.** Fewer than 800 changed lines, tests included. Not counted: `docs/screenshots/`, `docs/audit-log.md` and browser fixture images.
- **Protected paths.** It does not change any of these:
  - The game's direction: `docs/adr/`, `AGENTS.md`, `CLAUDE.md`, and any `docs/spec.md` edit that changes a rule, a number, the scope or the v1/v1.1 boundary. Spec text that only describes what the item's own issue adds is fine.
  - Build, CI and dependencies: `.github/`, `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, any Vite config.
  - `index.html` `<head>`, scripts, meta tags and external resources. New or changed markup in `<body>` is fine.
  - A `vitest.config.ts` edit that skips, excludes or weakens tests or changes the test environment. Registering a browser command is fine.
  - The factory and agent setup: `.archon/`, `.claude/`, `.agents/`.
  - Code that reads input from outside the game: share-link decoding (`src/share/`), the portal integration (`src/portal/`), and the format of saved progress (`src/save/`) when existing saves would stop loading.
- **Security.** It adds no network request, no `eval` or `new Function`, no `innerHTML` built from share-link or saved data, and no new third-party script.
- **It can be undone.** Reverting the merge puts things back.

## How a change is merged

As one squashed commit, with the pull request title as its subject.

## After landing

CI on `main` must pass. When it does not, file an issue that names the change and the failing check, and leave the revert decision to the operator.
