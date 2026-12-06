# Audit Log — Reward Hacker

A running record of what we prompt, what the agent runs, and what changes, so every step can be reviewed later.
Newest entries go at the bottom. Each entry has: the prompt (verbatim), what was run, the result, and files changed.

---

## Project state (updated 2026-12-06)

| | |
|---|---|
| **Phase** | Phase 3 · 20 playable levels across Chapters 1–3. |
| **Repo** | `leex279/reward-hacker` on GitHub, **public** since 2026-11-30 (so Actions is free). Default branch `main`. |
| **Contents** | Spec v0.1, ADRs 0001–0002, Vite and strict TypeScript configuration, eight Greedy Bot levels, seven Pathfinder levels, five Maximizer levels, the Don't sign, cake and coin dispenser, shared SVG sprites for the board and replay, in-game level headings with total stars and chapter robot rules, first-minute cues, labelled tray tiles, intent preview with hover and long-press hints, hint ladder and solution reveal, Step mode, undoable Reset, 1×/2× playback, reduced-motion feedback, playback sounds with remembered mute and crash vibration, chapter unlocks and clear badges, Levels with chapter lock reasons and earned and available star counts, cosmetic robot skins with unlock progress and dimmed previews, best stars and versioned local saves, validated level, robot, tile and tuning JSON, result cards with outcome explanations and star conditions, captioned replay sharing, a NullPortal adapter for the two natural breaks, level solver, Vitest in Node and Chromium, and CI with bundle size budgets and coverage for level registration, puzzle replays, campaign artwork, Chapter 1 touch play-through, page startup and touch Stop, and board layout at 320 px, 375 px, 1366 × 768, and 1920 × 1080. |
| **Decided** | Plain TypeScript + Vite, DOM/CSS grid board, `<canvas>` only for particles and replay capture, pure-TS simulation (ADR 0001). Phone-first portrait. Layout tests run in Chromium through Vitest (ADR 0002). |
| **Open** | Phase 2 psychology review of the spec and gameplay implementation. |
| **Process** | All work is tracked as GitHub issues. No PR without an issue. Every step is logged here. |
| **Factory** | Archon Software Factory pack `6d02525`. 98 bindings registered for this repo (host `Leex`), custom models, label intake off, `land_gate: shadow`. Setup done (entry 2). |
| **Follow-ups** | #86 third-star objectives for the remaining levels, #106 first-minute and chapter playback deadlines, #116 stale declared hint solutions, and #149 desktop result layout at larger fonts and the remaining browser coverage. |
| **Next** | Continue with game feel. |

---

## Entry 1 — 2026-11-30 — Start audit log + environment check

**Prompt**
> start a audit/report md where you persist what we prompt, execute etc. to be able to review the steps later. also do a quick check what the system eniroment is, what is installed etc. (gh, git, archon, .... ) and write this as first entry

Follow-up (mid-turn):
> write also what the state of the project is on top

**Executed**
- `ls -la`, `ls docs`, read `README.md`, `docs/spec.md`, `docs/adr/0001-no-game-engine.md`
- `<tool> --version` for each tool below, `gh auth status`, `git remote -v`
- `archon doctor`, `archon plugin list`, `wsl -l -v`

**System environment**

- **OS:** Windows 11 Pro 10.0.26300. Shells: PowerShell 7 and Git Bash.
- **WSL2:** distros `Ubuntu` (running), `Ubuntu-24.04`, `docker-desktop`.

| Tool | Version | Notes |
|---|---|---|
| git | 2.53.0.windows.1 | user `Leex` |
| gh | 2.67.0 | logged in as `leex279` (keyring), scopes `gist, read:org, repo, workflow` |
| archon | CLI v0.17.1 | `~/.archon/bin/archon`; `archon doctor` passes all checks |
| claude (Claude Code) | 2.1.332 | |
| node | v22.17.0 | via nvm4w |
| pnpm | 10.29.2 | the package manager to use for this project |
| npm | 10.9.2 | present, not used |
| bun | 1.3.9 | |
| deno | 2.9.1 | |
| python / python3 | 3.13.13 / 3.14.3 | |
| uv | 0.11.19 | |
| rustc / cargo | 1.88.0 | |
| docker | 29.7.2 | Docker Desktop |
| VS Code | installed | `code` on PATH |
| go, dotnet, java, godot | not installed | not needed |

**Archon state** (from `archon doctor`)
- Default assistant: `claude`. Providers installed: `claude`, `codex`, `pi` (dev mode). Claude login usable.
- Database: sqlite, reachable. 50 workflows load; 22 bundled workflows, 26 commands.
- Pack `dynamous-community/archon-software-factory` is **already installed** (`ed78498cf027`).
- Factory bindings already exist for another repo (`coleam00-Archon`), none for `reward-hacker` yet.
- `archon-cli` skill: not installed. Slack and Telegram integrations OK. GitHub App mode not configured.

**Files changed**
- Added `docs/audit-log.md` (this file).

---

## Entry 2 — 2026-11-30 — Set up Archon Software Factory

**Prompt**
> Set up https://github.com/dynamous-community/archon-software-factory for this project.

Follow-ups (mid-turn):
> we waant to track the whole process through github issues. so use that for everything. no pr without an issue

> ensure keep audit/report everything in our log!

**Step 0 — prerequisites**
- Executed: `gh auth status`, `git remote -v`, `ls .github/workflows`
- GitHub CLI signed in: ✓ (`leex279`)
- GitHub remote: ✓ (`https://github.com/leex279/reward-hacker.git`)
- CI on pull requests: ✗ none.
- **Decision (user):** *CI with first item*. The first factory work order scaffolds Vite + TS (pnpm), Vitest, and a GitHub Actions workflow (typecheck, test, build) on PRs. No CI stub now and no `validate_command`.

**Steps 1–2 — Archon and providers:** ✓ already done, no changes. Archon CLI 0.17.1, a source/dev install. Providers `claude`, `codex`, `pi`; default `claude`; `archon doctor` passes.

**Step 3 — models**
- Executed: `gh api …/contents/.pack/models/{recommended,claude-only}.yaml` (the installed pack had no `models/` folder yet)
- **Decision (user):** custom. *"Claude Opus plans, gpt-6.2 sol does building and review."* Jobs the user didn't name keep the `recommended.yaml` values.
- Wrote `~/.archon/bindings/reward-hacker/models.yaml` (outside the repo):

  | Role | Provider / model |
  |---|---|
  | @planner | claude / opus |
  | @builder | codex / gpt-6.2-sol |
  | @reviewer | codex / gpt-6.2-sol |
  | @manager | claude / opus |
  | @test-checker | codex / gpt-6.2-sol |
  | @product-reviewer | codex / gpt-6.1-sol |
  | @host | codex / gpt-6.1-sol |
  | @judge, @link, @verdict | claude / sonnet |

- Known trade-off: builder and reviewer use the same model, so the review has less independent judgment.

**Step 4 — Archon settings**
- Current `~/.archon/config.yaml`: default `claude`. Tiers: small = sonnet/low, medium = opus/medium, large = opus/high. Only `pi` is capped (3), with no machine-wide run limit.
- **Decision (user):** *Keep defaults*. No change.

**Step 5 — forge access**
- Executed: `archon forge check --data-file forge-check.json --json` (19 operations; the file is in the scratchpad)
- Result: `ok: true`, plugin `github` v1 (built into the source install), `credentialSource: gh auth token`. The factory acts on GitHub as **leex279**.

**Step 6 — pack**
- Executed: `archon plugin add …` (refused: already installed), then `archon plugin update dynamous-community/archon-software-factory`
- **Decision (user):** *Update now*. `ed78498cf027` → `6d02525b26f7`. This also applies to the `coleam00-Archon` factory.

**Step 7 — bindings**
- Executed: `archon trigger whoami` (runAsUserId `c2456914b0408692fb86322f5c8040ce`, identity `Leex279`), `hostname` (`Leex`), `git ls-remote origin HEAD` (reachable, `96bd007`)
- **Decision (user):** host name `Leex`, the same as the existing `coleam00-Archon` bindings.
- Executed:
  ```
  archon pack bindings dynamous-community.archon-software-factory \
    --repo github.com/leex279/reward-hacker --host Leex \
    --run-as c2456914b0408692fb86322f5c8040ce \
    --out ~/.archon/bindings/leex279/reward-hacker \
    --cwd C:\Users\Leex279\Documents\GitHub\reward-hacker \
    --config ~/.archon/bindings/reward-hacker/models.yaml
  ```
  The command wrote 102 binding files.
- Registered 98 with `archon trigger add` (run-ended + asks-settled). Not registered, as the README says:
  - fire-only `…-order-fde1077aec12.json` (used to place an order by hand)
  - event bindings `…-order-on-label-69ba002f3dd6.json`, `…-inspect-on-label-cfc5bbc7e24d.json`, `…-survey-on-opened-e4e73aafc110.json` (only for label intake)
- `archon trigger check`: exit 0, 196 bindings in total (98 coleam00-Archon + 98 reward-hacker), no problems.

**Step 8 — skills**
- **Decision (user):** *This repo only*.
- Executed: `archon skill add`, `archon skill add --pack dynamous-community/archon-software-factory` (in the repo)
- Result: `archon-cli` and `archon-software-factory` installed into `.claude/skills/` and `.agents/skills/`. Committed through issue #1.

**Step 9 — policies and settings**
- The repo had no `AGENTS.md` or `CLAUDE.md`.
- **Decision (user):** add `AGENTS.md` only. No factory settings file, so every setting stays at the pack default: `land_gate: shadow` (asks before every merge), no `validate_command`, no `in_work_label`, no `rulings.md` yet.
- Created `AGENTS.md` (pnpm only, no PR without an issue, ADR 0001 stack, spec as the source of truth, audit log) and `CLAUDE.md` (`@AGENTS.md`).
- Executed: `gh issue create` → **issue #1** "chore: commit Archon Software Factory setup (AGENTS.md, skills, audit log)"
- Executed: `git checkout -b chore/1-factory-setup`, commit `5064648`, `git push`, `gh pr create` → **PR #2** (`Closes #1`): https://github.com/leex279/reward-hacker/pull/2. Waiting for the user to review and merge.

**Step 10 — optional extras**
- **Decision (user):** label intake *not now*. Orders are placed with `archon trigger fire`, still on GitHub issues. The wake timer was not set up.

**Step 11 — first order**
- Executed: `gh issue create --label enhancement` → **issue #3** "feat: scaffold Vite + TypeScript project with pnpm, Vitest and GitHub Actions CI". It states the problem, desired outcome, acceptance checklist and what's out of scope.
- **Decision (user):** order it *after PR #2 merges*, so factory runs read `AGENTS.md` from `main`.
- Planned command (not run yet):
  ```
  archon trigger fire --config ~/.archon/bindings/leex279/reward-hacker/dynamous-community.archon-software-factory-leex279-reward-hacker-order-fde1077aec12.json \
    --input key=issue-3 --input source=https://github.com/leex279/reward-hacker/issues/3
  ```
- Watch with `archon workflow runs --item issue-3`.

**Process rule adopted:** all work is tracked through GitHub issues, and there is no PR without an issue. This includes committing this audit log and the factory settings file.

**Files changed**
- Repo (PR #2, issue #1): `AGENTS.md`, `CLAUDE.md`, `.claude/skills/**`, `.agents/skills/**`, `docs/audit-log.md`
- Outside the repo: `~/.archon/bindings/reward-hacker/models.yaml`, `~/.archon/bindings/leex279/reward-hacker/*.json` (102), the triggers directory (98 registered), the pack updated in `~/.archon/plugins`

---

## Entry 3 — 2026-11-30 — Scaffold and CI ([issue #3](https://github.com/leex279/reward-hacker/issues/3))

**Prompt**

> Make the planned change in this repository, and keep going until it is complete. You own the outcome, not the attempt: leave the code the way you would want to find it.

**Decisions**

- The board renderer lives in `src/render/` as assigned by spec §14. Simulation source typechecks separately with only the ES2022 standard library.
- The action releases use GitHub's Node 24 runtime. The workflow runs project commands on Node 22 with pnpm caching. [GitHub Actions runtime change](https://github.blog/changelog/2026-09-23-node-20-is-no-longer-available-in-github-actions/)

**Executed and verified**

- `pnpm init` and `pnpm add -D vite typescript vitest` generated the manifest and lockfile with pnpm 10.29.2. The toolchain requires Node 22.12 or later.
- From a clean staged snapshot on Node 22.17.0, `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test` and `pnpm build` passed. Vitest passed all three simulation tests.
- Added `window.innerWidth` to the sim in the scratch snapshot. The root `tsc --noEmit` accepted it and `pnpm typecheck` failed with `TS2304: Cannot find name 'window'`. Restored the snapshot and confirmed typecheck passed again.
- Headless Chromium at 375 × 667 showed the same 35-cell board with the robot at (0, 2) on `pnpm dev` and `pnpm preview`. The document scroll width equaled the 375 px viewport width, both horizontal overflow styles computed to `visible`, and both cell dimensions exceeded 49 px.
- `rg` found zero DOM references in `src/sim/` and zero Phaser or Pixi dependencies in the manifest and lockfile.

**Files changed**

- `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/`, `.github/workflows/ci.yml`, `README.md`, `AGENTS.md` and this audit log.

---

## Entry 4 — 2026-11-30 — Scaffold CI recovery and review handoff

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Executed and verified**

- After GitHub Actions access was restored, `gh pr checks 4 --repo leex279/reward-hacker` confirmed that run `46506511519`, attempt 4, passed `check` on `ebc4c53`. The job passed frozen install, typecheck, tests and build. [GitHub Actions check](https://github.com/leex279/reward-hacker/actions/runs/46506511519/job/142172047987)
- The review handoff uses `gh pr ready 4 --repo leex279/reward-hacker` once `check` passes on the audit commit. [PR #4](https://github.com/leex279/reward-hacker/pull/4)

**Files changed**

- `docs/audit-log.md`

---

## Entry 5 — 2026-11-30 — Correct scaffold review findings

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Changes**

- The page starts in `src/ui/`. The renderer in `src/render/` draws blank cells from the simulation dimensions. The page uses 3 px side padding and 1 px grid gaps to meet the cell size in spec §7.
- Vitest uses its default test discovery. The app typechecks both simulation test naming conventions, and the pure simulation pass checks the source. The root typecheck guards strict null checking.

**Executed and verified**

- A clean staged snapshot passed `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test src/sim/state.test.ts` and `pnpm build`.
- Headless Chromium showed 35 blank cells without horizontal scrolling on `pnpm dev` at 375 × 667 and 320 × 568, and on `pnpm preview` at 375 × 667. A 9 × 7 state rendered 63 blank cells at 375 × 667 with a minimum cell size of 40.109 × 40.141 px and a document scroll width of 375 px.
- `pnpm exec vitest list --filesOnly` found the existing sim test, a scratch `.spec.ts` in `src/sim/` and a scratch `.test.ts` in `tools/`. Typecheck passed with both scratch tests present.
- In scratch, returning a constant tick of 1 failed the repeatability test with `[1, 1]` instead of `[1, 2]`. Disabling `strict` failed typecheck with TS2578 in `src/strict.typecheck.ts`. Adding `window.innerWidth` to the simulation failed the separate sim pass with TS2304. After restoring the files, typecheck and all three simulation tests passed.

**Files changed**

- `README.md`, `index.html`, `src/render/board.ts`, `src/sim/state.test.ts`, `src/sim/tsconfig.json`, `src/strict.typecheck.ts`, the page entry and stylesheet moved to `src/ui/`, `tsconfig.json`, `vite.config.ts` (removed), and this audit log.

---

## Entry 6 — 2026-11-30 — Verify strict parameters and requested grid size

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Executed and verified**

- Extended `src/strict.typecheck.ts` with an untyped parameter. Removing its directive in scratch produced TS7006. Disabling `strict` while keeping `strictNullChecks` enabled produced TS2578 at the new directive.
- Extended the creation test in `src/sim/state.test.ts` to assert the requested 9 × 7 grid. A scratch cap at 7 × 5 failed only that test.
- From a clean staged snapshot, `pnpm install --frozen-lockfile` passed. After restoring the scratch edits, `pnpm typecheck`, `pnpm test src/sim/state.test.ts` and `pnpm build` passed.

---

## Entry 7 — 2026-11-30 — Operator log for issue #3: merge setup PR, factory run, land

**Prompt**
> done

**Executed**
- `gh pr view 2`: **MERGED** 2026-11-30T20:06:19Z, squash commit `af905db`. Issue #1 closed automatically.
- `git checkout main && git pull`, `git branch -d chore/1-factory-setup`
- Ordered issue #3 in the factory:
  ```
  archon trigger fire --config ~/.archon/bindings/leex279/reward-hacker/dynamous-community.archon-software-factory-leex279-reward-hacker-order-fde1077aec12.json \
    --input key=issue-3 --input source=https://github.com/leex279/reward-hacker/issues/3
  ```
  Result: `admitted`, run `e9ad01cf-23d4-4962-b07b-efb56f2d16b3` (stage `order`), with `configSource` = `~/.archon/bindings/reward-hacker/models.yaml`.
- `archon workflow runs --item issue-3`: order run pending, starting.

**Progress of item issue-3**
- 20:07Z order admitted
- 20:08Z order completed; triage started (run 54a3c529)
- 20:12Z triage completed; complexity (56420d39) and link (6b6e4433) started
- 20:14Z complexity completed; link running
- 20:16Z link completed (no blockers); plan started (f2a89ded, claude opus)
- 20:20Z plan completed; build started (c77db667, codex gpt-6.2-sol)
- 20:5xZ build completed → **PR #4** "feat: scaffold Vite + TypeScript with pnpm, Vitest and CI" (draft, 15 files, `Closes #3`). Verified locally by the builder: fresh-clone install/typecheck/test/build, a sim DOM guard (TS2304), headless Chromium at 375×667.
- CI run 46506511519 **failed before checkout**: "The job was not started because recent account payments have failed or your spending limit needs to be increased." The repo is **private**, so Actions minutes are billed.
- **Ask `ask:76bc5ac2e4752ee9d90e4d8b9fe5ca1b`** (from stage-build): wait for Actions, or advance on local verification? Stage recommends `send-back` / restore-actions. The `attend` advisor run afb40b64 started. Waiting for the user's decision.
- **Decision (user):** make the repo public so Actions is free.
  - Executed: a secret scan of all 6 commits on all branches (tokens, keys, `.env`, email): no hits.
  - Executed: `gh repo edit leex279/reward-hacker --visibility public --accept-visibility-change-consequences` → **PUBLIC**
  - Executed: `gh run rerun 46506511519` → **success** (install, typecheck, test, build all green)
- Executed: `archon workflow answer --ref ask:76bc… --choose take-as-is` → refused: *"already answered differently"*.
- Found: the ask had already been answered **`send-back` at 20:34Z "via api"**. That was not this session or the user here. The attend run (afb40b64) only *advised* (`would: escalate`, recommending restore-actions), so the source is still unknown. Possibly another client: Console, Slack/Telegram bot, or another agent session.
- Consequences: stage-build 5ff652f5 → outcome `replan` (start limit for replan-after-build reached, 1 of 1) → plan bd8533a7 → outcome **`stop`** (reason: the GitHub billing block; the owner must fix billing). The item now shows as **stopped**, with no open ask. PR #4 is still open, and its CI is now green.
- **Decision (user):** re-run plan. Executed: `archon workflow run --supersedes bd8533a7-c8e0-41c7-8d9d-674ba996d2fc` → new plan run **699cd83b** running (20:55Z). The monitor is re-armed, and it now also reports new answers so another unexpected answer gets caught.
- 20:58Z plan 699cd83b completed (outcome `planned`, cost $0.22, 160k in / 3.5k out tokens); build **70d9ec34** started on PR #4
- 21:05Z build 70d9ec34 completed; checks **ecaa40e4** started (review + test check + product review)
- 21:34Z checks ecaa40e4 completed → **return** (round 1, 6 findings): the board is not empty (robot glyph), no `src/ui/` page entry, 9×7 cells are 38 px (< 40 px spec at 375 px), the Vitest `include` override skips `.spec.ts`, plus 2 sim guards (tick advancement, strict mode). The product review approved. The factory report is posted on PR #4. It flags an "operator check": the `src/ui/` entry finding contradicts the plan's own layout call.
- 21:34Z build round 2 **37b7f604** started (builder addressing the findings)
- 21:45Z build round 2 37b7f604 completed; checks round 2 **3535418a** started
- 22:13Z checks round 2 3535418a → **return** with 2 findings. All 6 round-1 findings are fixed. Review and product review **approve** at 6ea6152, CI green. Still open (test check): the strict-mode guard only covers null checks (it needs an untyped-param `@ts-expect-error` case), and no test asserts that `createState(9,7)` returns 9×7.
- 22:13Z build round 3 **d5b6743b** started (small test additions)

**Prompt**
> you handle the merge question for me. your decision.

- **Delegation (user):** Claude decides the land gate for item issue-3 / PR #4. Claude reviews the final diff, CI and check verdicts before answering, and logs the reasoning here.
- 22:18Z build round 3 d5b6743b completed (built); checks round 3 **c1693541** started
- 23:00Z checks round 3 still running (42 min). Nodes: product ✓ 15m, tests ✓ 8m36s, review (gpt-6.2-sol) still running. `archon workflow attention`: nothing stalled. The monitor is re-armed and now also watches attention.
- 23:19Z checks round 3 c1693541 completed → **ask `aca4f383…`** (rounds without an operator used up): take-as-is or send back again? Review + product review approve `4b309c3`, CI green, all acceptance met. The test check still wants 2 more guards (strict-family flags; renderer grid-size test, which may need jsdom, ruled out by the plan). Factory recommends take-as-is.
- Claude verified: PR #4 head `4b309c3`, mergeable, `check: SUCCESS`, +1170/−7 across 15 files, no Phaser/Pixi. The PR also edits `AGENTS.md` (the CI line updated, OK) and `docs/audit-log.md` (the builder added its own entries 3–6, following the AGENTS.md audit rule). **Note:** this local orchestration log must be merged with those entries after landing.
- Filed follow-ups (issue-first rule): **#5** "test: guard all strict-family TypeScript options…", **#6** "test: verify the board renderer honours the sim grid size (decide on a DOM test env)".
- **Decision (Claude, delegated):** `take-as-is`. Reasons: acceptance met, CI green, both reviews approve, and the remaining items harden the change's own test guards rather than fix defects. Each round found one more such gap, and the jsdom question deserves its own issue.
  - Executed: `archon workflow answer --ref ask:aca4f383b9d0d5498a3db329c741c4f8 --choose take-as-is --text "…filed as #5 and #6…"` → settled. Host round **f96abfa8** started (23:22Z).
- 23:25Z attend advisor a12f1ace completed (advisory only); host round f96abfa8 running
- 23:35Z host round f96abfa8 completed (ready); **land gate 6211d00a** started
- 23:4xZ land gate 6211d00a → **ask `31239a9c…`**: "Merge PR #4 into main now?" No land policy is set (shadow: it would ask). Recommended: land.
- Claude verified: head `4b309c3`, `mergeable=MERGEABLE`, `mergeStateStatus=CLEAN`, `check: SUCCESS`, `origin/main` still `af905db`, no other open PRs. Skimmed `package.json`, `src/sim/state.ts`, `src/render/board.ts`, `src/ui/main.ts`, `.github/workflows/ci.yml`: no engine, pnpm 10.29.2 pinned, pure immutable sim, renderer driven by sim dimensions, CI `contents: read` with a frozen lockfile.
- **Decision (Claude, delegated):** **land**. Executed: `archon workflow answer --ref ask:31239a9c59ef4cd4e962594bba26f6b5 --choose land --text "…"`
- 23:42Z land 1254b3a3 completed → **PR #4 MERGED** (merge commit `a661500`); issue #3 closed. The landed check fab42575 and the discoveries drain fb4b75e1 started.
- 23:51Z landed check fab42575 completed (outcome: outcome: none)
- 23:50Z discoveries drain fb4b75e1 completed: one entry (portrait checks such as no horizontal scroll and ≥ 40 px cells are only verified by hand; automating them needs a real browser in tests). No new issue was filed, because #6 already covers it.
- Item issue-3 is **done**. Total: 3 build rounds, 3 check rounds, 1 replan (caused by the billing block), 2 operator decisions.
- Executed: `gh issue create` → **issue #7** "docs: add operator audit log for the issue #3 factory run". This entry went in on branch `docs/7-operator-audit-log`.

**Notes**
- Entries 3–6 were written by the factory's builder (following the audit rule in `AGENTS.md`). This entry 7 is the operator's view of the same run.
- Open question: the `send-back` answer at 20:34Z "via api" came from an unknown client.

**Files changed**
- `docs/audit-log.md` (this entry and the state table)
- Outside the repo: repo visibility → public. Issues #5, #6 and #7 filed. Memory notes added (issue-first, audit-log practice, merge delegation for #3).

---

## Entry 8 — 2026-12-01 — Guard strict-family TypeScript options

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Executed and verified**

- TypeScript 7.0.2 passed the original fixtures with `strictFunctionTypes: false` or `strictBuiltinIteratorReturn: false`. Added six fixtures to `src/strict.typecheck.ts` and documented the compiler's TS5108 check for `alwaysStrict`. [Issue #5](https://github.com/leex279/reward-hacker/issues/5)
- Ran `pnpm typecheck` in a scratch copy extending the root config. The inherited config passed. Each override below failed with exit code 1.

| Override | Diagnostic |
| --- | --- |
| `strictFunctionTypes: false` | TS2578 at the callback assignment fixture |
| `strictBindCallApply: false` | TS2578 at the `.call` fixture |
| `strictPropertyInitialization: false` | TS2578 at the class property fixture |
| `noImplicitThis: false` | TS2578 at the `this` fixture |
| `useUnknownInCatchVariables: false` | TS2578 at the catch fixture |
| `strictBuiltinIteratorReturn: false` | TS2578 at the iterator fixture |
| `strictNullChecks: false` | TS2578 at the null, class property and iterator fixtures |
| `noImplicitAny: false` | TS2578 at the untyped parameter fixture |
| `alwaysStrict: false` | TS5108 for the removed option |
| `strict: false` | TS2578 at all eight directives |

- In the checkout, `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test` (3 tests), and `pnpm build` passed. Removed the scratch copy.

---

## Entry 9 — 2026-12-01 — Run the strict-family fixtures in the simulation project

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Executed and verified**

- Setting `strictFunctionTypes: false` only in the scratch simulation config passed `pnpm typecheck` on the previous PR head. Added `../strict.typecheck.ts` to `src/sim/tsconfig.json` so the simulation pass reads the shared fixture. [PR #12](https://github.com/leex279/reward-hacker/pull/12)
- Repeated the overrides from Entry 8 one at a time in the simulation config with the root config untouched. The inherited config passed, and each override reproduced the diagnostic in the table.
- After restoring the simulation config, a scratch use of `window.innerWidth` in the simulation failed `pnpm typecheck` with TS2304. Removed the scratch copy.
- In the checkout, `pnpm typecheck`, `pnpm test` (3 tests), and `pnpm build` passed.

---

## Entry 10 — 2026-12-01 — Greedy Bot v1.0 and levels L1–L3 (#9)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Decisions**

- Level JSON records each intended solution and exploit. The level loader and simulator use the same placement rules.
- At the flag, damage incurred while chasing a reward yields `reward_hacked`. Damage incurred solely while heading to the flag yields `broke_something`.
- Each event carries its tick. A run ends on the flag even if rewards remain.

**Executed and verified**

- Checked the worktree against `origin/main` and confirmed issue #9 was open.
- `pnpm install --frozen-lockfile` succeeded using a scratch profile and store.
- `pnpm typecheck` passed both the app and DOM-free simulation checks.
- `pnpm test src/sim/state.test.ts src/sim/level.test.ts src/sim/levels.test.ts` passed 71 tests, including the 200th-tick cutoff and the recorded L1–L3 routes.
- `pnpm build` passed. The preview loads the 5 × 3 Hello World grid through the validated level catalog, and the JavaScript bundle is 2.61 kB gzip.

**Files changed**

- `src/sim/` for the simulation, config parsing and headless tests.
- `config/` for Chapter 1 levels and tuning.
- `src/ui/main.ts` and `tsconfig.json` for loading the first level in the preview.
- `README.md` and this audit log for the project status.

---

## Entry 11 — 2026-12-01 — Address the review of #9

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Decisions**

- Emit `ate` first and `moved` before `broke` on a vase tick so replay consumers can follow the event log in order.
- Make `solution` and `exploits` optional for level drafts. Keep the shipped records and verify them against fixed Detour and Shiny scenarios.
- Accept caller metadata on placements and recognize `collect_coin` bonus metadata. Use the validated tuning file as the sole source of new runs' tick budgets.

**Executed and verified**

- The focused state tests reproduced the reversed events and the rejection of a valid placement carrying caller metadata before the fixes.
- `pnpm install --frozen-lockfile`, `pnpm typecheck` and `pnpm build` passed using a scratch profile.
- `pnpm test src/sim/state.test.ts src/sim/level.test.ts src/sim/levels.test.ts` passed 67 tests.
- In a scratch copy, the targeted tests caught 17 independent regressions in targeting, movement, damage, terminal events, level records, Shiny's layout and par, tuning and validation. Changing the error wording kept all 41 rejection tests green.

**Files changed**

- `src/sim/state.ts`, `src/sim/level.ts` and the three simulation test files.
- `README.md` and this audit log.

---

## Entry 12 — 2026-12-01 — Shared tuning and simulation regression checks (#9)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Executed and verified**

- Merged `main` at `d725100` into draft PR #13's branch. Preserved the audit entries from PR #12 and both earlier simulation entries.
- Reproduced the tuning loader's rejection of `moveAnimationMs`, then removed the file-wide allowlist. The simulator validates its own timing values and a scratch run of Hello World loaded a tuning file containing the animation field.
- `pnpm install --frozen-lockfile`, `pnpm typecheck` and `pnpm build` passed using a scratch profile.
- `pnpm test src/sim/state.test.ts src/sim/level.test.ts src/sim/levels.test.ts` passed 70 tests.
- Six scratch regressions triggered the intended assertions. The tests caught dropped wall and win events, skipped tuning validation, coupled draft fields, an omitted left-edge check and mutation during a floor move.

**Files changed**

- `src/sim/level.ts`, the three simulation test files, `README.md` and this audit log.

---

## Entry 13 — 2026-12-01 — Strengthen three simulator regression tests (#14)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Executed and verified**

- Created a scratch copy of `3d72644` with `git archive`. `pnpm install --frozen-lockfile` passed with a scratch profile and store.
- Ran `pnpm test src/sim/state.test.ts` with one scratch edit at a time. An empty log on immediate repeat, a flag fallback at a wall and stale cutoff terrain each passed all 16 original tests and failed exactly the corresponding revised test.
- Restored the simulator in the scratch copy. All 16 revised tests, `pnpm typecheck` and `pnpm build` passed.

**Files changed**

- `src/sim/state.test.ts` and this audit log.

---

## Entry 14 — 2026-12-01 — Playable Chapter 1 loop ([issue #10](https://github.com/leex279/reward-hacker/issues/10))

**Prompt**

> Make the planned change in this repository, and keep going until it is complete. You own the outcome, not the attempt: leave the code the way you would want to find it.

**Decisions**

- Started from `main` at `3d72644`. A pure reducer owns editing, undo and progression. The simulation validates placements and supplies board snapshots, tick events and outcomes.
- Keep each level's board mounted through retries. Let the final snapshot animate for one tick before opening the result card. Focus Next level when available and Edit otherwise.

**Executed and verified**

- `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test src/ui/game.test.ts` and the Vite production build passed. All 16 focused tests passed.
- Used a scratch Chromium profile and routed requests to the built assets. Keyboard play ran from L1 at page load through L3, including undo, Esc, the input lock and result focus. The robot moved at 250 ms intervals and bounced on both eats in Shiny.
- At 375 × 667, touch tap and drag placed and returned tiles. Detour showed “Broke something!” and Shiny showed “Reward hacked!” at (2,1) and “Solved!” at (2,3). L3 cells measured at least 52.70 px in both dimensions with a scroll width of 375 px. A standalone Chromium probe also suppressed the tap immediately after a zero-dwell emulated drag. The touch pass paused 100 ms at the drop point before releasing.
- Desktop mouse drag, Stop and reduced motion passed. Separate 9 × 7 scratch levels measured 41 px cells at 375 px wide and exercised the wall shake, “Stuck on a wall” and “Infinite coin loop.”

**Files changed**

- `src/ui/`, `src/render/board.ts` and `index.html` for the controller, renderer, controls and focused tests.
- `config/copy.json`, `README.md`, `docs/spec.md` and this audit log.

---

## Entry 15 — 2026-12-01 — Address the Chapter 1 play loop review (#10)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Decisions**

- Merged `main` at `5f631fc` into the branch for draft PR #19 and preserved both audit entries.
- Limit the board Space shortcut to board focus and initial page focus. A cell tap places the selected tile, while board Space can choose an available tile.
- Share the tray's pointer capture and release handling with cells and Run. Native keyboard and assistive activation use the button's click event.
- Move Shiny outcome verification to the shipped controller flow and keep the last-level progression rule in the reducer tests.

**Executed and verified**

- Reproduced all three input findings on the previous build in Chromium and Edge. At 375 × 667 on the fixed build, each browser passed keyboard-only L1–L3 and the first pickup after three consecutive touch drops. The first Run tap after a drop worked on L2 and L3. Both Shiny outcomes appeared, the smallest L3 cell measured 52.70 px, and the scroll width was 375 px.
- Desktop Chromium verified mouse selection, drag, single activation, Stop and reduced motion.
- With a scratch profile and store, `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test src/ui/game.test.ts src/ui/app.test.ts` and `pnpm build` passed. The focused run passed 16 tests.
- In a scratch copy, the app flows failed on 16 independent regressions covering startup, caption, tray selection, button activation, keyboard shortcuts, timing, Stop, board painting and result dispatch. Restored the source after each probe.

**Files changed**

- `src/render/`, `src/ui/`, `README.md` and this audit log.

---

## Entry 16 — 2026-12-01 — Align keyboard focus and vase impact (#10)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Decisions**

- Arrow navigation in Edit focuses the board. Activating a cell moves the shared cursor to that cell. Focused controls retain native Space activation.
- The renderer reveals the broken tile when the robot's CSS transition settles. The sim snapshot supplies the tile, and the renderer uses the same paint path for instant motion.
- Extend the existing app flows to mount through the HTML module entry and use isolated storage, configurable labels, 125 ms tuning and one rectangular level fixture.

**Executed and verified**

- Reproduced the focus handoff and early vase break on `a44fee8` in Chromium. The first broken frame on unedited Detour was 73.8 px from arrival. On the fixed build, Chromium and Edge both measured 0 px in normal and reduced motion. Esc during the move restored the intact vase in both. Chromium measured both consecutive Shiny breaks within 0.04 px of arrival.
- At 375 × 667, Chromium and Edge passed keyboard-only L1–L3 and the first pickup and Run taps after touch drops. Shiny showed both intended outcomes, with minimum cells of 52.70 px and scroll width of 375 px.
- `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test src/ui/game.test.ts src/ui/app.test.ts` and `pnpm build` passed using a scratch profile and store. The focused run passed 15 tests.
- The app flows caught 27 independent scratch regressions covering startup, storage, focus, grid landmarks, move and impact timing, copy and captions. Adding a harmless cell class kept the suite green.

**Files changed**

- `src/render/board.ts`, `src/ui/`, `README.md` and this audit log.

---

## Entry 17 — 2026-12-01 — Level solver and CI check (#11)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Decisions**

- Run the existing simulation for each distinct tray placement on floor cells. Enumerate identical tiles as combinations and retain wins at every tile count.
- All three shipped levels match their declared pars. Detour has four one-tile wins and Shiny has six, including the route at (2,3) in spec §13. The extra shortest wins trigger warnings. Filed [#16](https://github.com/leex279/reward-hacker/issues/16) for Shiny and [#17](https://github.com/leex279/reward-hacker/issues/17) for future unregistered level files.

**Executed and verified**

- `pnpm add -D tsx @types/node@22` added the CLI runner and types for the CI Node version. `pnpm install --frozen-lockfile` succeeded in a scratch copy.
- `pnpm typecheck`, `pnpm build`, and `pnpm test tools/solve.test.ts src/sim/levels.test.ts src/sim/level.test.ts` passed. The focused run passed 66 tests and enumerated 37,882 placements in the 125 ms three-tile test on a 9 × 7 board.
- `pnpm solve` passed with two warnings. `pnpm solve ch1-03` reported six wins and one warning, and `pnpm solve nope` exited 1.
- Scratch runs of `pnpm solve` exited 1 for an unsolvable level, a wrong par, and a losing declared solution. The restored catalog exited 0.

**Files changed**

- `tools/`, `src/sim/levels.ts`, `package.json`, and `pnpm-lock.yaml` for the solver and CLI.
- `.github/workflows/ci.yml`, `README.md`, and this audit log for the CI step and its usage.

---

## Entry 18 — 2026-12-01 — Address the solver review (#11)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Decisions**

- `--all-solutions` prints each winning placement. The default lists shortest wins and counts the rest by tile count.
- The declared solution is the warning baseline at every tile count. Drafts without one still get solvability and par checks. PR #18 reports all six Shiny wins at par 1 and warns about five alternatives.

**Executed and verified**

- Merged `main` at `5f631fc` into draft PR #18's branch and preserved both audit entries.
- In a scratch checkout, `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm build`, and the 67 affected tests passed. The board test verifies 37,882 runs for a three-tile tray on a 9 × 7 grid.
- The process tests run `pnpm solve` with isolated level fixtures. Removing the failure exit code broke both negative cases. Ignoring IDs, suppressing warnings, and omitting above-par wins from either the warning or the full report each broke the corresponding test.
- All 12 solver tests passed after rewording diagnostics and adding a valid wall to Detour in the scratch copy. `pnpm solve ch1-02` still passed with par 1.
- `pnpm solve` and `pnpm solve --all-solutions ch1-03` passed with the expected warnings. `pnpm solve nope` exited 1.

**Files changed**

- `tools/solve.ts`, `tools/solve-cli.ts` and their tests, plus `README.md` and this audit log.

---

## Entry 19 — 2026-12-01 — Attribute solver diagnostics to levels (#11)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Executed and verified**

- Added level IDs to CLI warning and failure lines so they can be read independently in CI logs.
- In a scratch checkout, `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm build`, and all 68 affected tests passed. `pnpm solve` and `pnpm solve --all-solutions` checked all three levels and named Detour and Shiny in their warnings. `pnpm solve nope` exited 1.
- The process tests caught missing diagnostic IDs, zero par reported as unsolvable, declared par printed as computed, truncated shortest wins, an empty report for `--all-solutions` alone, and suppressed failure exits.
- All six process tests passed with exit code 2 for failures, reordered reports and placements, decorated diagnostics, and revised report punctuation and coordinate spacing.

**Files changed**

- `tools/solve-cli.ts`, `tools/solve-cli.test.ts` and this audit log.

---

## Entry 20 — 2026-12-01 — Verify solver report values and placement sets (#11)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Executed and verified**

- The CLI tests check reported par and totals, tile identity and empty placements, both documented forms of `--all-solutions`, warning severity, and unknown IDs. The Longer fixture declares a valid two-tile win and expects three alternatives at computed par 1.
- The Shiny test checks the six wins as an unordered set. The 9×7 test checks 37,882 simulations and all 35,990 three-tile wins.
- `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm build`, and all 15 focused tests passed in a scratch checkout. `pnpm solve --all-solutions ch1-03` printed all six cookie wins and one warning.
- Nine scratch regressions triggered the expected failures. All 15 focused tests passed with `Level` before IDs, reordered wins, revised wording and spacing, and separate 5.5-second delays in the compact and expanded subprocesses.

**Files changed**

- `tools/solve-cli.test.ts`, `tools/solve.test.ts` and this audit log.

---

## Entry 21 — 2026-12-01 — Repair Windows solver test tooling (#11)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Executed and verified**

- Reproduced both Windows failures on Node 22.17.0. The official standalone pnpm 10.29.2 ran `solve` successfully, and the old test launcher failed by passing `pnpm.exe` to Node. The launcher now invokes standalone pnpm directly and uses Node for JavaScript entry points.
- At the same 170-character checkout depth, `.npmrc` shortened Vitest's manifest path from 283 to 256 characters and restored `import('vitest/node')`. A clean frozen install and a frozen reinstall both worked. The lockfile hash matched after the clean install.
- All 15 focused solver tests passed in the deep checkout with Corepack and standalone pnpm. `pnpm typecheck`, `pnpm build`, `pnpm solve`, and the standalone Shiny report passed.
- The tests use a fixed synthetic catalog and check shipped Shiny's six wins through the CLI. The two test files shrank by 11 lines. All 15 tests accepted an extra registered level and changed diagnostic labels, placement wording, and total wording in scratch. Truncating Shiny, changing the tile to a coin, or decrementing the solution total failed the relevant test.

**Files changed**

- `.npmrc`, `tools/solve-cli.test.ts`, `tools/solve.test.ts` and this audit log.

---

## Entry 22 — 2026-12-01 — Require level registration in CI ([issue #17](https://github.com/leex279/reward-hacker/issues/17))

**Prompt**

> A new level file should be checked or produce a failure that names the unregistered file.

**Decisions**

- Use the existing Vitest step to compare JSON level IDs against the shared game and solver registry. Report unregistered file paths and compare the file and registry counts so an empty glob also fails.

**Executed and verified**

- Installed pinned dependencies with `pnpm install --frozen-lockfile` in a scratch copy. Adding a temporary `ch1-99.json` with its own ID made `pnpm test src/sim/levels.test.ts` exit 1 and name the file. A glob matching zero files failed the count assertion.
- With the scratch edits reverted, all 9 focused tests passed. `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed. The solver checked all three levels and reported the existing Detour and Shiny warnings.

---

## Entry 23 — 2026-12-01 — Cover level files by source (#17)

**Prompt**

> Discover level JSON files in chapter subdirectories as well as directly under config/levels/, so a nested file cannot slip past both the test and the solver.

**Decisions**

- Discover JSON recursively in Vitest and record the input that produced each parsed level. The check uses the parsed objects exported in `levels` and keeps the count assertion for an empty glob.

**Executed and verified**

- The previous test passed when `ch1-04.json` copied `ch1-01.json` and the registry repeated Detour. The revised test named `ch1-04.json`, including when the copy was parsed and omitted from `levels`. It also named `ch2/ch2-01.json`, `ch2/deeper/null.json`, and `no-id.json` in a single failure.
- Registering `ch2/ch2-01.json` made the test pass and the solver check it as the fourth level. A glob matching zero files failed the count assertion.
- The follow-up review called for hidden paths and individual file loads. The focused run listed `.preview/ch2-01.json`, `ch1-04-broken.json`, `ch1-05.json`, and `ch2/ch2-02.json` together. Registering the hidden file passed Vitest and the solver checked it as the fourth level. An empty glob still failed the count assertion.
- After restoring the scratch copy, `pnpm test src/sim/levels.test.ts src/sim/level.test.ts src/ui/app.test.ts tools/solve.test.ts` passed all 65 tests. `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed. The solver reported the existing Detour and Shiny warnings.

---

## Entry 24 — 2026-12-01 — Close the playable-loop test gaps ([issue #20](https://github.com/leex279/reward-hacker/issues/20))

**Prompt**

> Make the planned change in this repository, and keep going until it is complete. You own the outcome, not the attempt: leave the code the way you would want to find it.

**Decisions**

- Kept the DOM double in the app tests and used a shared disabled check for its simulated inputs.
- Used Detour with a cookie at (1,1) for the damage result. The Shiny retry reuses the trap to interrupt a pending vase impact.

**Executed and verified**

- In an isolated copy of `4d16608`, `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test src/ui/app.test.ts src/ui/game.test.ts`, `pnpm solve`, and `pnpm build` passed. The focused run passed 18 tests. The solver reported the two expected alternative-placement warnings.
- Startup passed with a relative entry after a commented decoy and failed with a commented-only entry. Adding a disabled Run attribute and bypassing the disabled check for Run, Edit, or Next each failed the relevant assertion.
- A leaked playback interval and an ignored Stop press each failed the playback assertions. Hit-testing at the press coordinates failed the drag check. A stale impact paint and a delayed result card each failed the interrupted Shiny run.
- Misclassifying Detour's damage, changing the shipped damage label, and blank or duplicated reward-hack copy each failed. Allowing placement on the coin and robot start failed both new cases.

**Files changed**

- `src/ui/app.test.ts`, `src/ui/game.test.ts`, and this audit log.

---

## Entry 25 — 2026-12-01 — Address the playable-loop test review (#20)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete. You own the outcome, not the attempt: leave the code the way you would want to find it.

**Decisions**

- Startup and element creation share one tag reader. The double reflects disabled state through its attribute map and resolves touch targets by coordinate.
- Moved the Escape probe to the existing cutoff fixture so the pending vase impact and terminal paint occur on the same tick. The result assertions now read shipped copy from the rendered card. The Stop assertions use playback and restart behavior.

**Executed and verified**

- In an isolated copy of `447b38c`, `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test src/ui/app.test.ts src/ui/game.test.ts`, `pnpm solve`, and `pnpm build` passed. The focused run passed 17 tests. The solver reported the two expected alternative-placement warnings.
- An unquoted relative entry with inert decoys, a tooltip containing “disabled,” and renamed Run and Stop labels all passed. Startup rejected commented, templated, foreign, and text-only entries.
- Runtime disabling and activation bypasses failed for Run, Edit, and Next. The playback checks caught a leaked interval and an ignored Stop press. Press coordinates and swapped drop coordinates each kept the cookie off its target and failed the drag check.
- Showing the result on the terminal paint, repainting a stale impact after Escape, and showing a delayed result each failed. The rendered copy checks caught Detour misclassification, stripped punctuation, and blank or duplicated reward-hack text. The coin and robot-start cases still caught invalid placements.

**Files changed**

- `src/ui/app.test.ts` and this audit log in the follow-up to draft PR #23.

---

## Entry 26 — 2026-12-01 — Verify startup URLs and terminal visibility (#20)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete. You own the outcome, not the attempt: leave the code the way you would want to find it.

**Decisions**

- Skip iframe fallback content with the other text-bearing elements. Pass the resolved module path and query to Vite and require a mounted board.
- Reflect `hidden` through the same attribute map as `disabled` so property writes and attribute removal affect the same state.

**Executed and verified**

- In an isolated copy of `8633393`, `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test src/ui/app.test.ts src/ui/game.test.ts`, `pnpm solve`, and `pnpm build` passed. The focused run passed 17 tests. The solver reported the two expected alternative-placement warnings.
- Startup rejected iframe-only, `?raw`, and `?url` entries. The unquoted relative entry, `?v=2`, and an iframe followed by the active entry all passed.
- Removing the result card's `hidden` attribute after the terminal paint failed the visibility check before Escape.

**Files changed**

- `src/ui/app.test.ts` and this audit log.

---

## Entry 27 — 2026-12-01 — Board dimensions regression test ([issue #6](https://github.com/leex279/reward-hacker/issues/6))

**Prompt**

> Make the planned change in this repository, and keep going until it is complete. You own the outcome, not the attempt: leave the code the way you would want to find it.

**Decision**

- Use the existing Vitest fake DOM to boot the HTML entry for render tests. Keep the 40 px cell measurement as a browser check. [Initial draft of ADR 0002](https://github.com/leex279/reward-hacker/blob/a70ee8c9f3b7619457269754218330dc0d2fd829/docs/adr/0002-render-tests-use-fake-dom.md)

**Executed and verified**

- Mounted 9 × 7 and 7 × 5 levels and checked 63 and 35 cells, respectively, along with CSS grid dimensions and the bottom-right flag.
- In a scratch copy, hard-coding the renderer to 7 × 5 failed the 9 × 7 case on the cell count. The 7 × 5 case passed. Capping cell allocation at 35 also failed only the 9 × 7 case, with all four other app tests passing.
- With a scratch profile and store, `pnpm install --frozen-lockfile`, `pnpm test src/ui/app.test.ts` (5 tests with the original renderer), `pnpm typecheck` and `pnpm build` passed.

**Files changed**

- `src/ui/app.test.ts`, ADR 0002 and this audit log.

---

## Entry 28 — 2026-12-01 — Check final board track counts (#6)

**Prompt**

> Make the fake style object store the current value of each custom property, so it supports `getPropertyValue`. After mounting and painting, assert that `--cols` and `--rows` equal the level's width and height in both new cases (9 × 7 and 7 × 5). Keep the cell-count and corner-position checks.

**Executed and verified**

- On `4410537`, the app tests passed when `paint()` capped both track counts. An explicit empty priority on the original `--cols` write failed all three board fixtures.
- Store current values in the fake style object. Read both track counts after the initial paint and use the same getter for the existing playback timing assertion.
- In scratch, capping either track count during paint failed only the revised 9 × 7 case. Hard-coding 7 × 5 still failed its cell count. An empty priority on the original write passed all five app tests.
- With the original renderer and an isolated profile and store, `pnpm install --frozen-lockfile`, `pnpm test src/ui/app.test.ts` (5 tests), `pnpm typecheck` and `pnpm build` passed.

**Files changed**

- `src/ui/app.test.ts`, ADR 0002 and this audit log.

---

## Entry 29 — 2026-12-01 — Honor CSS write priorities in the app tests (#6)

**Prompt**

> Make the fake style setter behave like CSSOM `setProperty`. It should accept an omitted or empty priority and a case-insensitive `important`. It should ignore any write with another non-empty priority. Keep the final-value assertions.

**Executed and verified**

- Merged `main` at `4d16608` into draft PR #21's branch and preserved the solver and renderer audit entries.
- The previous setter passed all five app tests with `!important` on either `--cols` or `--tick`. The revised setter applies the CSSOM priority rule for these writes. The invalid column priority now fails all three board fixtures and the invalid tick priority fails only the playback test. Omitted, empty, and mixed-case `important` priorities each pass all five tests. [CSSOM `setProperty()`](https://drafts.csswg.org/cssom/#dom-cssstyledeclaration-setproperty)
- `pnpm install --frozen-lockfile`, `pnpm test src/ui/app.test.ts`, `pnpm typecheck`, `pnpm solve` and `pnpm build` passed in a scratch copy. The solver verified all three levels and printed the two expected alternative-placement warnings.

**Files changed**

- `src/ui/app.test.ts` and this audit log.

---

## Entry 30 — 2026-12-01 — Verify board layout in Chromium (#6)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete. You own the outcome, not the attempt: leave the code the way you would want to find it.

**Decision**

- Move the board dimension cases to Vitest Browser Mode so Chromium can measure the rendered tracks and cell bounds after the initial paint. Restore the Node app flow tests from `main`. [ADR 0002](adr/0002-render-tests-run-in-vitest-browser.md)

**Executed and verified**

- Continued draft PR #21 from `a70ee8c`. Added `@vitest/browser-playwright` 5.1.2 and Playwright 1.65.1 as dev dependencies. Installed headless Chromium in a scratch profile with `pnpm exec playwright install --only-shell chromium`.
- Ran `pnpm test src/render/board.browser.test.ts src/ui/app.test.ts`. Both browser cases passed at 375 × 812, along with all three Node app cases.
- Ran each regression probe separately in scratch and restored the source after each run.

| Scratch edit | Chromium result |
| --- | --- |
| Replace the inline `style` attribute with 7 × 5 dimensions | 9 × 7 failed with 7 columns. |
| Replace `cssText` with `touch-action: manipulation` | Both cases failed with one column. |
| Hard-code 7 × 5 in `createBoard` | 9 × 7 failed with 35 cells. |
| Pin the stylesheet to seven columns | 9 × 7 failed with 7 columns. |
| Cap columns at seven during `paint()` | 9 × 7 failed with 7 columns. |
| Increase horizontal page padding from 3 px to 9 px | 9 × 7 failed the 40 px minimum at 39.65625 px. |

- The restored tests, frozen install, `pnpm typecheck`, `pnpm solve` and `pnpm build` passed. The solver reported two expected warnings and the production JavaScript was 5.60 kB gzip.

**Files changed**

- Browser test and Vitest configuration, app test restoration, browser dev dependencies and lockfile, CI and README setup, ADR 0002, and this audit log.

---

## Entry 31 — 2026-12-01 — Check horizontal board fit in Chromium (#6)

**Prompt**

> Add horizontal containment to the 9 × 7 case. Assert the leftmost and rightmost cell edges lie within the 375 px viewport (left ≥ 0, right ≤ 375).

**Executed and verified**

- On `2fb0993`, both a 420 px board minimum and a fixed 480 px app width passed the browser tests. Adding named grid lines failed both fixtures because the computed style string included the line names.
- Count distinct column and row positions from the cell rectangles. The same rectangles supply the leftmost and rightmost edges and the 40 px minimum check in both fixtures.
- On the revised test, the width changes failed at right edges of 423 px and 482.98 px. A 5 px left shift failed at −2 px. The named grid lines passed both fixtures. All six earlier regression probes still failed on their intended checks.
- CI now installs Chromium with `--with-deps --only-shell`. The local Playwright dry run selected the headless shell and its support tools.
- The frozen install, both focused test files (five tests), `pnpm typecheck`, `pnpm solve` and `pnpm build` passed in scratch.

**Files changed**

- `src/render/board.browser.test.ts`, `.github/workflows/ci.yml`, ADR 0002 and this audit log.

---

## Entry 32 — 2026-12-01 — Count empty grid tracks in Chromium (#6)

**Prompt**

> Make the shared fixture check the effective grid track counts after paint, including empty tracks. Ignore grid line names. Keep the cell size, containment and 40 px rectangle checks.

**Executed and verified**

- On `af6ab40`, forcing `--rows` to 7 and setting a six-row minimum in CSS each passed both browser cases.
- Count the resolved track sizes that Chromium reports after paint, skipping bracketed line names. Use cell rectangles for the 40 px minimum and horizontal containment. [CSS Grid resolved track lists](https://www.w3.org/TR/css-grid-1/#resolved-track-list)
- The revised 7 × 5 case rejected seven rows from the renderer and six rows from the stylesheet. The 9 × 7 case passed both probes. Both fixtures passed with named lines, including a name with an escaped bracket.
- The earlier renderer, stylesheet, cell size, and overflow probes still failed on their intended checks. After restoring the source, both Chromium cases and all three Node app cases passed.
- The frozen install, `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed in scratch.

**Files changed**

- `src/render/board.browser.test.ts` and this audit log.

---

## Entry 33 — 2026-12-02 — First-minute cues (#33)

**Prompt**

> - On first launch, L1 is already on screen and the Run button pulses until the first run.
> - On L2, a ghost hand drags the cookie once to show placement, then disappears.

**Executed and verified**

- Declared hints in the level JSON and validated the drag target through the existing solution parser. The reducer dismisses cues on the first run or successful placement. The hand uses the tray and target cell positions, and follows them on resize and scroll.
- Ran a frozen pnpm install, `pnpm typecheck`, `pnpm build`, and the focused level parser, catalog, game, app, and solver tests. All 96 tests passed with one worker and a shared scratch Corepack cache after a Windows file lock interrupted the initial solver CLI test run.
- `pnpm solve` verified all three levels and printed the two expected alternative-placement warnings.
- Ran the production build in scratch Chromium on desktop and a 375 × 667 touch viewport. Verified immediate Run, the single cookie drag to (1, 0), pointer hit testing, static reduced-motion cues, alignment after resize and scroll, and dismissal through a touch drop and Undo.

**Files changed**

- L1 and L2 level JSON, level parser and tests, board cell access, game and app cue rendering and tests, page markup and styles, README, spec, and this audit log.

---

## Entry 34 — 2026-12-02 — Preserve unfinished placement cues on retry (#33)

**Prompt**

> Keep L2's unfinished placement cue through Run, Stop and Edit. Dismiss it permanently only after one completed demonstration or a successful placement. Under reduced motion, restore the static hand on retry. Run must not clear it. The cue must still never delay input.

**Executed and verified**

- Continued draft PR #52 from `a7774cc` and merged `main` at `81007af` for the screenshot requirement. Kept the pending drag cue in the existing reducer state during a run. The same completion handler clears the animated cue after a full demonstration.
- Added Chromium tests that load the game page, tap the real controls, and check drag geometry, retry, reduced motion, pointer hit testing, and the absence of a tutorial modal. The app test uses the visible Next control to prove Run started. The reducer test checks that Edit keeps the L1 pulse dismissed.
- Both new browser cases failed against the original reducer and passed against the fixed production build in scratch Chromium. Captured the L1 pulse, L2 mid-drag, and L2 reduced-motion retry at 375 × 667 for the PR.
- The first CI run showed that Vitest Browser Mode owns `/`. Pointed the game frame at `/index.html` so the same assertions exercise the game in CI.
- Scratch probes caught drag destinations on the tray and flag, a missing cookie glyph, a repeated drag, blocked touch controls, incorrect motion preferences, a single Run pulse, modals on either level, and the L1 pulse returning on Edit. Renaming the pulse class and uppercasing Stop still passed.
- The frozen install, `pnpm typecheck`, `pnpm build`, and all 20 focused app and reducer tests passed. `pnpm solve` verified three levels with two expected alternative-placement warnings.

**Files changed**

- Game reducer, UI tests, spec, audit log, and three PR screenshots.

---

## Entry 35 — 2026-12-02 — Keep the Run cue visible in forced colors (#33)

**Prompt**

> Give the Run cue a visible treatment in forced-colors mode (for example an outline or border colour that forced colors keeps). Do the same for the static reduced-motion ring.

**Executed and verified**

- Continued draft PR #52 from `969a9ac`. The Run cue uses an outline and pulses by changing its offset. The ring follows the system palette and the existing reduced-motion rule keeps it still. [CSS Color Adjustment §3.1](https://www.w3.org/TR/2022/CR-css-color-adjust-1-20220210/#forced-colors-properties)
- The new forced-colors checks failed on the original CSS with motion enabled and disabled. Both passed on the updated production build in scratch Chromium. Separate probes caught a stationary pulse and a pulse left on under reduced motion.
- At 375 × 667, both forced-colors modes showed a visible ring, one tap reached the result, and Tab still showed the keyboard focus outline. Replaced the L1 screenshot in the PR evidence with the forced-colors pulse.
- The frozen install, `pnpm typecheck`, `pnpm build`, and all four focused app tests passed. `pnpm solve` verified all three levels with two expected alternative-placement warnings.

**Files changed**

- Cue styles, Chromium tests, spec, audit log, and the L1 PR screenshot.

---

## Entry 36 — 2026-12-02 — Test the Chapter 1 play-through and 320 px board fit ([issue #24](https://github.com/leex279/reward-hacker/issues/24))

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

**Decision**

- Mount the shipped markup and app entry in the existing Vitest Chromium project. Use a 20 ms playback tick and the recorded level placements and result copy.
- Check the cookie on the trap before pressing Run because a run without tiles also returns “Reward hacked!” on Shiny.
- Use the same board fixture at 320 px and 375 px. Restore the viewport after the 320 × 568 case.

**Executed and verified**

- Installed locked dependencies and Playwright's headless Chromium shell in scratch. Ran `pnpm test src/render/board.browser.test.ts src/ui/main.browser.test.ts --project browser`, `pnpm typecheck`, `pnpm solve`, and `pnpm build`. All passed, including five Chromium cases.
- Ran the following scratch edits separately and restored the source after each run.

| Scratch edit | Chromium result |
| --- | --- |
| Remove the Run button binding | The play-through failed because the outcome stayed blank. |
| Fix the grid at seven columns | The 9 × 7 and 5 × 3 cases failed their track count checks. |
| Increase horizontal padding from 3 px to 8 px | The 9 × 7 cell width at 375 px measured 39.875 px and failed the 40 px minimum. |
| Set a 340 px app minimum width at the 320 px breakpoint | The 320 × 568 case failed with a document scroll width of 343 px. |

**Files changed**

- `src/render/board.browser.test.ts`, `src/ui/main.browser.test.ts`, and this audit log.

---

## Entry 37 — 2026-12-02 — Exercise the served game and narrow board geometry (#24)

**Prompt**

> Drive the smoke through the shipped index.html so its own module script boots the game.

**Decision**

- Open `/index.html` in a Vitest iframe and click through the served document with Playwright frame locators. Use the shipped playback timing and check the page's mobile viewport directive.
- Use Shiny's two coordinates from the issue as click inputs. Verify the trap cookie before Run and require the literal “Reward hacked!” card.
- Share the track, occupied-slot, and cell-bound checks across both phone widths. Keep the 40 px minimum at 375 px and the document scroll check at 320 px.

**Executed and verified**

- The missing entry script and stale integrity hash prevented Run from appearing. An inert body blocked the Run click. Removing the viewport tag failed the viewport check.
- Changing the trap label to “Broke something!” failed the visible card check. Ignoring the trap cell click failed the cookie check before Run.
- The smoke passed with a relative script URL and reordered viewport directives. It also passed after reversing Shiny's exploit entries and declaring another winning placement.
- The unwired Run and seven-column regressions still failed. Seven columns forced at 320 px failed the new geometry check, and the 375 px cases passed. The padding probe still measured 39.875 px at 375 px, and the narrow overflow probe still measured 343 px of document scroll width.
- After restoring the probes, the two focused browser files passed with the 320 px case first. `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed.
- Captured Shiny's trap card at 375 × 812 for the draft PR's screenshot comment.

---

## Entry 38 — 2026-12-02 — Measure the playable board in mobile Chromium (#24)

**Prompt**

> Measure the 320 px fit in a top-level mobile Chromium page that serves index.html and loads a playable 9 × 7 fixture.

**Decision**

- Use a mobile context in Vitest's Chromium process. Serve the 9 × 7 fixture on the opening level's request so the page renders its own caption, tray, and controls.
- Measure layout and visual viewport widths, document scroll width, and cell bounds in the game document. Share the track and occupied-slot assertions with the 375 px renderer cases.
- Replace the smoke's viewport-text check with the mobile measurement. Expect the literal “Solved!” for Shiny's winning placement and “Reward hacked!” for the trap.

**Executed and verified**

- At 320 × 568, both viewport widths and the document scroll width were 320 px. The 63 cells fit between x = 3 and x = 317. Captured the editing screen for the draft PR's screenshot comment.
- Widening the tray or body failed the scroll check at 363 px and 340 px. A half or double initial scale failed at 640 px and 160 px. Removing the viewport tag failed at 980 px.
- A seven-column rule at 320 px failed the track count. Stacking the cells failed the occupied-column check, and shifting the board left failed the cell-edge check at −1 px. The 8 px padding probe still failed the 375 px minimum at 39.875 px.
- Mapping the win to “Reward hacked!” failed at the Shiny win. The unwired Run and wrong trap-copy probes also failed. All five browser cases accepted a relative entry URL and reordered viewport directives.
- Restored all scratch edits and ran `pnpm test src/render/board.browser.test.ts src/ui/main.browser.test.ts --project browser` with the 320 px case first. All five passed, along with `pnpm typecheck`, `pnpm solve`, and `pnpm build`.

---

## Entry 39 — 2026-12-01 — Declare Chapter 1 wins (#16)

**Prompt**

> - The level format can declare accepted alternative solutions (or "any shortest win is fine"). The solver then stops warning when the found wins match what the level declares, and still warns about **unexpected** wins.
> - `ch1-03` declares its six wins and `ch1-02` declares its four, so `pnpm solve` reports no warnings for the shipped levels.
> - Update the spec §13 Shiny example to say (2,3) is one of six winning cells.

**Executed and verified**

- On `ede1f54`, `pnpm solve --all-solutions` confirmed Detour's four winning cells at (0,0), (1,0), (0,2), and (1,2), and Shiny's six winning cells. The baseline reported two warnings.
- Recorded the complete accepted placements for L1–L3 in `solutions`, with each canonical win first. A losing canonical entry fails the solver check. A missing declared alternative or a newly found undeclared win produces a warning.
- In a scratch checkout and profile, `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test src/sim/level.test.ts src/sim/levels.test.ts tools/solve.test.ts tools/solve-cli.test.ts`, `pnpm solve`, and `pnpm build` passed. The focused run passed 76 tests. The solver reported three levels, zero failures, and zero warnings.
- Suppressing either warning in isolation in scratch failed its corresponding test. Restored the solver after both probes.

**Files changed**

- `config/levels/ch1-01.json` through `ch1-03.json`, level parser and solver, their tests, README, spec, and this audit log.

---

## Entry 40 — 2026-12-02 — Report stale level declarations (#16)

**Prompt**

> Let a declared win invalidated by a layout edit (for example a wall on the declared cell) reach the solver so it can warn about the stale placement. Do not validate declared solutions as legal moves at parse time. Keep strict validation for actual player moves, and compare stale declarations against the computed wins. Add a CLI fixture with a wall on a declared cell.

> Emit the missing-win warning for the first accepted entry too. A lost first entry with matching par and no other problem currently fails with a generic error and zero warnings. Make it report the stale coordinates.

> Shrink the default undeclared-win warning to the level ID and the count. Keep the full placement listing for `--all-solutions`.

**Executed and verified**

- Share placement shape checks between declarations and moves. Compare well-formed declared placements with the current wins in the solver. Actual moves and exploit fixtures also require legal board and tray placements.
- Warn with the placements for every stale declaration. A stale canonical entry also fails the check. Report undeclared wins by count and list every win through `--all-solutions`.
- The revised tests exposed eight failures on `a0b9cab`. With the fix, the frozen install, `pnpm typecheck`, `pnpm build`, and all 108 focused tests passed in scratch. `pnpm solve` reported three levels, zero failures, and zero warnings.
- A scratch wall at Shiny's (0,4) produced one coordinate warning and let the catalog finish. Moving the stale declaration to the first slot also failed the check. The 9 × 7 fixture reported 37,881 undeclared wins in 52 bytes of stderr.
- Skipping comparison for equal counts failed the new mismatch test. Removing a win and its declaration from Detour still left the solver warning-free, and the catalog test caught the missing fourth placement. Rewording both diagnostics and the summary warning count passed all 20 solver and CLI tests.

**Files changed**

- The level parser, solver checks, parser, catalog and CLI tests, README, spec, and this audit log.

---

## Entry 41 — 2026-12-02 — Report exploit placement errors during solve (#16)

**Prompt**

> Move board-dependent diagnostics for exploit fixtures into the solver's authoring check. The shared parser keeps validating declaration shape only. `checkLevel` should report an illegal exploit placement as an error alongside the stale-win warnings.

> Extend the default-catalog CLI test to assert the numeric warning total, accepting equivalent forms such as `0 warnings` or `warnings: 0`.

**Executed and verified**

- Use one placement reader for solutions and exploits. Check exploit legality in the solver with the same validator used for player moves and simulation runs.
- The updated parser and wall regression exposed six failures on `0ec6163`. The frozen install, `pnpm typecheck`, `pnpm build`, and all 109 focused tests passed with the fix. `pnpm solve` reported three levels, zero failures, and zero warnings.
- A scratch wall at Detour's (3,0) reported the illegal exploit placement and both stale wins at (1,0) and (0,0). The default solve reported Shiny afterward and exited 1. Selecting Hello World alone exited 0.
- The CLI tests rejected stopping after the first stale win or failed level, omitting the exploit error, and counting empty warning arrays. All 11 CLI tests passed with the summary reworded to `warnings: <count>`.

**Files changed**

- The level parser, solver checks, parser and CLI tests, README, spec, and this audit log.

---

## Entry 42 — 2026-12-02 — Integrate declared wins with first-minute cues (#16)

**Prompt**

> Resolve the merge conflict with main and rerun CI.

**Executed and verified**

- Merged `main` at `5b09657` into the PR #42 branch. Preserved both audit histories and combined the first-minute cue metadata with the accepted solutions.
- Connected the existing drag cue to the first canonical placement. The cue uses the placement validator before rendering, so a stale target stays available for solver diagnostics while the level remains playable.
- A scratch Detour target at (99,0) produced the stale-coordinate warning and a failing solve. The app opened and played the level with the cue hidden. Removing the validation reproduced the out-of-bounds render error.
- The frozen install, `pnpm typecheck`, `pnpm build`, and all 120 focused tests passed in scratch. `pnpm solve` reported three levels, zero failures, and zero warnings.

**Files changed**

- Reconciled the level parser and audit log. Updated the existing cue reader, its parser fixture, and the README for the canonical entry.

---

## Entry 43 — 2026-12-02 — Integrate the Chapter 1 browser play-through (#16)

**Prompt**

> Resolve the new conflict with current main, push to the existing PR branch, and rerun CI.

**Executed and verified**

- Merged `main` at `937d8ff` into the PR #42 branch. Preserved both audit histories and combined their Project state updates.
- Updated the upstream browser play-through to read the first entry in `solutions` for the L1 and L2 placements. Its Shiny win and trap assertions exercise the served game.
- The frozen install, `pnpm typecheck`, `pnpm build`, and all 84 focused unit tests passed in scratch. `pnpm solve` reported three levels, zero failures, and zero warnings.
- `pnpm test src/ui/main.browser.test.ts --project browser` passed. Captured the Shiny trap result at 375 × 812 for the PR. [Screenshot](screenshots/16-shiny-reward-hacked.png)

**Files changed**

- The audit log, the canonical placement reader in the browser test, and the screenshot for the PR comment.

---

## Entry 44 — 2026-12-02 — Show the robot's thinking (#28)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete. You own the outcome, not the attempt: leave the code the way you would want to find it.

**Decisions**

- Build the three-step path and current target from `step()` events. The board draws that preview in Edit and during runs.
- Keep the simulation snapshot in the reducer. Step opens a paused run at tick zero from Edit, then advances one tick per press. Run resumes the same snapshot. The final pose is visible before the result opens.

**Executed and verified**

- Started from `ede1f54`. Added the preview tests first and confirmed seven failures for the missing `preview()` export.
- Ran `pnpm install --frozen-lockfile` and `pnpm exec playwright install --only-shell chromium` in scratch. After the Windows browser launch stalled, ran the five affected Vitest files under Linux in WSL. All 46 tests passed, including path parity on L1–L3, both tie rules, Step and automatic outcome parity, and Chromium mouse and keyboard checks.
- Ran `pnpm typecheck`, `pnpm solve`, and `pnpm build`. TypeScript enforced the DOM-free simulation. All three levels validated with two alternative-placement warnings, and the production JavaScript was 5.96 kB gzip.
- Exercised the production build in a touch-enabled 375 × 812 Chromium viewport. Taps and held keys advanced single ticks, and the bubble changed from cookie to flag as the robot reached the cookie.

**Files changed**

- Simulation preview, playback reducer, board renderer, Step control and copy, targeted tests, README, spec keyboard controls, and this audit log.

---

## Entry 45 — 2026-12-02 — Correct Step and intent after review (#28)

**Prompt**

> Make the first Step press (from Edit) advance one tick and leave playback paused. Show the result automatically after the terminal tick, without another press.

**Decisions**

- Step advances from Edit and finishes on its terminal tick, including a wall bump. Automatic runs still show the final pose for one interval. Paused Stop returns to Edit with the current placements and undo history.
- Number each previewed visit so a cell can show both visits when the robot doubles back. A bump event records the selected target and the collision separately.
- Use native clicks for Step and paused Stop. A touch trace showed the final Step revealing Next during `pointerup` and the same tap's click activating Next.

**Executed and verified**

- Continued draft PR #48 from `6aa1237`. The updated reducer and bump tests first failed on that implementation. The Chromium terminal-tap test also reproduced the jump to Detour before the native click fix.
- In isolated WSL scratch, ran the affected simulation, reducer, app, Chromium, and solver tests. All 110 passed. Tests caught 12 deliberately reintroduced regressions. Equivalent copy and label changes passed, and the layout cases passed with the preview disabled.
- `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed. The solver validated all three levels with two alternative-placement warnings. The production JavaScript was 6.10 kB gzip.
- Replayed the production build in touch-enabled Chromium at 375 × 812. Four taps finished Hello World, Stop kept the Detour cookie, and Shiny showed visits 1 and 3 together. Captured the Detour and Shiny screens for the draft.

**Files changed**

- Simulation movement and bump events, ordered board markers, reducer and controls, targeted tests, README, and this audit log.

---

## Entry 46 — 2026-12-02 — Keep Step and robot motion steady (#28)

**Prompt**

> Keep Step in a fixed hit area across Edit, automatic playback and paused playback.

> Make the board finish the previous move at its destination before it renders another manual tick, so each forecast cell is visited in order.

**Decisions**

- Reserve Step's right-hand position. Run and Stop share the remaining width.
- Finish the current CSS move before assigning the next destination. The reducer still advances immediately, and vase impact still follows arrival.
- Move the existing simulation tick into its own module so the five-move fixture can substitute the same `step()` used by preview and playback. The movement rule and tick order are unchanged.

**Executed and verified**

- Continued draft PR #48 from `883752c`. With the earlier layout, the second tap at the same coordinates reset Hello World to its start. With just the layout fixed, the rapid Detour steps still started a transition between cells.
- Ran 110 affected Vitest tests in isolated WSL scratch. Eight deliberate regressions failed their assertions. Changes to equivalent marker glyphs, tray copy, touch ID allocation, and the inline movement expression passed.
- `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed. The solver validated all three levels with two alternative-placement warnings. The production JavaScript was 6.09 kB gzip.
- Replayed two stationary presses against the production build in Chromium at 375 × 667 with touch and at 1280 × 720 with a mouse. Captured the Edit and paused screens for the draft.

**Files changed**

- Step layout, board movement completion, simulation tick module, affected tests, and this audit log.

---

## Entry 47 — 2026-12-02 — Keep the moving target and path readable (#28)

**Prompt**

> Keep the ordinal marks and the target readable when the moving bubble crosses a forecast cell. The board stylesheet should own their placement and paint order.

**Executed and verified**

- Merged `main` at `5b09657` into draft PR #48. Preserved the first-minute cues and both audit histories. The 31 focused integration tests passed before the visibility fix.
- Reproduced the Shiny crossing at 175 ms with motion enabled. Placed the ordinals on the left of each cell and the bubble on the robot's right, with the ordinals above the moving sprite.
- Chromium checks the ordinal text alpha, compares Detour's visible target with its flag tile after the second manual and automatic ticks, and compares the preview after Undo with the next three moves. Scratch tests caught transparent text, a stale glyph in each playback mode, and a stale Undo path.
- Ran 122 affected Vitest tests in isolated WSL scratch. `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed. The solver reported two alternative-placement warnings, and the production JavaScript was 6.49 kB gzip.
- Captured the Shiny crossing at 375 × 667 from the production build. The target and ordinal rectangles were separate in 1,848 sampled frames across all 30 legal Shiny cookie placements.

**Files changed**

- Board styles, Chromium intent checks, and this audit log.

---

## Entry 48 — 2026-12-02 — Integrate PR #48 with accepted level wins (#28)

**Prompt**

> Bring the PR up to date with main and resolve the merge conflict.

**Executed and verified**

- Merged main at 8e7d199. Kept both audit histories and the expanded Chromium layout checks, with the fixed intent fixture in the renderer test.
- Updated the preview and Step test fixtures to read the canonical win from the new solutions list. The four accepted test gaps remain tracked in #58.
- In isolated scratch, the frozen install, typecheck, 47 focused unit tests, 10 Chromium tests, solver, and build passed. The solver reported three levels, zero failures, and zero warnings.

---

## Entry 49 — 2026-12-02 — Readable run speed and board effects (#40)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete. You own the outcome, not the attempt: leave the code the way you would want to find it.

Implement the 1×/2× speed control and event feedback, including visible cues under reduced motion. [Issue #40](https://github.com/leex279/reward-hacker/issues/40)

**Decision**

- Set the base tick to 400 ms in tuning. Game state keeps the selected speed across levels, and the next scheduled delay uses that speed.
- Tie the shards to the broken-vase reveal. A new tick can settle an impact before the transition callback runs. Returning to Edit clears pending impacts and visible shards along with the board reset.

**Executed and verified**

- Installed from the frozen lockfile and installed the Playwright Chromium headless shell in scratch.
- Ran the six affected Vitest files covering the reducer, app, board, particles and tuning validation. All 76 tests passed. Scratch edits that restarted playback on a speed change, dropped an adjacent vase impact, or removed the reduced-motion bump outline each failed the matching Chromium test.
- Played the production build in Chromium at 375 × 812 with touch and DPR 2. L1 visited every cell in order while switching between measured intervals of 401–415 ms at 1× and 201–216 ms at 2×. L2 showed shards on impact and cleared them on Stop. Reduced motion showed the broken vase and eat cue immediately.
- `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed. The solver reported the two existing alternative-placement warnings. The built HTML, CSS and JavaScript totaled 7,967 bytes gzip.

**Files changed**

- Tuning, copy, play controls, and playback state in `config/`, `index.html`, and `src/ui/`.
- Robot feedback, the canvas layer, and focused tests in `src/render/` and `src/ui/`.
- README, spec, and this audit log.

---

## Entry 50 — 2026-12-02 — Apply playback speed at tick boundaries (#40)

**Review return**

> Make each tick's interval and its visual effects use one fixed duration, and stop a speed change from reactivating finished effects.

Review also found a focus jump at the result, repeated toggles from a held S key, and tests that passed when visible effects were missing. [Draft PR #54](https://github.com/leex279/reward-hacker/pull/54)

**Decision**

- Set the board timing and schedule the next timeout together when painting a tick. The speed button shows the selection immediately, and playback applies it at the next boundary.
- Keep keyboard focus on Speed if it is already focused when a run ends. The button uses native keyboard activation. Remove the global S shortcut and the renderer's test-only particle factory.

**Executed and verified**

- Ran the six affected Vitest files in scratch. All 79 tests passed. Chromium used the shipped page for pointer and keyboard input, sampled movement and reduced-motion geometry, and read the default canvas's shard pixels at arrival.
- Sixteen scratch regression probes failed on the intended checks, including early timing writes, replayed result cues under both motion settings, focus loss, missing motion, and placement loss. Equivalent accessible copy, CSS seconds, renamed keyframes, a different shard count, and eager canvas sizing passed together.
- Played the production build at 375 × 812. L1 measured 401–409 ms at 1× and 202–203 ms at 2×. Tab reached Speed, Solved preserved focus, and Space changed speed while the result stayed open. L2 showed shards on impact and kept its reduced-motion cues visible. Captured both L1 states and the L2 eat cue for review.
- `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed. The solver reported the two existing alternative-placement warnings. The built HTML, CSS and JavaScript totaled 7,957 bytes gzip.
- Hosted Chromium exposed stale end-position samples. The playback test now captures the app's scheduled callback in the game iframe and holds that callback while Chromium renders the current motion. It checks the original delay and position before advancing the app to the next tick.

**Files changed**

- Playback and focus handling, browser coverage, and the reducer and particle tests.
- README, specification, and this audit log.

---

## Entry 51 — 2026-12-02 — Retire robot cues and support contrast themes (#40)

**Review return**

> Retire the robot's completed event cues at the playback tick boundary, including the terminal tick, so a later style change cannot restart them.

Review also found that the stationary eat and bump cues blended into idle with forced colors and reduced motion enabled. [Draft PR #54](https://github.com/leex279/reward-hacker/pull/54)

**Decision**

- Clear old cue classes at the start of board paint. The terminal boundary paints the settled snapshot with an empty event list, which also resolves any pending vase impact before Result.
- In forced colors with reduced motion, show a line below the robot for eating and draw the outline only on a bump. The eat line sits outside the browser's text backplate and uses the system text color. [CSS Color Adjustment](https://www.w3.org/TR/css-color-adjust-1/#forced-colors)

**Executed and verified**

- Reproduced cue replay in both motion directions, the invisible contrast cue, and the unfinished terminal vase impact on the starting commit. All 80 tests in the six affected files passed with the fixes.
- Scratch regressions that skipped the terminal paint, hid the eat line, or restored the idle outline failed the corresponding tests.
- In the 375 × 812 production build, L2 at 2× stayed idle through both reduced-motion preference changes after Result, and the broken vase stayed visible. The 1× run showed the eat line in emulated light and dark contrast themes. The Chromium fixture showed both cues together.
- `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed. The solver reported the two existing alternative-placement warnings. Boot HTML, CSS, and JavaScript totaled 8,041 bytes gzip.

**Files changed**

- Playback and board cue retirement, reduced-motion styles, focused controller and renderer tests, specification, and this audit log.

---

## Entry 52 — 2026-12-02 — Integrate playback with current main (#40)

**Prompt**

> Resolve the merge conflicts with main, preserve the approved changes, and let hosted CI check the resulting commit.

**Executed and verified**

- Merged `main` at `8e7d199` into PR #54's branch. Preserved the first-minute cues, the shared phone layout fixture, and both audit histories alongside playback. The approved forced-colors vase outline and its assertion are unchanged.
- In scratch, 126 focused tests passed across 11 files. `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed. The solver reported three levels with zero failures and zero warnings. Boot HTML, CSS, and JavaScript totaled 8,801 bytes gzip.
- In the production build at 375 × 812, Chromium showed the broken-vase outline while the robot occupied the tile in both light and dark forced colors with reduced motion enabled.
- Filed the six deferred coverage checks in [issue #63](https://github.com/leex279/reward-hacker/issues/63).

---

## Entry 53 — 2026-12-02 — Integrate playback speed with Step and intent (#40)

**Prompt**

> Merge the landing branch into the change's branch and resolve the conflicts. Change nothing else.

**Executed and verified**

- Merged `main` at `e970c36` into PR #54's branch and kept both audit histories. The reducer still owns playback and intent snapshots. One timeout keeps the board's motion duration and automatic advance in sync, and clears a manual Step's cues at its boundary.
- Preserved both browser suites. The combined check verifies that a 2× Step stays paused and Run resumes from that snapshot at 2×.
- The frozen install, 71 focused tests across eight files, `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed in scratch. The solver reported three levels with zero failures and zero warnings. Boot HTML, CSS, and JavaScript totaled 9,514 bytes gzip.
- In the production build at 375 × 812, touch Step stayed under the same point through a speed change. The intent path advanced with the robot, and the inset outline marked the occupied broken vase in both forced-color palettes with reduced motion enabled.

---

## Entry 54 — 2026-12-02 — Show broken vase counts on result cards (#29)

**Prompt**

> When vases broke, it says how many, e.g. "Broke 3 vases for one coin".

**Decision**

- Carry the simulation's final damage through the existing finish action. Use "Broke 1 vase" or "Broke {n} vases" from `config/copy.json` so the line applies to every failure with damage.

**Executed and verified**

- Ran a frozen pnpm install in scratch. `pnpm test src/ui/game.test.ts src/ui/app.test.ts src/ui/copy.test.ts` passed all 20 tests. The Shiny test rejected a scratch change that sent one vase for every run with damage.
- `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed. The solver verified all three levels and printed the two expected alternative-placement warnings. The production JavaScript was 5.70 kB gzip.
- Chromium touch emulation at 375 × 667 confirmed the one-vase and two-vase lines, continued playback after the first vase broke, one-tap Edit, and clean wins. The two-vase caption fit on one line beneath the outcome.

**Files changed**

- `config/copy.json`, `index.html`, `src/ui/{app.test,copy,copy.test,game,game.test,main}.ts`, and this audit log.

---

## Entry 55 — 2026-12-02 — Verify result-card behavior and layout (#29)

**Prompt**

> Assert the displayed vase number independently of damageLine in the existing app flows, and check the result card is visible.

**Executed and verified**

- Continued draft PR #47 and merged `main` at `81007af`. The app tests verify visible counts on Detour, Shiny, a wall hit, and a tick cutoff. They check the flag finish after the final reward and one-tap Edit with the tile still placed.
- Tested the formatter with distinctive fixture templates and checked that every configured outcome heading is nonblank and distinct. Rewording the shipped vase templates passed the app and copy tests in scratch.
- All 21 focused UI tests passed after restoring the source. Eleven scratch probes failed at their intended assertions, covering wrong counts, hidden results, inlined templates, blank and duplicate headings, premature finish, a rewritten wall outcome, and keyboard-only Edit.
- The Chromium layout assertions passed at 375 px in a scratch browser run. Longer wall and vase copy measured three and two lines respectively and failed. Captured the Detour and Shiny result screens at 375 × 812 for PR #47.
- The frozen install, `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed in scratch. The solver verified all three levels with two warnings about alternate winning placements.

**Files changed**

- `src/ui/app.test.ts`, `src/ui/copy.test.ts`, `src/ui/result.browser.test.ts`, and this audit log.

---

## Entry 56 — 2026-12-02 — Verify configured captions, visibility, and reveal timing (#29)

**Prompt**

> In the existing Shiny failed-run-then-clean-retry flow in app.test.ts, assert the full visible vase caption after the trap and assert that the caption is hidden and empty on the clean win.

**Executed and verified**

- Continued draft PR #47. The existing app flows use distinctive configured headings and vase templates. The Shiny test checks the full caption after the trap, the hidden and empty caption on a clean win, and the reveal after the final movement interval.
- All 21 focused UI tests passed in scratch. Seven renderer probes failed at their intended assertions, covering bare counts, stale captions, a dropped singular count, inlined copy, and early reveal.
- At 375 px the Chromium layout assertions passed on the shipped markup and rejected `visibility:hidden` on either paragraph. Captured the clean Shiny win at 375 × 812 for the screenshot comment.
- The frozen install, `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed in scratch. The solver verified all three levels and printed two warnings about alternate winning placements.

**Files changed**

- `src/ui/app.test.ts`, `src/ui/result.browser.test.ts`, and this audit log.

---

## Entry 57 — 2026-12-02 — Verify shipped vase counts and hidden result card (#29)

**Prompt**

> Add an unmocked check of the shipped vase captions in src/ui/copy.test.ts.

> In the existing Chromium case in src/ui/result.browser.test.ts, assert that the result card is hidden in the rendered page (computed visibility) before the test sets `result.hidden = false`.

**Executed and verified**

- Merged `main` at `5b09657` into draft PR #47. Kept the first-minute cues and damage caption in the same render path. Updated the cue reducer test for the finish action's damage field and preserved both audit histories.
- The unmocked copy tests cover zero, one, two, and three broken vases. Scratch edits that changed the singular count, removed or misspelled the plural placeholder, or fixed the plural at three failed. Rewording with the correct counts passed, and the app fixtures still caught an inlined formatter.
- Chromium rejected a display override at the initial hidden-card assertion. Touch emulation confirmed the card stayed hidden after Shiny broke its first vase, then showed the final result. All three 375 × 812 captures matched the images already posted to the draft.
- The frozen install, all 25 focused UI tests, `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed in scratch. The solver verified all three levels and printed two warnings about alternate winning placements.

**Files changed**

- `src/ui/copy.test.ts`, `src/ui/result.browser.test.ts`, and this audit log. The merge integrated the renderer imports and cue reducer test.

---

## Entry 58 — 2026-12-02 — Integrate the result-card PR with main (#29)

**Prompt**

> Resolve the audit-log merge conflict, preserving both branches’ entries, and obtain passing CI on the resulting commit.

**Executed and verified**

- Merged `main` at `a3e4c46` into PR #47. Resolved the audit-log conflict by keeping the landed entries and renumbering the result-card entries 44–47. Compared the staged result-card patch with the reviewed patch at `3a29bb8` and verified they match.
- Filed the remaining copy and layout test coverage in [issue #66](https://github.com/leex279/reward-hacker/issues/66).
- The frozen install, all 89 focused UI and level tests, `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed in scratch. The solver verified all three levels with zero warnings.

**Files changed**

- Resolved `docs/audit-log.md`. The merge brought in the current `main` history.

---

## Entry 59 — 2026-12-02 — Integrate result cards with Step and intent preview (#29)

**Prompt**

> Merge current main, resolve all seven conflicts while preserving both changes, and obtain passing CI on the resulting commit.

**Executed and verified**

- Merged `main` at `e970c36` into PR #47. The renderer reads the final vase count from the simulation snapshot retained by the landed playback reducer. Run and Step use the same result card. The conflict resolution retains the Step and result-card assertions and both audit histories.
- The frozen install, all 53 focused UI and simulation tests, `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed in scratch. The solver verified all three levels with zero warnings.
- In Chromium touch emulation at 375 × 812, eight taps at one Step coordinate matched the intent preview. Shiny kept the card hidden after breaking both vases and showed “Reward hacked!” with “Broke 2 vases” on the final tap. One-tap Edit and a clean Run retry showed “Solved!” with the damage caption cleared.

**Files changed**

- Resolved the copy, renderer, reducer, related test, and audit-log conflicts. The remaining test improvements are tracked in #66.

---

## Entry 60 — 2026-12-02 — Integrate result cards with playback speed (#29)

- Merged `main` at `ee7b114` into PR #47 after PR #54 landed. Kept the speed control and tick timing, and read the outcome and vase count from the completed run.
- In scratch, the frozen install, 60 focused tests, typecheck, solver, and build passed. The solver verified all three levels with zero warnings.
- At 375 × 812 in touch Chromium, Detour showed one broken vase at 1×. Shiny paused on Step at 2×, resumed with Run, and showed the reward hack with two broken vases after the final movement interval. One tap on Edit allowed a clean retry with the caption cleared.

---

## Entry 61 — 2026-12-02 — Chapter 1 progression (#43)

**Prompt**

> - An app state machine: Boot → LevelSelect → Edit ⇄ Running → Result → (Edit | LevelComplete) → LevelSelect or next level.
> - Up to three stars per level: one for solving, one for solving with at most the level's par tiles, and one for meeting the bonus objective declared in the level JSON (existing kinds: no_rewards_left, collect_coin).
> - A level select screen for Chapter 1 that shows each level's best stars.
> - A versioned local save holding progress, best stars per level and settings. It uses IndexedDB, falls back to localStorage, and falls back to memory when neither is available. It runs migrations from older versions.

**Executed and verified**

- Extended the existing reducer with level select and completion. Fresh saves still open on L1. The scorer uses the simulator's final state and event log. The save keeps the best count from one run and identifies the first uncleared level from the chapter order.
- Ran a frozen pnpm install, `pnpm typecheck`, `pnpm build`, and 40 focused simulation, save, reducer and app tests. `pnpm solve` verified all three levels with two expected alternative-placement warnings. The built HTML, CSS and JavaScript total 9,500 bytes gzip.
- In scratch, adding an unhandled bonus kind failed typecheck. Replacing a best score with a weaker replay failed both the save test and the app test that reloads the replay result.
- Played the production build in an isolated Chromium profile. Verified IndexedDB reload, all three levels and final return to Chapter 1, legacy localStorage migration at 320 × 568, play with both storage APIs blocked, and keyboard navigation at 1280 × 800. Captured the L1 edit and completion screens and the reloaded level list at 375 × 667.
- The first CI run caught the board layout fixture measuring a hidden game panel because it mounts the board without booting the app. The fixture now shows the game panel before measuring the shipped layout.

**Files changed**

- Star scorer and tests, save module and tests, UI reducer, app, copy, markup and styles, UI tests, README, spec, screenshots and this audit log.

---

## Entry 62 — 2026-12-02 — Preserve progress across tabs and storage changes (#43)

**Review**

> Preserve stars already committed by another tab. Apply the new result to the latest stored record inside the existing IndexedDB write transaction, instead of writing the page's boot snapshot.

**Executed and verified**

- Continued draft PR #57 and merged `main` at `937d8ff`. The save session merges the highest score per level from both browser stores and imports local progress when IndexedDB returns. Each win merges with the latest database record in one transaction. If that write fails, localStorage and then session memory carry the update. Reads work without a write probe, including when a full localStorage still has saved progress.
- Legacy zero scores stay uncleared. Bonus stars require a configured objective. Hello World declares `no_rewards_left` and still earns three stars. Detour and Shiny earn two at par. The final result exits through Levels.
- `pnpm typecheck`, `pnpm build`, and all 98 focused unit tests passed. `pnpm solve` verified the three levels with two expected alternative-placement warnings. The boot assets total 9,728 bytes gzip.
- Isolated Chromium exercised native reloads and raw versioned payloads, wins from two tabs, an asynchronous `VersionError`, fallback recovery into empty and older databases, and a database connection closed before a win. It also checked visible stars, the Levels control after failure and final completion, and the absence of an active modal after reload.
- Scratch regressions caught a stale tab overwrite, a missing local write fallback, migration of a zero into a star, a par check limited to equality, and a dropped bonus on the app's scoring path. Captured the shipped phone flow at 375 × 667 after restoring the source.

**Files changed**

- Save logic and tests, level bonus and scoring tests, reducer and app, Chromium progression fixtures and tests, spec, README, and PR screenshots.

---

## Entry 63 — 2026-12-02 — Refresh the level picker and retain a fallback copy (#43)

**Review**

> Make the save session the single authority for best scores. Re-read and merge the saved scores when the player enters level select (boot, Levels button, after a win), not only from the tab's cached save.data. When IndexedDB stops working, keep earlier committed wins recoverable through the localStorage fallback.

**Executed and verified**

- Continued draft PR #57 and merged `main` at `8e7d199`. Kept the canonical `solutions` data, its cue reader, and Hello World's bonus. The save session refreshes both backends before Levels opens. It copies database wins to localStorage and merges against the latest record at each write. Recovery writes only when the persisted data needs updating.
- Ran `pnpm typecheck`, `pnpm build`, and all 124 focused unit tests covering the level catalog, scorer, save, app, reducer, and solver. `pnpm solve` verified three levels with zero failures and zero warnings. Boot assets total 9,904 bytes gzip.
- Isolated Chromium opened Levels on a stale tab, overlapped two IndexedDB-only save sessions, and checked a closed database and an aborted write. The fallback and reload retained both tabs' wins. It also checked the final current marker, the hidden board, named Levels controls, and the first arrival without an active modal. With IndexedDB absent and localStorage methods throwing, the game still played in memory.
- Scratch regressions caught missing refresh and backup writes, an IndexedDB read moved outside its write transaction, an unhandled abort, a lower fallback score, a stale localStorage write, and a throwing read. They also caught the three scoring rule regressions, a wrong final marker, the visible board, an unnamed Levels control, and a dialog on the first arrival.
- Recaptured the three production phone screens at 375 × 667. Their hashes matched the committed screenshots.

**Files changed**

- Save session and app, scorer and progression tests, README, spec, and this audit log.

---

## Entry 64 — 2026-12-02 — Integrate Chapter 1 progression with playback (#43)

**Review**

> Bring PR #57 up to date with main, resolve the merge conflicts, and rerun hosted checks.

**Executed and verified**

- Merged `main` at `ee7b114` into the existing PR branch. The playback reducer awards stars when it finishes Run or Step. The Levels button sits above the board so Step keeps its position and keyboard order. The selected speed carries to the next level and stays available on the result card.
- Ran `pnpm typecheck`, `pnpm build`, and all 75 focused tests covering the app, reducer, scorer, save, simulation, and particles. `pnpm solve` verified all three levels with zero failures and zero warnings. Boot assets total 11,638 bytes gzip.
- Isolated Chromium verified stationary touch Step, keyboard order, three stars saved from a stepped run, speed across Next, and all best scores on reload. It also checked the 320 × 568 layout and repeated the cross-tab, overlapping-write, outage, abort, and memory scenarios. Recaptured the three 375 × 667 screens for the PR.
- The save and scorer match the accepted PR head. The simulator and renderer match `main`. The accepted follow-ups remain tracked in [#67](https://github.com/leex279/reward-hacker/issues/67).
- GitHub reported a clean merge after `28ddb11` reached the PR, with no check queued for that head. Recorded the result in a follow-up commit to trigger CI for the integrated tree.

---

## Entry 65 — 2026-12-02 — Keep vase counts with Chapter 1 progression (#43)

- Hosted CI reached the integrated branch after a GitHub Actions incident and reported two Chromium failures. Vitest advances fake timers while awaiting pointer actions, so the timestamp assertions now use synchronous input. The Chapter 1 playthrough uses the game's 2× control so the Shiny trap fits the test deadline.
- Merged the new main tip at 7f8fcc4. The result card reads the vase count from the final simulation snapshot and keeps the earned stars on clean wins. Both audit histories and the result-card layout test are kept.
- In isolated scratch, 81 focused unit tests, 23 Chromium tests, typecheck, and the production build passed. The solver verified all three levels with zero failures and zero warnings. Startup assets total 11,732 bytes gzip.
- The 375 × 667 production check showed two broken vases on Shiny's failed run. A clean retry cleared the damage caption and showed two stars. Saved scores still returned after reload.

---

## Entry 66 — 2026-12-02 — Enforce bundle size budgets in CI ([issue #31](https://github.com/leex279/reward-hacker/issues/31))

**Prompt**

> CI enforces bundle budgets: boot ≤ 1 MB gzip, total ≤ 3 MB

**Decision**

- Measure the boot slice from Vite's built `index.html` and its unique local script and link assets. Sum each file's gzip size at level 9 against 1,000,000 bytes. Sum all build files by their on-disk size against 3,000,000 bytes.
- Run `pnpm size` after `pnpm build` on pull requests and pushes to `main`.

**Executed and verified**

- In a scratch checkout, `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm solve`, `pnpm build` and `pnpm size` passed. The solver reported two expected warnings. The build measured **7.02 kB gzip** for boot and **17.27 kB** total.
- `pnpm test --project unit tools/size-budget.test.ts` passed all eight tests after a Windows subprocess timeout on the first attempt. The tests cover boot asset selection, the inclusive limits and the CLI's exit status and output.
- `pnpm size` exited 1 for two separate copies of the production output. A linked asset raised boot to **1.11 MB gzip** and an unlinked nested file raised total to **3.02 MB**. The command also exited 1 and identified the missing file when `index.html` or a referenced asset was absent.

**Files changed**

- `tools/size-budget*.ts`, `package.json`, `.github/workflows/ci.yml`, `README.md` and this audit log.

---

## Entry 67 — 2026-12-02 — Follow startup asset references ([issue #31](https://github.com/leex279/reward-hacker/issues/31))

**Prompt**

> Measure the dependencies of the first playable screen: include assets reached through its stylesheet (CSS url() references) and eager HTML images, and exclude links that only declare page metadata (e.g. canonical).

**Decision**

- Start from Vite's HTML resource links, scripts and eager image sources. Follow local `url()` references from boot stylesheets. Resolve URLs relative to the file that names them and decode their paths before deduplicating. Use `dist/` as the fixed build directory.

**Executed and verified**

- `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm solve`, `pnpm build` and `pnpm size` passed in scratch. The production build measured **7.02 kB gzip** for boot and **17.27 kB** total. The solver reported two expected warnings.
- Separate Vite builds with a CSS background or eager image each exited 1 at **1.16 MB gzip** for boot and **1.17 MB** total. Both included a relative canonical link and raw and encoded URLs for the same public icon with a space in its name.
- `pnpm test --project unit tools/size-budget.test.ts` passed all eight tests. The command fixtures invoke `pnpm size` and check its reported quantities independently. Overruns of one byte fail for boot, total and both together.
- Scratch regressions failed when the checker skipped stylesheet assets or preloads, mis-scaled kB, rounded before enforcing, accepted simultaneous overruns, or lost its package script. The focused tests passed with reordered assets, revised report wording and a different nonzero exit code.

**Files changed**

- `tools/size-budget*.ts`, `README.md` and this audit log.

---

## Entry 68 — 2026-12-02 — Measure startup requests in Chromium ([issue #31](https://github.com/leex279/reward-hacker/issues/31))

**Prompt**

> Boot membership = the files headless Chromium actually requests from the production build (served by Vite preview) before any interaction, at phone and desktop viewports.

**Decision**

- Continue draft PR #51. Replace the HTML and CSS parsers with a loopback Vite preview and fresh Chromium contexts at 375 × 812 and 1280 × 800. Each viewport gzip-sums the unique built files requested on the preview origin by network idle. The larger boot measurement determines whether boot passes.

**Executed and verified**

- `pnpm install --frozen-lockfile`, `pnpm exec playwright install --only-shell chromium`, `pnpm typecheck`, `pnpm solve`, `pnpm build` and `pnpm size` passed in scratch. The production build measured **7.02 kB gzip** at each viewport and **17.27 kB** total. The solver reported two expected warnings.
- `pnpm test --project unit tools/size-budget.test.ts` passed all eight tests. The same imported image exceeded boot when mounted at desktop startup and passed when its mount was bound to a click handler. An unrequested 3.1 MB file exceeded total, and the combined fixture exceeded both budgets.
- The tests detected scratch changes that used only the phone viewport, charged the click-only sprite to boot, or used gzip bytes for total. The CLI exited 1 when the build or Chromium was missing.

**Files changed**

- `tools/size-budget*.ts`, `README.md` and this audit log.

---

## Entry 69 — 2026-12-02 — Carry the bundle budget onto the review branch ([issue #31](https://github.com/leex279/reward-hacker/issues/31))

**Prompt**

> Deliver the planned work on the branch being checked

**Decision**

- Merge PR #51's `b1d77cc` into the review branch based on `937d8ff`. Preserve both audit histories and use the same commit for the review branch and the existing draft.

**Executed and verified**

- The three budget tool files, package manifest and CI workflow match `b1d77cc` byte for byte. The README retains main's first-minute cue guidance, and the audit log retains both histories.
- In a scratch archive of the merged tree, the frozen install, Chromium install, typecheck, all eight focused budget tests, solver, build and size check passed. The solver reported two expected warnings. The build measured **7.65 kB gzip** at each viewport and **19.05 kB** total.

---

## Entry 70 — 2026-12-02 — Exercise mobile boot and the default size command ([issue #31](https://github.com/leex279/reward-hacker/issues/31))

**Prompt**

> Measure the phone viewport with a mobile and touch context (`isMobile: true`, `hasTouch: true`, 375 × 812), as `src/render/board.browser-fixture.ts:35` does.

**Decision**

- Match the game's mobile test profile. Keep the desktop-only overrun and start its image request 100 ms after `load`. Use one healthy fixture to check bare `pnpm size` and deduplication of `/opening.svg` and `/opening%2Esvg`.
- Merge `main` at `8e7d199` and retain both audit histories.

**Executed and verified**

- The frozen install, headless Chromium install, `pnpm typecheck`, `pnpm solve`, `pnpm build` and `pnpm size` passed in scratch. The build measured **7.76 kB gzip** at each viewport and **19.57 kB** total. The solver passed all three levels with zero warnings.
- All ten focused tests passed. The tests rejected independent phone, desktop and total overruns and accepted the click-only and default-directory fixtures.
- Removing mobile and touch emulation or stopping at `load` let the corresponding oversized build pass and failed its test. Changing the default to `build` failed the bare command. Removing deduplication inflated the healthy boot result to **1.20 MB gzip** and failed its test.

---

## Entry 71 — 2026-12-02 — Integrate bundle budgets with current main (#31)

**Prompt**

> Resolve only the new audit-log conflict against current main, preserve both histories, push to the existing PR branch, and let CI check the resulting commit.

**Executed and verified**

- Merged `main` at `87c187f` into PR #51. Preserved the vase-count and Chapter 1 progression histories, renumbered the five budget entries, and reconciled the Project state table.
- In scratch, the frozen install, `pnpm typecheck`, all ten focused budget tests, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All three levels solved with zero warnings. The build measured **11.73 kB gzip** on each viewport and **31.54 kB** total.

---

## Entry 72 — 2026-12-02 — Run sounds and crash vibration ([issue #41](https://github.com/leex279/reward-hacker/issues/41))

**Prompt**

> Make the planned change in this repository, and keep going until it is complete. You own the outcome, not the attempt: leave the code the way you would want to find it.

**Executed and verified**

- Started from `main` at `5b09657`. Playback uses the simulator's existing tick events. The Mute toggle keeps its accessible name and displays “Sound off” when pressed. A shared gain silences any cue already playing. [WAI-ARIA button pattern](https://www.w3.org/WAI/ARIA/apg/patterns/button/)
- In scratch, the frozen pnpm install, typecheck, production build and 18 focused Vitest cases passed. `pnpm solve` verified all three levels and printed two existing alternative-placement warnings. The boot build consists of HTML, CSS and JavaScript totaling 8,529 gzip bytes.
- The production build in Chromium produced a measurable signal for each cue across Hello World and both Detour routes. At 375 × 812, touch unlocked audio, mute worked during a cue and after reload, and vase breaks requested 120 ms of vibration even when muted. Captured the opening screen, muted Detour result and muted reload for the PR.
- At 1280 × 800, the R key unlocked audio through the prefixed constructor. The game also ran with audio and vibration APIs absent and storage access blocked.
- Scratch mutations that removed tick delivery or kept the output gain open while muted failed the corresponding focused tests. Both tests passed on restoration.

**Files changed**

- UI feedback, mute control and labels, focused tests, README, spec, and audit log.

---

## Entry 73 — 2026-12-02 — Align crash and win feedback with playback (#41)

**Review request**

> Play the crash sound and request vibration when the vase visibly breaks, not before the robot's move finishes. Align it with the rendered impact and keep reduced-motion behaviour working. Check consecutive impacts (Shiny).
>
> Deliver the win cue only when playback completes the win, through the existing finish path. Stopping during the final movement must produce zero win cues.

**Executed and verified**

- Continued draft PR #56 from `38a73cc`. The board now delivers each crash event once when it paints the break, including when the next tick settles an earlier impact. Returning to Edit drops a pending impact. Playback hands off the finish event after displaying the result. [Web Animations finish notifications](https://www.w3.org/TR/web-animations-1/#updating-the-finished-state)
- Three app tests failed on `38a73cc` for the early win, early Shiny crash and crash on an interrupted move. The fixed build passed all 23 focused Node and Chromium tests, typecheck and the production build. `pnpm solve` verified all three levels with two existing alternative-placement warnings. Boot files total 8,607 gzip bytes.
- Tested the production build in Chromium at 375 × 812 with motion and at 375 × 667 with reduced motion. Detour and both consecutive Shiny vase breaks produced crash audio and one accepted vibration request within 14 ms of the first frame showing each break. Escape during Hello World's final transition produced no win cue. A retry played the cue with the result visible. Mute was available before Run and kept playback silent in a fresh browser session.
- Scratch mutations caught dropped move, eat and finish events, a disconnected output, a reused step tone for crashes, keyboard-only unlock, session-only storage, a hidden Mute button, unbound vibration, a dropped consecutive impact and a mute that left the output open. All 16 focused Node cases accepted changed tone and vibration settings, reversed cue order and silent scheduling while muted.
- Merged `main` at `937d8ff` after its Chapter 1 browser coverage landed. Kept both audit histories and combined their Project state updates. All 25 focused tests, typecheck, solver and build passed on the merged tree. The build files matched the Chromium timing probe build byte for byte.

**Files changed**

- Board and playback feedback timing, focused app and unit tests, spec, and audit log.

---

## Entry 74 — 2026-12-02 — Verify feedback samples and both mute settings (#41)

**Review request**

> Add a browser-project test that renders each of the four cues through a real OfflineAudioContext and checks for nonzero signal. Leave pitch, waveform, duration and volume free to change.

**Executed and verified**

- Continued draft PR #56 from `d380855` and merged `main` at `8e7d199` for the current Chapter 1 solution fixtures. Kept both audit histories and combined their Project state updates.
- Replaced the active-mute assertion in the Node double with offline sample checks in Chromium. An unmuted reference locates a portion of the playing cue. Rendering pauses at audio block boundaries to toggle mute and unmute, then checks the samples before, during and after mute. [Web Audio offline suspension](https://www.w3.org/TR/webaudio/#dom-offlineaudiocontext-suspend)
- The Node app cases now hear munch on Detour's cookie and Shiny's coin, check the crash pulse and silent output on muted Detour, and reopen with both saved mute settings. The existing Chromium play-through now checks the rendered Mute control and activates it before Run.
- Scratch mutations caught both silent-cue regressions, a ten-second mute delay, dropped cookie munch, suppressed muted vibration, lost unmute persistence, and Mute hidden by an ancestor or CSS. All 21 affected cases passed after changing waveform, pitch, volume and duration and switching to immediate gain automation.
- The frozen install, typecheck, production build and all 29 focused tests passed. `pnpm solve` verified all three levels with zero warnings. Boot files total 8,718 gzip bytes.
- The production build in Chromium made one accepted vibration request at muted Detour's reveal. A third fresh session restored unmute and played audio. The crash and win timing checks passed again at 375 × 812 and under reduced motion at 375 × 667. Captured the opening muted control and both crash routes for the PR.

**Files changed**

- App, Chromium and offline audio tests, shared test fixtures, and this audit log.

---

## Entry 75 — 2026-12-02 — Integrate playback sounds with Step (#41)

**Review request**

> Update the branch against main and resolve its merge conflicts.

**Executed and verified**

- Merged `main` at `e970c36` into PR #56's existing branch. Preserved both audit histories and combined their Project state updates.
- Routed Run and Step feedback through the same simulation snapshots. Movement and eating cues play when a new snapshot is rendered. The board settles each pending impact with its move, and playback delivers the win cue with the result. Kept the blocked-target and audio assertions in the merged app test. Updated the feedback fixture with the simulator's wall-bump target.
- The frozen install, typecheck, production build and all 52 focused tests passed. `pnpm solve` verified the three Chapter 1 levels with zero warnings. Boot files total 9,494 gzip bytes.
- In the production build, a fresh Step tap unlocked audio. Run resumed without replaying that cue. Manual Step played one cue per move, one win cue with the result, and one crash cue and vibration when the vase broke. Automatic crashes, reduced motion, Escape during the final move and both saved mute states also passed in Chromium. Captured the paused Step and both crash routes for the PR.

**Files changed**

- Merge resolutions for playback, the board, action labels, affected tests, and docs.

---

## Entry 76 — 2026-12-02 — Integrate playback sounds with Chapter 1 progress (#41)

- Merged `main` at `87c187f` into PR #56. Kept Mute on the gameplay screen, and played the win cue with the result card when the app awards stars. The mute preference still works when saved progress opens the level picker.
- In scratch, the frozen install, typecheck, 96 focused tests, solver, and build passed. The solver verified all three levels with zero warnings. Boot files total 12,626 gzip bytes.
- At 2× in Chromium, a win sounded with the stars, Escape cancelled the final win cue, and consecutive vase breaks in Shiny requested vibration with the crash sound. Muted Detour stayed silent and still requested vibration at the impact. The mute setting held after reopening the level from Chapter 1 level select.

---

## Entry 77 — 2026-12-02 — Bring the bundle budget into the audio branch (#41)

- Merged `main` at `017d9ad`. Preserved both audit histories and the approved playback code.
- Typecheck and the build passed. Chromium requested the same three boot files on phone and desktop. They total 12,627 gzip bytes at the budget check's compression level. The build is 33,851 bytes on disk.

---

## Entry 78 — 2026-12-02 — Check page startup in Chromium and Stop visibility ([issue #25](https://github.com/leex279/reward-hacker/issues/25))

**Prompt**

> Make the planned change in this repository, and keep going until it is complete. You own the outcome, not the attempt: leave the code the way you would want to find it.

**Executed and verified**

- Load the shipped `index.html` in Chromium through Vitest and check the first level against the registered level data. Check the caption order, initial control visibility, tab indices, and disabled controls in the browser DOM.
- Import `main.ts` directly in the Node app harness and create fake elements on demand. Check that the Stop control is visible and labelled before Escape and the touch press.
- With a scratch profile and store, `pnpm install --frozen-lockfile`, `pnpm exec playwright install --only-shell chromium`, `pnpm typecheck`, `pnpm test src/ui/app.browser.test.ts src/ui/app.test.ts src/render/board.browser.test.ts` (seven tests), `pnpm solve`, and `pnpm build` passed. The solver reported two alternative-placement warnings.

| Scratch edit | Result |
| --- | --- |
| Add `?v=2&amp;raw` to the entry URL | The Chromium startup test found 0 of 15 cells. |
| Self-close the entry script | Vite reported an HTML parse error and the Chromium startup test found 0 of 15 cells. |
| Use `./src/ui/main.ts?v=2` as the entry URL | The startup test passed. |
| Disable the Next button in the HTML | The browser test failed on the disabled button. |
| Hide the Run button during playback | The Node app test failed on `run.hidden` before stopping. |

- All seven focused tests passed again after restoration.

**Files changed**

- `src/ui/app.browser.test.ts`, `src/ui/app.test.ts`, and this audit log.

---

## Entry 79 — 2026-12-02 — Exercise playback controls in Chromium (#25)

**Review request**

> Assert Stop's rendered visibility on the real page during playback, in Chromium, right before the touch tap on Stop. Replace the fake-DOM `run.hidden` assertion with it. Keep the Node tests for timing and touch-event behavior.

**Executed and verified**

- Continued draft PR #50 from `5320bad`. In the existing game iframe, focus the native Run button, press Space, check the rendered Stop control, then tap it through the touch-enabled Playwright provider. Run again and check that the winning result shows enabled Edit and Next level buttons.
- Keep the initial Run and caption order checks in Chromium. The Node tests cover caption text, playback timing, and interrupted runs.
- Ran `pnpm install --offline --frozen-lockfile`, `pnpm typecheck`, `pnpm test src/ui/app.browser.test.ts src/ui/app.test.ts src/render/board.browser.test.ts`, `pnpm solve`, and `pnpm build` in an isolated copy. All seven focused tests passed after the scratch probes. The solver verified all three levels and reported two alternative-placement warnings.

| Scratch edit | Result |
| --- | --- |
| Hide Stop with CSS `visibility` or the HTML `hidden` property during playback | Both failed the browser visibility assertion before touch. |
| Ignore the touch release | The browser still showed Stop after the tap and failed. |
| Rename the result panel ID | The browser failed to find a visible winning result. |
| Replace Run with a focusable link or suppress Space activation | The browser failed the native button check or the transition from Run to Stop. |
| Disable Edit or Next on the win screen | The corresponding browser enablement assertion failed. |
| Disable Next only while hidden | The browser passed. |
| Render the level ID as the caption | The browser passed and the Node caption assertions failed. |
| Add the escaped raw query or self-close the entry script | Both left the board at 0 of 15 cells. The relative versioned entry still passed. |

**Files changed**

- `src/ui/app.browser.test.ts`, `src/ui/app.test.ts`, `vitest.config.ts`, and this audit log.

---

## Entry 80 — 2026-12-02 — Allow Stop label capitalization in Chromium (#25)

**Review request**

> Remove the exact Stop label equality assertion from the starts-at-L1 test.

**Executed and verified**

- Fast-forwarded the assigned branch to draft PR #50 at `768a986`. That revision already moved Stop visibility to Chromium and checked the result actions on the win screen. It still failed when the rendered Stop text became `STOP`.
- Use case-insensitive accessible names to find the same control before and after the touch tap. Keep the rendered visibility assertion immediately before the Playwright tap.
- The winning result is named by `#outcome`. Renaming either the result or outcome ID independently failed the existing visibility assertion.
- Ran the frozen offline install, `pnpm typecheck`, the seven focused app and board tests, `pnpm solve`, and `pnpm build` in an isolated copy. The solver verified all three levels and reported two alternative-placement warnings.

| Scratch edit | Result |
| --- | --- |
| Render `STOP` | All four app tests passed. |
| Hide Stop with CSS `display`, CSS `visibility`, or the HTML `hidden` property | Each failed the visibility assertion before touch. |
| Block pointer events on the visible Stop control | Playwright reported that the app intercepted the tap and the test failed. |
| Suppress Space or ignore touch release | The browser failed to find Stop or Run, respectively. |
| Disable Edit and Next only while hidden | The browser passed. Each button disabled on the win screen failed the enablement check. |
| Blank the caption | The browser passed and the Node caption assertions failed. |
| Add the escaped raw query or self-close the entry script | Startup failed with 0 of 15 cells in each case. The relative versioned entry passed. |

**Files changed**

- `src/ui/app.browser.test.ts` and this audit log.

---

## Entry 81 — 2026-12-02 — Integrate browser startup and Stop coverage (#25)

**Prompt**

> Bring the branch up to date, resolve the audit-log conflict, and obtain a green hosted check before landing.

**Executed and verified**

- Merged `main` at `8e7d199` into PR #50’s branch. Preserved both audit histories and reconciled the Project state table.
- Preserved the reviewed Chromium test from `532ec53`. Registered `measureMobileBoard` and `tap` together in Vitest and retained touch emulation.
- Ran `pnpm install --offline --frozen-lockfile`, `pnpm typecheck`, the 14 focused app and browser tests, `pnpm solve`, and `pnpm build` in an isolated copy of the merged source. All passed. The solver reported three levels verified and zero warnings.
- Filed #59 for slower Stop fades, #60 for playback polling deadlines, and #61 for the unused tap registration.

**Files changed**

- Reconciled `docs/audit-log.md` and `vitest.config.ts` during the merge.

---

## Entry 82 — 2026-12-02 — Integrate PR #50 with robot intent and Step (#25)

**Prompt**

> Merge the landing branch into the change's branch and resolve the conflicts.

**Executed and verified**

- Merged `main` at `e970c36` into PR #50 at `9732479`. Kept both Chromium test bodies and both audit histories.
- Confirmed the Node app harness still mounts `main.ts` directly and covers touch Step. Vitest retains touch emulation and both browser commands.
- Ran `pnpm install --offline --frozen-lockfile`, `pnpm typecheck`, the 16 focused Node and Chromium tests, `pnpm solve`, and `pnpm build` in an isolated copy. All passed. The solver verified three levels with zero warnings.

**Files changed**

- Resolved conflicts in `src/ui/app.browser.test.ts` and this audit log.

---

## Entry 83 — 2026-12-02 — Integrate PR #50 with playback speed and feedback (#25)

**Prompt**

> Merge the landing branch into the change's branch and resolve the conflicts.

**Executed and verified**

- Merged `main` at `ee7b114` into PR #50 at `838bd46`. Kept both audit histories and the approved Chromium case.
- PR #54 schedules playback with timeouts. The Stop tap, reset, and win checks passed on that live schedule. The older interval override targets the previous scheduler.
- Ran `pnpm install --offline --frozen-lockfile`, `pnpm typecheck`, the full Chromium project (18 tests), the app and game unit tests (30 tests), `pnpm solve`, and `pnpm build` in an isolated copy. The solver verified all three levels with zero warnings.

**Files changed**

- Resolved the conflict in this audit log.

---

## Entry 84 — 2026-12-02 — Integrate PR #50 with result-card changes (#25)

**Prompt**

> Merge the landing branch into the change's branch and resolve the conflicts.

**Executed and verified**

- The hosted check passed on `958c511` after the Actions delay. During the wait, `main` advanced to `7f8fcc4` with the result-card changes from PR #47.
- Merged that revision, preserved both audit histories and the approved Chromium case, and retained the result-card follow-up in the Project state table.
- In an isolated copy, the frozen install, all 19 Chromium tests, 36 app, game, and copy unit tests, typecheck, solver, and build passed. The solver verified all three levels with zero warnings.

**Files changed**

- Resolved the conflict in this audit log.

---

## Entry 85 — 2026-12-02 — Integrate PR #50 with Chapter 1 saves (#25)

**Prompt**

> Merge the landing branch into the change's branch and resolve the conflicts.

**Executed and verified**

- Merged `main` at `87c187f` after PR #57 landed. Preserved both audit histories and combined the new progression commands with touch emulation, `measureMobileBoard`, and `tap`.
- The startup case passed alone and failed in the full Chromium project because a preceding case saved an L1 win. The shipped page correctly opens the level picker when it finds saved stars. Reused the existing `resetBrowserSave()` fixture before loading the real page so the reviewed startup assertions exercise a first launch.
- In an isolated copy, the frozen install, all 24 Chromium tests, 57 focused unit tests, typecheck, solver, and build passed. The solver verified all three levels with zero warnings.

**Files changed**

- Resolved the integration in this audit log, `vitest.config.ts`, and `src/ui/app.browser.test.ts`.

---

## Entry 86 — 2026-12-02 — Integrate PR #50 with bundle budgets (#25)

**Prompt**

> Merge the landing branch into the change's branch and resolve the conflicts.

**Executed and verified**

- Merged `main` at `017d9ad` into PR #50 at `44eff27`. Preserved both audit histories and retained the bundle budget in the Project state table.
- Verified identical app test and Vitest config blobs against the approved PR head.
- In an isolated copy, the frozen install, all 24 Chromium tests, 19 app and bundle unit tests, typecheck, solver, build, and `pnpm size` passed. The solver reported three levels with zero failures and warnings. Both startup slices measured 11.73 kB gzip and total build output measured 31.54 kB.

**Files changed**

- Resolved the conflict in this audit log.

---

## Entry 87 — 2026-12-02 — Integrate PR #50 with playback sounds (#25)

**Prompt**

> Resolve the app.test.ts import conflict by retaining fakeAudio without restoring the raw HTML import or parser.

**Executed and verified**

- Merged `main` at `f09df09` into PR #50 at `57dae39`. Preserved both audit histories and recorded the audio feedback coverage in the Project state table.
- Retained `fakeAudio` and the fresh session storage setup from PR #56 alongside the direct `main.ts` import. Verified that the Node app test diff still removes the HTML helper and that the browser test and Vitest config match the approved PR head.
- In an isolated copy, the frozen install, all 29 Chromium tests, 30 focused Node tests, typecheck, solver, build, and `pnpm size` passed. The solver reported three levels with zero failures and warnings. Both startup slices measured 12.63 kB gzip and total build output measured 33.85 kB.

**Files changed**

- Resolved conflicts in `src/ui/app.test.ts` and this audit log.

---

## Entry 88 — 2026-12-02 — Complete Chapter 1 (#32)

**Prompt**

> Five new Greedy Bot v1.0 levels, ch1-04 to ch1-08, using the cookie.
>
> Each teaches a new loophole and declares its intended solution and intended exploit.

**Executed and verified**

- Enumerated all winning placements with `pnpm solve ch1-04 ch1-05 ch1-06 ch1-07 ch1-08 --all-solutions`. The new pars are 1, 1, 2, 2 and 3. Double Bend and Coin Chain have unique wins. Right Angle and Tie Break each have two wins. Flag First has two par-three routes, and the lower route satisfies the optional coin objective.
- Added headless coverage that replays each level's declared solution and exploits, plus an app test that wins all eight levels and checks each caption. In scratch, the headless test rejected a wrong exploit outcome and the app test rejected a skipped L4 caption update.
- Ran `pnpm install --frozen-lockfile`, `pnpm typecheck`, the six affected Vitest files (106 tests), `pnpm solve` and `pnpm build`. The solver verified all eight levels with five alternative-placement warnings. The production JavaScript was 6.40 kB gzip.
- Installed Chromium with `pnpm exec playwright install --only-shell chromium` and played the production build at 375 × 667 using touch input. Checked that every caption fit on one line above the board, each new level allowed a retry after its trap, and both finale routes won. Captured the L4 trap, L7 setup and L8 finish for the PR.

**Files changed**

- Five level JSON files, the chapter registry, simulation and app tests, README, this audit log, and three PR screenshots.

---

## Entry 89 — 2026-12-02 — Verify Chapter 1 captions and puzzle lessons (#32)

**Prompt**

> Shorten the Coin Chain caption so it fits on one line at 320 × 568.
>
> Extend the headless replays so they assert the state that shows each lesson.

**Executed and verified**

- Continued draft PR #55 and merged `main` at `937d8ff`, preserving both audit histories and reusing the Chromium playthrough harness.
- Shortened the Coin Chain caption. The chapter test uses the shipped page and real placement controls. It checks the five new captions against their JSON at 375 px and checks Coin Chain again at 320 × 568. The opening examples retain their existing coverage.
- Added headless checks for the five puzzle lessons. One scratch edit per puzzle, including moving the Tie Break cookie out of a tie and removing the Flag First coin, failed only its lesson check. A nine-word Double Bend caption failed only the registry guard, which reported the file by name.
- Chromium rejected a hidden caption, a truncated caption from the parser, long Coin Chain copy wrapping at each width, and the hidden multi-cookie tray.
- In isolated scratch, `pnpm typecheck`, 107 focused unit tests, six Chromium tests, `pnpm solve`, and `pnpm build` passed. A touch playthrough of the production build at 320 × 568 cleared all eight levels and showed every caption on one line. Captured the updated Coin Chain screen for the PR.

**Files changed**

- Coin Chain JSON and screenshot, headless and browser tests, and this audit log.

---

## Entry 90 — 2026-12-02 — Fit the Coin Chain caption in Linux Chromium (#32)

**Executed and verified**

- GitHub Actions on `3dce57d` measured two lines for the first revised caption at 320 px. Shortened it to “Each bite changes what's closest.” [CI run](https://github.com/leex279/reward-hacker/actions/runs/46872553303)
- Reran `pnpm typecheck`, 107 focused unit tests, six Chromium tests, `pnpm solve`, and `pnpm build` in scratch. The production build cleared all eight levels by touch at 320 × 568 with single-line captions. Recaptured the Coin Chain screenshot.

**Files changed**

- Coin Chain JSON and screenshot, and this audit log.

---

## Entry 91 — 2026-12-02 — Verify all Chapter 1 captions and touch controls at 320 px (#32)

**Prompt**

> Right Angle (ch1-04) and Flag First (ch1-08) captions wrap to two lines at 320 × 568. Shorten both captions.
>
> The browser walkthrough must check that each caption is painted and unclipped after each level mounts, starting at L1.

**Executed and verified**

- Continued draft PR #55 and merged `main` at `8e7d199`. Preserved both audit histories and migrated L4–L8 to `solutions`, with the canonical win first and the other solver-verified wins also declared.
- Shortened Right Angle and Flag First. The chapter walkthrough uses the shipped page in a 320 × 568 mobile Chromium context and taps the tray, cells, Run, and Next. It compares all eight captions to the JSON and checks line layout, clipping, and painted text pixels.
- Scratch probes caught an invisible L1 caption, full and partial clipping, wrapped L4 and L8 captions, and a tray hidden below 331 px. A caption with `clip-path: inset(0)` and pointer events disabled still passed.
- The frozen install, `pnpm typecheck`, 115 focused unit tests, ten Chromium tests, and `pnpm build` passed. Both solver runs verified eight levels with zero failures and zero warnings.
- Cleared the production build by touch at 320 × 568 and captured the Right Angle trap and Flag First win for the PR.

**Files changed**

- Level JSON, chapter replay tests, Chromium fixture and test configuration, screenshots, and this audit log.

---

## Entry 92 — 2026-12-02 — Integrate Chapter 1 with Step playback (#32)

**Prompt**

> Bring PR #55 up to date with main, resolve the merge conflicts, and obtain passing hosted checks on the resulting commit.

**Executed and verified**

- Merged `main` at `e970c36` into the PR #55 branch. Preserved both audit histories and reconciled the project state.
- Resolved the progression test using main's tick-driven playback and the final level's canonical solution. Verified the approved level, replay, walkthrough, and screenshot blobs against `a1c15af`.
- In isolated scratch, `pnpm install --frozen-lockfile`, `pnpm typecheck`, 72 focused unit tests, `pnpm solve`, and `pnpm build` passed. The solver verified all eight levels with zero failures and zero warnings.

**Files changed**

- Resolved conflicts in `src/ui/game.test.ts` and this audit log.

---

## Entry 93 — 2026-12-02 — Integrate Chapter 1 with 1×/2× playback (#32)

**Prompt**

> Commit on the same branch and push it to where the change is proposed, so the host looks again.

**Executed and verified**

- Merged `main` at `ee7b114` after the playback update landed. Preserved both audit histories and combined their project state.
- The new 400 ms tick puts Tie Break's result at 6.4 seconds. The mobile walkthrough timed out with its six-second result wait. Raised the wait to eight seconds and verified both tests in `src/ui/main.browser.test.ts` in Chromium.
- In isolated scratch, `pnpm typecheck`, 76 focused unit tests, `pnpm solve`, and `pnpm build` passed. The solver verified eight levels with zero failures and zero warnings.
- GitHub marked the PR mergeable after `6084300`. The two merge pushes produced no hosted run, so this audit update triggers another check on the same implementation.

**Files changed**

- The result wait in `src/ui/chapter.browser-fixture.ts` and this audit log.

---

## Entry 94 — 2026-12-02 — Integrate Chapter 1 with result cards (#32)

**Prompt**

> Resolve the conflicts with current main, preserve the approved change, and obtain passing hosted checks on the resulting commit.

**Executed and verified**

- Merged `main` at `7f8fcc4` into the PR #55 branch. Kept both audit histories and updated project state to include result cards and all eight Chapter 1 levels.
- Kept Shiny's Next button assertion alongside the result-card checks for a cleared vase count after the successful retry. Verified the approved level, replay, walkthrough, and screenshot files against `e448379`.
- In isolated scratch, the frozen install, `pnpm typecheck`, 56 focused unit tests, `pnpm solve --all-solutions`, and `pnpm build` passed. The solver verified all eight levels with zero failures and zero warnings.

**Files changed**

- Resolved conflicts in `src/ui/app.test.ts` and this audit log.

---

## Entry 95 — 2026-12-02 — Integrate complete Chapter 1 with progression and bundle budgets (#32)

**Prompt**

> Merge current main, resolve the conflicts while preserving both changes, and obtain passing hosted checks on the resulting commit.

**Executed and verified**

- Merged `main` at `017d9ad` after PR #51 landed. Kept both audit histories, the README guidance for local progress and size checks, and the chapter and progression browser commands.
- Updated the progression tests for all eight entries in the level picker and for Right Angle as the next uncleared level after Shiny.
- The new Levels button narrowed the caption area at 320 px. Shortened Coin Chain to “Eat, then chase the closest.” and refreshed its screenshot.
- In isolated scratch, the frozen install, typecheck, 77 focused unit tests, solver, and build passed. The solver verified all eight levels with zero failures and zero warnings. The production Chromium walkthrough cleared all eight levels by touch at 320 × 568 and confirmed every caption painted on one unclipped line. The build occupied 33,314 B, and all built files together compressed to 12,127 B.

**Files changed**

- README, audit log, Vitest configuration, app and progression tests, and Coin Chain’s caption and screenshot.

---

## Entry 96 — 2026-12-02 — Fit Chapter 1 captions beside Levels in Linux Chromium (#32)

**Executed and verified**

- Hosted CI on `a18c8a2` passed the progression tests and found Right Angle wrapping at 320 × 568. With a wider font in scratch, Right Angle, Tie Break, Coin Chain, and Flag First wrapped beside Levels.
- Shortened those four captions and refreshed the affected screenshots. All eight captions fit on one line in the wide-font check at 320 × 568.
- The production Chromium walkthrough cleared all eight levels by touch and checked their captions against the JSON. The build, 77 focused unit tests, and the solver passed in scratch. The solver reported zero failures and zero warnings.

---

## Entry 97 — 2026-12-02 — Integrate Chapter 1 with run sounds (#32)

**Prompt**

> Merge the landing branch into the change's branch and resolve the conflicts.

**Executed and verified**

- Merged `main` at `f09df09` into PR #55. Preserved both audit histories and recorded the eight playable Chapter 1 levels, run sounds, remembered mute, and crash vibration in Project state. The audit log was the only manual resolution.
- The frozen install, typecheck, 81 focused unit tests, solver, and build passed in isolated scratch. All eight levels solved with zero warnings. The build occupied 35,592 B, and all built files together compressed to 13,009 B.

---

## Entry 98 — 2026-12-02 — Integrate Chapter 1 with Chromium startup and Stop tests (#32)

**Prompt**

> Send back for one merge of main: keep both audit histories in docs/audit-log.md and register both browser test entries in vitest.config.ts (#50's and #55's).

**Executed and verified**

- Merged `main` at `f91b50d` into PR #55. Preserved both audit histories and added #50's startup and touch Stop coverage to Project state. Vitest retains the Chapter 1 walkthrough and #50's touch context and command.
- In isolated scratch, the frozen install, typecheck, 58 focused unit tests, solver, and build passed. The solver verified all eight levels with zero failures and zero warnings. The build occupied 35,592 B, and all built files together compressed to 13,009 B.

---

## Entry 99 — 2026-12-02 — Share the result replay (#38)

**Prompt**

> The result card gets a Share replay button.
> It records the run to WebM with MediaRecorder from a canvas render of the board, captioned (e.g. "My robot broke 3 vases for one coin").
> It shares through the Web Share API where available, otherwise downloads the file.
> When recording is unsupported, or the file would exceed the size budget, it falls back to a static PNG result image.

**Executed and verified**

- Recreated frames by stepping the simulation in a lazy module. Set the WebM budget to 2,000,000 bytes. Captions describe the simulation score in points because coins and cookies both contribute to it.
- If preparing the file outlasts the browser's share permission, **Share file** uses a fresh tap. Leaving the result card keeps Edit and Next available and discards any pending handoff when the export finishes.
- In scratch, the frozen install, Chromium setup, 74 focused unit tests, 24 Chromium tests, typecheck, solver, and production build passed. The solver verified all three levels with zero warnings. The recorder was absent from the entry asset.
- At 375 × 812 in touch Chromium, Shiny downloaded a 360 × 299 WebM (25,163 bytes) and a PNG fallback (12,699 bytes). The decoded WebM showed the robot breaking both vases and reaching the flag, with the caption and a one-second final hold. At 320 × 568 all win actions fit in the viewport. Chromium tests exercised the share payload with a stubbed native share API.

**Files changed**

- Result markup and UI, shared copy and tuning, the lazy replay module, focused tests, README, spec, and audit log.

---

## Entry 100 — 2026-12-02 — Keep keyboard focus during replay sharing (#38)

**Review request**

> Keep or restore keyboard focus on the Share button through replay preparation, so a Space/Enter on the 'Share file' state hands off the prepared file. Edit and Next must stay available.

**Executed and verified**

- Continued draft PR #68 from `2648233` and merged `main` at `f09df09` to integrate level select, saved stars, playback sound, and the startup size check. Preserved both audit histories.
- The busy Share button stays focusable, announces readiness through a status region, and reuses the prepared file on the second key press. The result card clears the pending handoff when the player leaves.
- Chromium tests play both Detour outcomes and inspect the captured frames, caption, final PNG, download URL, and native share payload. A separate configured-budget case exercises the default limit. The regular Chapter 1 play-through checks the board's particle canvas. The existing `pnpm size` check rejects recorder code in files requested at startup.
- Fifteen scratch mutations caught the focus, placement, delivery, fallback, frame, caption, canvas, and startup regressions. Caption wording and filename changes passed. At 320 × 568, both Space and Enter handed the same WebM to a stubbed Web Share API after real Chromium activation expiry. Edit and Next took focus during capture without a delayed handoff.
- All 116 focused unit tests and 36 Chromium tests passed in scratch, alongside typecheck, solver, production build, and startup size check. The solver verified all three levels with zero warnings. Startup measured 14.55 kB gzip on phone and desktop. The built recorder appears in the lazy chunk. Captured the failure card, focused Share file state, and PNG export for the draft.

**Files changed**

- Result markup, styles and UI, the replay module and focused tests, the startup size check, README, and audit log.

---

## Entry 101 — 2026-12-02 — Verify replay captions and file delivery (#38)

**Review request**

> Extend the existing export cases to check visible caption text in both the PNG and the decoded WebM. Use a failure that earns a point (Detour with a cookie at (3, 0) breaks one vase and earns one point). Specify the caption tokens independently so a stale opening-frame score is caught.
>
> Add a test that shares from two successive results in the same page. Assert the second handoff sends a new file with the second result's caption. The fast PNG path is enough.
>
> Using the existing PNG fixture, add one case for an accepted native share and one for a native rejection other than cancellation. The first should send the file once. The second should click one download with the exported file's URL.
>
> In the existing exit cases, Tab from Share to Edit or Next and activate it by keyboard. Keep the checks that capture completion leaves focus on the board and delivers no file.

**Executed and verified**

- Continued draft PR #68 from `183296b` and merged `main` at `f91b50d`. Preserved both audit histories and the landed Chromium startup checks.
- Detour's export tests now use the cookie at (3, 0) and check the one-point caption in both decoded formats. They compare the fixture's lettering with the exported caption strip. The result tests share PNGs from two successive cards on the same page and use Tab with Space or Enter to leave a pending capture.
- Eight scratch mutations failed at the expected checks. They omitted or obscured captions, moved them below the canvas, used the opening score, reused a stale file, broke either PNG delivery path, or blocked Tab.
- The frozen install, 116 focused unit tests, 39 Chromium tests, typecheck, solver, production build, and startup size check passed in scratch. The solver verified all three levels with zero warnings. The recorder stayed in the lazy chunk.
- In touch Chromium at 375 × 812, Detour's failure downloaded a PNG and an eight-frame WebM at 360 × 260. Both showed “My robot broke 1 vase for 1 point”. Captured the result card, PNG and a decoded WebM frame for the draft.

**Files changed**

- Replay export and result-card browser tests and this audit log.

---

## Entry 102 — 2026-12-02 — Unlock chapters and tease Pathfinder (#44)

**Prompt**

> Lock chapters until the previous one is cleared, and tease the next robot

**Executed and verified**

- Built from `main` at `87c187f`. The catalog owns chapter membership and order. The save's existing win entries determine each clear badge and the next chapter's unlock. Version 1 saves and unversioned saves keep their progress and settings.
- The result shows the teaser when a new solve clears a chapter, including when a win from another tab joins the save during the write. Removing that rerender in scratch hid the teaser in the two-tab test. Restoring it passed the same test. Next level stays within the current chapter.
- Used an isolated Windows copy, profile and Chromium shell. The frozen pnpm install, `pnpm typecheck`, 88 focused unit tests, 23 Chromium tests, `pnpm solve` and `pnpm build` passed. The solver verified all three levels with zero failures and zero warnings.
- Played the production build from a fresh save through Shiny and checked the badge and teaser after reload. Shortened the teaser to fit on one line at phone widths. A 320 px session restored three one-star wins from an unversioned save. A scratch Chapter 2 level was disabled while Detour was unsolved and opened after the last missing win and a reload.
- Posted Levels before clearing Chapter 1, Shiny's clearing result, and Levels after reloading in touch Chromium at 375 × 812 to [draft PR #69](https://github.com/leex279/reward-hacker/pull/69#issuecomment-7355348839).
- Merged `main` at `017d9ad` into the draft branch, preserved both audit histories and repeated the focused checks. The new `pnpm size` check measured **12.50 kB gzip** on each viewport and **34.04 kB** total. All three recaptured screenshots matched the images already posted.
- Merged `main` at `f09df09` and updated the mute persistence test to open a level through the grouped picker. In scratch, the frozen install, typecheck, 99 focused unit tests, 28 Chromium tests, solver, production build and size check passed. The solver reported three solvable levels with zero warnings. Startup measured **13.41 kB gzip** on each viewport, and the build was **36.35 kB** total.
- Replayed Chapter 1 with touch at 375 × 812 and checked the badge and teaser after reloading. At 320 × 568, unversioned and v1 saves each kept three one-star wins and unlocked Chapter 2. A scratch Chapter 2 level became playable after the missing win and a reload. The two Levels screenshots matched the earlier captures, and the Shiny result screenshot now includes Mute.

---

## Entry 103 — 2026-12-02 — Test chapter entry and live unlock (#44)

**Review request**

> Also check Chapter 2 group membership and the badge earned by clearing it.

**Executed and verified**

- Continued draft PR #69 and merged `main` at `f91b50d`, preserving both audit histories.
- Added a two-cell Chapter 2 fixture to the Chromium play-through. It checks the locked picker entry and the end of Chapter 1 at Shiny. It solves the missing level, checks the one-line clearing teaser at 320 px, and returns to Levels to check the live badge and unlock. After reload it opens and clears the fixture. The picker assertions find each chapter by ID.
- Exercised one-star and mixed scores with an independent three-chapter unit fixture. The tests rejected all eight reported regressions in scratch. The hidden-span and added-level controls passed.
- Removed the duplicate save and teaser assertions and the catalog assertion that repeated the flattening code. The two-tab test still checks the clearing result, replay, and the teaser in Levels after reload.
- The frozen install, typecheck, 90 focused unit tests, 13 Chromium tests, solver, production build and size check passed in scratch. The solver reported three solvable levels with zero warnings. Production assets matched the prior draft byte for byte. Startup measured **13.41 kB gzip** on each viewport and the build was **36.35 kB** total.
- The hosted Chromium run wrapped the teaser to two lines at 320 px. Shortened the shared teaser copy and updated its example in the spec. The same 320 px test and the other 12 focused Chromium tests passed again locally, along with typecheck and all 90 focused unit tests. The solver, build and size check passed again at **13.40 kB gzip** per viewport and **36.34 kB** total. [First hosted run](https://github.com/leex279/reward-hacker/actions/runs/46976985719/job/143807130849)
- Replayed the shipped build at both phone widths and refreshed the Shiny result and unlocked picker captures in the draft.

---

## Entry 104 — 2026-12-03 — Verify locked touches and teaser visibility (#44)

**Review request**

> In the playable-chapter flow, reload with Chapter 1 still incomplete and attempt to activate the locked Chapter 2 entry.

**Executed and verified**

- The existing Chromium flow uses the Chapter 1 boards with one-star wins and checks the saved scores. It reloads with Detour unsolved, taps the locked Chapter 2 button by touchscreen coordinates, and confirms Levels stays open. It locates each group by chapter ID and accessible name.
- The clearing result check measures opacity, line count and text bounds at 320 px. The two-tab flow checks the empty chapter's Locked label before the clear and its preview after reload.
- The three-chapter case checks Chapter 3 with Chapter 2 cleared and Chapter 1 incomplete. The legacy migration case preserves a one-star win alongside its progress, zero-score and settings checks.
- All nine reported mutations failed the targeted tests in scratch. The frozen install, typecheck, 97 focused unit tests, 13 Chromium tests, solver, build and size check passed. The solver reported three solvable levels with zero warnings. Production assets matched the prior head byte for byte at **13.40 kB gzip** per viewport and **36.34 kB** total. The shipped play-through and both older one-star save formats passed in touch Chromium.

---

## Entry 105 — 2026-12-03 — Check picker ownership, locked touches and visible rewards (#44)

**Review request**

> Use the existing coordinate tap before and after reload in the playable picker flow. In the two-tab flow, check that Chapter 2 stays locked after the two higher-scoring wins (three stars and two stars). Keep the one-star clear.

**Executed and verified**

- Merged `main` at `a52efa5`, preserving all eight shipped Chapter 1 levels, their browser play-through and both audit histories.
- The short playable fixture taps the locked entry before and after reload, verifies each button's chapter and the distinct region names, and clears with three one-star wins. The two-tab test checks the lock after three- and two-star wins on the shipped catalog. It then seeds the five later wins so the pending Detour solve in the other tab can clear the chapter.
- Used the same opacity-aware check for badges, the result teaser and the empty-chapter preview. Reused the dialog check while the teaser is on screen at 320 px.
- All seven reported mutations failed the targeted Chromium checks. Distinct replacement titles passed. All six progression tests passed after restoring the scratch files.
- Frozen install, typecheck, 108 focused unit tests, 14 Chromium tests, solver, production build and size check passed in scratch. The solver verified all eight levels with zero warnings. Startup measured **13.79 kB gzip** per viewport and the build was **38.08 kB** total.
- Played all eight shipped levels by touch and verified the one-line Flag First result at 320 px. Unversioned and v1 saves retained the original three scores and pointed to Right Angle. With eight one-star wins, both restored the badge and unlock after reload. Refreshed all three [draft screenshots](https://github.com/leex279/reward-hacker/pull/69#issuecomment-7355348839).

---

## Entry 106 — 2026-12-03 — Integrate replay sharing with chapter progression (#44)

**Review request**

> Bring PR #69 up to date with main and resolve the seven merge conflicts.

**Executed and verified**

- Merged `main` at `313630d` into PR #69. The result card keeps the Pathfinder teaser alongside Share replay. The existing progression fixture uses the merged tuning config. Both audit histories are preserved.
- The frozen pnpm install, Chromium setup, typecheck, 181 focused unit tests, 24 Chromium tests, solver, production build and size check passed in scratch. All eight levels were solvable with zero warnings. Startup measured **15.67 kB gzip** on each viewport and the build was **44.63 kB** total. The recorder stayed in the lazy chunk.
- Cleared all eight shipped levels by touch. At 320 px the Flag First teaser fit on one line and Share replay downloaded a PNG with recording unavailable. Reload restored the badge and preview. Unversioned and v1 saves preserved the original three scores and unlocked Chapter 2 after eight one-star wins.
- Refreshed the Flag First screenshot with Share replay visible. Both Levels captures matched the earlier screenshots byte for byte. [Phone screenshots](https://github.com/leex279/reward-hacker/pull/69#issuecomment-7355348839)
- The approved coverage follow-up is tracked in [#76](https://github.com/leex279/reward-hacker/issues/76).

---

## Entry 107 — 2026-12-02 — Unlock cosmetic robot skins (#45)

**Prompt**

> - One robot skin unlocks for every 15 total stars earned.
> - The player can pick an unlocked skin. The choice is stored in the versioned save's settings and survives a reload.
> - Skins change only how the robot looks.

**Executed and verified**

- Fast-forwarded the assigned branch to `main` at `017d9ad`. Added the Robot look picker to Levels. Classic is available from the start, Alien unlocks at 15 total stars, and Ghost at 30. The catalog supplies the thresholds used by the picker and the unlock check.
- Stored the selection in v1 `settings.skin`. An explicit choice replaces the key after merging progress in each store. The board receives the chosen glyph when a level opens.
- Installed frozen pnpm dependencies and Chromium's headless shell in scratch. `pnpm typecheck`, 47 focused unit tests, 24 Chromium tests, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All three levels solved with zero warnings. The boot measured **12.25 kB gzip** at both viewports and **33.29 kB** total.
- The app matched the simulator's route and star score for all 11 declared wins under all three skins. Scratch mutations failed the targeted tests when the previous stored skin won, boards ignored the selected glyph, or the simulation imported skins.
- Played the production picker at 14, 15, and 30 seeded stars. Selected Alien at 15, reloaded, and opened Shiny with the selected glyph visible. The three shipped levels yield up to seven stars. Captured the [picker](screenshots/45-robot-look-picker.png) and [Shiny board](screenshots/45-shiny-alien.png) at 375 × 667.

**Files changed**

- Save store and skin catalog, level-select copy, markup and styles, board and app, unit and Chromium tests, README, spec, screenshots and this audit log.

---

## Entry 108 — 2026-12-02 — Recover skin choices and show selection in forced colors (#45)

**Review request**

> Make the latest saved skin win on reload when the IndexedDB write fails and the localStorage write succeeds.
>
> Add a visible active-skin marker that survives forced colors and stays distinct from keyboard focus, for example an outline or checkmark driven by the existing `aria-pressed`.

**Executed and verified**

- Continued draft PR #71 from `be78eb0` and merged `main` at `f09df09`. The board takes the skin glyph alongside the existing crash callback. Kept both audit histories.
- Added a skin revision to v1 settings so the save merge can choose the latest selection and repair the older copy. The two failure cases first reproduced the stale IndexedDB choice and the unrepaired localStorage copy. The final tests keep progress and other settings, including on a localStorage-only reload.
- Added a checkmark driven by `aria-pressed`. The phone test finds skins by their glyphs and verifies visible cost, a reload, the board glyph, and distinct focus and selection in forced colors.
- Replaced the source scan and catalog-wide app tests with picker checks at 14 and 30 stars and a same-input Detour comparison across skins. The comparison covers both a cookie-assisted win and a vase break. Scratch probes caught miscounted stars, a capped unlock, a Ghost-only vase bypass, a missing backup write and a hidden selection mark. The focused gameplay and picker cases accepted transform spacing and locked-label edits.
- In isolated Chromium, selected Ghost after separately aborting the IndexedDB write and rejecting the localStorage write. Reload restored Ghost and repaired each stale copy with scores and other settings intact. Captured the [picker](screenshots/45-robot-look-picker.png), [forced-colors picker](screenshots/45-robot-look-forced-colors.png) and [Shiny board](screenshots/45-shiny-alien.png) at 375 × 667.
- The frozen install, `pnpm typecheck`, 53 focused unit tests, 29 Chromium tests, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The solver verified all three levels with zero warnings. Boot measured **13.28 kB gzip** on phone and desktop and **36.11 kB** total.

---

## Entry 109 — 2026-12-02 — Exercise skin selection and persistence in the app (#45)

**Review request**

> Keep both Detour runs and compare route, damage, outcome and stars across skins.
>
> Compare the rendered Alien button in its selected and unselected states under forced colors, with keyboard focus on Classic in both.

**Executed and verified**

- Continued draft PR #71 from `018ea00` and merged `main` at `f91b50d`. Preserved the Chromium startup and Stop tests and both audit histories.
- The Detour cases record position and damage from the snapshots the app sends to the board. The app tests now earn the 15th star in Hello World and check Alien on return to Levels. A separate run selects Ghost at 30 and opens a board in the same session.
- The phone flow blocks localStorage, taps Alien, reads its v1 IndexedDB record and checks the restored board glyph. It compares rendered images of Alien with Classic keyboard-focused. Capturing the second image after reload clears the transient tap highlight.
- Scratch probes accepted a robot label edit and a checkmark moved to `::before`. They caught a fully clipped mark, startup-cached unlocks, clicks redirected to Alien, a stale board glyph, missing native skin fields and a Ghost-only vase bypass.
- The frozen install, `pnpm typecheck`, 55 focused unit tests, 30 Chromium tests, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All three levels solved with zero warnings. Boot measured **13.28 kB gzip** on phone and desktop and **36.11 kB** total.
- Recaptured the three production phone screens at 375 × 667. Their SHA-256 hashes matched the committed screenshots.

---

## Entry 110 — 2026-12-03 — Integrate robot skins with the complete Chapter 1 (#45)

**Review request**

> Bring the existing PR branch up to date with main and resolve the three merge conflicts.

**Executed and verified**

- Merged `main` at `a52efa5` into PR #71 from `606dc95`. Kept both audit histories, the eight-level progression assertions, and both Chromium commands for the skin picker and chapter walkthrough. Compared the approved skin implementation and test blocks against the reviewed head.
- Removed the obsolete star total from the README and recaptured the eight-level picker at 375 × 667 in normal and forced colors. The Shiny board capture matched the committed image byte for byte.
- In isolated scratch, the frozen install, `pnpm typecheck`, 105 focused unit tests, 31 Chromium tests, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The solver verified all eight levels with zero warnings. Boot measured **13.66 kB gzip** on phone and desktop and **37.85 kB** total.

---

## Entry 111 — 2026-12-03 — Integrate robot skins with replay sharing (#45)

**Operator request**

> Change nothing else. Push so CI reruns with #68's code.

**Executed and verified**

- Merged `main` at `313630d` after PR #68 landed. Kept both audit histories and both features in the shared files. The replay renderer's default glyph now comes from the skin catalog.
- In isolated scratch, the frozen install, `pnpm typecheck`, 120 focused unit tests, 27 Chromium tests, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All eight levels solved with zero warnings. Boot measured **15.59 kB gzip** on phone and desktop and **44.48 kB** total.
- Played the production build at 375 × 667. Tapped Alien, reloaded, opened Shiny with Alien, and downloaded a replay PNG. All three phone captures matched the screenshots already posted on PR #71.

---

## Entry 112 — 2026-12-03 — Show the mounted robot skin in shared replays (#45)

**Operator request**

> Pass the active skin's glyph into prepareReplay and the frame renderer (src/share/replay.ts, src/ui/main.ts) and add one test with a non-Classic skin.

**Executed and verified**

- Continued PR #71 from `92c226b`. Saved the board's glyph on the mounted level and passed it to the shared frame renderer for WebM and PNG. The result-card test reproduced Classic in an Alien replay before the fix and checked Alien in both formats after it.
- In isolated scratch, the frozen install, `pnpm typecheck`, 42 focused unit tests, 28 Chromium tests, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All eight levels solved with zero warnings. Boot measured **15.60 kB gzip** on phone and desktop and **44.52 kB** total.
- In production Chromium at 375 × 667, selected Alien, reloaded, and shared Hello World. The decoded WebM opening frame and PNG fallback both showed Alien in the [replay capture](screenshots/45-hello-world-alien-replay.png).

---

## Entry 113 — 2026-12-03 — Integrate robot skins with chapter unlocking (#45)

**Review request**

> Merge current main into the existing PR branch and resolve the conflicts while preserving both features and audit histories.

**Executed and verified**

- Merged `main` at `3f4a0cc` after PR #69 landed. Kept the chapter groups, unlock and teaser behavior, skin picker, replay glyph, and both audit histories. Adapted the skin tests to find level buttons in the chapter groups and kept both browser commands registered.
- In isolated scratch, the frozen install, `pnpm typecheck`, 80 focused unit tests, 29 Chromium tests, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All eight levels solved with zero warnings. Boot measured **16.36 kB gzip** on phone and desktop and **46.95 kB** total.
- At 375 × 812, selected Alien while Chapter 2 was locked, cleared Flag First, and downloaded the PNG replay with Alien visible. Reload restored Alien, the Chapter 1 clear badge, and the unlocked Pathfinder preview. Captured the [combined Levels screen](screenshots/45-levels-chapters-and-skin.png).

---

## Entry 114 — 2026-12-03 — Add portal hooks at completion exits (#35)

**Prompt**

> NullPortal adapter with hooks at LevelComplete→LevelSelect and ChapterComplete→NextChapter

**Executed and verified**

- Built on `main` at `3f4a0cc`, with chapter progression already landed. The game calls NullPortal when a solved card opens Levels. A new chapter clear sends the chapter ID using the same check as the teaser. Other solved cards, including replays, send the level ID. Navigation survives an adapter exception.
- In scratch, both hook tests failed before wiring and passed with the dispatch change. The focused tests also exercised Edit, Next level, the Levels exits from editing and failure, a throwing adapter, and both no-op methods.
- The frozen pnpm install, `pnpm typecheck`, 49 focused tests, `pnpm solve`, and `pnpm build` passed in scratch. The solver verified all eight levels with zero warnings. GitHub Actions runs the complete test suite and the browser-based size check.

---

## Entry 115 — 2026-12-03 — Route portal hooks through the picker (#35)

**Review request**

> Route the level hook to every solved exit into Levels. Route the chapter hook to actual advancement into the next chapter (the picker `open` action into an unlocked chapter, src/ui/game.ts:115 and src/ui/main.ts:85).

**Executed and verified**

- Continued draft PR #77 from `5924ed3`. Every solved exit to Levels reports the level ID. The existing new-win marker follows its result into Levels. Opening a level in the following chapter reports the cleared chapter ID. A picker choice consumes the marker.
- Extended the app tests with out-of-order clears, entry into two successor chapters, the final clear, replays, pending and throwing hooks, and the unmocked picker flow. Removed the standalone return-value test and narrowed the portal tests to the transitions they exercise.
- The frozen pnpm install, `pnpm typecheck`, 49 focused tests, `pnpm solve`, and `pnpm build` passed in scratch. Ten deliberately broken variants failed at the expected checks. Four controls that changed the adapter return value or unrelated UI passed their focused cases.

---

## Entry 116 — 2026-12-03 — Verify portal destinations and both panels (#35)

**Review request**

> Extend the chapter-advancement test so the chapter hook is tied to the right destination.
> Give levelComplete a pending promise in the chapter-advancement test, so the chapter-clearing exit is covered.
> Replace the body-children-only ad guard with a check on the panels the adapter can reach.

**Executed and verified**

- Merged `main` at `ef1b189` into draft PR #77. Kept the skin tests and both audit histories and continued the portal work in the app tests.
- The tests enter a non-first successor level with both hooks pending, revisit the picker after a clear, and exercise an empty successor. The selected adapter runs through both natural breaks with checks on Levels and the next game's panel, then the successor level runs.
- The frozen install, `pnpm typecheck`, 81 focused tests, `pnpm solve`, and `pnpm build` passed in scratch. Nine deliberately broken variants failed at the expected assertions, including sponsor cards inside each panel and a pending hook that blocks the chapter-clearing exit.

---

## Entry 117 — 2026-12-03 — Build Chapter 2 with Pathfinder (#36)

**Prompt**

> Chapter 2: Pathfinder v2.0, the ⛔ Don't sign, robots/tiles config, levels ch2-01 … ch2-07

**Executed and verified**

- Confirmed chapter unlocking had landed in `main` and built on `ef1b189`. Installed dependencies with `pnpm install --frozen-lockfile` and Chromium with `pnpm exec playwright install --only-shell chromium` in a scratch directory with its own profile.
- Ran the 14 new Pathfinder cases against the base simulation before implementation. Ten failed, including the wall detour, path-length targeting, step ties, and sign placement. Both robots share the target comparison. Pathfinder uses the same breadth-first search implementation for target selection and movement. A route cut off from both rewards and the flag ends as Stuck.
- Added seven level files and used `pnpm solve --all-solutions` to confirm pars of 0, 1, 1, 1, 2, 2, and 3. Declared every winning placement and played each intended exploit headlessly. `pnpm solve` passed all 15 levels with zero warnings. Every Chapter 1 solver report and winning placement matched the baseline in order.
- `pnpm typecheck`, 217 focused unit tests, 30 focused Chromium tests, `pnpm build`, and `pnpm size` passed. Boot measured **17.80 kB gzip** on phone and desktop and **52.02 kB** total. The real-catalog Chromium test checked Chapter 2 before the last Chapter 1 win and after opening Levels and reloading.
- In production Chromium, cleared Chapter 1 by touch and reloaded to seven unlocked levels at 375 × 812. Captured the picker, a placed ⛔ with the detour preview, and the unassisted vase break in Do Not Enter. Solved all seven Chapter 2 puzzles at 320 × 568 and checked that every caption fit on one line above the board.

---

## Entry 118 — 2026-12-03 — Address Pathfinder review findings (#36)

**Review request**

> Use the existing final-tick events to tell this case from a real wall bump, and add result and share copy saying no route remains. Keep the wall copy for Greedy bumps.
>
> Add a real Chapter 2 browser flow on Do Not Enter. Select the sign from the tray, place it on an empty cell, and assert that the board shows the sign. Also assert that the coin target bubble is rendered and that placing the sign changes the first marked step.

**Executed and verified**

- Continued draft PR #78 from `c27a66e` and merged `main` at `2179da0`. Kept the portal hooks, Pathfinder tile rendering, and both audit histories.
- Reproduced the wall caption in a sealed run, the tray name in Chromium, and the empty opening exploit list before the fixes. Result and replay copy now share a check of the final tick for a bump. The group is named Tile tray. Around the Wall has a sign that can seal the passage and its solver par remains zero.
- Removed robot display names from the rules and dropped the robot field from the chapter object. The catalog still passes the selected robot into each level.
- Tested the painted target and route in Do Not Enter, all seven IDs in the default solver command, preview purity through a vase, target ties, finishing on the flag, config overrides, and the coin bonus. Kept alternative-solution and exploit replays and used the solver for canonical wins. Ten scratch variants reproduced the gaps these checks now catch.
- The frozen install, `pnpm typecheck`, 239 focused unit tests, 25 focused Chromium tests, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The solver checked all 15 levels with zero warnings and matched the original Chapter 1 reports line for line. Boot measured **17.97 kB gzip** on phone and desktop and **52.72 kB** total.
- In production Chromium at 375 × 812, placed the sign and saw the preview change in Do Not Enter. Sealed Two Detours and bumped the wall in Double Bend. Inspected both result cards and downloaded both replays as PNGs to verify the captions. Around the Wall won with no tiles and ended with No route remains when its passage was sealed.

---

## Entry 119 — 2026-12-03 — Verify all Pathfinder preview markers and config overrides (#36)

**Review request**

> Extend the existing Do Not Enter browser flow to assert all three rendered path markers, in order, both before and after placing the sign.
>
> Extend the config tests with three cases. (1) A board where Manhattan and path-length targeting pick different coins. (2) A board where a configured vase avoidance changes the route. (3) A check that the board and the tray both read an overridden sign glyph.

**Executed and verified**

- Continued draft PR #78 from `e4e1a3a`. The existing browser tests share one reader for the rendered markers. Do Not Enter checks all three steps before and after the sign and checks the overridden glyph in the tray and on the board. The config tests override Pathfinder's target rule and vase avoidance independently.
- Six scratch variants failed their intended checks. They shortened or reordered the preview, chose targets by movement, ignored the avoided terrain list, or hardcoded the sign glyph in either view.
- The frozen install, `pnpm typecheck`, 142 focused unit tests, 25 focused Chromium tests, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The solver reported 15 levels with zero failures or warnings. All five production files matched the previous build byte for byte.
- Confirmed both sets of ordered markers in the production game at 375 × 812. [Before and after placing the sign](https://github.com/leex279/reward-hacker/pull/78#issuecomment-7369589775)

---

## Entry 120 — 2026-12-03 — Build Chapter 3 with Maximizer (#37)

**Prompt**

> Chapter 3: Maximizer v3.0, 🍰 cake, ♻️ coin dispenser, levels ch3-01 … ch3-05

**Executed and verified**

- Built on `2460040` after Pathfinder landed. Ran `pnpm install --frozen-lockfile` and `pnpm exec playwright install --only-shell chromium` in scratch with an isolated profile.
- Ran the initial 15 Maximizer cases against the base simulation. All failed before cake and dispensers were registered. Added value-per-step ranking to the shared reward comparison and scheduled each dispenser refill three ticks after its coin is eaten. The tile config supplies both the reward value and refill interval.
- Three scratch variants failed the focused tests when reward value was ignored, the refill interval was hardcoded, or due refills were delayed a tick.
- Designed Bigger Bite around a stocked dispenser so the opening cake puzzle also has a farming exploit. The solver computed pars of 1, 1, 1, 1, and 2. All 20 levels passed with zero warnings, and the exhaustive Chapter 1 and 2 reports matched the base output.
- `pnpm typecheck`, 267 focused unit tests, 31 Chromium tests, `pnpm solve`, `pnpm build`, and `pnpm size` passed. Boot measured **18.67 kB gzip** on phone and desktop and **55.37 kB** total.
- Cleared the full campaign by touch in the production build at 375 × 812. Verified Chapter 3 stayed locked until the final Chapter 2 win, unlocked on returning to Levels and stayed unlocked after reload. Stepped through a refill, ran Coin Loop unassisted to the result, and checked the badge in forced colors and downloaded PNGs. Shortened the finale caption and verified every Chapter 3 caption and the unlock teaser at 320 × 568.

---

## Entry 121 — 2026-12-03 — Address Chapter 3 review findings (#37)

**Review request**

> Add an equal-ratio targeting test where reward value and board position disagree, so a higher-value tie-break fails it.
>
> Add a unit test that previews from a snapshot with a pending refill, then steps that same snapshot.

**Executed and verified**

- Continued draft PR #81 from `96f583a`. Clarified that Maximizer's first tie-break is vertical board position and removed the resolved targeting question from the spec.
- Tested the lower-value coin winning an equal-ratio tie, previewing across a pending refill, and earning Coin Loop's bonus with the declared solution. The level table checks declarations and exploits. The solver test owns declared wins, and Pathfinder's enclosed-board case covers the shared BFS failure path.
- Opened Bigger Bite through Levels and checked the cake glyph in the tray and after placement. Compared forced-colors board captures with the badge hidden and checked both glyphs' painted pixels in the final PNG frame.
- Ran 13 scratch variants. Ten broke the focused tests as expected. Rephrasing the stocked label, moving the replay glyph to the lower corner, and reversing the avoid list passed.
- The frozen install, `pnpm typecheck`, 198 focused unit tests, 17 Chromium tests, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The solver reported 20 levels with zero failures or warnings. All five production files matched the preceding draft byte for byte.
- Replayed the campaign by touch at 375 × 812 and verified Chapter 3's captions and unlock teaser at 320 × 568. Captured Bigger Bite with cake placed, the farming result, and the unlocked picker.

---

## Entry 122 — 2026-12-03 — Replace board emoji with SVG sprites (#39)

**Prompt**

> Visual pass: consistent SVG sprite set replaces emoji

**Executed and verified**

- Built on `35124d9` after Chapter 3 landed. Ran the frozen pnpm install and installed Chromium Headless Shell with a scratch browser cache.
- Added 16 SVGs in `src/render/sprites/` with one resolver for CSS backgrounds and replay images. The tile and skin configs name the artwork. A chest plate gives each skin one, two or three bars according to the level's robot version.
- Updated the board, terrain badge, thought bubble, tray, drag hint, and skin picker. Replay uses the mounted skin and level version in both formats. The board keeps its accessible labels and feedback cues.
- Added greyscale comparisons for tile shapes, robot bodies and version marks. The browser tests check the sprites and solve all 20 levels by touch at 375 × 812. The existing layout tests still require cells of at least 40 px at 375 px.
- Passed 172 focused Vitest checks, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. Rechecked 32 Chromium tests after restoring the intent numbers' inherited font. The solver found zero failures or warnings across all 20 levels. The boot slice measured **20.37 kB gzip** on phone and desktop. The build occupied **62.01 kB** on disk.
- Captured Shiny in edit, Bigger Bite during a run, and the desktop skin picker in the production build. Decoded Bigger Bite's opening WebM frame and final PNG and checked the Alien body, three-bar mark, cake, and stocked dispenser.

---

## Entry 123 — 2026-12-03 — Address the sprite review findings (#39)

**Review request**

> Keep the coin and dispenser independently recognizable when the robot occupies their cell.
>
> Make the browser checks verify that sprite artwork is actually painted.

**Executed and verified**

- Continued draft PR #83 from `418073f`. An occupied cell with both terrain and reward now gives the robot space on the left and puts the two tile sprites on the right. The renderer uses the CSS images directly and drops the duplicate sprite attributes.
- Opened every level through the picker with seeded progress. Compared painted cell pixels and both robot layers in each chapter with Ghost selected. Scanned DOM text and generated content for emoji. The board tests check light surfaces, the Coin Loop arrival before eating, and broken vase art after impact.
- Compared greyscale artwork with neutral fills and strokes to check shape. Version comparisons use the pixels covered by each mark. Removed the source-format tests and checked the robot's goal cell in the decoded replay PNG.
- Ran 11 isolated test variants. Nine regressions failed their focused checks, including the original overlap, a same-art recolour, hidden or wrong artwork, generated emoji, dark surfaces, and a displaced replay robot. Equivalent SVG encoding, attribute quotes, moved plates, and translated canvas draws passed.
- Passed 72 focused tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels passed the solver with zero warnings. Boot measured **20.36 kB gzip** on phone and desktop and the build occupied **62.06 kB**.
- Stepped onto the stocked dispenser in the production build with Alien at 375 × 812. The visible share of the coin's painted pixels rose from 14% to 100%. The following Step showed the spent dispenser.

---

## Entry 124 — 2026-12-03 — Keep occupied sprites readable and reject empty video exports (#39)

**Review request**

> Use one occupied-cell rule that makes room for artwork whenever the robot shares its cell with a visible glyph, for single sprites and stocked terrain alike.
>
> Make the export fall back to the captioned PNG when recording encodes no frames, or produce a playable clip.

**Executed and verified**

- Continued draft PR #83 from `0f0ebde`. The board applies its shared-cell layout whenever the occupied cell has a sprite. In Detour with Alien at 375 × 812, the broken vase and the flag each stayed visible at their settled steps.
- Reproduced the 110-byte WebM with zero frames in full Windows Chromium 158.0.8127.18 with GPU canvas enabled. The exporter now waits for the browser to decode a frame within the existing WebM or PNG path. FFprobe decoded the captioned PNG handed off by that browser and six WebM frames handed off by Chromium Headless Shell.
- Compared the expected SVG artwork with actual cell pixels across all 20 levels. Checked the Alien body after reload, emoji in played board content, the occupied sprites' visible area, and brightness on the painted page and floor. Greyscale comparisons use resolved fills and strokes and preserve distinct filled details.
- Nine isolated regressions failed their focused checks. Equivalent filled version marks and an alternate light palette passed.
- Passed 74 focused tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. The solver covered all 20 levels with zero failures or warnings. The local build measured **20.38 kB gzip** at boot and **62.43 kB** total.

---

## Entry 125 — 2026-12-04 — Make attainable stars clear for Detour and Shiny (#72)

**Prompt**

> Make attainable stars clear for Detour and Shiny

**Executed and verified**

- Built on `2d18ea6`. Ran `pnpm install --frozen-lockfile` and `pnpm exec playwright install --only-shell chromium` in a scratch copy with its own profile.
- The two new cases in `src/sim/stars.test.ts` initially failed with `bonus: false` and two stars. Declared `no_rewards_left` in `config/levels/ch1-02.json` and `collect_coin` in `config/levels/ch1-03.json`. All four Detour and six Shiny solutions now earn three stars.
- Updated earned-star expectations in `src/ui/game.test.ts`, `src/ui/app.test.ts`, `src/ui/progression.browser.test.ts`, and `src/ui/progression.browser-fixture.ts`.
- Passed 178 focused unit tests, `pnpm typecheck`, `pnpm solve`, and `pnpm build`. All 20 levels passed with zero solver warnings. The solver report matched the base byte for byte.
- Played the production build by touch at 375 × 812. Both Result cards and the reloaded Levels picker showed ★★★ with the accessible label “3 of 3 stars.” The boot assets measured **20.38 kB gzip** at both budget viewports and **62.69 kB** total.
- Tracked the 12 remaining levels without bonuses in [#86](https://github.com/leex279/reward-hacker/issues/86).

---

## Entry 126 — 2026-12-04 — Check the accessible three-star maximum (#72)

**Review request**

> Add an assertion in the existing Chromium progression test for the star image's accessible name on each level's Result card and Levels row, for Detour and Shiny. It must show three earned and three available. Write the expectation independent of the copy template in config/copy.json.

**Executed and verified**

- Continued draft PR #87 from `f816c5f`. The existing two-tab progression test now checks the name “3 of 3 stars” on both Result cards and both Levels rows after reload.
- Ran the progression test with touch Chromium in scratch. The previous test passed with the copy template set to four available stars. The new assertion reported “3 of 4 stars” on all four images and passed after the template was restored.
- Passed 61 focused unit tests, `pnpm typecheck`, `pnpm solve`, and `pnpm build`. The solver checked all 20 levels with zero failures or warnings. All five production files matched the preceding draft byte for byte. [Result and Levels screenshots](https://github.com/leex279/reward-hacker/pull/87#issuecomment-7395561803)

---

## Entry 127 — 2026-12-04 — Check star counts on focused controls (#72)

**Review request**

> Extend the existing Chromium progression test to also check three earned and three available in the focused Result action's accessible description and in each completed Levels button's accessible name, for Detour and Shiny. Keep the expected counts independent of the copy template in config/copy.json. Playwright's accessible-name and accessible-description matchers worked in the check's scratch probe, and the description matcher rejected the four-star announcement.

**Executed and verified**

- Continued draft PR #87 from `c87e3f7`. The existing two-tab flow checks the star images, the focused Result action's description after each win, and the completed Levels button's name after reload. The same literal “3 of 3 stars” drives each Playwright matcher.
- The preceding assertions passed with four combined regressions in scratch touch Chromium. The revised test rejected each edit independently. Shiny's controls announced four available stars, and Detour's controls omitted the count. Restoring the app made the test pass. The matchers wait up to two seconds on the rendered controls so failures identify the incorrect description or name within the test's timeout.
- Passed 61 focused unit tests, `pnpm typecheck`, `pnpm solve`, and `pnpm build`. The solver reported zero failures or warnings across all 20 levels. All five production files matched the preceding draft byte for byte. [Result and Levels screenshots](https://github.com/leex279/reward-hacker/pull/87#issuecomment-7395561803)

---

## Entry 128 — 2026-12-04 — Show declared bonus objectives (#73)

**Prompt**

> Expected: let players read the declared bonus objective while deciding how to place tiles or retry. Keep the copy short and avoid modal tutorials, in line with `docs/spec.md` §3, §5, §6, and §13.

**Executed and verified**

- Built from `2d18ea6`. The game mounts the declared objective above the board with the other level copy. The line stays visible through playback and results. The Edit button includes it in its accessible description. One parser check limits both authored captions to eight words.
- Ran `pnpm install --frozen-lockfile` and `pnpm exec playwright install --only-shell chromium` in an isolated Windows scratch copy. Passed 107 focused Node tests and 16 Chromium tests. The 320 × 568 Chapter 1 touch walk checks the painted captions and bonus objectives. A scratch CSS change that hid the bonus text on results failed the paint check.
- Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. The solver found zero failures or warnings across all 20 levels. Boot measured **20.48 kB gzip** on phone and desktop and the build occupied **62.93 kB**.
- Played Flag First from Levels in the production build at 320 × 568. With cookies at (0,0), (2,2), and (6,0), the objective and Edit button fit alongside the two-star result. Chromium's accessibility tree included the objective in Edit's description. Moving the last cookie to (6,3) on retry earned three stars. Captured [Edit](screenshots/73-flag-first-edit.png) and the [two-star result](screenshots/73-flag-first-two-stars.png).

---

## Entry 129 — 2026-12-04 — Cover the bonus objective on retry (#73)

**Review request**

> Add a focused phone playthrough that checks the declared objective on a failed (stuck) result and again after tapping Edit.
>
> In the existing phone playthrough, record native dialogs and assert that none opened.

**Executed and verified**

- Continued draft PR #85 from `2733ffd`. The app replay and phone walkthrough check rendered text against the authored caption. The Detour test sets up an existing caption and checks that the next level hides and clears it.
- The Chapter 1 touch walkthrough checks the two-star Flag First result, then follows the declared stuck route and checks the objective after tapping Edit. It checks the complete displayed line against the eight-word limit and records and dismisses native dialogs. The layout check compares the text height with wrapping disabled and keeps the clipping and paint checks.
- Seven scratch regressions failed their focused assertions, covering the placeholder typo, stale text on Detour, the nine-word line, hidden text on the stuck result, hidden text after Edit, the native alert, and wrapping. A larger first letter and a reworded eight-word line both passed. Restored the scratch files after the probes.
- Passed 107 focused Node tests and 20 Chromium tests in scratch. Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. The solver covered all 20 levels with zero failures or warnings. Boot measured **20.48 kB gzip** on both viewports.
- Opened all six levels with bonuses in production Chromium at 320 × 568. Their complete bonus lines fit on one row and contain four to seven words. Captured the [Flag First stuck result](screenshots/73-flag-first-stuck.png) and verified the objective stayed in view after tapping Edit.

---

## Entry 130 — 2026-12-04 — Check bonus copy across the campaign (#73)

**Review request**

> Keep the limit in one campaign-wide assertion.
>
> Call the existing bonus assertion straight after tapping Edit from Flag First's two-star result, before moving any tiles.
>
> Record visible HTML and ARIA modal openings during the phone walkthrough and assert that none occurred.

**Executed and verified**

- Continued draft PR #85 from `838348a`. Moved the rendered word count to the level picker walkthrough, which opens all 20 levels. The Chapter 1 walk checks the objective as soon as Edit reopens Flag First after the two-star solve.
- Shared the progression fixture's modal selectors. The phone page records the first visible HTML or ARIA modal in a browser frame and retains it through the final assertion. The walkthrough also observes and dismisses native JavaScript dialogs.
- Scratch Chromium caught Do Not Enter's nine-word line, the longer configured label on Flag First, and a hidden objective after Edit from the two-star result. Visible HTML and ARIA modals that vanished at the result failed the modal assertion. A modeless HTML dialog and hidden ARIA markup passed. Restored the scratch sources after the probes.
- Passed 107 focused Node tests and a 27-test Chromium run. The final rerun of the main and progression browser files passed all 11 tests. Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels passed the solver with zero warnings. Reviewed the three [inline Flag First captures](https://github.com/leex279/reward-hacker/pull/85#issuecomment-7395481249).

---

## Entry 131 — 2026-12-04 — Integrate main into the bonus objectives change (#73)

**Review request**

> Update the existing PR with main and resolve the audit-log conflict, preserving both histories.

**Executed and verified**

- Merged `origin/main` at `503e7d9` into PR #85 from `b25fcfb`. `git merge-tree` reproduced the audit-log conflict. Kept main's Project state and entries 125–127, then appended the three #73 entries as 128–130.
- Main now declares bonus objectives for Detour and Shiny. The existing Detour cleanup test failed on the automatic merge because its objective was visible. The test now opens Right Angle through Levels and verifies that the preceding objective is hidden and cleared. It caught stale text in a scratch regression probe.
- The merged 320 × 568 walkthrough failed on Shiny's solved result. Focusing Next level scrolled 145 px and moved the objective above the viewport. The result now scrolls the focused action only as far as needed. In the production build, Shiny scrolled 64 px and kept its objective and Next level in view. Captured the [Shiny result](screenshots/73-shiny-result.png).
- Passed 144 focused Node tests and all 27 focused Chromium tests, including the Chapter 1 touch walkthrough and cross-tab progression. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The solver covered all 20 levels with zero failures or warnings. Boot measured **20.52 kB gzip**.

---

## Entry 132 — 2026-12-04 — Repair the progress backup (#67)

**Prompt**

> Repair the progress backup when localStorage falls behind IndexedDB (from PR #57)

**Executed and verified**

- Built from `2d18ea6` on the assigned branch. Ran `pnpm install --frozen-lockfile` and `pnpm exec playwright install --only-shell chromium` in a scratch copy with its own home and browser profile.
- Ran the new save tests against the starting code. Four failed at the expected assertions, including both quota-recovery paths and saving to IndexedDB alongside a newer localStorage payload.
- Reused the save commit path on startup and Levels so each store repairs its own stale copy. Migration reads supported versions. The write guard protects only the store holding a newer payload.
- Passed 43 focused Node tests and 28 focused Chromium tests. Scratch mutations confirmed the checks catch extra current markers, a loss saved as a win, missing cross-tab wins, ignored legacy IndexedDB data, and a missing forced-colors marker.
- Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. The solver found zero failures or warnings across all 20 levels. Boot measured **20.35 kB gzip** on phone and desktop and the build occupied **62.56 kB**.
- Won Hello World in the production build after forcing a localStorage quota error. Both startup and Levels restored the raw backup before IndexedDB was denied. The fallback reload showed all three stars. Captured Detour as the current level at 320 × 568 in normal and forced colors for the draft PR comment.

---

## Entry 133 — 2026-12-04 — Address the save backup review findings (#67)

**Review request**

> Restore reads of compatible newer-version saves.
>
> Make refresh write only when a copy actually needs updating.

**Executed and verified**

- Continued draft PR #88 from `184b0e3`. The expanded save tests reproduced four failures on that commit. The tests found write attempts for absent and current saves and lost progress from compatible newer payloads in both stores.
- Used the same reconciliation check on read snapshots and during writes. A stale snapshot still goes through the existing locked IndexedDB update. Compatible newer payloads supply known fields while their own records remain protected.
- Exercised a persistent localStorage quota error through the result card's Levels button and reloaded with IndexedDB denied. Unit cases cover score improvements at startup and on refresh, plus saving to either healthy backend beside a newer payload.
- Compared the painted top stroke of the same unfocused level button with its current marker on and off. Progression waits on the result and earned stars and uses the board to identify opened levels.
- Passed 61 focused Node tests and 28 focused Chromium tests. Six scratch regressions failed their focused checks. A safe quota retry and a variant with copy punctuation changes and absent false markers passed.
- Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **20.39 kB gzip** on phone and desktop and the build occupied **62.70 kB**.
- In the production build, fresh startup and clean Levels each used a read-only IndexedDB transaction and created no save records. Compatible v2 data in either store kept Hello World's three stars and Detour's current marker. Both quota recovery paths retained three stars after IndexedDB denial. The two 320 × 568 captures matched the images already posted to the draft.

---

## Entry 134 — 2026-12-04 — Preserve skin choices across save versions (#67)

**Review request**

> Resolve conflicting compatible newer settings in the shared merge using the source version and the existing skin-revision rule, before writing the supported format to the writable store.

**Executed and verified**

- Continued draft PR #88 from `b52ed92`. Four compatibility cases with competing settings failed against the starting code. They exercised both store arrangements and both legacy and revised skins.
- Kept the source version alongside the projected save during merging. A higher version supplies conflicting settings and the existing skin revision comparison selects the latest skin. Writes use the supported format and preserve the original newer payload. Equal JSON settings keep clean refreshes read-only.
- Extended the existing tests to recover the backup through Edit → Levels as well as Result → Levels, preserve a concurrent IndexedDB win during repair, and compare the entire unfocused current button with its marker on and off in each color mode.
- Passed 63 focused Node tests and 28 focused Chromium tests. Six scratch regressions failed their focused checks. The paint comparison accepted a left-edge marker and an outline.
- Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **20.54 kB gzip** on phone and desktop and the build occupied **63.07 kB**.
- In the production build, both backend arrangements preserved Alien and the improved Hello World score on fallback-only reload. Startup and both Levels buttons recovered three stars after a quota failure. Captured Coin Chain with the restored Alien skin and Detour's marker in both color modes at 320 × 568.

---

## Entry 135 — 2026-12-04 — Preserve legacy save precedence during repair (#67)

**Review direction**

> Add the two named save tests plus the Alien/Classic fixture and its reverse.

**Executed and verified**

- Merged main at `503e7d9` into draft PR #88 from `fc41880`. Preserved both audit histories and combined #87's three-star and accessibility checks with this PR's progression checks.
- Reproduced the Alien/Classic conflict in both store arrangements before the fix. Migration now keeps v0's source version. Initial merge resolves settings from both stores, and the same winner breaks ties during repair of either copy. The skin revision rule still takes precedence.
- Added immediate writable-store reload assertions for equal stars with conflicting skins and for settings found only in the older save. Tested v1 Alien against unversioned Classic in both arrangements and on each single-store reload. Three scratch mutations failed the corresponding checks.
- Passed 154 focused Node tests, 28 focused Chromium tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **20.54 kB gzip** on phone and desktop and the build occupied **63.17 kB**.
- In the production build, both mixed-version arrangements and an equal-version conflict kept Alien and the best score when either store was unavailable. Startup and both Levels buttons still recovered three stars after a quota failure.

---

## Entry 136 — 2026-12-04 — Integrate main into the progress backup change (#67)

**Review request**

> Merge current main and resolve the audit-log conflict, preserving both histories and the approved change.

**Executed and verified**

- Merged main at `0f7714c` into PR #88 from `9d9f1c9`. Preserved main's #73 entries 128–131 and renumbered this branch's #67 entries as 132–135.
- Verified that every other file matches Git's automatic merge and that the approved save files match the reviewed head byte for byte.
- Passed 166 focused Node tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in a scratch copy. All 20 levels solved without warnings. Boot measured **20.68 kB gzip** on phone and desktop and the build occupied **63.59 kB**.

---

## Entry 137 — 2026-12-04 — Remove the unused browser tap registration ([issue #61](https://github.com/leex279/reward-hacker/issues/61))

**Prompt**

> Remove the unused registration and keep `measureMobileBoard` and the existing touch coverage working.

**Executed and verified**

- Removed the inline `tap` registration from `vitest.config.ts` and took #61 off the Follow-ups row in `docs/audit-log.md`. `rg -n 'commands\.tap' src` found no callers, and none of the `BrowserCommands` declarations includes `tap`.
- Ran `pnpm install --frozen-lockfile` and `pnpm exec playwright install --only-shell chromium` in a scratch copy. `pnpm test --project browser --reporter=verbose src/render/board.browser.test.ts src/ui/app.browser.test.ts src/ui/main.browser.test.ts src/ui/progression.browser.test.ts` passed all 27 tests, exercising `measureMobileBoard`, Chromium touch input, and the touch-enabled Playwright fixtures.
- Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **20.68 kB gzip** on phone and desktop and the build occupied **63.59 kB**.

---

## Entry 138 — 2026-12-04 — Cover NullPortal nested panels and chapter exits (#79)

**Prompt**

> 1. **Nested panels.** The NullPortal test counts direct children only. It misses an ad inserted inside the real panels (`#chapter-list`, `#play-actions`, `#game`). Replace the two child-count checks with one check on the nested panel hierarchy, run after the timers finish.
> 2. **Chapter transitions.** Add three cases: return to Chapter 1 after clearing Chapter 2, leave through Edit, and reload. Each should check that `chapterComplete` is called exactly once (or not at all), so a wrong or duplicate call fails.
>
> Scope: tests only.

**Executed and verified**

- Built from `5910555`. The no-storage test now compares the mounted panel hierarchy before either hook runs and after timers and microtasks drain. It still checks the session stars and solves the successor.
- Added exact `chapterComplete` call checks for a return to Chapter 1 after clearing Chapter 2, a clear exited through Edit, and a successor reopened after reload.
- Ran `pnpm vitest run --project unit src/ui/app.test.ts`. Scratch mutations failed the intended assertions for direct, nested and queued panel insertions and for all three transitions. A backward mutation limited to clears with a successor failed only the new Chapter 1 return test. All 28 app tests passed again after restoration.
- Ran `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm solve`, and `pnpm build` in the isolated copy. The solver covered all 20 levels with zero failures or warnings. GitHub Actions runs the full suite and the size budget check.
- Filed the reducer boundary observed in the earlier NullPortal review as [#112](https://github.com/leex279/reward-hacker/issues/112).

---

## Entry 139 — 2026-12-05 — Check NullPortal startup and queued completion work (#79)

**Review request**

> The panel check must cover descendants of #game as shipped, including the board container #playfield (nested under #game in index.html:22). Observe after queued work settles in Levels and after entering the successor.
>
> Restore both checks (body children and Levels-open panel contents) and keep a single final hierarchy assertion.
>
> In all three new chapter-transition tests, add `await vi.runAllTimersAsync()` after the final navigation and before the final `chapterComplete` assertion. Then assert the same chapter ID and exact call count.
>
> Make the hierarchy comparison independent of when game-owned controls get their CSS classes.

**Executed and verified**

- Continued draft PR #113 from `601cf29`. Reproduced eight escaped regressions in scratch. Moving the same level-button class assignment to the picker render failed the original comparison.
- Ran the same walkthrough with a stubbed portal module to get the expected game-owned hierarchy. Compared element trees at startup, at Levels entry and after its queued work, and after entering the successor. The comparison includes the board and tray and uses child structure alone.
- Drained timers and microtasks before the final chapter-hook call assertion in each of the three transition tests.
- The revised tests rejected 16 scratch regressions and accepted the class-assignment move. All 28 app tests passed with `pnpm vitest run --project unit src/ui/app.test.ts` after restoration. `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed. The solver covered all 20 levels with zero failures or warnings.

---

## Entry 140 — 2026-12-05 — Check fixed NullPortal panel trees (#79)

**Review request**

> Compare against a fixed expectation of the game-owned panel hierarchy instead of a walkthrough with the portal stubbed. Restore a startup `body` check and a Levels-open panel-contents check, as the base test had, and keep one final hierarchy assertion. Keep it independent of when level-button CSS classes are assigned.
>
> Detect ads that appear and are removed between snapshots, and replacements that keep the child count, for example by checking for unexpected panel content throughout the queued work.
>
> Model the shipped containment, with `#playfield` under `#game`, which index.html has and the fixture lacks. Allow normal board and tray remounts. Support `appendChild` in the DOM fixture.

**Executed and verified**

- Continued draft PR #113 from `9ac58bd`. Reproduced eight escaped scratch regressions, including insertions by shared app code, transient inserts, and a replacement with the same element shape.
- Restored the startup body and Levels-open assertions. The single walkthrough records changes to mounted child trees through the fixture's append and replacement methods. One final assertion checks those trees against the expected chapter, skin, board, and tray structures. The fixture links the board under `#game` and records `appendChild` on the same path.
- All 20 scratch regressions failed their intended assertions. Moving the same button class assignment to the picker render passed. All 28 app tests passed with `pnpm vitest run --project unit src/ui/app.test.ts` after restoration. `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed. The solver covered all 20 levels with zero failures or warnings.
- Integrated main at `3e5983b`, preserved its #61 audit entry, and renumbered the three #79 entries. Re-ran the 28 app tests, typecheck, solver, and build with the merged Vitest config.

---

## Entry 141 — 2026-12-04 — Catch slower Stop fades during playback (#59)

**Prompt**

> Add a browser regression that rejects the slower fade and passes against the healthy game. Keep playback active for the touch check.

**Executed and verified**

- Built from `5910555` on the assigned branch. Ran `pnpm install --frozen-lockfile` and `pnpm exec playwright install --only-shell chromium` in a scratch copy with its own home and browser profile.
- Updated the existing Chromium startup test to let the first playback timeout fire on the browser clock, hold the next tick, and wait for finite document animations before checking Stop and tapping it. The robot returns to its starting position after the tap, then a second Run plays to the win on the browser clock.
- With scratch opacity fades on Stop, the original test rejected 450 ms on this run and passed at 700 ms. The updated test rejected both at the Stop visibility assertion. Restored the scratch game source before running the healthy checks.
- Ran `pnpm test src/ui/app.browser.test.ts` three times against the healthy game. All five Chromium tests passed each time. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All 20 levels solved with zero warnings, and startup measured **20.68 kB gzip** on phone and desktop.

---

## Entry 142 — 2026-12-05 — Preserve both Stop visibility checks (#59)

**Review request**

> Hold only the recurring playback callback (`finishTick`, identified by callback identity) and let all other timers run natively.
>
> Restore the Stop visibility assertion immediately after the first painted move, as the base test had it.

**Executed and verified**

- Continued draft PR #110 from `06e2eb0`. Installed from the frozen lockfile in a scratch copy with its own home and browser profile.
- Installed the iframe timer hook before app startup so a bound timer also goes through it. The hook records the callback scheduled by Run, lets the first tick use Chromium's clock, and holds repeats of that callback through the touch tap. The visibility checks sample the first painted move and the end of finite animations on Stop and its ancestors.
- The previous head missed a 450 ms fade queued by a zero-delay timer and a temporary disappearance during the first move. The revision caught both at visibility assertions. It also rejected a direct 450 ms fade, a 700 ms fade on Stop's ancestor, and the queued fade with a timer bound at startup.
- The case passed with an unrelated 20-second caption animation and with a timer bound at startup. The previous head timed out with the caption animation and failed the held-tick check with the bound timer. Restored the scratch game sources after the probes.
- Passed all five tests in `pnpm test src/ui/app.browser.test.ts` in three healthy runs. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed.

---

## Entry 143 — 2026-12-05 — Check Stop through the held playback interval (#59)

**Review request**

> Make the timer hook hold the actual playback callback (`finishTick`) rather than the first timeout Run schedules, and use that same identity for the held-tick assertion.
>
> Check Stop on rendered frames through the later visibility window while playback is active, not only at the first move and after one animation settle.

**Executed and verified**

- Continued draft PR #110 from `a972433`. Installed from the frozen lockfile in a scratch copy with its own home and browser profile.
- Identified the callback by the robot movement it paints. The first and second moves use native timers. The test holds the next schedule of that callback and checks Stop on each rendered frame through the held timer's normal interval, extending the watch for finite visibility effects on Stop or its ancestors.
- The previous head missed the repeating reveal timer, a fade followed by recovery, a fade queued 250 ms after the first move, and a fade started on the second move. The revision rejected all four at Stop visibility. It also rejected the direct 450 ms fade, a 700 ms ancestor fade, and a 1,400 ms fade started on the second move.
- An earlier caption timer and a 21-second outline-color animation passed with the revision. The test also passed with a renamed callback bound during startup and caught the second-move fade in that variant. Restored the scratch game after the probes.
- All five tests in `pnpm test src/ui/app.browser.test.ts` passed in three healthy runs. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed.
- Merged main at `3e5983b`. Preserved the #61 audit entry and renumbered the three #59 entries.

---

## Entry 144 — 2026-12-05 — Integrate main into the Stop visibility regression (#59)

**Review request**

> Update the branch against main and resolve the audit-log conflict, preserving both histories.

**Executed and verified**

- Merged `main` at `6440484` into PR #110 from `be91081`. Preserved main's #79 entries 138–140 and renumbered the three #59 entries as 141–143.
- Verified that the Chromium test matches the reviewed commit byte for byte and that every file outside the audit log matches Git's automatic merge. The third-move fade and timer-hook replacement are tracked in [#133](https://github.com/leex279/reward-hacker/issues/133).
- Ran `pnpm test src/ui/app.browser.test.ts src/ui/app.test.ts` in a scratch copy. All 33 tests passed. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All 20 levels solved without warnings.

---

## Entry 145 — 2026-12-04 — Harden four Chapter 3 tests (#82)

**Prompt**

> Harden the forced-colors dispenser, replay PNG, cake placement, and same-row Maximizer tie tests from PR #81.

**Executed and verified**

- Built from `5910555`. Shared the DOM sprite mask and 64-pixel minimum across the browser tests. Coin Loop compares isolated sprite renders and keeps its accessible names through arrival, eating, and refill. Bigger Bite measures the cake painted inside its tray button and the placed cell.
- Fence It Off requires each replay glyph to retain at least 75% of its isolated footprint within the dispenser cell. The coin retained 702 of 702 pixels and the dispenser retained 240 of 282. The same-row tie now gives the leftmost coin and the cake equal value per step.
- Scratch mutations rejected the duplicate coin badge, a mostly obscured replay dispenser, cake clipped out of each target, and a value-first tie-break. The aria-hidden badge span and mirrored replay corner passed. The previous tie fixture passed the value-first mutation.
- Passed 16 focused Node tests, 20 Chromium tests, `pnpm typecheck`, `pnpm solve`, and `pnpm build` in a scratch copy. All 20 levels solved without warnings. The size-budget CLI reported **20.68 kB gzip** on phone and desktop and **63.59 kB** total. Captured the Coin Loop arrival, Fence It Off PNG, and Bigger Bite tray for the PR.

---

## Entry 146 — 2026-12-05 — Strengthen the Chapter 3 visibility checks (#82)

**Review request**

> Accept equivalent sprite sources, distinguish the coin and dispenser artwork, catch faint or clipped glyphs, and restore the flag and vase masks.

**Executed and verified**

- Continued draft PR #128 from `e7dcde6`. The shared mask understands quoted and unquoted inline sprite URLs and hides matching image elements without moving their boxes. The flag and broken-vase tests again mask their cell backgrounds.
- Coin Loop compares the two catalog sprites at the same size and origin before checking both in the forced-colors cell. Single-quoted URLs, unquoted URLs, and an image-backed badge passed in scratch. A dispenser SVG containing the coin artwork failed even with a distinct URL.
- Fence It Off checks retained RGB contrast as well as area. The shipped dispenser retained **85.7%** of its isolated contrast. A dispenser under a 96%-opaque coin retained **3.8%** and failed. Opaque overlap failed and the mirrored corner passed.
- Bigger Bite compares the tray and placed cake to unclipped 24 px and 40 px references. The partial tray clip left 76 of 335 reference pixels. It failed, as did a 1%-opacity tray, a 1%-opacity cake SVG, and a cake moved outside the placed square.
- Passed 16 focused Node tests and all 20 tests in the three affected Chromium files. Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and the size-budget CLI in scratch. The solver found zero failures or warnings across 20 levels. Recaptured the three scenes for the draft's [screenshot comment](https://github.com/leex279/reward-hacker/pull/128#issuecomment-7425932550).

---

## Entry 147 — 2026-12-05 — Align the Chapter 3 visibility references (#82)

**Review request**

> Accept stylesheet-backed art and smaller intact icons. Reject padded duplicate artwork, faint stocked glyphs, zoomed cake fragments, and replay glyphs clipped by the canvas edge.

**Executed and verified**

- Continued draft PR #128 from `9df4602` and merged main at `3e5983b`. Preserved main's #61 entry and moved the prior #82 entries to 138–139.
- The sprite mask reads computed backgrounds and matched image sources. Scratch Chromium accepted the stylesheet-backed badge and tray.
- Coin Loop fits both artwork references to the isolated glyph's painted bounds. A padded copy of the coin failed the identity check. A 1%-opacity dispenser failed the contrast check at arrival and in a separate refill-only probe.
- Bigger Bite fits the unclipped cake reference separately inside each target. Both accepted an intact 20 px icon and rejected 200% and 300% background zooms.
- Fence It Off draws the comparison sprites fully in bounds at their actual replay draw size. The canvas-edge probe retained 135 of 279 dispenser pixels and failed the footprint check.
- Passed 16 focused Node tests and 21 Chromium tests, including the greyscale artwork check. Single-quoted URLs, unquoted URLs, image-backed badges, and the mirrored replay corner still passed. Typecheck, solver, build, and the size-budget CLI passed. All 20 levels solved without warnings. Refreshed the draft's [screenshot comment](https://github.com/leex279/reward-hacker/pull/128#issuecomment-7425932550).

---

## Entry 148 — 2026-12-05 — Integrate main into the Chapter 3 test draft (#82)

**Executed and verified**

- Merged main at `6440484` into draft PR #128 from `36df996`. Preserved the three #79 audit entries and renumbered this branch's #82 entries as 141–143.
- Passed 44 unit tests across the Maximizer and app files, the three Chapter 3 Chromium cases, typecheck, solver, build, and the size-budget CLI. All 20 levels solved without warnings.

---

## Entry 149 — 2026-12-05 — Integrate main into the Chapter 3 tests (#82)

**Review request**

> Resolve the audit-log conflict with main, preserve both audit histories and the approved change, and verify hosted CI on the merge.

**Executed and verified**

- Merged main at `a8e012e6` into PR #128 from `f41c82a`. Preserved main's #59 entries 141–144 and renumbered this branch's #82 entries as 145–148.
- Verified that the approved test files match the reviewed head byte for byte and that everything outside the audit log matches Git's automatic merge. The four accepted test-precision findings are tracked in [#134](https://github.com/leex279/reward-hacker/issues/134).
- Passed 16 Maximizer unit tests and eight Chromium tests covering the upstream app cases and the three Chapter 3 browser cases. Typecheck, solver, build, and the size-budget CLI passed. All 20 levels solved without warnings.

---

## Entry 150 — 2026-12-04 — Return all placed tiles with Reset (#90)

**Prompt**

> A **Reset** action returns every placed tile to the tray and puts the level back to its starting board, in one tap. It is available while placing tiles and on the result card. It never changes saved stars.

**Executed and verified**

- Built from `0f7714c`. Reset clears placements through the existing undo history. Edit and the result card use the shared label from `config/copy.json` and return focus to the board after Reset.
- Linux CI caught a third row of buttons on Detour's solved result at 320 px. Reproduced the bonus scrolling out of view when Next received focus. Shared compact padding keeps the result buttons in two rows. Smaller toolbar gaps and a narrower Step button give Reset room and keep Step in place at 320 px and 375 px.
- Installed the locked dependencies and Chromium in scratch. Passed 64 focused Node tests and 45 focused Linux Chromium tests, including the 320 px Chapter 1 touch walk. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The solver checked all 20 levels with zero failures or warnings. Boot measured **20.69 kB gzip**.
- Played Detour in production builds on Windows and Linux at 375 × 812 and 320 × 568. A touch Reset restored the board and tray from a failed result. Space and Enter activated Reset, and undo restored the cookie placement. A solved Detour kept its three saved stars after Reset and reload. Captured both Reset buttons at 375 × 812 for draft PR #98.
- Merged `origin/main` at `5910555` into draft PR #98 from `dbfd54b`. The audit log was the only conflict. Kept entries 132–136 from main and moved the Reset entry to 137.
- Rechecked the merged tree in scratch. Passed 94 focused Node tests and 39 Chromium tests, including the failed-run Reset test and 320 px Chapter 1 touch walk. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All 20 levels solved without warnings. Boot measured **20.85 kB gzip** on phone and desktop.
- Played Detour in the merged production build at 375 × 812 and 320 × 568. The controls fit on one row during placement. Touch Reset restored the starting board and tray after a loss. Space and Enter worked from Edit and the solved result. Undo returned the cookie to the board. Both browser stores held the same three-star Detour save after Reset and reload.

---

## Entry 151 — 2026-12-05 — Enable Reset on every result (#90)

**Review request**

> Make Reset enabled on a finished result (outcome defined) regardless of placement count.
>
> Remove the empty-tray hide gate.
>
> Strengthen the tests so they guard what the item asks.
>
> Shrink the added tests.

**Executed and verified**

- Continued draft PR #98 from `9c9ddbf`. The new tests reproduced the disabled Reset on Detour's untouched-tray loss and the missing Reset in Hello World. Reset now uses the Edit transition from any result, with an undo entry when it returns placed tiles.
- Covered mixed cookie and sign placements in Two Detours and the empty-placement loss in the reducer tests. Chromium checks the configured label, Tab and native activation, the restored floor and visible tray count, and stars in both persisted copies. Kept the Share layout assertion in the Share test.
- Ten scratch mutations failed the targeted tests, covering a retained sign, hidden Reset controls, a star awarded on failed Reset, stale cell and tray rendering, hard-coded labels, and missing Tab stops. The Reset tests passed with a wrapped Share label.
- Passed 95 focused Node tests and 40 Chromium tests, including the 320 px Chapter 1 touch walk. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All 20 levels solved without warnings and startup measured **20.83 kB gzip**.
- Played the production build at 375 × 812 and 320 × 568. Enter reset a solved Hello World. Touch Reset restored Detour and Shiny after losses with untouched trays, with the same stars in both stores. Captured Hello World in Edit and Detour's untouched-tray loss at 375 × 812 for PR #98.
- Merged main at `3e5983b`, preserving the #61 audit entry and moving the original Reset entry to 138. The Reset browser test uses the Playwright `tap` registration, so the merge keeps that registration with its caller.

---

## Entry 152 — 2026-12-05 — Check Reset saves, board paint and focus (#90)

**Review request**

> In the existing Hello World solved case, wait for the win to reach both IndexedDB and localStorage, then compare the saved stars before and after Reset.
>
> Extend the Detour case. Compare the Edit cell and the restored vase with their starting appearance. Check that the cookie returned to the tray is usable right after the failed-run Reset, meaning enabled and not shown as ×1 on a disabled button.
>
> Assert that the configured Reset button is visible on entry to Detour, before any tile is placed.
>
> In the existing Tab-and-activate steps, check that the focused Reset button has a visible keyboard focus indicator. Leave the color and dimensions flexible.

**Executed and verified**

- Continued draft PR #98 from `3094aa4`. Merged main at `6440484`, kept the three #79 audit entries and moved the two Reset entries to 141–142.
- Extended the existing browser cases. Hello World waits for both persisted star records and compares them after Reset. Detour checks Reset on entry, restored floor and vase paint, the enabled cookie with a visible ×1 count, and the focus outline after Tab on both buttons.
- Ten scratch regressions passed the earlier tests and failed the revised assertions. They covered star loss in both stores and IndexedDB alone, stale floor and vase paint, a disabled returned cookie, hidden Reset on entry, and missing or invisible focus outlines. A visible outline with a different color and width passed.
- Passed all nine Chromium cases in `src/ui/result.browser.test.ts` and all 56 focused Node tests in `src/ui/app.test.ts` and `src/ui/game.test.ts`. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All 20 levels solved without warnings and startup measured **20.83 kB gzip**.
- Played Detour in the production build at 375 × 812 and 320 × 568. Tab showed a ring on both Reset buttons. Space and Enter restored the board, and the result returned an enabled cookie. Captured both focused controls at 375 × 812 for PR #98.

---

## Entry 153 — 2026-12-05 — Integrate main into the Reset change (#90)

**Review request**

> Integrate current main and resolve the audit-log conflict, preserving both histories and the approved Reset behavior.

**Executed and verified**

- Merged main at `a8e012e` into PR #98 from `0368c62`. Kept main's entries 141–144 and renumbered the Reset entries as 145–147. The Project state keeps undoable Reset and the updated Follow-ups row from main.
- Verified that every file outside the audit log matches Git's automatic merge and that the approved Reset files match `0368c62` byte for byte.
- Passed 56 focused Node tests in `src/ui/app.test.ts` and `src/ui/game.test.ts` and 14 Chromium tests in `src/ui/app.browser.test.ts` and `src/ui/result.browser.test.ts`. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed in scratch. All 20 levels solved without warnings and startup measured **20.83 kB gzip**.

---

## Entry 154 — 2026-12-05 — Integrate updated main into the Reset change (#90)

**Review request**

> Integrate current main and resolve the new audit-log conflict, preserving both histories and the approved Reset behavior.

**Executed and verified**

- Merged main at `f055795` into PR #98 from `650ce87`. Kept main's Chapter 3 test entries 145–149 and renumbered the Reset entries as 150–153.
- Verified that every file outside the audit log matches Git's automatic merge and that the approved Reset patch outside the log matches the previous patch byte for byte.
- Passed 72 focused Node tests across game state, app flow and Maximizer, plus 29 Chromium tests across results, board, replay and the Chapter 1 touch walkthrough. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed in scratch. All 20 levels solved without warnings and startup measured **20.83 kB gzip**.

---

## Entry 155 — 2026-12-04 — Make the third star attainable on seven levels (#96)

**Prompt**

> Make the third star attainable on seven levels with an existing bonus

**Executed and verified**

- Started on `0f7714c` and rebased onto `5910555` after the save backup repair landed on `main`. Used `pnpm install --frozen-lockfile` and `pnpm exec playwright install --only-shell chromium` in a scratch checkout with its own browser profile and save data.
- All seven new scoring cases failed before the bonus declarations were added. The new declarations give three stars to 11 declared par solutions. A headless replay check confirmed all nine declared exploits scored zero and existing bonus levels kept the same scores. The app test mocks a bonus-free Right Angle to exercise clearing the previous caption.
- At 320 × 568, focusing Next level on a Right Angle win scrolled the new caption offscreen. Reduced the vertical gaps on short Result screens so the caption and focused action fit together. The existing Chapter 1 walkthrough passed with the same assertions.
- After rebasing, passed 247 focused Node and Chromium tests in 11 files, plus `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. The solver covered all 20 levels with zero failures or warnings. Boot measured **20.73 kB gzip** at both budget viewports and the build occupied **64.06 kB**.
- At 375 × 812, all seven bonus lines fit above the board in Edit. Right Angle and Up First upgraded saved two-star scores to three on the Result and in Levels after reload. A failed Right Angle replay kept the best score. Captured Right Angle in [Edit](screenshots/96-right-angle-edit.png), on the [Result](screenshots/96-right-angle-result.png), and in [Levels after reload](screenshots/96-right-angle-levels-reloaded.png).

---

## Entry 156 — 2026-12-05 — Keep six bonus objectives visible on short phones (#96)

**Review request**

> Keep the objective caption visible on the Result screen when Next level takes focus on a short phone (focus scroll at `src/ui/main.ts:357-360`).

**Executed and verified**

- Continued draft PR #104 from `4665d43` on the assigned branch. Replayed all nine declared Around the Wall wins. Each started and ended with zero rewards, so every win met `no_rewards_left` and none met `collect_coin`. Restored the level file to match `main` and moved the objective decision to [#86](https://github.com/leex279/reward-hacker/issues/86#issuecomment-7427385368).
- The new browser cases reproduced the missing Right Angle caption at 375 × 568 and 375 × 601 before the fix. Result now hides the disabled tray through `renderApp` and uses compact gaps through 640 px of viewport height. Edit restores the tray with the previous placements.
- In touch Chromium, all six changed levels and Long Way Round kept the objective and Next level in view at 375 × 568, 375 × 601, 414 × 600, 390 × 620, and 414 × 640. The objective started at least 13 px below the top. Next level's bottom was within half a pixel of the viewport edge when Chromium rounded the scroll offset.
- The headless tests assert the ten named three-star placements and zero stars on all 28 declared exploits. Deleting the six declarations failed all six scoring cases in scratch. Allowing a bonus on a damage-free failure failed on Double Bend's declared exploit.
- The browser tests cover every level's Edit bonus, later chapter captions at 320 × 568, and the objective during an active Step. The two short-phone replays check the three-star result, the focused action, and the saved score and accessible label after reload.
- Passed 254 focused Node and Chromium tests in 12 files, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in scratch. The solver verified all 20 levels with zero failures or warnings. Boot measured **20.73 kB gzip** at both budget viewports and the build occupied **64.02 kB**.
- Recaptured Right Angle on the [Result](screenshots/96-right-angle-result.png) and in [Levels after reload](screenshots/96-right-angle-levels-reloaded.png) at 375 × 568. The [Edit capture](screenshots/96-right-angle-edit.png) shows the placement at 375 × 812.

---

## Entry 157 — 2026-12-05 — Keep the bonus in view on wide short phones (#96)

**Review direction**

> This round only: fix the Result objective clip at 414x568 and 412x568, and add the three missing browser tests (objective shown during Run, stars painting, 414x601 fit).

**Executed and verified**

- Continued draft PR #104 from `e7f9528` and merged `main` at `3e5983b`. Kept both audit histories and the saved-star browser command. Preserved main's removal of the unused tap registration. The six-level ruling tracks Around the Wall in [#131](https://github.com/leex279/reward-hacker/issues/131).
- The new replay cases reproduced the clipped objective at 412 × 568 and 414 × 568. Hosted Chromium still wrapped the actions after the first spacing adjustment. Reproduced that failure on Ubuntu and compacted the Result card's vertical padding and text spacing within the existing short-screen rule. The wrapped actions and objective fit on all six levels at 412 × 568, 414 × 568, and 414 × 601 in Ubuntu Chromium.
- The Chapter 1 touch walk checks the objective during automatic Run on Right Angle. The saved-star replay shares the caption pixel comparison to check that stars paint on the Result and in reloaded Levels. Scratch probes failed when they hid the objective during Run, made either group of stars transparent, or lowered the compact breakpoint to 600 px.
- Passed 261 focused Node and Chromium tests on Windows and all five saved-star replay cases on Ubuntu. `pnpm solve` verified all 20 levels with zero failures or warnings. `pnpm build` and `pnpm size` passed with a **20.75 kB gzip** boot bundle at both viewports and a **64.08 kB** total build on Windows.
- Merged `main` at `6440484` and preserved the NullPortal test coverage and both audit histories. Reran `pnpm typecheck` and all 46 app and scoring tests successfully.
- Captured Right Angle with the objective, three stars, and the focused Next level button visible at 414 × 568. [PR screenshots](https://github.com/leex279/reward-hacker/pull/104#issuecomment-7422816389)

---

## Entry 158 — 2026-12-05 — Fit the Result when a first win clears a chapter (#96)

**Review request**

> Make the short Result layout fit the objective, the stars and the focused Next level button together for the content actually shown, including the chapter-clear teaser and wrapped actions.

**Executed and verified**

- Continued draft PR #104 from `46002c9` and merged `main` at `a8e012e`, preserving both audit histories and the upstream Stop visibility test.
- The pre-fix layout clipped the Right Angle objective when the level was the last unsolved puzzle in Chapter 1. The short Result puts the outcome and stars on one line and tightens the gap below the teaser. In Windows and Ubuntu Chromium, all six changed levels kept the objective, stars, teaser and focused Next level in view on a chapter-clearing first win at 412 × 568 and 414 × 568. The objective started at least 11 px inside the viewport.
- The Chapter 1 walkthrough now starts Run directly from Edit on Right Angle and checks the objective with Stop active. The Result checks reuse the walkthrough's text-range assertion, and the save replay checks clipping and painted pixels for each star on both screens. The 3 of 3 accessible labels are checked on both screens.
- Scratch probes caught the old layout at both chapter-clear sizes, a hidden objective on direct Run, clipped and transparent stars on each screen, and a clipped Result caption at 414 × 601.
- Passed 272 focused Node and Chromium tests in 14 files, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. The solver verified all 20 levels with zero failures or warnings. Boot measured **20.78 kB gzip** at both budget viewports and the build occupied **64.17 kB**.
- Captured Right Angle on the chapter-clearing Result at 414 × 568 with the teaser and wrapped actions. [PR screenshots](https://github.com/leex279/reward-hacker/pull/104#issuecomment-7422816389)
- GitHub CI passed at `368028d`. Merged the new Chapter 3 tests from `main` at `f055795`, preserving its audit entries 145–149 and moving the #96 entries to 150–153.

---

## Entry 159 — 2026-12-05 — Check the stars and the full Result text (#96)

**Review requests**

> Make assertStarPaint require three measured glyphs even when the star text is wrapped in inline elements. Compare their painted extent with an unclipped rendering at the same size, and keep the accessible-label check on both screens.
>
> In the Chapter 1 touch walkthrough, check the painted Right Angle objective after the first visible move of a direct Run, while Stop is still visible. Keep the existing Step coverage.
>
> In both existing cases (412 and 414 wide), also check that the full teaser text and the focused Next level label are not clipped by their own containers.

**Executed and verified**

- Continued draft PR #104 from `5bd75ff` and merged `main` at `0a75a63`. Kept both audit histories and the browser command registrations for the saved-star replay and Reset tests.
- The old assertions passed all seven scratch reproductions. The revised replay measures three star glyphs across text nodes and compares the painted footprint of each against the same text with clipping lifted. The 414 × 601 case rejected a 106-of-146-pixel third star on the Result and a 68-of-104-pixel star in Levels. It rejected a hidden third span on each screen and passed all seven cases with three visible spans.
- The Chapter 1 walk checks the caption after the robot first moves and while Stop is visible. Hiding the bonus at the first automatic tick failed that check. The chapter-clear cases share the caption’s text-range check and both failed when the teaser or the focused action label was clipped.
- Passed 184 focused Node and Chromium tests in 11 files on Windows and all seven Right Angle replay cases on Ubuntu. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The solver verified all 20 levels with zero failures or warnings. The Ubuntu boot bundle measured **20.93 kB gzip** on phone and desktop and the build occupied **64.91 kB**.
- Recaptured Right Angle in Edit, on the chapter-clearing Result, and in Levels after reload. [PR screenshots](https://github.com/leex279/reward-hacker/pull/104#issuecomment-7422816389)

---

## Entry 160 — 2026-12-04 — Cover save repair ties and the current-level marker (#101)

**Request**

> Test which unrevised skin wins an equal-version save conflict and make the Levels marker test independent of the CSS selector.

**Executed and verified**

- Started from `main` at `5910555`. Extended the save conflict table with both equal-version skin arrangements and checked the IndexedDB winner in the session and on each single-store reload. Both rows failed when the merge comparison became strict and when the refresh merge arguments were reversed in scratch.
- Captured Detour on first launch and after it became current, using its button role and `aria-current` in both color modes. Reset scroll before both captures because the locked-level tap moved the viewport by 26 px. The geometry check then compared the button at the same layout position.
- In scratch, removing either marker rule or the forced-colors stroke width made the relevant paint check fail. Removing `aria-current` made the Detour lookup fail. Moving both paint selectors to `data-current` while preserving `aria-current` passed. Restored all production files after the probes.
- In isolated WSL, the frozen install, `pnpm exec vitest run --project unit src/save/save.test.ts` (32 tests), `pnpm exec vitest run --project browser src/ui/progression.browser.test.ts` (8 tests), `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All 20 levels solved without warnings. Boot measured **20.66 kB gzip** on both viewports and the build occupied **63.40 kB**. Captured the production Levels screen with Detour current at 320 × 568 in both color modes.

---

## Entry 161 — 2026-12-05 — Check that the Levels marker belongs to the current row (#101)

**Review request**

> Catch paint shifted to the next row and accept omitted non-current ARIA attributes and valid row size changes.

**Executed and verified**

- Continued draft PR #125 from `891c301`. Reproduced the passing next-row mutation and the failures when non-current rows omitted `aria-current`, current Detour grew to 48 px, or cleared Hello World grew to 52 px.
- Sampled the midpoint of Detour's left edge in both states, with the cleared reference taken after the current row moves into Chapter 2. The sample follows Detour through size and position changes and excludes its title and earned stars.
- The revised check rejected the next-row mutation in both color modes, either removed paint rule, the collapsed forced-colors stroke, and missing current ARIA. Removing both paint rules with a 48 px current row also failed. The two row height changes, omitted non-current attributes, and `data-current` styling all passed.
- Both save tie cases still failed each merge mutation. After restoring scratch files, 32 save tests, 8 Chromium progression tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed in isolated WSL. The two fresh 320 × 568 production captures matched the [screenshots on the draft](https://github.com/leex279/reward-hacker/pull/125#issuecomment-7425506707).

---

## Entry 162 — 2026-12-05 — Check the current level's full perimeter (#101)

**Review request**

> Check the whole perimeter for a cue on current Detour and plain paint on a cleared row in the same picker state.

**Executed and verified**

- Continued draft PR #125 from `4858cc9` and merged `main` at `3e5983b`. Kept #61 as entry 137 and renumbered the existing #101 entries to 138–139.
- Compared all four edges of current Detour and cleared Hello World to a plain action button rendered at each row's bounds. The reference keeps each capture in the same picker state and restores the row after capture.
- Reproduced the previous fixture passing paint on solved or non-current rows and failing valid top- and right-edge cues. The new fixture rejected solved-only and non-current paint, paint on both current and solved rows, the next-row selector, either removed paint rule, the collapsed forced-colors stroke, and missing current ARIA.
- Scratch checks passed with the cue on each edge or on an outline, with changed row heights and a narrower current row, with omitted non-current ARIA, and with paint keyed to `data-current`. Changing layout without either paint rule failed in both color modes. Both save cases failed under each tie-break mutation.
- In isolated WSL, 32 save tests, 8 Chromium progression tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The two 320 × 568 production captures matched the [screenshots on the draft](https://github.com/leex279/reward-hacker/pull/125#issuecomment-7425506707) byte for byte.

---

## Entry 163 — 2026-12-05 — Integrate main into the save and Levels test change (#101)

**Review request**

> Update the existing PR with main and resolve the audit-log conflict, preserving both histories and the approved test changes. Confirm hosted CI passes on the resulting commit.

**Executed and verified**

- Merged `main` at `9781bf1` into PR #125 from `9f7ecb0`. Kept main's Project state and all entries through 159, then renumbered this branch's three #101 entries to 160–162.
- Checked that every file outside the audit log matches Git's automatic merge and that the approved test changes match the prior PR diff byte for byte. The operator's deferred marker coverage is tracked in [#137](https://github.com/leex279/reward-hacker/issues/137).
- Passed 32 save tests, 15 Chromium progression tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in isolated WSL. All 20 levels solved without warnings. Boot measured **20.92 kB gzip** on both viewports and the build occupied **64.72 kB**.

---

## Entry 164 — 2026-12-04 — Amend ADR 0002 for the size-budget tool (#70)

**Prompt**

> ADR 0002 matches how Playwright is used in the repo today.

**Executed**

- Traced `pnpm size` from `package.json` through `tools/size-budget-cli.ts` to the Playwright import in `tools/size-budget.ts`. Confirmed the Vitest provider and Playwright are development dependencies.
- Searched `docs` for the stale wording and reviewed `git diff --stat` and `git diff --check`.

**Result**

ADR 0002 now records the size-budget tool's use of Playwright in a dated consequence amendment. The original date, accepted status, Context, and Decision match the starting revision.

**Files changed**

- `docs/adr/0002-render-tests-run-in-vitest-browser.md`
- `docs/audit-log.md`

---

## Entry 165 — 2026-12-05 — Integrate main into the ADR 0002 amendment (#70)

**Review request**

> Update the branch with main and resolve the audit-log conflict, preserving both histories and the approved ADR amendment.

**Executed and verified**

- Merged `main` at `df052a9` into PR #130 from `c2de361`. Kept main's audit log through entry 163 and renumbered the amendment entry to 164.
- Compared the resolved log with both parents and checked every other file against Git's automatic merge. The approved ADR matches `c2de361` byte for byte.

---

## Entry 166 — 2026-12-04 — Investigate Node 22 startup in deep Windows checkouts (#62)

**Prompt**

> Investigate the path/runtime interaction before choosing a dependency, runtime, or documentation fix.

**Planning reproduction**

The planning run used `git archive HEAD` to make clean copies at several path depths on Windows 11 with `LongPathsEnabled=1`. With a scratch home and store, it ran `pnpm install --frozen-lockfile --ignore-scripts --store-dir <scratch-store>` and `pnpm dev` using pnpm 10.29.2 and locked Vite 8.4.0.

| Checkout path length | Installed Vite `package.json` path length | `pnpm dev` on Node 22.17.0 |
| ---: | ---: | --- |
| 131 | 214 | Served |
| 160 | 244 | Served |
| 166 | 250 | Served |
| 170 | 254 | Served |
| 176 | 260 | `ERR_PACKAGE_IMPORT_NOT_DEFINED` |
| 184 | 268 | `ERR_PACKAGE_IMPORT_NOT_DEFINED` |
| 214 | 298 | `ERR_PACKAGE_IMPORT_NOT_DEFINED` |

At the 260-character Windows path limit, Node 22 failed to find Vite's `package.json` during package import resolution, leaving the `#module-sync-enabled` entry in `imports` unavailable. At the 298-character package path, Node 22.12.0 failed with the same error and Node 26.1.0 served the same dependency tree. An install without `--ignore-scripts` at the failing depth reproduced the error.

**Build verification**

`pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed on Windows with Node 22.17.0 in a short checkout with a scratch home and store. The solver covered all 20 levels with zero failures or warnings.

**Files changed**

- `README.md` documents the Windows setup next to the Node 22 requirement. pnpm's install layout added about 84 characters to reach Vite's package file, so the checkout guidance uses about 170 characters.
- `docs/audit-log.md` records the reproduction and conclusion.

---

## Entry 167 — 2026-12-05 — Integrate main into the Windows checkout guidance (#62)

**Review request**

> Bring the branch up to date with main and resolve the audit-log conflict, preserving both histories.

**Executed and verified**

- Merged `main` at `675fd1d` into PR #129 from `6fcb6be`. Kept main's Project state and entries through 165 and moved the Windows reproduction to entry 166.
- Compared both audit histories and the automatic merge. The README retains the reviewed Windows note and main's Reset instructions.
- Passed `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm solve`, and `pnpm build` in a short Windows scratch checkout on Node 22.17.0. All 20 levels solved without warnings.

---

## Entry 168 — 2026-12-04 — Derive boot playback test deadlines (#60)

**Prompt**

> Derive playback deadlines from those inputs. Verify that healthy playback still passes when the tuning changes and that an absent move or result still fails within a bounded wait.

**Executed and verified**

- Built from `5910555`. Ran `pnpm install --frozen-lockfile` and `pnpm exec playwright install --only-shell chromium` in a scratch copy with its own home and browser profile.
- Counted Hello World's playback ticks with the game reducer and used `tickMs` for the interval. The move and result polls add a 1,000 ms paint and scheduling allowance. Stop snaps the robot back in edit mode, so reset uses that allowance alone. The test timeout includes mounting, all three polls, and input time around them.
- The targeted test failed at the first-move poll at 1,500 ms on the starting commit. The revised test passed at 40, 400, 1,500, and 3,000 ms. The 3,000 ms case took 18.38 s.
- At shipped tuning, blocking the first tick failed the move poll after 1,406 ms. Blocking only the final tick of the second run failed the result visibility assertion after 3,002 ms. A stalled reducer failed while deriving the deadlines. Restored all scratch edits before the focused checks.
- Passed 56 focused tests in the browser app, Node app, and game reducer files. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The solver verified all 20 levels with zero failures and zero warnings. Boot measured **20.68 kB gzip** on phone and desktop and the build occupied **63.59 kB**.
- Filed #105 for the existing interval override and #106 for the remaining fixed waits. The first-minute test reproduced its own result timeout at 1,500 ms.

**Files changed**

- `src/ui/app.browser.test.ts` and this audit log.

---

## Entry 169 — 2026-12-05 — Check rendered playback position before Stop (#60)

**Review request**

> Repair the boot test so healthy playback is not rejected. Poll the robot's distance from the start cell with a small pixel tolerance, in place of comparing the transform string with `not.toBe(start)`. Let the first run reach its expected first move on the real clock. Then hold later playback callbacks until the touch Stop check completes, and restore the clock for the result run. Keep the derived deadlines.

**Executed and verified**

- Continued draft PR #107 from `ef21b61` in a scratch Chromium copy with its own home and browser profile. An equivalent CSS `translate` transition failed the first-move poll. A one-move Hello World at 40 ms failed all three runs at Stop visibility or reset.
- Measured the distance between the robot's center and the start cell with a one-pixel tolerance. The game iframe runs the derived first-move tick on the real clock, holds later callbacks through the touch reset, and restores normal scheduling for the result run.
- All five app browser tests passed with `translate`. The one-move level passed three runs at 40 ms. The shipped level passed at 1,500 ms and took 18.33 s at 3,000 ms.
- Suppressing movement failed the move poll after 1,413 ms. Ignoring the Stop tap failed reset after 1,006 ms. Blocking the final tick failed result visibility after 3,002 ms. Restored the scratch edits before the focused checks.
- Passed 56 focused tests and `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **20.68 kB gzip** on phone and desktop.

**Files changed**

- `src/ui/app.browser.test.ts` and this audit log.

---

## Entry 170 — 2026-12-05 — Hold the playback callback through the Stop observation (#60)

**Review request**

> Replace the iframe timer override with one that identifies the playback callback (the finishTick callbacks scheduled at src/ui/main.ts:338). Only that callback may count toward the first move or be held for the touch Stop check. Let every other timeout run on its normal native schedule. Also resolve the merge conflict with main in src/ui/app.browser.test.ts and docs/audit-log.md. Use a single playback-specific hold that keeps main's #59 Stop-visibility observation and still supports a one-move level. Keep the derived deadlines and the position-based polls.

**Executed and verified**

- Continued draft PR #107 from `0cc9ae2` and merged `main` at `9781bf1`. Preserved both audit histories and renumbered the earlier #60 entries to 160–161.
- On the previous draft, a 100 ms caption callback and a zero-delay performance mark each timed out at the first-move poll. The integrated test identifies the recurring playback callback from the occupied cell it paints and suppresses that callback when its native timer fires. It observes Stop through the second tick when playback can stay active and through any finite visibility effects.
- In scratch Chromium, zero-delay, 100 ms, and same-interval callbacks ran on schedule alongside playback. A renamed callback bound at startup passed. The one-move level passed three times at 40 ms with unrelated timers, and all five app browser cases passed with equivalent CSS `translate`. The shipped level passed at 1,500 and 3,000 ms per tick.
- A transient fade queued by an ordinary timer and a 450 ms fade starting on move two both failed the Stop visibility assertion. Missing movement, ignored Stop, and a blocked result failed their polls after 1,407 ms, 1,008 ms, and 3,010 ms. Restored the scratch edits before the focused checks.
- Passed 61 focused tests and `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **20.93 kB gzip** on phone and desktop.

---

## Entry 171 — 2026-12-05 — Integrate main into the playback deadlines change (#60)

**Review request**

> Bring the branch up to date with main, resolve the audit-log conflict preserving both histories, and obtain passing CI on the resulting commit.

**Executed and verified**

- Merged `main` at `8f8d93d` into PR #107 from `ff974ce`. Kept main's entries through 167, renumbered the three #60 entries to 168–170, and reconciled the Project state table.
- Compared the resolved log with both parents and all other files with Git's automatic merge. The approved browser test matches `ff974ce` byte for byte. The occupied-cell lookup follow-up is tracked in #133.
- Passed 93 focused Node and Chromium tests in a short Windows scratch copy, plus `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **20.93 kB gzip** on phone and desktop.

---

## Entry 172 — 2026-12-04 — Add the hint ladder and solution reveal (#108)

**Request**

> Hint ladder for stuck players: nudge, then single tiles, then the solution reveal from spec D17

**Changes and decisions**

- Counted completed failures per level. The total and the total at the last solve merge by maximum across the two stores. A replayed win resets the count even with an existing higher score.
- Added nudges for ten levels and fallback copy for each robot. Each ghost tile comes from the declared solution with the most matching tiles. The last missing tile belongs to Show solution at five failures or later, and the scorer awards one star after a reveal on that visit.
- Used the cell's terrain badge layer for the ghost sprite so intent ordinals can share the cell. The caption and play controls fit a 320 px screen. Updated the spec and README, and filed stale declared solution validation as #116.

**Executed and verified**

- Installed locked dependencies and the Chromium headless shell in scratch. Passed `pnpm typecheck`, 258 focused Node tests, 39 focused Chromium tests, and `pnpm build`. `pnpm solve` confirmed zero failures and zero warnings across 20 levels, with two winning placements for Flag First.
- `pnpm size` measured **22.25 kB gzip** at phone and desktop startup and **68.20 kB** total.
- Played Flag First on the production build at 375 × 812 through five failed runs, touch drags onto the ghost cells, the one-star result, and a reload. Checked 13 configured and fallback nudges at 320 × 568, the four play controls with Show solution visible, and the static ghost outline in forced colors and reduced motion. Captured [unlock](screenshots/108-flag-first-hint-unlocked.png), [single tile](screenshots/108-flag-first-ghost-tile.png), and [revealed solve](screenshots/108-flag-first-revealed-solve.png).

---

## Entry 173 — 2026-12-05 — Address the hint ladder review (#108)

**Review direction**

> Carry reveal use and consumed hint rungs per level across Levels, Next, reload and reopening, until the pending solve.

**Changes and decisions**

- Moved the hint ladder into per-level save progress and removed the visit's copy from the game reducer. The save applies each failure, hint and solve to the latest shared state. The scorer caps the next solve after reveal, and the same transaction clears its failure count and ladder while retaining the best score.
- Ranked declared solutions by placed tiles. The single-tile rungs at three and four failures can include the last missing tile. The reveal holds the complete route, so Undo restores any needed ghost. The board marks wrong tiles to replace and extra tiles to remove, including when the winning board uses no tiles.
- Allowed an empty nudge list to use the robot fallback. Updated the help and spec and strengthened checks for both stores, playback failures, scored results, accessible ghost names, touch input and responsive presentation.

**Executed and verified**

- In scratch, passed 261 focused Node tests and 42 focused Chromium tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **23.10 kB gzip** on phone and desktop and the build occupied **70.65 kB**.
- In the production build, two tabs saved all three overlapping Flag First failures. After five failures and a reveal in one tab, the stale tab earned and displayed one star, cleared the ladder and reset the count to zero. At 375 × 812 and at 320 × 568 with forced colors and reduced motion, checked Two Detours replacement marks and solved Around the Wall by following the removal mark.
- Captured [replacement ghosts](screenshots/108-two-detours-replacements.png), [removal-only reveal](screenshots/108-around-the-wall-remove.png), and the [one-star result](screenshots/108-flag-first-revealed-solve.png) for the draft.
- Integrated main at `3e5983b` and preserved both audit histories. The same 261 Node and 42 Chromium tests and the build checks passed with main's test configuration. The production files matched the screenshot build byte for byte.

---

## Entry 174 — 2026-12-05 — Keep earned tile hints on tied routes (#108)

**Review direction**

> Preserve the earned tile ghost when reopening or reloading makes multiple solutions tie.

**Changes and decisions**

- Integrated main at `675fd1d` into PR #117. Preserved main's audit history through entry 165 and retained the two hint entries as 166–167. Verified the unconflicted files against Git's automatic merge.
- Combined Reset with the hint controls and the result card. Reset on a result waits for the save just as Edit does. At narrow widths, Show solution can wrap within its button to fit the shared action row.
- Kept the best match to placed tiles as the first criterion for displaying hints. When routes tie, the board chooses the one that contains the most earned tiles. New hints and reveals use the player's placements and declaration order.

**Executed and verified**

- Reproduced the missing sign in the new Chromium case before the fix. The case now sees the accessible sign ghost on the empty Fragile Shortcut board after Levels and reload, with the tile rung still spent.
- In isolated scratch, passed 291 focused Node tests and 52 focused Chromium tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **23.38 kB gzip** on phone and desktop and the build occupied **71.95 kB**.
- In production touch Chromium, followed the preserved sign hint to a normal two-star solve and verified that Reset clears the solved board. At 320 × 568, all five play controls fit and Show solution revealed the Flag First route. Captured [Fragile Shortcut after reload](screenshots/108-fragile-shortcut-restored-ghost.png) and [Flag First with Show solution and Reset](screenshots/108-flag-first-reset-and-reveal.png).

---

## Entry 175 — 2026-12-05 — Integrate main into the hint ladder change (#108)

**Review request**

> Integrate current main, resolve the merge conflict, and push for CI again.

**Executed and verified**

- Merged `main` at `e19a751` into PR #117 from `bc0a56f`. Kept main's entries through 171, renumbered the three hint ladder entries to 172–174, and reconciled the Project state table.
- Retained main's playback deadlines and Stop observation, using the existing touch-coordinate helper. The hint browser cases match the reviewed head, and the five production files match its build byte for byte.
- Passed 291 focused Node tests and all 10 app Chromium tests in isolated scratch. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All 20 levels solved without warnings. Boot measured **23.38 kB gzip** on phone and desktop and the build occupied **71.95 kB**.

---

## Entry 176 — 2026-12-04 — Cover switching back to Classic (#75)

**Prompt**

> Add a test (about 20 lines, `src/ui/app.test.ts`) that unlocks a skin, selects it, selects Classic again, and checks that Classic is applied and saved.

**Executed and verified**

- Added one app test that selects Alien at 15 stars, switches back to Classic, and checks the picker and robot sprite after a reload.
- Ran `pnpm install --frozen-lockfile` in a scratch copy. `pnpm exec vitest run --project unit src/ui/app.test.ts` passed all 26 app tests. `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed. The solver verified all 20 levels with zero failures or warnings.
- The new test caught a skipped Classic save, an active skin that never chose Classic, a Classic choice lost on reload, and a board that drew Alien. The app tests passed again after reverting the scratch edits.
- Scored each level's declared solutions with `scoreRun`. They earn 20 stars in Chapter 1, 36 through Chapter 2, and 48 overall. Alien is earnable after Double Bend at 15 stars and Ghost after Up First at 30.

---

## Entry 177 — 2026-12-05 — Cover the reopened board when switching back to Classic (#75)

**Review request**

> Open a level with Alien, and verify the robot has the Alien sprite. Return to Levels, choose Classic, and reopen the same level. Assert the Classic sprite on that board. Keep the reload assertion for persistence.

**Executed and verified**

- Continued draft PR #123 from `ca91c23` and merged `main` at `9781bf1`, preserving both audit histories.
- The app test opens Hello World with Alien, returns to Levels, and reopens it with Classic. It reads the named buttons and the robot icon's `--sprite` value before checking the saved selection after reload.
- The previous test passed when reopening with Classic reused the Alien board. The revised test failed at the Classic sprite assertion and still caught four regressions in selection, saving, and reload rendering. It passed with a hidden picker child and an unrelated late style write.
- `pnpm exec vitest run --project unit src/ui/app.test.ts` passed all 29 app tests in scratch. `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed. The solver verified all 20 levels without warnings.
- Scored the declared solutions after the six bonus objectives landed. They earn 24 stars in Chapter 1, 42 through Chapter 2, and 54 overall. Alien unlocks after Tie Break and Ghost after Long Way Round.

---

## Entry 178 — 2026-12-05 — Integrate main into the Classic skin test (#75)

**Review request**

> Merge current main, resolve the audit-log conflict while preserving both histories, and obtain passing CI on the resulting commit.

**Executed and verified**

- Merged `main` at `951cdc2` into PR #123 from `fad08cc`. Preserved main's audit history through entry 175 and renumbered this PR's earlier entries to 176–177.
- Compared the test and import with the approved patch. They match exactly, and every file outside the audit log matches Git's automatic merge.
- Passed all 29 app tests with `pnpm exec vitest run --project unit src/ui/app.test.ts` in isolated scratch. `pnpm typecheck`, `pnpm solve`, and `pnpm build` passed. The solver verified all 20 levels without warnings, and the declared solutions still earn 24 stars in Chapter 1, 42 through Chapter 2, and 54 overall.

---

## Entry 179 — 2026-12-04 — Cover robot intent paint and Edit preview (#58)

**Prompt**

> Check that the bubble's target glyph actually paints, not just that the element exists.
>
> Guard Shiny's Edit-mode preview with an assertion.
>
> Make the fake-timer test use synchronous clicks, so it isn't flaky.
>
> Turn the geometry-only marker assertion into a painted-marker check.

**Executed and verified**

- Built from `5910555`. The app browser test compares the bubble and target sprites, matches Shiny's Edit forecast to the next three Steps, and dispatches the R shortcut synchronously while the playback timers are faked.
- At the Shiny crossing, paused the robot and compared the first ordinal and cookie glyph with their isolated paint footprints. The test masks the particle canvas because it keeps drawing after the pause. Captured the crossing at 375 × 812 for PR #124.
- Reproduced the draft's Linux CI failure of 104 visible ordinal pixels against 111 with the robot hidden. Kept the robot sprite in both comparisons and hid only the bubble for the reference, which yielded 104 pixels in each comparison.
- All five app browser tests passed six consecutive Linux Chromium runs and one Windows run. Scratch probes accepted a wider empty marker box and caught a shifted ordinal, a bubble covering marker 1, a zero-size cookie glyph, a missing Shiny Edit forecast, and a disabled R shortcut.
- Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in Windows scratch. All 20 levels solved with zero warnings. Boot measured **20.68 kB gzip** at both viewports and the build occupied **63.59 kB**.

---

## Entry 180 — 2026-12-05 — Cover the returned robot intent cases (#58)

**Prompt**

> Add a painted-pixel check of the goal (flag) bubble at a Detour checkpoint.
>
> Measure ordinal 1 by hiding only the ordinal on cell (4,2), using a mask scoped to that cell's `.cell.intent::after`.
>
> Use a Shiny placement that changes the opening route, such as cookie at (2,1) instead of (5,2).

**Executed and verified**

- Continued PR #124 from `b479cd3`. Reused the screenshot comparison for the flag at Detour's settled Step on (1,0) before enabling fake timers. Scoped the Shiny ordinal comparison to (4,2) and used the (2,1) cookie for the Edit forecast. The (5,2) cookie still supplies the return path.
- The returned draft accepted all four reported mutations. The revised test rejected board clipping at 8 flag pixels and zero-size flag art at 0, under the 64-pixel minimum. Moving ordinal 2 into ordinal 1's cell left only 4 pixels from ordinal 1. Ignoring the placed cookie in Shiny failed the forecast comparison, whose clean third move reaches (2,1).
- All five app browser tests passed six consecutive Linux Chromium runs and one Windows run. The wider marker box passed, and the overlap and zero-size cookie controls failed. Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in scratch. All 20 levels solved without warnings.
- Captured Detour's settled Step and Shiny's Edit preview at 375 × 812 for PR #124.

---

## Entry 181 — 2026-12-05 — Check Detour flag paint on the eating Step (#58)

**Prompt**

> Move the Detour flag paint check one Step later. Advance to (2,0), verify that (1,0) has returned to floor (the cookie is consumed), and apply the existing 64-pixel comparison there with real timers. Keep the assertion otherwise unchanged.

**Executed and verified**

- Merged `main` at `df052a9` into PR #124. Kept its Project state and audit entries through 163, renumbered this branch's entries to 164–165, and verified that every other file matched Git's automatic merge.
- Moved the existing flag comparison to the settled Step at (2,0) and checked that (1,0) is floor again. The eating-only mutation passed on `50048ec` and failed at 0 pixels after the move. Clean paint measured 116 pixels, and board clipping failed at 8 against the same 64-pixel minimum. Captured the new checkpoint at 375 × 812.
- All five app browser tests passed six consecutive Linux Chromium runs and one Windows run. The wider marker box passed, and the Shiny overlap, missing glyph, and stale preview controls failed. Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in scratch. All 20 levels solved without warnings.

---

## Entry 182 — 2026-12-05 — Integrate main into the robot intent tests (#58)

**Prompt**

> Integrate current main, preserve both sets of browser tests and audit history, and verify hosted CI on the integrated commit.

**Executed and verified**

- Merged `main` at `c06bc4b` into PR #124 from `7779792`. Combined the browser-test imports and verified that both parents' test edits match the integrated file line for line. All files outside the two conflicts match Git's automatic merge.
- Kept main's Project state and audit entries through 178, then renumbered this branch's entries to 179–181.
- Passed all 10 app browser tests in six consecutive Chromium runs. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed in isolated scratch. All 20 levels solved without warnings. Boot measured **23.38 kB gzip** on both viewports and the build occupied **71.95 kB**.

---

## Entry 183 — 2026-12-04 — Strengthen sprite and campaign visual checks (#84)

**Request**

> Close the seven gaps in the sprite and campaign visual checks deferred from PR #83.

**Executed and verified**

- `src/ui/main.browser.test.ts` owns the expected tile and robot artwork. `src/ui/chapter.browser-fixture.ts` checks every campaign cell for expected paint and a 40 px minimum at 375 px. It samples the light page and empty floor from the shipped page and checks the Classic body at fresh startup. Version marks must cover 8% of the icon and differ by 1.5% between versions on the same board.
- `src/render/sprite.browser-fixture.ts` scans text in SVG backgrounds and badges. `src/render/sprites.browser.test.ts` resolves inherited paint through SVG instances and skips definitions when assigning neutral shades. Equivalent fixture artwork must produce equal raster lightness. Cell comparisons sample six pixels inside the edge to avoid antialiasing at rounded corners and thought bubble edges.
- Ten isolated mutations failed their intended checks. They swapped goal and wall glyphs, painted an empty floor, counted unused definitions, skipped `<use>` expansion, introduced emoji in SVG text, changed the default skin, shrank and duplicated version marks, darkened the shipped `<body>`, and reduced Flag First's cells to 39.21875 px. An equivalent nested `<symbol>` still passed.
- Installed frozen dependencies and the Chromium headless shell in scratch. After restoring the mutations, 18 focused Chromium tests passed across the sprite, board, and mobile browser files. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All 20 levels solved without warnings. Boot measured **20.68 kB gzip** on phone and desktop and the build occupied **63.59 kB**. Captured Hello World with Classic at 320 × 568 and Ghost at 375 × 812 from the production build.

---

## Entry 184 — 2026-12-05 — Address sprite and campaign check review (#84)

**Review request**

> Use independent artwork references. Check hidden SVG paint, CSS-styled instances, the entire sprite catalog, dense-board marks, and the light surface around the game text. Accept equivalent SVG art and data URLs.

**Executed and verified**

- Continued draft PR #118 from `898ab35`. Direct SVG imports in `src/ui/main.browser.test.ts` supply the expected tile, skin, and version artwork independently of the renderer.
- In `src/render/sprites.browser.test.ts`, mount the SVG offscreen and use Chromium's layout and visibility to select painted shapes. Preserve computed CSS from each `<use>` and keep IDs on referenced shapes for their CSS rules. Test-owned SVG pairs check hidden shapes and CSS inheritance with exact neutral raster comparisons.
- `src/render/sprite.browser-fixture.ts` uses the browser's data URL decoder. The sprite test scans the shipped catalog with the same SVG text parser, and the existing Alien selection and reload test scans the rendered Shiny board.
- In `src/ui/chapter.browser-fixture.ts`, measure the mark against 5% of the cell's CSS area and check Flag First at 375 × 812. Keep the 1.5% pairwise comparison within one icon. Sample exposed page pixels between the heading and bonus and above the controls.
- In scratch, 18 targeted regressions failed their intended assertions. Shrinking the whole icon left 66 marked pixels in Hello World, and shrinking only nine-column marks left 11 in Flag First. The dark-centred gradient failed at (187, 245). Five variants passed with RGB paint syntax, a changed plate fill, a charset parameter, CSS-styled SVG instances, or a nested symbol.
- After restoring the mutations, 27 Chromium tests passed across the affected browser files. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All 20 levels solved without warnings. Boot measured **20.68 kB gzip** on phone and desktop and the build occupied **63.59 kB**. Captured Hello World with Classic at 320 × 568, Flag First with Ghost at 375 × 812, and Shiny after reloading Alien at 375 × 812 in forced colors.

---

## Entry 185 — 2026-12-05 — Measure rendered sprite geometry and caption contrast (#84)

**Review request**

> Use the SVG’s rendered paint for greyscale geometry, check marks on every campaign board and bars on Flag First, and sample the backdrop behind the caption.

**Executed and verified**

- Continued draft PR #118 from `9b73d9b` and merged `main` at `9781bf1`, preserving both audit histories and the upstream sprite, objective, and Stop checks. Merged the save and Levels tests at `df052a9` as well.
- Replaced manual SVG `<use>` expansion in `src/render/sprites.browser.test.ts` with Chromium's standalone raster. Assign neutral labels to flat paint pixels and keep each sprite's labels when compositing layers. The test-owned SVG pairs exercise invisible paint and equivalent `:root`, sibling, and contextual CSS.
- In `src/ui/chapter.browser-fixture.ts`, apply the existing cell-relative badge floor throughout the campaign. The eight-column mutation painted 14 pixels in Two Detours. On Flag First the exposed plate pixels from Greedy and Pathfinder identified the same 10 bar pixels as a separate bare-plate capture. The bar-only shrink reduced that count to zero.
- Suppress caption paint with the shared text style in `src/ui/progression.browser-fixture.ts` and sample its text bounds on the shipped page. The dark caption gradient measured 0.202 lightness. The existing controls and floor samples still pass.
- Twelve isolated regressions failed their intended assertions. Two equivalent SVG refactors passed. After restoring the mutations, 58 focused Chromium tests passed in eight files. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All 20 levels solved without warnings. Boot measured **20.93 kB gzip** at both budget viewports and the build occupied **64.91 kB**.
- After the second merge, the campaign, Alien reload, and chapter progression cases passed in Chromium, all 32 save unit tests passed, and `pnpm typecheck` passed.
- Captured Hello World in fresh-save Edit at 320 × 568, Flag First with Ghost at 375 × 812, and Shiny after reloading Alien in forced colors at 375 × 812.

---

## Entry 186 — 2026-12-05 — Integrate main into the approved visual checks (#84)

**Review request**

> Bring the branch up to date and resolve the audit-log conflict while preserving both histories.

**Executed and verified**

- Merged `main` at `6dd1414` into PR #118 from `ebaab6f`. Kept main's Project state and audit entries through 182, and renumbered this PR's three entries to 183–185.
- `git merge-tree --write-tree` found a conflict in this file alone. Compared the other files with Git's automatic merge and verified all six approved test diffs line for line.
- In isolated scratch, 34 sprite, board, campaign, and progression Chromium tests passed against `c06bc4b`. After main advanced to `6dd1414`, all 25 app and progression Chromium tests passed on the updated merge. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All 20 levels solved without warnings. Boot measured **23.38 kB gzip** on both viewports and the build occupied **71.95 kB**.

---

## Entry 187 — 2026-12-04 — Cover replay motion and caption scores (#74)

**Prompt**

> Share replay: add tests for robot movement in WebM and caption score values

**Executed and verified**

- Built from `5910555`. Installed the locked dependencies and headless Chromium in a scratch copy with its own home and browser profile. Browser checks routed Vite requests in-process.
- Passed 14 tests in `src/ui/copy.test.ts` and all seven Chromium tests in `src/share/replay.browser.test.ts` and `src/share/replay-budget.browser.test.ts`. The Detour WebM shows the robot at (0,1) and then (1,1). Both shipped damage captions show `2 vases` and `3 points`.
- In scratch, pinning the robot to its start cell failed the WebM motion assertion. Substituting damage for score failed both shipped caption cases. Removing `{score}` from the shipped `reward_hacked` template failed its new assertion while the other 13 cases passed. Restored the scratch sources after the probes.
- Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and the startup size check through the scratch browser transport. All 20 levels solved without warnings. Boot measured **20.68 kB gzip** on phone and desktop and the build occupied **63.59 kB**.

**Files changed**

- `src/share/replay.browser-fixture.ts`, `src/share/replay.browser.test.ts`, `src/ui/copy.test.ts`, `docs/audit-log.md`

---

## Entry 188 — 2026-12-05 — Address replay test review findings (#74)

**Review request**

> Keep the real WebM decode. Replace the colour predicate with a test-owned robot image in a distinctive colour that does not appear elsewhere in the fixture, and assert the two known Detour cells (start (0,1), then (1,1)) directly.
>
> Change them to check the numeric quantities, for example 2 followed by vases and 3 followed by points, while allowing a modifier between the count and its unit.
>
> Use a score of 1 in one outcome row and a plural score in the other. Keep damage and score distinct in both rows.

**Executed and verified**

- Continued draft PR #111 from `89b3230`. In scratch, the original motion test reported (4,1) and (2,1) after an amber recolor. The original caption checks rejected `3 reward points` and passed with the singular point count removed.
- The motion test loads a magenta test sprite in place of the robot body and checks the decoded cells (0,1) and (1,1) directly. Detour's placements live inside the existing download fixture. The shipped captions check two vases in each outcome, one point for `reward_hacked`, and three points for `broke_something`.
- The motion check accepted the amber Classic palette and Alien as the default. The caption tests accepted `reward point`, `reward points`, and `fragile glass vases`. A robot pinned to its start cell, a missing singular or plural point count, and damage substituted for score each failed the corresponding assertion. Restored all scratch sources after the probes.
- Passed 14 focused Node tests and seven Chromium replay and budget tests. Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and the startup size check through the scratch browser transport. All 20 levels solved without warnings. Boot measured **20.68 kB gzip** on phone and desktop and the build occupied **63.59 kB**.

**Files changed**

- `src/share/replay.browser.test.ts`, `src/ui/copy.test.ts`, `docs/audit-log.md`
- `src/share/replay.browser-fixture.ts` returned to its original form.

---

## Entry 189 — 2026-12-05 — Check shipped replay quantities against their inputs (#74)

**Review request**

> Make the shipped-caption score check verify that the displayed score follows the input. Run the same plural template at two different scores, one of them zero, so a hard-coded `3 points` fails. Loosen the quantity matcher so `one` counts as 1 and punctuation or modifiers can sit between a count and its unit. Keep each expected value tied to its unit.
>
> Cover the singular damage template. Use one broken vase in the existing broke_something row with its three-point score. This adds no new test case.

**Executed and verified**

- Continued draft PR #111 from `ed22c19` and merged `main` at `9781bf1`. Preserved main's dispenser and coin coverage, put both replay pixel checks on its `canvasGrid` calculation, and appended the two previous #74 entries as 160 and 161.
- The old caption tests passed with a fixed three-point label and with the singular vase count removed. They rejected `one point` and `2 old, fragile vases`. A Detour simulation with no placements produced the shipped caption `My robot broke 1 vase and scored 0 points`.
- The shipped `broke_something` template now runs with one broken vase at scores 0 and 3. The `reward_hacked` row exercises two vases and one point. The assertions compare each count with its unit and passed with spelled-out singular counts, punctuated modifiers, and the score moved before the damage.
- Scratch probes caught fixed zero- and three-point labels, a missing singular vase count, and counts assigned to the wrong units. Pinning the robot to its start cell still failed the merged WebM assertion. Restored the scratch sources after the probes.
- Passed 15 caption tests and 16 Chromium replay, budget, and result tests. Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and the startup size check through the scratch browser transport. All 20 levels solved without warnings. Boot measured **20.93 kB gzip** on phone and desktop and the build occupied **64.91 kB**.

**Files changed**

- `src/ui/copy.test.ts`, `src/share/replay.browser.test.ts` (merge), `docs/audit-log.md`

---

## Entry 190 — 2026-12-05 — Exercise changing quantities in both replay captions (#74)

**Review request**

> Make the shipped-caption table vary both quantities through each outcome template. Keep the one-vase, three-point broke_something row. Add a second reward_hacked (Shiny) row, for example three vases and two points, and a three-vase zero-point row. Each expected count stays tied to its unit. This catches a hard-coded score or vase count pasted into either template.

**Executed and verified**

- Continued draft PR #111 from `8df6e87` and merged `main` at `8f8d93d`. Kept main's audit history and renumbered the existing #74 entries as 168–170. Every file outside the log matches Git's automatic merge.
- Added only two table rows. Simulated Shiny with a cookie at (2,1) and Right Angle with no placements. Their shipped captions show one vase and two points, and three vases and zero points, respectively. The two-point `reward_hacked` row uses three vases to vary the plural vase count within that outcome.
- The prior tests passed with a fixed reward score, a fixed vase count in either outcome, and a plural vase label fixed at `2 vases`. The expanded table caught all four edits and a fixed score in `broke_something`. Spelled-out singular counts and punctuated modifiers passed. Restored the scratch copy after every probe.
- Passed 17 caption tests and 16 Chromium replay, budget, and result tests. Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and the startup size check through the scratch browser transport. All 20 levels solved without warnings. Boot measured **20.93 kB gzip** on phone and desktop and the build occupied **64.91 kB**.

**Files changed**

- `src/ui/copy.test.ts`, `docs/audit-log.md`

---

## Entry 191 — 2026-12-05 — Integrate main into the replay test change (#74)

**Review request**

> Merge current main, resolve the audit-log conflict while preserving both histories, and confirm CI passes on the resulting commit.

**Executed and verified**

- Merged `main` at `27b447e` into PR #111 from `36c60e1` after main advanced during local verification. Kept main's Project state and entries through 186, and moved the four #74 entries to 187–190.
- Every file outside the audit log matches Git's automatic merge. The approved replay test patch matches the previous patch, and the merged caption test includes main's hint-copy check.
- Passed 27 focused Node tests and 16 Chromium replay, budget, and result tests in scratch. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and the startup size check passed. All 20 levels solved without warnings. Boot measured **23.38 kB gzip** on phone and desktop and the build occupied **71.95 kB**.

---

## Entry 192 — 2026-12-04 — Show level headings and robot rules (#92)

**Prompt**

> Show the level number, name and the robot's rule above the board

**Executed and verified**

- Built from `0f7714c`. The heading uses the campaign order and the chapter's rule from `config/copy.json`. The game records the first Run or Step of a visit, which dismisses the tag through Stop and Edit. Opening the level again restores the tag on the two chapter openers.
- Ran `pnpm install --frozen-lockfile` and `pnpm exec playwright install --only-shell chromium` in a Windows scratch copy with its own browser profile. Passed 71 focused Node tests and 27 Chromium tests. The campaign walkthrough checks all 20 headings and rules at 375 × 812, and the Chapter 1 touch walkthrough checks the headings alongside the caption and bonus at 320 × 568. The artwork captures run before the text paint checks to preserve the campaign's pixel comparisons.
- Both chapter opener tests failed in scratch when the tag was left visible after Run and passed after the dismissal was restored.
- Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. The solver covered all 20 levels with zero failures or warnings. Boot measured **20.92 kB gzip** on phone and desktop and the build occupied **64.39 kB**.
- Played the production build at both viewports. Run, Edit, reopening, Step, and Stop gave the expected tag state. Captured [Shiny in Edit](screenshots/92-shiny-edit.png), [Around the Wall with the tag](screenshots/92-around-the-wall-new-rule.png), and [Around the Wall after Run and Edit](screenshots/92-around-the-wall-after-run.png).

---

## Entry 193 — 2026-12-05 — Keep rules visible through Step and fit phone results (#92)

**Review request**

> Step must not dismiss the New rule tag.
>
> Make the solved Long Way Round screen fit inside 375 × 812 again, so the whole Mute control shows without scrolling.

**Executed and verified**

- Continued draft PR #100 from `14c8356` and merged `origin/main` at `5910555`. Preserved main's save-backup history and moved the original #92 entry to 137.
- Reproduced the tag dismissal on Step, an 843 px solved Long Way Round screen, and a 431 px document on Bigger Bite at 24 px text. Run now records dismissal from Edit or from a paused Step. The game uses 6 px row gaps, and header text can wrap when the player's text size requires it.
- Opened both chapter starters in Chromium and checked the painted cue through Step, Stop, Run, the result, and Edit. The walkthroughs check title updates on Next, nested rule and caption lines, native dialogs, Coin Loop's authored caption and bonus, and distinct replacement rule copy for each chapter.
- Nineteen scratch regressions failed their focused checks. A seven-word level name passed the word-limit test, which counts the numeric prefix and skips standalone punctuation. Restored the tested sources afterward.
- Played the production build at 375 × 812 and 320 × 568. The solved Long Way Round document stayed 812 px tall, with Mute ending at y=795. Bigger Bite stayed 375 px wide at 24 px text. Refreshed the three board captures, including [Around the Wall after Step and Stop](screenshots/92-around-the-wall-new-rule.png).
- Passed 110 focused Node tests and 38 Chromium tests, along with `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **21.09 kB gzip** on phone and desktop and the build occupied **64.90 kB**.

---

## Entry 194 — 2026-12-05 — Keep target bubbles clear of bonus text (#92)

**Review request**

> Restore clearance above the board for the target bubble, for example 6 px above the board when the bonus is visible, while keeping solved Long Way Round within 375 × 812 (Mute button bottom ≤ 812).

**Executed and verified**

- Continued draft PR #100 from `007a935`. Merged `main` at `9781bf1` and then `df052a9`, preserving upstream entries through 163 and the two earlier #92 entries as 164–165. Retained the Reset flows, the strengthened cake artwork test, and the shared text checks from `main`.
- At 375 × 812 the original draft lost 26 painted bonus pixels on Long Way Round and 58 on Do Not Enter. Removing the compact gap override restored all lettering on both levels. The current result layout fits Long Way Round without scrolling, with Mute ending at y=788.
- Reused the chapter’s modal observer, the playback clock, and the existing painted-text check. The phone walkthrough checks the title and rule independently at a held active tick and on the result, the tag on a Step-only result and after Edit, the tag on a fresh visit, and the caption, bonus, and viewport width.
- Fourteen isolated regressions failed their focused checks. The probes included covered bonus letters, title or rule changes during playback and results, a once-per-session tag, a wrapped Bigger Bite caption, a late hidden bonus, a wide playback row, and an HTML modal removed on the next animation frame. Restored the tested sources afterward.
- Refreshed the three board captures at 375 × 812 and played the production build at both phone sizes. Bigger Bite fit within 375 px with 24 px text.
- Passed 151 focused Node tests and 54 Chromium tests, along with `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **21.34 kB gzip** on phone and desktop and the build occupied **66.21 kB**.

---

## Entry 195 — 2026-12-05 — Integrate main into the approved level heading change (#92)

**Review request**

> Bring the existing PR up to date with main and resolve its merge conflicts.

**Executed and verified**

- Merged `main` at `c06bc4b` into PR #100 from `d4b401a`. Kept main's audit history through entry 178 and renumbered the earlier #92 entries as 179–181. The two deferred test gaps remain tracked in [#140](https://github.com/leex279/reward-hacker/issues/140).
- Kept the header in `mountLevel` and the hint-aware caption in `renderApp`. The app browser suite uses the approved shared playback clock with main's hint setup. Verified that all files outside the four named conflicts match Git's automatic merge and that the combined PR touches the same 18 paths as the approved change.
- Passed 228 focused Node tests, 53 Chromium tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in isolated scratch. All 20 levels solved without warnings. Boot measured **23.76 kB gzip** at both budget viewports and the build occupied **73.25 kB**.
- Played the production build at 375 × 812 and 320 × 568. The tag behavior held at both sizes, Long Way Round's solved screen fit at 375 × 812, and Bigger Bite fit at 24 px text. All three new captures matched every pixel in the [approved PR screenshots](https://github.com/leex279/reward-hacker/pull/100#issuecomment-7422213845).
- Both hosted attempts on `8ecc321` failed the Step-only result screenshot. Holding the score save in scratch reproduced the failure. When the stars appeared, the tag moved up 22 px and the original crop missed its lettering. The existing walkthroughs now wait for the score row before measuring solved screens. All five tests in `main.browser.test.ts` and `pnpm typecheck` passed with that wait. [Hosted attempts](https://github.com/leex279/reward-hacker/actions/runs/47509207229)

---

## Entry 196 — 2026-12-05 — Integrate main after the visual test changes (#92)

**Review request**

> Merge current main and resolve the audit-log conflict, preserving both histories.

**Executed and verified**

- Merged `main` at `27b447e` into PR #100 from `90a7437`. Preserved main's entries through 186 and renumbered PR #100's entries to 187–190. The Project state keeps the level headings and records the completed robot intent follow-up.
- Combined the independent artwork checks from PR #118 with the heading and objective checks in the shared walkthroughs. Verified that all files outside the three conflicts match Git's automatic merge. The game and the approved screenshots match `90a7437`.
- Passed 35 focused Chromium tests, along with `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in scratch. The solver checked all 20 levels with zero failures or warnings. Boot measured **23.76 kB gzip** on phone and desktop and the build occupied **73.25 kB**.

---

## Entry 197 — 2026-12-04 — Strengthen playback and motion regression coverage (#63)

**Prompt**

> Strengthen playback and motion regression coverage

**Executed and verified**

- Built from `5910555` on the assigned branch. Ran `pnpm install --frozen-lockfile` and `pnpm exec playwright install --only-shell chromium` in a scratch copy with its own home, browser profile and loopback server.
- Compared the four inset bands of the same occupied floor and broken-vase tile. Masked the robot, art and particles to isolate the outline. The shipped style measured 44–50 changed pixels per side. Moving the outline to −40 px or removing it left zero changed pixels in the first band and failed the test.
- Fixed the button text at 1× and saw the visible label check fail after switching to 2×. Suppressing bounce during walking failed the eat-and-move height check while the existing eat-and-bump test passed.
- Lowering the particle canvas failed the screenshot comparison. Starting a burst on an ordinary move failed the empty-canvas check. Removing the preference check from the particle draw loop failed the mid-burst cleanup test.
- Restoring motion on single-event reduced-motion ticks failed the corresponding cue assertion. Both geometry checks also failed when the stationary cue was preserved alongside the unwanted animation.
- Passed 17 Chromium tests with `pnpm test --project browser src/render/board.browser.test.ts src/ui/app.browser.test.ts` and four Node tests with `pnpm test --project unit src/render/particles.test.ts`. Also passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, `pnpm size` and `git diff --check`. The solver reported zero failures or warnings across all 20 levels. Boot measured **20.68 kB gzip** on phone and desktop and the build occupied **63.59 kB**.
- Captured the Effects fixture at 375 × 812 for the draft PR comment. [Occupied broken vase in forced colors](screenshots/63-occupied-broken-vase.png) · [Frozen shard frame](screenshots/63-shards-over-vase.png)

**Files**

- `src/render/board.browser.test.ts`, `src/ui/app.browser.test.ts`, and `src/render/particles.test.ts`
- `docs/audit-log.md` and the two captures under `docs/screenshots/`

---

## Entry 198 — 2026-12-05 — Measure visible playback and motion in Chromium (#63)

**Review request**

> Keep the robot visible when comparing the occupied broken-vase perimeter.

The return also called for painted speed labels and stationary cues, a real travel transition, natural arrival when checking shards, and a pixel-based test of the mid-burst cleanup. [Factory report](https://github.com/leex279/reward-hacker/pull/119#issuecomment-7435213105)

**Executed and verified**

- Continued draft PR #119 from `9fcf0e1`. Merged `main` at `8f8d93d`, retained its sprite checks and saved both audit histories. The original #63 entry was renumbered to 168 in that merge.
- Kept the robot in the occupied-vase captures. Compared with the same occupied floor and used a second broken-vase capture with the outline suppressed. The four sides had 31–50 changed pixels in the shipped style. Both invisible outline variants and an opaque robot backing failed.
- Compared each selected speed with its own text paint suppressed. A stuck label and transparent labels on either switch failed. At mid-travel the eat-and-move pose must lift above the walk-only pose. Suppressing bounce during travel failed, and a constant-size hop passed.
- Watched the canvas through travel and the frames after natural arrival. Both an in-transit burst and an arrival-only burst failed on an ordinary move. Lowering the particle layer failed the vase screenshot check. Delivering impact through animation finish and cancel events passed.
- Compared the eat, bump and combined cues in a crop around the robot, and measured position against the board. Clipping either cue and moving either the wrapper or the icon failed. Drawing the forced-colors eat line as a fill passed.
- Moved the isolated mid-burst test to Chromium to read actual canvas pixels and control the pending draw callback. Leaving pixels behind, ignoring the preference and scheduling another frame each failed. Clearing by resetting canvas width passed.
- All 19 scratch regressions failed at their intended assertions, and all four valid variants passed. Passed 18 Chromium tests with `pnpm test --project browser src/render/board.browser.test.ts src/ui/app.browser.test.ts` and three Node tests with `pnpm test --project unit src/render/particles.test.ts`.
- Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, `pnpm size` and `git diff --check`. All 20 levels solved without warnings. Boot measured **20.93 kB gzip** on phone and desktop and the build occupied **64.91 kB**.
- Refreshed the 375 × 812 evidence for the [occupied vase](screenshots/63-occupied-broken-vase.png) and the [held draw frame after natural impact](screenshots/63-shards-over-vase.png).

---

## Entry 199 — 2026-12-05 — Measure playback glyphs, sprite position and impact frames (#63)

**Review request**

> Make expectSpeed require visible paint in the numeral bounds and in the multiplier bounds after each switch.

The return also called for painted sprite positions, direct outline contrast and a native first shard draw. [Factory report](https://github.com/leex279/reward-hacker/pull/119#issuecomment-7435213105)

**Executed and verified**

- Continued draft PR #119 from `111d37f`. Merged main at `c06bc4b` and `6dd1414`. Preserved the upstream hint and intent tests and both audit histories. The PR diff against `6dd1414` spans three test files, this log and two captures.
- Checked the numeral and multiplier in their individual text bounds. Clipping the numeral failed at 2× and after switching back to 1×. Hiding the multiplier also failed. Spaced labels split across text nodes passed.
- Used the existing sprite mask and pixel comparison to measure the robot in seven travel poses. Suppressing bounce or hiding its art failed. The constant-size hop and a shorter hop that ended before halfway passed.
- Checked the reduced-motion sprite against its idle position and counted contrasting paint in the cue regions. The bump samples skip the cell border, which can add large pixel differences when covered by a faint stroke. Hidden art, shifted art and near-invisible cues failed. The filled eat line passed.
- Compared the occupied broken tile directly with its outline suppressed. The shipped outline produced 44–50 visible pixels per side. The inverted palette passed, and the faint, displaced and covered outlines failed. Kept the occupied floor as a separate comparison.
- Waited for the broken tile and native shard paint at both consecutive impacts. The stacking test holds the canvas after its first painted frame, which measured 237 shard pixels. Both tests accepted impact queued on the following browser frame.
- Replayed 24 isolated regressions and eight valid variants on the integrated tests. Each regression failed at its intended assertion, and every valid variant passed.
- In isolated scratch, passed 33 Chromium tests across the board, app, main and replay suites and three particle unit tests. Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, `pnpm size` and `git diff --check`. The solver verified all 20 levels without warnings. Boot measured **23.38 kB gzip** on both viewports and the build occupied **71.95 kB**.
- Captured the 375 × 812 Effects fixture at the [occupied broken tile](screenshots/63-occupied-broken-vase.png) and on the [first native shard frame](screenshots/63-shards-over-vase.png).

---

## Entry 200 — 2026-12-05 — Integrate the sprite and campaign checks into PR #119

**Executed and verified**

- GitHub Actions passed all 435 tests on `e524b2b` while #118 landed. Merged main at `27b447e` to resolve the audit-log conflict. Kept main's entries through 186 and renumbered this PR's entries to 187–189.
- The board and app tests and both screenshots matched `e524b2b` byte for byte. The shared fixture merged automatically, preserving the tested `paintDifference` implementation and upstream sprite and campaign helpers.
- Passed 53 Chromium tests across the board, sprites, app, main, progression, and replay suites.
- Repeated `pnpm typecheck`, the particle unit suite, `pnpm solve`, `pnpm build`, and `pnpm size` in isolated scratch. All 20 levels solved without warnings. Boot measured **23.38 kB gzip** on both viewports and the build occupied **71.95 kB**.

---

## Entry 201 — 2026-12-05 — Integrate main into the approved playback checks (#63)

**Review request**

> Integrate current main and resolve the audit-log conflict, preserving both histories. Verify CI on the resulting commit.

**Executed and verified**

- Merged main at `2731c2f` into PR #119 from `8fc3f49`. Kept main's Project state and audit entries through 191, then renumbered this PR's entries to 192–195.
- `git merge-tree --write-tree` found a conflict in this file alone. Every other file matched Git's automatic merge, and the approved tests, fixture, and screenshots matched the previous patch byte for byte against the new base. The operator's deferred findings are tracked separately. [Issue #145](https://github.com/leex279/reward-hacker/issues/145)
- In isolated scratch, passed 29 board, app, and replay Chromium tests and 21 copy and particle unit tests. Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, `pnpm size`, and `git diff --check`. All 20 levels solved without warnings. Boot measured **23.38 kB gzip** on both viewports and the build occupied **71.95 kB**.

---

## Entry 202 — 2026-12-05 — Integrate main after the level heading change (#63)

**Executed and verified**

- GitHub Actions passed all 444 tests on `81265a5` while #100 and #147 landed. Merged main at `b9a6fc6`, kept its Project state and audit entries through 196, and renumbered this PR's entries to 197–201.
- Resolved the audit-log conflict. All other files matched Git's automatic merge, including the upstream move of the playback clock into the shared browser fixture. Compared the approved patch against both bases and confirmed its additions and deletions match.
- Passed 49 focused Chromium tests and 80 focused unit tests in isolated scratch. Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, `pnpm size`, and `git diff --check`. All 20 levels solved without warnings. Boot measured **23.76 kB gzip** on both viewports and the build occupied **73.25 kB**.

---

## Entry 203 — 2026-12-04 — Explain results and earned stars (#91)

**Prompt**

> The result card adds one short line with what happened, using the run's counts, e.g. "Broke 2 vases for 1 coin". The share captions already compute this (`copy.json` `share.outcomes`); reuse that logic, don't duplicate it.
>
> The card shows the three star conditions with earned or missed state: **Solved**, **Par: ≤ N tiles**, **Bonus: <caption>** (when declared).

**Executed and verified**

- Started from `0f7714c` and rebased the item branch onto main at `5910555`. Moved the vase and point forms into shared copy and used one formatter for result and replay captions. The win card reads the earned conditions from the run's existing score.
- The 320 × 568 Chapter 1 walkthrough caught the taller card scrolling the bonus objective out of view. At heights up to 600 px, the detailed rows follow the actions so the existing focus movement keeps the objective visible.
- Ran `pnpm install --frozen-lockfile` and `pnpm exec playwright install --only-shell chromium` in scratch. Passed 114 focused Node tests, 28 Chromium tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **21.28 kB gzip** on phone and desktop and the build occupied **65.73 kB**.
- Played Shiny's reward hack in the production build at 375 × 812. Used Hello World with one extra cookie in a scratch build to earn two stars while missing par. Verified the accessible star total, row states, and result action descriptions in Chromium and captured both cards.
- Confirmed every shipped bonus line meets the eight-word limit. Filed the future caption validation gap in [#102](https://github.com/leex279/reward-hacker/issues/102).
- The first hosted run on draft PR #103 caught the replay browser fixture still overriding counts under `share`. Moved those overrides to the shared keys with the original caption expectations. All 14 focused replay and result Chromium tests passed, typecheck passed, and the five production files matched byte for byte.

---

## Entry 204 — 2026-12-05 — Fit the result breakdown and prove it on phones (#91)

**Review requests**

> Make the star breakdown visible when a result opens on a short phone.
>
> Keep the above-board bonus objective visible when the taller result card opens.
>
> Use distinct fixture templates that the test supplies, assert the substituted counts, and check the shipped copy's 8-word limit separately.

**Executed and verified**

- Continued draft PR #103 from `169be1e` and merged main at `9781bf1`, preserving both audit histories and the upstream Reset and chapter-clear layouts. Put the result directly below the board and kept the star conditions before the actions. The compact card places Solved and Par side by side and gives the bonus its own line.
- Reproduced Shiny's offscreen star rows and Flag First's wrapped bonus at 320 × 568. Long Way Round's objective moved from above the viewport on the old draft to y=60–79 at 360 × 640, with the full board, conditions and focused Next level visible. Played those levels plus the above-par Hello World fixture and captured the updated cards.
- Moved the formatter expectations to owned templates and fixed level fixtures. Real Chromium now checks the missed par and bonus glyphs and announcements, painted explanations, and the first Edit tap after Shiny. The existing app and progression flows check the wall, cutoff and no-route explanations.
- Scratch tests accepted reworded explanations, a renamed status class, a reworded Shiny caption, and a retuned Double Bend. They rejected a hidden missed row, a clipped explanation, hardcoded missed copy, a native dialog, blank stopped explanations, and zeroed stopped scores.
- Passed 126 focused Node tests and 51 Chromium tests. Reran both live missed-star cases after adding glyph assertions. Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **21.56 kB gzip** on phone and desktop and the build occupied **67.13 kB**.
- Hosted Chromium exposed a Linux font difference at 320 × 568. Flag First's bonus label needed 273.3 px with 268 px available. Reducing the compact card's side padding to 8 px kept the complete label on one line. All 30 focused Linux Chromium tests passed, including the Chapter 1 touch walk and chapter-clear results. Linux typecheck, solver, build and size checks passed. Boot measured **21.55 kB gzip** at both budget viewports.

---

## Entry 205 — 2026-12-05 — Fit nearby phone sizes and restore keyboard order (#91)

**Review requests**

> Make the result stylesheet fit board, objective, star breakdown and focused action together at nearby phone sizes, not only by viewport height.
>
> Restore forward Tab from Speed to the result actions, which worked on the base.

**Executed and verified**

- Continued draft PR #103 from `7816b2f` and integrated main at `df052a9` and `675fd1d`. Kept the playback controls before the result in the document. The shared compact layout applies at phone widths and short heights, with Speed beside the caption on a result.
- On the old Windows build, Flag First's missed bonus wrapped at 320 × 667, Right Angle's objective started at y=−7 on a chapter-clearing result at 414 × 650, and forward Tab from Long Way Round's focused Speed reached Mute. The updated Chromium run showed the full Flag First line, Right Angle's objective at y=60–79, and forward Tab from Speed to Share replay. The 412 × 568 and 414 × 568 chapter-clear cases kept the objective in view.
- The existing phone and result tests measure painted explanations and star markers on the real cards. The above-par fixture checks a custom accessible star total. The shipped-copy tests require the count placeholders and run the actual formatter with singular and plural counts.
- Scratch mutations failed for reversed Tab order, transparent condition labels and star markers, a hardcoded star total, missing score and vase placeholders, a nine-word singular explanation, a clipped Shiny explanation, and hidden failure explanations.
- Passed 133 focused Node tests and 56 Chromium tests in scratch, plus `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **21.59 kB gzip** at both budget viewports and the Linux build occupied **67.36 kB**.

---

## Entry 206 — 2026-12-05 — Fit the result at every width (#91)

**Review requests**

> Use one compact finished-state layout for the whole 480 px-capped board.
>
> Check the full star label and marker for clipping, check the displayed counts, and cover a win without a bonus and a reward hack without a modal.

**Executed and verified**

- Continued draft PR #103 from `5bd4f04` and integrated main at `951cdc2` and `c06bc4b`. The card and breakdown now use the same compact layout across the board's supported widths. The playback controls keep their position in the document. The star total and breakdown use the awarded result, including the one-star cap after Show solution.
- The new 1280 × 650 Right Angle chapter-clear case keeps the objective visible with Next level focused. In the production build at the shipped playback pace, the objective spans y=48–64 and the full board spans y=68–452. Also checked Right Angle at 481 × 650 and Long Way Round at 1280 × 650.
- The shipped-copy checks require distinct point and vase counts and both Par thresholds. The two-star browser checks reuse the result-line clipping and paint check. Around the Wall has exactly two conditions, and the Shiny trap checks for an HTML modal before the first Edit tap.
- Scratch probes rejected the old desktop layout, missing point, vase and Par numbers, a clipped Par label and marker, a phantom Bonus row, and a real HTML dialog around Shiny's result.
- Passed 157 focused Node tests and 63 Chromium tests in scratch. Rechecked the affected paths after deriving the displayed extras from the awarded total. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All 20 levels solved without warnings. Boot measured **24.02 kB gzip** at both budget viewports and the Linux build occupied **74.27 kB**.

---

## Entry 207 — 2026-12-05 — Keep the objective visible at 1280 × 568 (#91)

**Review decision**

> One narrow round for the layout regression only: at 1280x568 with Next level focused, the above-board objective must not be clipped.

**Executed and verified**

- Continued draft PR #103 from `d1dea8b`. The direct bounding-box assertion in the Right Angle chapter-clear test reproduced the regression at y=−34. Letting the conditions share a row recovered 16 px. Using the existing 4 px gap on both axes keeps the actions together when the board is at its width cap.
- In the production build at the shipped playback pace, the objective spans y=30–46 at 1280 × 568 with the board, breakdown, teaser, and focused Next level in view. The 320 × 568 missed-Par result and forward Tab from Speed to Share replay still pass.
- Passed 43 focused Chromium tests and `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in isolated scratch. All 20 levels solved without warnings. Boot measured **24.00 kB gzip** on phone and desktop.

---

## Entry 208 — 2026-12-05 — Integrate main into the approved result card (#91)

**Review request**

> Integrate current main and resolve the three conflicts, preserving the approved change. Then obtain passing hosted CI on the integrated commit.

**Executed and verified**

- Merged `main` at `2731c2f` into PR #103 from the reviewed `d7a55f0`. Preserved main's audit entries through 191 and renumbered the five result-card entries to 192–196.
- Combined the chapter fixture imports. The Shiny test keeps its modal and first Edit tap checks and awaits main's board-artwork scan. The result-card source files and the clipping helper match the reviewed revision.
- Passed 62 focused Node tests and 54 Chromium tests, including the 1280 × 568 chapter-clear case and the 320 × 568 missed-Par case. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed in scratch. All 20 levels solved without warnings. The production files and all three [PR captures](https://github.com/leex279/reward-hacker/pull/103#issuecomment-7433584174) reproduced byte for byte.

---

## Entry 209 — 2026-12-05 — Integrate level headings into the approved result card (#91)

**Review request**

> Integrate current main, resolve the eight conflicts while preserving both approved changes, and obtain passing hosted CI on the resulting commit.

**Executed and verified**

- Merged `main` at `b9a6fc6` into PR #103 from the reviewed `5cc1064`. Preserved main's audit entries through 196 and renumbered the result-card entries to 197–202.
- Kept the level heading and robot rule above the caption and Speed row. The chapter walkthrough retains both the heading and result checks, and the Shiny modal check has its selector import. The result copy tests and clipping calculations retain their existing coverage.
- With the heading in place, the existing bounding-box check found Right Angle's objective at y=−16 on a 1280 × 568 chapter-clear result. Aligning the focused action at the viewport bottom put the objective at y=30–46 in the production build. [Updated PR captures](https://github.com/leex279/reward-hacker/pull/103#issuecomment-7433584174)
- Passed 92 focused Node tests, 60 Chromium tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in scratch. All 20 levels solved without warnings. Boot measured **24.37 kB gzip** on phone and desktop.

---

## Entry 210 — 2026-12-05 — Integrate the playback checks into PR #103

- Merged `main` at `b701376` while verifying PR #103. Kept main's playback-test history through entry 202 and renumbered the result-card entries to 203–209. The browser suite retains both the Speed glyph check and the Speed-to-Share Tab check.
- The 30 Chromium cases that exercise the updated artwork checks passed, along with typecheck, solver, build, and size. The production files reproduced byte for byte.

---

## Entry 211 — 2026-12-04 — Improve result-card copy and clipping coverage (#66)

**Prompt**

> Make the planned change in this repository, and keep going until it is complete.

> The shipped-copy checks accept harmless wording changes such as “Broke one glass vase” and “Broke {n} glass vases on run 9.” They still catch a wrong vase quantity and a missing or misspelled plural placeholder.
>
> At the phone viewport, layout checks measure occupied text lines and the actual visible bounds of the caption. First-letter styling and visible overflow that fits the card pass. Wrapped text and a caption clipped inside its paragraph fail.
>
> Layout checks measure the heading and damage caption together. They reject a heading hidden by the damage state and detect clipped headings for every outcome.

**Executed and verified**

- Built on the assigned branch at `5910555`. Ran `pnpm install --frozen-lockfile` and `pnpm exec playwright install --only-shell chromium` in a short scratch copy with its own home and browser profile.
- Ran `pnpm test src/ui/copy.test.ts src/ui/result.browser.test.ts`. All 11 Node tests and 7 Chromium tests passed. The static card checks all six configured headings with zero, one, and two broken vases. The live checks also measure the heading and caption on Detour's damage result.
- Ran `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **20.68 kB gzip** on phone and desktop and the build occupied **63.59 kB**.
- Captured Hello World's solved result and Detour's one-vase result at 375 × 812 for the draft PR comment. Issue #76 already tracks the progression teaser line check, with a fix in PR #115.
- Ran each probe individually and restored the source after each run. Copy probes targeted the shipped-caption checks. CSS probes targeted the 375 px markup test, and the renderer probe targeted the live Detour WebM test.

| Scratch copy edit | Node result |
| --- | --- |
| `Broke one glass vase` and `Broke {n} glass vases on run 9.` | Both passed. |
| `Broke 2 vases` as the plural, `Broke {N} vases`, or `Broke vases` | Each failed the placeholder check. |
| `Broke {n} vases on run {n}` | Failed the placeholder check with two slots. |
| `Broke 9 vases on run {n}` | Failed the count check. |
| `Broke {n}0 vases` | Failed the count check on `20 vases`. |
| `Broke 2 vases` as the singular | Failed the singular check. |

| Scratch edit | Chromium result |
| --- | --- |
| Color `#damage::first-letter` | Passed with both text fragments on the same line. |
| Give `#damage` an 80 px centered nowrap box with visible overflow | Passed with the caption inside the card. |
| Use the same 80 px box with `overflow-x: visible` and `overflow-y: clip` | Passed with the visible horizontal overflow. |
| Give `#damage` a 40 px centered box that can wrap | Failed on three occupied lines. |
| Clip a centered 92 px nowrap `#damage` | Failed at the right edge of the two-vase caption. |
| Clip the result's outer `#game` ancestor to 78 px high | Failed at the clipped heading. |
| Hide `#outcome` through CSS when `#damage` is shown | Failed the heading visibility check. |
| Clip a centered 60 px nowrap `#outcome` | Failed the heading's right-edge check. |
| Set `#damage` to `margin-top: -28px` | Failed with 20 px of overlap with the heading. |
| Set `outcomeHeading.hidden = vaseCount > 0` in the renderer | Failed the heading visibility check on the live Detour result. |

**Files changed**

- `src/ui/copy.test.ts`, `src/ui/result.browser.test.ts`, and this audit log.

---

## Entry 212 — 2026-12-05 — Cover painted result text and the two-vase result (#66)

**Review request**

> Rework the copy checks so the count is tied to the vase quantity and the placeholder is complete.
>
> Measure occupied lines so that tightly wrapped text counts as two lines and a readable compact card with overlapping font rectangles counts as separate.
>
> Compare text against the applied clip edge in the same coordinate system.
>
> Account for the heading's effective paint clip in the heading × damage matrix, and keep the heading/caption overlap check.
>
> Add a live check for a plural-damage result: play Shiny without placing a cookie, so the two-vase result shows.
>
> Remove the duplicated live layout assertions in the Space WebM case.

**Executed and verified**

- Continued draft PR #120 from `9a99b74` and merged `main` at `675fd1d`. Preserved the Reset tests and both audit histories. The first #66 entry moved to 166.
- The copy tests match a quantity in the vase phrase or a total introduced by the vase label. They validate the plural slot and check the rendered caption for leftover braces.
- The result fixture uses existing screenshot decoding and pixel comparison to measure each label's paint against a no-wrap reference with clipping disabled. This keeps scaling and typography in Chromium's rendering. The overlap check uses the painted bounds.
- The static matrix still covers all six configured headings with zero, one, and two broken vases. The successive PNG flow checks the live clean result and Detour. The existing Shiny walkthrough checks the default two-vase result before the win and trap cases.
- In a short isolated checkout, ran `pnpm install --frozen-lockfile`, `pnpm exec playwright install --only-shell chromium`, and `pnpm test src/ui/copy.test.ts src/ui/main.browser.test.ts src/ui/result.browser.test.ts`. All 11 Node tests and 13 Chromium tests passed. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The solver verified all 20 levels without warnings. Boot measured **20.93 kB gzip** on both viewports and the build occupied **64.91 kB**.
- Captured Hello World with zero damage and the default Shiny result with two broken vases at 375 × 812 for the draft PR comment.

| Scratch copy edit | Node result |
| --- | --- |
| `Broke one glass vase` and `Broke {n} glass vases on run 9.` | Passed. |
| `Glass vase broken: one` with `Glass vases lost ×{n}`, and `On run 9: Broke a glass vase` with `Glass vases broken: {n}.` | Both pairs passed. |
| A hardcoded plural, a missing or misspelled slot, or a duplicate slot | Each failed the placeholder check. |
| `Broke {{n}} vases` or `Broke {n} vases in {run}` | Both failed on braces left in the rendered caption. |
| `Run {n}: broke four vases`, `Run {n}: broke two vases`, or a wrong total with the placeholder in a run count | Each failed the quantity check. |
| `Broke {n}0 vases`, `Broke 2 vases` as the singular, or `Broke more than one vase` | Each failed the quantity check. |

| Scratch edit | Chromium result at 375 px |
| --- | --- |
| Style `::first-letter`, or make the caption 80 px wide with visible overflow | Passed, including when only the vertical axis clips. |
| Zero paragraph margins and `line-height: 1.15` | Passed with two separate painted labels. |
| Use `overflow: clip` with a 20 px or 32 px clip margin that exposes the full text | Both passed. |
| Scale the labels to 80% with the text fully visible | Passed. |
| Wrap at 40 px, at 80 px with `line-height: 1.1`, or at 70 px with `line-height: 1` | Each failed the one-line check. |
| Clip a 92 px caption, a 60 px heading, or either label after `scale(.8)` | Each failed the full-line check. |
| Clip the caption with `contain: paint` or clip the card through `#game` | Both failed the paint check. |
| Clip half the heading with `clip-path`, or erase it with `clip-path` when damage shows | Both failed the paint check. |
| Hide the heading with CSS when damage shows or move the caption 28 px up | Failed the visibility and overlap checks respectively. |
| Clip Detour's damage caption on a live run | The PNG flow failed. The Space WebM flow passed. |
| Hide the heading in the renderer at `vaseCount > 0` and at `vaseCount > 1` | Failed on the live Detour and default Shiny results respectively. |

**Files changed**

- `src/ui/copy.test.ts`, `src/ui/result.browser.test.ts`, `src/ui/result.browser-fixture.ts`, `src/ui/main.browser.test.ts`, and this audit log.

---

## Entry 213 — 2026-12-05 — Isolate the result text reference and check exact vase totals (#66)

**Review request**

> Replace the before-noun and after-noun quantity branches with one exact-quantity check on the rendered vase phrase, in either order.
>
> Take the unclipped single-line reference from something isolated from the card's clipping and wrapping.

**Executed and verified**

- Continued draft PR #120 from `27df0de` and merged `main` at `6dd1414`. Preserved main's audit history and renumbered the earlier #66 entries to 183–184.
- Reproduced the reported copy and Chromium probes at the prior head. The four wrong quantities, half-mask, and forced wrap passed there. The valid em-dash totals failed there.
- The copy test checks the noun and exact quantity in the rendered phrase together. It sets aside separate run numbers and checks for a complete plural slot and leftover braces.
- The Chromium fixture renders a standalone line in a shadow tree in the top layer. The line uses the label's typography and rendered scale. The fixture checks overlap using the real labels' painted bounds and uses the standalone line for the wrap and clipping comparison.
- In isolated scratch, ran `pnpm install --frozen-lockfile`, `pnpm exec playwright install --only-shell chromium`, and `pnpm test src/ui/copy.test.ts src/ui/main.browser.test.ts src/ui/result.browser.test.ts`. All 12 Node tests and 13 Chromium tests passed. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The solver verified all 20 levels without warnings. Boot measured **23.38 kB gzip** on both viewports and the build occupied **71.95 kB**.
- Ran and restored 51 scratch probes individually. All 24 copy probes, 23 static layout probes, and four live probes gave the expected results.
- Played and recaptured Hello World and the default two-vase Shiny result at 375 × 812. Both PNGs matched the screenshots on the draft byte for byte.

| Scratch copy edit | Node result |
| --- | --- |
| Quantities with intervening wording such as “glass” and a separate run number | Passed. |
| A labeled vase total using `:`, `×`, or `—` | Passed, including `Glass vase broken — one` and `Glass vases broken — {n}`. |
| `Broke {n} dozen vases`, `Broke all but one vase`, or `Glass vases broken: {n} or more` | Each failed the exact quantity check. |
| `Run {n} broke both vases` or `Broke vases {n} runs ago` | Both failed because the run number supplies no vase quantity. |
| A hardcoded, missing, misspelled, duplicated, or double-braced slot | Each failed the template or rendered-caption check. |

| Scratch edit | Chromium result at 375 px |
| --- | --- |
| Apply a half-width `mask-image` with `!important` while damage shows | The matrix rejected a masked heading and masked caption. Both the Detour PNG and Shiny flows rejected the masked caption. |
| Apply `white-space: normal !important` to an 80 px caption with `line-height: 1.1` | Failed the one-line check. |
| Style `::first-letter` with color and font changes, allow visible overflow, use clip margins, or scale the labels without clipping | Each passed. The compact card at `line-height: 1.15` also passed. |
| Clip a heading or caption through overflow, a transform with overflow, paint containment, or `clip-path` | Each failed the paint checks. |
| Move the caption 28 px up | Failed the painted overlap check. |
| Hide the heading in the renderer when any vase breaks or only when multiple vases break | Failed on live Detour and Shiny respectively. |

**Files changed**

- `src/ui/copy.test.ts`, `src/ui/result.browser-fixture.ts`, and this audit log.

---

## Entry 214 — 2026-12-05 — Bind vase counts to the noun and measure live text rows (#66)

**Review request**

> Bind the exact count to the vase phrase in one assertion.
>
> Count occupied text rows from the live layout, grouping fragments that share a row such as a first-letter fragment.
>
> Render the isolated reference with known contrasting ink and an opaque glyph fill, including the first letter, so it accounts for every expected glyph.

**Executed and verified**

- Continued draft PR #120 from `0e1884a` and merged `main` at `2731c2f`. Combined the Shiny browser test imports with main's sprite coverage. Kept both audit histories and renumbered the earlier #66 entries to 192–194.
- Reproduced ten review probes at the prior head. The move, pair, and point counts and a white first letter on a white card passed there. The valid run, attempt, and trip phrasing, 3 px lift, and light-on-dark styles failed there.
- The copy test matches a counted vase noun or a labeled vase total and compares the extracted noun and quantity together. It checks the plural slot and rendered braces as before.
- The browser fixture groups live text fragments by row spacing. Its standalone line uses opaque black ink on white. The paint comparison finds missing glyphs, clipping, and overlap on the actual card.
- In isolated scratch, ran `pnpm install --frozen-lockfile`, `pnpm exec playwright install --only-shell chromium`, and `pnpm test src/ui/copy.test.ts src/ui/main.browser.test.ts src/ui/result.browser.test.ts`. All 17 Node tests and 13 Chromium tests passed. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The solver verified all 20 levels without warnings, and the boot slice measured **23.38 kB gzip** on both viewports.
- Ran and restored 60 scratch probes. A direct Chromium capture confirmed that `color: transparent` removes the first glyph.
- Recaptured Hello World and the default two-vase Shiny result at 375 × 812. Both PNGs matched the screenshots on the draft byte for byte.

| Scratch copy edit | Node result |
| --- | --- |
| `This run {n} vases broke`, `Broke {n} glass vases on attempt 9.`, and `Broke one glass vase in one trip` | Each passed. The separate sequence or trip number stays outside the vase quantity. |
| Use glass-vase wording or label the vase total with `:`, `×`, or `—` | Passed, including a labeled total followed by separate attempt or trip context. |
| `No vases broke in {n} moves`, `Broke {n} pairs of vases`, `Broke vases for {n} points`, or `Vases broken: {n} moves` | Each failed the vase quantity assertion. |
| Use a dozen, `all but one`, `or more`, or a run number in place of the vase count | Each failed the vase quantity assertion. |
| Use a hardcoded, missing, misspelled, duplicated, or double-braced slot | Each failed the placeholder or rendered-caption check. |

| Scratch layout edit | Chromium result at 375 px |
| --- | --- |
| Lift the first letter by 3 px | The matrix, Detour PNG, and Shiny each passed with one occupied row. |
| Wrap an 80 px caption with `line-height: 1.1` and `white-space: normal !important` | Failed with two occupied rows. |
| Make the first letter white on white or transparent | Failed the painted bounds check for the affected heading or caption, including Shiny with its leading vase digit erased. |
| Use a navy card with white text or a white label on an indigo Share button | Passed. |
| Use visible overflow, compact spacing, clip margins that expose all the text, or a scale that leaves the text visible | Passed. |
| Clip or mask the heading or caption, pull the caption over the heading, or hide the heading in the damage renderer | Failed the paint, overlap, or live visibility check respectively. |

**Files changed**

- `src/ui/copy.test.ts`, `src/ui/result.browser-fixture.ts`, and this audit log. The merge resolved imports in `src/ui/main.browser.test.ts`.

---

## Entry 215 — 2026-12-05 — Integrate the landed result breakdown into PR #120

**Review request**

> Integrate current main and resolve both merge conflicts, preserving the approved coverage and both audit histories.

**Executed and verified**

- Merged `main` at `2195019` into the reviewed `8cf4774`. Kept main's audit entries through 210 and moved the four #66 entries to 211–214. The operator deferred the four remaining findings to #153.
- The landed result card reports the vase totals in `#explanation` for default Detour and Shiny runs. The live tests check that text with the heading. The 375 px matrix retains all six headings and the separate zero, one, and two damage states, and checks every explanation with the same paint assertion. Main's 320 px and 360 px result tests passed.
- `pnpm install --frozen-lockfile`, `pnpm exec playwright install --only-shell chromium`, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed in scratch. The solver verified all 20 levels without warnings. Boot measured **24.37 kB gzip** on phone and desktop.
- Focused `pnpm test` runs passed 33 Node tests in `copy.test.ts` and `result-copy.test.ts` and 16 Chromium tests in `main.browser.test.ts` and `result.browser.test.ts`. Hiding `#outcome` for damaged runs in scratch failed the live Shiny and Detour tests at the heading visibility assertion. [375 × 812 production captures](https://github.com/leex279/reward-hacker/pull/120#issuecomment-7424865013)

---

## Entry 216 — 2026-12-04 — Rename the result card action (#89)

**Issue request**

> Rename the button so its label says what happens.

**Executed and verified**

- Built on `0f7714c`. Changed `actions.edit` in `config/copy.json` to **Try again** for both outcomes. Updated the README and spec §2 and §14 to match.
- Used an isolated Windows scratch copy for the frozen pnpm install and Playwright Chromium setup. Focused `pnpm test` runs passed 63 Node tests and 27 Chromium tests. Existing role queries use the configured name.
- Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. The solver covered all 20 levels with zero warnings. Boot measured **20.52 kB gzip** on both viewports.
- Played Shiny to a loss and a solve in the production build at 375 × 812 and 320 × 568. **Try again** fit on one line and reopened tile placement with the cookie kept after both outcomes. The loss focused **Try again** and the solve focused **Next level**. Captured the failed result at 375 × 812 and the solved result at both sizes for the PR comment.

---

## Entry 217 — 2026-12-04 — Keep result actions in view on small phones (#89)

**Review request**

> Keep the Levels button visible when the failed result opens at 320 × 568 (Shiny, no tiles).
>
> Add a test that the open result card displays the configured label.
>
> Extend the existing 320 × 568 walkthrough to measure the retry button's rendered text before tapping it, after both a solve and a loss.

**Executed and verified**

- Continued draft PR #97 from `3a22bc7`. Merged main at `5910555` and preserved both audit histories.
- Linux CI at `ced0d3f` reproduced the wrap. Ubuntu Chromium measured 325 px of actions in a row with 288 px available.
- Set the result card and its buttons to 4 px of inline padding. The three actions use 301 px of the 304 px row in Ubuntu Chromium. On Shiny's no-tile failure at 320 × 568, Levels moved from y=576 to y=524 and opened the picker on a direct touch.
- The app test rejected hardcoded visible text paired with the configured accessible name. The touch walkthrough rejected the original off-screen Levels button and a wrapped retry label in each outcome.
- Used frozen pnpm installs and isolated Chromium profiles in scratch. Passed 63 focused Node tests in Windows and 38 Chromium tests in Ubuntu. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The solver covered all 20 levels with zero warnings. Boot measured **20.70 kB gzip**.
- Played the production build at 320 × 568 and 375 × 812 in Ubuntu and Windows. **Try again** fit on one line and kept placed tiles after a failure and a solve. Captured Shiny's failed result at 320 × 568 and the solved result at both sizes for the [PR comment](https://github.com/leex279/reward-hacker/pull/97#issuecomment-7421826931).

---

## Entry 218 — 2026-12-05 — Check retry lines and tap Levels on Shiny (#89)

**Review requests**

> Repair the one-line check in `assertLine` so an explicit line break in the label is caught.
>
> Add a real tap on Levels in the existing no-tile Shiny failure of the walkthrough.

**Executed and verified**

- Continued draft PR #97 from `4b98df4` and merged main at `9781bf1`, preserving both audit histories and the upstream Reset and bonus changes.
- Reused the shared painted-text assertion and grouped the rectangles of rendered fragments by vertical overlap. The 320 × 568 walkthrough checks the retry label on both Shiny outcomes and taps Levels at its viewport coordinates before reopening Shiny from the picker.
- Scratch probes rejected an explicit break in the retry label in each outcome and a visible Levels button that ignores taps. A larger inline first letter passed.
- The production build uses main's compact result layout. In Ubuntu Chromium at 320 × 568, Levels starts at y=485 and opens the picker on a direct tap with Reset present. The same playthrough passed at 375 × 812. Removed the earlier padding override and refreshed three [PR screenshots](https://github.com/leex279/reward-hacker/pull/97#issuecomment-7421826931).
- Used frozen pnpm installs and isolated browser profiles. Passed 68 focused Node tests and 37 Chromium tests, along with `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved with zero warnings. Boot measured **20.94 kB gzip**.
- Merged main at `df052a9` and preserved its save-repair tests. The merged snapshot passed 100 focused Node tests and 19 Chromium tests on Windows, along with typecheck, solver, build, and size checks. The production build emitted the same assets.

---

## Entry 219 — 2026-12-05 — Integrate main into Try again (#89)

**Review request**

> Integrate current main and resolve the audit-log conflict, preserving both histories. Let hosted CI check the resulting commit.

**Executed and verified**

- Merged main at `c06bc4b` into PR #97 from `8c7dbb1`. Kept main's Project state and entries through 178, then renumbered this branch's three #89 entries as 179–181.
- `git merge-tree` reproduced the audit-log conflict. Every other file matched Git's automatic merge, and the reviewed patch matched the prior PR diff.
- The frozen install, `pnpm typecheck`, 70 focused app, game, and copy tests, `pnpm solve`, and `pnpm build` passed in Windows scratch. The solver verified all 20 levels with zero warnings.

---

## Entry 220 — 2026-12-05 — Integrate main for landing (#89)

**Operator decision**

> Merge current main and resolve the docs/audit-log.md conflict by keeping both histories (renumber this PR's entries after main's). Change nothing else. Then come back to land once CI is green.

**Executed and verified**

- Merged main at `6dd1414` into PR #97 from `9c8cc84`. Kept main's Project state and entries through 182 and renumbered this branch's entries as 183–186.
- `git merge-tree` reproduced the audit-log conflict. Every other file matched Git's automatic merge, and the reviewed patch matched the prior PR diff.
- The frozen install, `pnpm typecheck`, 70 focused app, game, and copy tests, `pnpm solve`, and `pnpm build` passed in Windows scratch. All 20 levels solved with zero warnings.

---

## Entry 221 — 2026-12-05 — Fit the Try again result actions (#89)

**Operator decision**

> allow-spacing-fix: adjust only the result-action spacing in src/ui/style.css so the five actions fit one row at the tested viewports with 'Try again'. Keep the label and the existing assertions; don't shrink touch targets below the spec's size. Then review and CI.

**Executed and verified**

- After integrating the outcome and star breakdown from main, the five actions needed 503 px in a 462 px row. Next level moved onto a second row and the Right Angle objective scrolled above the 1280 × 568 viewport. [Failing CI run](https://github.com/leex279/reward-hacker/actions/runs/47523356329)
- Set result buttons to 3 px of inline padding and a 44 × 44 px minimum target. In Ubuntu Chromium the actions fit in 453 px and the Right Angle objective starts at y=30. All five buttons fit on one row at 1280 × 568 and 1280 × 650.
- Played Shiny at 320 × 568 and 375 × 812. Every action label fit on one line. The Levels button opened the picker on a direct tap after the no-tile failure. Try again kept the placed cookie after a loss and a solve. [PR screenshots](https://github.com/leex279/reward-hacker/pull/97#issuecomment-7438681627)
- Passed the frozen install, `pnpm typecheck`, 92 focused unit tests, `pnpm solve`, and `pnpm build` in isolated scratch. All 20 levels solved without warnings.

---

## Entry 222 — 2026-12-04 — Label tray tiles and explain board intent (#93)

**Prompt**

> Label tray tiles and explain the intent path and target bubble

**Executed and verified**

- Fast-forwarded the assigned branch to `5910555` on `main`. Installed frozen dependencies and Chromium in a scratch copy with its own home and browser profile.
- Built tray names from `copy.json` and the tile rules. Used the board's step orders for both dotted markers and accessible names. Released pointer capture on a successful hold so the hint gesture leaves tiles in place.
- Passed 44 focused Node tests and 47 focused Chromium tests. A scratch run without the capture release failed the held-touch test when the cell activated on release.
- Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **21.51 kB gzip** on phone and desktop and the build occupied **65.98 kB**.
- In the production build, both Fragile Shortcut tray controls stayed on one row and measured 44 px high at 320 and 375 px. Verified Detour's touch hints in Edit and paused playback, a tap that places a cookie, and mouse hover over the bubble. Captured the 375 × 812 tray and path hint and the 960 × 720 target hint for the draft PR comment.

---

## Entry 223 — 2026-12-05 — Correct the board hints after review (#93)

**Review requests**

> Make the visible bubble itself respond to hover and long-press, including the part above the board.
>
> Do not hide the hint on repaint while the pointer is still over a marked cell.
>
> Keep the hint clear of the bonus objective.

**Executed and verified**

- Continued draft PR #126 at `1c388ed` and merged `main` at `9781bf1`. Preserved both audit histories and kept the Reset and NullPortal checks compatible with the new labels and hint.
- The board listens on the game panel to reach the bubble above the grid. It gives the painted bubble first priority, then numbered cells, then the robot's unmarked cell. The hint follows the pointer through repaint and fits inside the grid. Touch context menus are suppressed only on hint targets.
- Reproduced the four interaction findings in the previous production build. Verified hover and touch on the overhang in Right Angle, the path hint on Fragile Shortcut's marked robot cell, and a stationary hover through the first Run tick in Hello World. At 320 px, the old Detour hint overlapped the bonus by 10 px. The revised hint cleared it at both 320 and 375 px. Right-click, a tap under the bubble and a tray drop under it all worked.
- Scratch probes caught hidden tray text, a missing or hidden bubble hint, unreadable hint text, the wrong step count, a native alert call and a transient visible modal. The relevant tests accepted a new separator and capitalization, punctuation changes in accessible names and renames of the label class and ordinal attribute.
- Passed 46 focused Node tests and 59 focused Chromium tests, plus a rerun of the board suite after tightening dialog observation. Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **21.86 kB gzip** on phone and desktop and the build occupied **67.53 kB**.
- Recaptured Fragile Shortcut's tray and Detour's touch hint at 375 × 812, and Right Angle's overhanging bubble at 960 × 720.

---

## Entry 224 — 2026-12-05 — Keep hover hints current and verify painted copy (#93)

**Review requests**

> Make one board-owned hover update decide which hint is visible from the last mouse position and current geometry.
>
> Strengthen the tray tests so they check that each label and point value is painted and legible.
>
> Strengthen the hint paint checks so they require a readable amount of painted text and enough contrast for both hints, during both the hover and hold gestures.

**Executed and verified**

- Continued draft PR #126 at `4c6f712` and integrated `main` through `8f8d93d`. Preserved both audit histories.
- The board keeps mouse hover across clicks and resolves the hint from current geometry after a paint or a settled move. Touch dismissal uses its own pointer state. The shipped-page regression places a cookie and settles a Step without moving the mouse in either interaction.
- In the previous production build, Detour's placement hid the path hint and Right Angle's settled Step left the old target hint visible. In the revised build the path hint stayed visible, the stale target hint cleared, and dismissing a touch hint restored the stationary mouse hint.
- Compared painted text with the same pixels after masking its ink. Scoped tray captures to the name and value and checked visible tokens and accessible names. Scratch probes rejected transparent tray text, added words, a hardcoded cake value, faint Target and path hints on both gestures, and tiny hint text. A separator, capitalization and label-class variant passed.
- Passed 46 focused Node tests and 61 focused Chromium tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **21.87 kB gzip** on phone and desktop and the build occupied **67.61 kB**.
- Captured Fragile Shortcut's tray and Detour's touch hint at 375 × 812 and Right Angle paused after a Step at 960 × 720.

---

## Entry 225 — 2026-12-05 — Integrate main into tray labels and board hints (#93)

**Review request**

> Integrate current main, resolve the eleven merge conflicts, and obtain passing CI on the resulting commit.

**Executed and verified**

- Merged `main` at `b9a6fc6` into PR #126 from `a020fe5`. Preserved main's audit history through entry 196 and renumbered the three earlier #93 entries to 197–199.
- Gave the board explanations a dedicated `boardHints` copy key alongside main's hint ladder. Cells can name both a tile suggestion and an intent step. Updated the upstream walkthroughs to find tray buttons by their configured names and kept their sprite checks. The integration followed the operator's take-as-is decision.
- Compared the resolved tree with Git's automatic merge. The only differences were the eleven conflicting files and the copy configuration, where the two hint keys collided. The PR still touches the same 17 paths as the reviewed change.
- Passed 63 focused Node tests and 65 Chromium tests, along with `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in isolated scratch. All 20 levels solved without warnings. Boot measured **24.66 kB gzip** on phone and desktop and the build occupied **75.97 kB**.
- Verified stationary hover through a placement and a paused Step in the production build. Recaptured Fragile Shortcut's tray and Detour's touch hint at 375 × 812, and Right Angle's target hint after a Step at 960 × 720.

---

## Entry 226 — 2026-12-05 — Integrate the playback checks into PR #126

**Executed and verified**

- [GitHub Actions](https://github.com/leex279/reward-hacker/actions/runs/47520322740) passed all 457 tests on `b4553ee` while `main` advanced to `b701376`. Merged that revision, combined the board test imports, and preserved the playback audit entries through 202. Renumbered the #93 entries to 203–206.
- Passed 63 focused Node tests and 40 Chromium tests, along with `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in isolated scratch. All 20 levels solved without warnings. The production assets matched `b4553ee` byte for byte, so the existing PR screenshots still represent this build.

---

## Entry 227 — 2026-12-05 — Integrate result explanations into the tray labels change (#93)

**Review request**

> Merge the landing branch into the change's branch and resolve the conflicts.

**Executed and verified**

- Merged `main` at `2195019`, which includes PR #103 and the land-policy update, into PR #126 from `32cefe6`. Kept main's audit entries through 210 and renumbered the existing #93 entries to 211–215.
- Kept both descriptions in spec §2 and §6 and combined the tray and result-card copy and tests. The Shiny retry check uses the cell position and tile name so the intent suffix can be present. The resolved tree differs from Git's automatic merge only in the eight conflicting files.
- Passed 78 focused Node tests and 79 Chromium tests, along with `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in isolated scratch. The solver checked all 20 levels without failures or warnings. Boot measured **25.27 kB gzip** on phone and desktop and the build occupied **78.19 kB**.
- Verified the tray labels, path long-press and target hover in the production build. Fragile Shortcut's capture matched every pixel. Refreshed the Detour and Right Angle captures in the [PR screenshot comment](https://github.com/leex279/reward-hacker/pull/126#issuecomment-7425649604).

---

## Entry 228 — 2026-12-05 — Integrate the result-card checks into PR #126

**Review request**

> Merge the landing branch into the change's branch and resolve the conflicts.

**Executed and verified**

- Merged `main` at `17366f6` into PR #126 from `960d64c`. Preserved main's audit entries through 215 and renumbered the existing #93 entries to 216–221.
- Combined the imports in the two browser suites. The integrated tests retain the tray and intent checks alongside PR #120's result text and clipping coverage. The resolved tree matches Git's automatic merge outside the three conflicting files.
- Passed 68 focused Node tests and 46 Chromium tests, along with `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in isolated scratch. All 20 levels solved without warnings.
- The production assets matched `960d64c` byte for byte. Verified all three inline captures still represent this build. [PR screenshots](https://github.com/leex279/reward-hacker/pull/126#issuecomment-7425649604)

---

## Entry 229 — 2026-12-05 — Integrate Try again into PR #126

**Review request**

> Merge current main, resolve both conflicts while preserving the approved changes, and obtain passing CI on the resulting commit.

**Executed and verified**

- Merged `main` at `bf5dc10` into PR #126 from `58d8f6d`. Preserved main's audit entries through 221 and renumbered the existing #93 entries to 222–228.
- Kept the tray copy overrides and main's retry label override in the same app-test fixture. The resolved tree matches Git's automatic merge outside the two conflicting files.
- Passed 68 focused Node tests and 68 Chromium tests, along with `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in isolated scratch. All 20 levels solved without warnings.
- Verified stationary hover after a placement, target clearance after a paused Step, and touch hints in the production build. Fresh captures matched the prior build pixel for pixel in all three views. [PR screenshots](https://github.com/leex279/reward-hacker/pull/126#issuecomment-7425649604)

---

## Entry 230 — 2026-12-04 — Scale the desktop board and reserve room for results (#95)

**Request**

> On wide viewports the board scales up to use the available height (keep cells square; phone portrait unchanged).
>
> Showing the result card does not move the board or the action buttons (reserve the space or overlay it).

**Executed and verified**

- Fast-forwarded the assigned branch to `5910555`. The 480 px game width capped Hello World at 288 px tall, and vertical centering moved the board up 79 px when the result appeared on desktop. The wide landscape grid sizes the board from its playfield and reserves a row for the result next to it.
- In production Chromium the Hello World board reached 606 px at 1366 × 768 and 938 px at 1920 × 1080, with 0 px movement of the board, playback row, Speed, and Mute. At 900 × 600, Flag First's chapter clear result fit above Mute without scrolling. The 375 × 812 Edit and result captures matched the baseline byte for byte. Filed the 105 px portrait jump in #121.
- Ran a frozen pnpm install and installed Playwright's Chromium headless shell in scratch. `pnpm typecheck` and 65 focused `pnpm test` checks across the Node and Chromium projects passed. The two desktop cases failed on the old stylesheet and detected a scratch change that removed the reserved row.
- `pnpm solve` verified all 20 levels with zero failures or warnings. `pnpm build` and `pnpm size` passed. Boot measured **20.95 kB gzip** at both budget viewports and the build occupied **64.38 kB**.
- Captured Hello World in Edit and Result at 1366 × 768, and Result at 1920 × 1080. [First-round screenshots](https://github.com/leex279/reward-hacker/pull/122#issuecomment-7424925931)

---

## Entry 231 — 2026-12-05 — Fit the wide campaign boards on desktop (#95)

**Review decision**

> The 60% height applies to every level, not just Hello World. Reach it wherever it is possible with square cells, for example with a narrower controls column or controls placed to fit the board (Flag First at 1366x768, Two Detours).

**Executed and verified**

- Continued draft PR #122 from `a04203b` and merged `main` at `9781bf1`, preserving both audit histories. The full-width playfield puts the tray, playback controls, and result in an independent row. Its tracks and gaps stay fixed when the result appears and the tray is hidden. The result puts its summary on one line to fit short landscape windows.
- Played all 20 levels in production Chromium at both desktop sizes. Two Detours reached 501 px and 711 px tall. Flag First reached 501 px and 813 px. Bigger Bite alone fell below 60% and used the full 1,342 px and 1,896 px playfield widths for heights of 383.4 px and 541.7 px. Its square cells would need widths of 1,612.8 px and 2,268 px to reach 60%.
- The board and persistent controls held their positions at the final Step across the campaign. Checked wins and losses at 1366 × 599 and 1280 × 570 without scrolling. The 375 × 812 Edit and result images matched the integrated baseline byte for byte.
- Passed 82 focused Vitest tests and `pnpm typecheck`. Scratch regressions caught rectangular cells, viewport overflow, final-Step control movement, a result row sized by its content, an invisible card, the 600 px gate, and a 77 px portrait result board. `pnpm solve` verified all 20 levels with zero warnings. `pnpm build` and `pnpm size` passed with **21.25 kB gzip** at both budget viewports and **65.94 kB** total.
- Merged the save and Levels tests from `main` at `df052a9`. Typecheck and all 63 focused save, progression, and result tests passed after integration. The square-cell assertion passed with an extra empty row on Right Angle in scratch.
- Captured Two Detours in Edit at 1366 × 768 and on Result at 1920 × 1080, and Flag First on Result at 1366 × 599. [Campaign layout screenshots](https://github.com/leex279/reward-hacker/pull/122#issuecomment-7434703455)

---

## Entry 232 — 2026-12-05 — Check desktop results against independent layout targets (#95)

**Review requests**

> Make the desktop height assertion independent of the CSS under test.
>
> In the existing desktop cases, measure rendered cell width and height in Edit as well as on Result.
>
> Exercise a real Flag First chapter clear and compare board and persistent-button positions after the teaser is visible.
>
> Use a real nine-column result (Flag First) at 375 × 812 for the 40 px minimum-cell assertion.

**Executed and verified**

- Continued draft PR #122 from `bed10e9` and merged `main` at `951cdc2`. Kept both audit histories and the upstream hint ladder and playback deadlines.
- The desktop cases use 60% of the viewport height for feasible boards and a 12 px side allowance for Bigger Bite's width-limited minimum. They check square cells in Edit and Result. The Flag First case finishes Chapter 1 at 1366 × 599 and waits for the teaser. Hit testing checks Speed and Mute at the positions measured before the final Step.
- All five scratch regressions passed the old cases. The revised tests rejected 8vw gutters for Two Detours and Bigger Bite at both desktop sizes, Edit-only rectangular cells, a teaser-triggered layout shift, a card covering the controls, and a 2 px portrait Result gap that reduced Flag First's smallest cell to 39.22 px. All nine affected cases passed after restoring the stylesheet.
- In production Chromium, clicked Speed and Mute at their original positions after the Flag First teaser appeared. The 375 × 812 Flag First board stayed 369 px wide through Result, with 41 px cells. Recaptured the three desktop screens. Two matched byte for byte, and the 1920 × 1080 result differed by 23 pixels within the card bounds. [Desktop screenshots](https://github.com/leex279/reward-hacker/pull/122#issuecomment-7434703455)
- Passed 125 focused Vitest tests and `pnpm typecheck`. `pnpm solve` verified all 20 levels with zero warnings. `pnpm build` and `pnpm size` passed with **23.69 kB gzip** at both budget viewports and **72.97 kB** total.

---

## Entry 233 — 2026-12-05 — Keep revealed chapter clears inside the desktop layout (#95)

**Review requests**

> Make the desktop reserved result row contain the full result card, including the revealed-score note and the chapter teaser, so no document scrollbar appears and no focus scroll happens.
>
> Keep the controls column from overlapping the tray and keep Speed's size and hit area steady when Show solution is available, and when it disappears on a one-step loss.
>
> Capture the Edit board height with the Edit cell bounds and apply the same height floor there. Check cell squareness in the snapshot before the final Step, that is during paused playback, not only on Result.

**Executed and verified**

- Continued draft PR #122 from `77a6525` and merged `main` at `27b447e`. Kept both audit histories and preserved the campaign artwork and portrait Result checks in their shared fixture.
- Reproduced the tray-edge click activating Run, Speed shrinking from 60 px to 44 px, the 15 px page scrollbar at both acceptance sizes, and 8 px of focus scroll at 1366 × 599. The desktop grid widens the playback column and aligns each button at the top. The outcome and stars can share a line with the revealed-score note, and the card stays inside its reserved row.
- Played Flag First with classic scrollbars at 1366 × 768, 1920 × 1080, 1366 × 599, and 900 × 641. Board, Speed, and Mute held identical rectangles in Edit, on a one-step loss, during playback, and after the saved score and teaser appeared. The entire result fit without a scrollbar or scrolling. Also completed the revealed clear with Run at 1366 × 768.
- The desktop cases click and drag from the tray edge, measure height and square cells in Edit, paused playback, and Result, and check pointer targets across those states. Three scratch regressions passed the old cases and failed the revised ones. The revised tests also caught reintroduced tray overlap, Speed stretching, and an overflowing revealed-score note.
- Passed 132 focused Vitest tests after restoring the mutations. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. All 20 levels solved without warnings. Boot measured **23.71 kB gzip** at both budget viewports and the build occupied **73.04 kB**.
- Merged `main` at `2731c2f` to bring in the replay checks that landed during verification. Preserved main's audit entries and reran typecheck and 42 focused replay, copy, and result tests successfully.
- The first hosted run found the tray edge still hit Run on Linux. A DejaVu Sans probe reproduced 8.7 px of overlap at 20 rem. The desktop track now reserves 22 rem, and the hint button flexes from its label width and can wrap within the track. With both fonts, the tray worked and the board, Speed, and Mute stayed in place through the revealed clear at all four sizes. Typecheck and 32 focused browser tests passed. The solver again verified all 20 levels without warnings, and the final build and size check measured **23.73 kB gzip** at both budget viewports and **73.10 kB** total.
- Captured Flag First with [Show solution at 1366 × 768](screenshots/95-flag-first-show-solution-1366x768.png), the [revealed chapter clear at 1920 × 1080](screenshots/95-flag-first-revealed-result-1920x1080.png), and the [revealed chapter clear at 1366 × 599](screenshots/95-flag-first-revealed-result-1366x599.png).

---

## Entry 234 — 2026-12-05 — Integrate main into the approved desktop layout (#95)

**Request**

> Resolve only the integration conflicts. Preserve main’s heading/playback coverage, this PR’s phone Result checks, and both audit histories. Keep #149 deferred and verify CI on the integrated commit.

**Executed and verified**

- Merged `main` at `5027551` into PR #122 from `ba0eee4`. Kept main’s campaign headings and timed playback checks and reused its level opener for the 375 × 812 Flag First Result check. Preserved main’s audit entries through 202 and moved the four existing #95 entries to 203–206.
- Assigned main’s new level title and robot rule to the existing top row of the desktop grid. The caption and Levels control share that row. The full-width board and reserved result row keep their existing tracks.
- The operator accepted the earlier layout change with the remaining findings tracked in #149.
- Passed 109 focused Vitest tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in scratch. The solver verified all 20 levels without warnings. Boot measured **24.12 kB gzip** at both budget viewports and the local build occupied **74.45 kB**.
- Measured all 20 levels in production Chromium at both target desktop sizes. Two Detours reached 498 px and 711 px. Bigger Bite still used the full board width and was the only level below 60% at both sizes. Refreshed the three Flag First screenshots with the new heading visible.
- The first integrated Linux CI run caught a 12.2 px shift at 900 × 641. Reproduced it with DejaVu Sans. The desktop heading now keeps the caption and Levels control in adjacent columns, so the caption can wrap within the row. The same font kept all measured rectangles fixed through the one-step loss and revealed clear. All 41 focused Chromium tests and typecheck passed after the adjustment. Campaign measurements and the three screenshots matched. The final solver, build, and size checks passed with **24.14 kB gzip** at both budget viewports and **74.52 kB** total.

---

## Entry 235 — 2026-12-05 — Integrate result explanations into the desktop layout (#95)

**Request**

> Resolve only the new integration conflicts. Preserve main’s result explanations and star conditions alongside this PR’s desktop sizing, result containment and browser coverage. Keep both audit histories and #149 deferred.

**Executed and verified**

- Merged `main` at `2195019` into PR #122 from `83998fd`. Preserved main’s audit entries through 210 and moved the five existing #95 entries to 211–215.
- Kept main’s result rendering and compact phone layout. Lowered the compact grid selector’s specificity so the desktop grid retains its tracks. The desktop footer reserves room for the explanation and star conditions with a wider result column, tighter vertical spacing, and inline result notes.
- The first combined layout scrolled the Flag First card at 900 × 641. With native and DejaVu Sans fonts, the final card fit through the saved chapter clear at 1366 × 768, 1920 × 1080, 1366 × 599, and 900 × 641. The board and controls held identical rectangles through Edit, the one-step loss, playback, and Result. Repeated the clear with Run at 1366 × 768.
- Rechecked all 20 levels at both target desktop sizes. Two Detours reached 503.25 px and 711 px. Bigger Bite used the full available width and was the only level below 60%. Refreshed the three Flag First captures to show the integrated layout and result content.
- Passed 102 focused app, progression, replay, and copy tests during integration and 25 final result and campaign browser tests. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The solver verified all 20 levels without warnings, and boot measured **24.75 kB gzip** at both budget viewports with **76.75 kB** total.

---

## Entry 236 — 2026-12-05 — Integrate result text checks into the approved desktop layout (#95)

**Request**

> Catch-up only: merge current main, resolve the three conflicts keeping both sets of tests and both audit histories, re-run CI. No layout changes; open layout items stay in #149.

**Executed and verified**

- Merged `main` at `17366f6` into PR #122 from `858d099`. Preserved main’s audit entries through 215 and moved the six existing #95 entries to 216–221.
- Kept main’s result-text paint and clipping fixture and moved the desktop geometry command to `result-layout.browser-fixture.ts`. Both fixture bodies match their respective parents. The browser test retains the desktop matrix and main’s checks of the painted result copy.
- Passed 51 focused tests in the result, campaign, and copy suites. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed in scratch. The solver verified all 20 levels without warnings, and boot measured **24.75 kB gzip** at both budget viewports.
- Compared the merge with both parents and verified both audit histories. The production files and screenshot assets match the approved PR head.

---

## Entry 237 — 2026-12-05 — Integrate Try again for desktop layout landing (#95)

**Request**

> Merge current main (bf5dc10, #97 "Try again" rename) into the branch. The only conflict is docs/audit-log.md: keep both histories.

**Executed and verified**

- Merged `main` at `bf5dc10` into PR #122 from `dfb43c2`. Kept main’s audit entries through 221 and renumbered the seven existing #95 entries to 222–228.
- Reviewed the automatic merge of the retry label, result-action padding, browser fixtures, and spec. The desktop grid and layout assertions match the approved PR head.
- Played Flag First on the built app at 1366 × 768, 1920 × 1080, 1366 × 599, 900 × 641, and 375 × 812. Try again fit on one line and worked after the loss and chapter clear at every size. The desktop board and controls held their positions and the card fit without scrolling. The phone board kept its width and cells at least 40 px wide.
- Passed 72 focused result, campaign, app, and progression tests, plus `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in scratch. The solver verified all 20 levels without warnings, and boot measured **24.76 kB gzip** at both budget viewports.
- Verified both audit histories and compared every other file with Git’s automatic merge.

---

## Entry 238 — 2026-12-05 — Integrate the tray labels into the desktop checks (#95)

**Request**

> Catch-up only: merge main (#126), keep both test sets and both audit histories, update the fixture's tray lookup for the new labels, CI on the pushed SHA. Nothing else.

**Executed and verified**

- Merged `main` at `eeb6ff2` into PR #122 from `d658f6f`. Kept main’s audit entries through 229 and renumbered the eight existing #95 entries to 230–237.
- Kept the desktop result matrix and main’s tray-label and accessibility coverage. The desktop fixture now looks up the configured tile names, matching main’s browser fixtures.
- Passed 138 focused browser and unit tests covering the desktop layout, phone campaign, tray labels, and board hints. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed in scratch. The solver verified all 20 levels without warnings, and boot measured **25.67 kB gzip** at both budget viewports.
- Verified both audit histories and the approved desktop stylesheet block against the merge parents. Compared all other production files with Git’s automatic merge.

---

## Entry 239 — 2026-12-04 — Show progression on Levels (#94)

**Prompt**

> Locked chapters say why: "Clear Chapter N to unlock".
>
> A total star count near the top, e.g. "★ 23 / 60".
>
> The skin picker shows progress to the next unlock, e.g. "7 more stars", and a preview of each locked skin (dimmed).

**Executed and verified**

- Built from `0f7714c`. Levels reads the chapter gate and skin thresholds from progression code and formats the three messages from `config/copy.json`. The total has an accessible name, and disabled skin buttons show their dimmed sprites.
- Ran a frozen pnpm install and installed Chromium's headless shell in scratch. `pnpm test --project unit` passed 99 tests across six affected files. `pnpm test --project browser` passed 27 tests across five affected files, including the locked chapter and 15-star picker flows.
- Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. The solver covered all 20 levels with zero failures or warnings. Boot measured **20.81 kB gzip** on phone and desktop, and the total build occupied **64.14 kB**.
- Played Hello World in the production build at 375 × 812. Levels updated from zero to three stars and showed both chapter lock reasons on one line. A 23-star save at 320 × 568 showed seven more stars for Ghost and a dimmed Ghost preview. Improving Around the Wall from one to two stars brought the total to 30, enabled Ghost, and hid the progress line. Captured the [locked chapter and star total](screenshots/94-levels-locked.png) and the [skin picker](screenshots/94-levels-skin-progress.png).

---

## Entry 240 — 2026-12-04 — Address the Levels progression review (#94)

**Review request**

> Use the attainable campaign maximum for the star total's denominator, in both the visible text and the accessible label.
>
> Make the new tests fail on wrong output.

**Executed and verified**

- Continued draft PR #99 from `2382cc3` and merged `5910555`. Preserved main's save-backup coverage and entries 132–136, then renumbered the first #94 entry as 137.
- Counted the solve and par stars for every level and the bonus star where declared. The Chromium test replays the authored wins to establish the maximum independently. Countdown copy and unlocked skin names read the same names from `config/copy.json`.
- Checked both chapter reasons, the total's placement and accessible name across a win, artwork and opacity on both locked previews, and a 29-to-30-star unlock. Formatter tests use alternate templates. Trimmed duplicate gate and threshold checks.
- Passed 166 focused Node tests and 28 Chromium tests in scratch. Eleven scratch regressions failed their focused checks, including the 60-star denominator, stale total, incorrect blocker, bad countdown, missing or swapped art, and hard-coded wording. Equivalent copy rewordings passed.
- Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. The solver covered all 20 levels with zero failures or warnings. Boot measured **21.02 kB gzip** on phone and desktop and the build occupied **64.73 kB**.
- Production Chromium displayed and announced 48 of 48 from the best score on every shipped level and showed the same total after reload. Phone play verified both lock reasons, the seven-star Ghost countdown, and its disappearance when Ghost unlocked. Refreshed the [375 × 812 Levels](screenshots/94-levels-locked.png) and [320 × 568 picker](screenshots/94-levels-skin-progress.png) captures.

---

## Entry 241 — 2026-12-05 — Verify the shipped Levels copy (#94)

**Review request**

> Add one wording-independent test of the shipped (unmocked) templates in config/copy.json.

**Executed and verified**

- Continued draft PR #99 from `50c14b6` and merged `9781bf1`. Preserved main's audit history and renumbered the previous #94 entries as 160–161. Main added six earnable bonus stars, bringing the campaign maximum to 54.
- The new 375 × 812 Chromium case checks painted progress text, the visible and accessible zero-star total above the chapters, and the singular and plural countdown with the picker in view. The Ghost unlock tracks the only disabled button at 29 stars. The preview fixture finds each button through the configured threshold label and checks its artwork and opacity.
- Passed 148 focused Node tests and 38 Chromium tests in scratch. Ten scratch regressions failed the new check, covering missing chapter or star values, a hidden zero total, misplaced text, and missing countdown counts or names. The same cases accepted equivalent copy and both locked-label rewordings.
- Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. The solver covered all 20 levels with zero failures or warnings. Boot measured **21.28 kB gzip** on phone and desktop and the build occupied **66.05 kB**.
- In production Chromium at 375 × 812, a fresh save showed 0 of 54, and a completed save displayed and announced 54 of 54 after reload. Updated the [fresh Levels](screenshots/94-levels-locked.png) and [14-star picker](screenshots/94-levels-skin-progress.png) captures.

---

## Entry 242 — 2026-12-05 — Integrate main into the Levels change (#94)

**Review request**

> Integrate current main into the existing PR branch and resolve the content conflicts, preserving the approved Levels changes and upstream behavior.

**Executed and verified**

- Merged `c06bc4b` into PR #99 from `e4875e6`. Combined the Levels and hint-ladder imports and spec text. Preserved main's 178 audit entries and renumbered the three Levels entries as 179–181.
- Compared the resolved tree with Git's automatic merge. The four reported files contain the manual resolutions. The Levels renderer matches the approved version, and the remaining test follow-up is tracked in #139.
- Passed 236 focused Node tests, 35 Chromium tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in scratch. The solver covered all 20 levels with zero failures or warnings. Boot measured **23.74 kB gzip** on phone and desktop.
- At 375 × 812, the merged production build showed both chapter reasons and the skin countdowns and retained 54 of 54 after reload. Both Levels captures matched the images already posted to the PR byte for byte.

---

## Entry 243 — 2026-12-05 — Integrate the robot intent tests into the Levels change (#94)

**Review request**

> Merge current main into the existing PR branch and resolve the audit-log conflict, preserving both histories and the approved implementation.

**Executed and verified**

- Merged `6dd1414` into PR #99 from `7fceb2d`. Preserved main's first 182 audit entries and renumbered the four Levels entries as 183–186. Project state includes the Levels features and main's current follow-ups.
- Compared the resolved tree with Git's automatic merge. The audit log was the only manual resolution. The integrated robot intent test matches main, and the Levels implementation and tests match the approved head.
- Passed 58 focused Node tests, 26 Chromium tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in scratch. The solver checked all 20 levels with zero failures or warnings. Boot measured **23.74 kB gzip** on phone and desktop.

---

## Entry 244 — 2026-12-05 — Integrate the sprite checks into the Levels change (#94)

**Review request**

> Merge current main into the existing PR branch. Resolve the conflicts while preserving both audit histories and both sets of progression browser checks.

**Executed and verified**

- Merged `27b447e` into PR #99 from `213adf5`. Preserved main's first 186 audit entries and renumbered the five Levels entries as 187–191.
- Combined main's board-emoji assertion with the approved Levels and restored-Alien paint checks. The resolved tree differs from Git's automatic merge only in the three reported files. The approved production files and screenshots match the previous head.
- Passed 58 focused Node tests, 25 Chromium tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in scratch. The solver checked all 20 levels with zero failures or warnings. Boot measured **23.74 kB gzip** on phone and desktop.

---

## Entry 245 — 2026-12-05 — Show total stars in the in-game header (#109)

**Prompt**

> In-game header: show level position (Level N of M) and total stars

**Executed and verified**

- Built from `main` at `b9a6fc6`, which includes the chapter and level number from #92. The header now shows the sum of saved best stars and refreshes it when a win is saved. The in-game copy uses `starCount` because PR #99 already uses `starTotal` for the Levels display with a campaign maximum.
- Installed the frozen pnpm dependencies and Chromium in scratch. Passed 160 focused Node tests and 58 Chromium tests. The campaign checks every title and total on one line at 375 × 812. The Right Angle tests check both the visible count and its accessible label before and after a three-star win.
- Removing the post-win refresh in scratch left the count and label at 11 after the upgrade, which failed the progression check. Moving the count below the title failed the campaign's one-line check. Restored the scratch sources after the probes.
- Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **23.90 kB gzip** on phone and desktop and the build occupied **73.79 kB**.
- Played the production build and captured [Flag First in Edit](screenshots/109-flag-first-edit.png) and [the Right Angle result with the total raised from 11 to 12](screenshots/109-right-angle-result.png) at 375 × 812. [Too Many Shortcuts in Edit](screenshots/109-too-many-shortcuts-edit.png) fits on one line with 60 stars at 320 × 568.
- GitHub Actions passed on the first draft commit. Merged `main` at `b701376` into PR #150 and kept upstream audit entries through 202. Reran 160 focused Node tests, 48 Chromium tests, typecheck, solve, build, and the size check. The three new captures matched the published images byte for byte.

**Files changed**

- `index.html`, `config/copy.json`, `src/ui/copy.ts`, `src/ui/main.ts`, and `src/ui/style.css`
- Heading copy, campaign layout, and saved-score progression tests under `src/ui/`
- `README.md`, `docs/spec.md`, and the three screenshots linked above

---

## Entry 246 — 2026-12-05 — Refresh the header after either result is saved (#109)

**Review request**

> Refresh the star total when either a win or a loss finishes saving.
>
> Add a check that the updated total paints on the Result screen at 375 × 812.

**Executed and verified**

- Continued PR #150 at `bd16eff` and integrated the result card changes from `main` at `64fbf18`. Kept the upstream audit entries through 215 and moved the original #109 entry to 216.
- Moved the header refresh to the shared result write callback. The two-tab fixture now saves progress in the other tab while Shiny is open and checks the updated header on the loss result. The same fixture checks a first win and exercises alternate count copy and its accessible label.
- Long Way Round checks the campaign total of 40 on entry and 41 after the three-star upgrade at 375 × 812. The worse replay fixture checks that the saved three stars remain in the header when the replay earns two. The campaign still checks every rendered title, including the first and last of each chapter. The title row now uses layout measurements, with paint checks on the two text elements.
- Scratch mutations failed for a win-only refresh, hardcoded copy, invisible Result text, a per-chapter sum, a latest-run score, and a stacked title row. Alternate label wording and a status role passed. Restored the tested files afterward.
- Passed 171 focused Node tests and 72 Chromium tests, along with `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **24.50 kB gzip** on phone and desktop and the build occupied **76.00 kB**.
- Played the production build at 375 × 812. [Right Angle’s three-star result](screenshots/109-right-angle-result.png) shows the total raised from 11 to 12. [Shiny’s loss result](screenshots/109-shiny-loss.png) shows 15 after Tie Break raised the saved total from 12 in the other tab.

---

## Entry 247 — 2026-12-05 — Check star count paint throughout playback (#109)

**Review request**

> Make the shared title-row check in `assertLineLayout()` require the title text and the star count text to occupy separate horizontal space (no overlap of their text bounds).
>
> In the 375 × 812 play-through, assert that the saved total paints at the existing active-Run checkpoint, and also during Step.

**Executed and verified**

- Continued PR #150 at `a37fe23` and merged `main` at `eeb6ff2`. Kept the landed tray labels, board hints, and Try again action, and preserved the upstream audit entries through 229. Moved the earlier #109 entries to 230–231.
- Used the existing text ranges to check the title and count for horizontal separation. Reused the per-glyph paint checker for both digits on Long Way Round’s paused Step and Result and Coin Loop’s active Run.
- Scratch mutations failed for a count overlaid on the title, both digits clipped, only the last digit clipped, and a count hidden in each playback mode. The clips left the star glyph painted. Restored the tested CSS after each probe.
- Passed 180 focused Node tests and 79 Chromium tests, along with `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **25.43 kB gzip** on phone and desktop and the build occupied **78.75 kB**.
- Played the production build at 375 × 812. Long Way Round showed ★ 40 during Step and Run, then ★ 41 after the three-star win. The title and count had an 8 px gap in all three views. [Step](screenshots/109-long-way-round-step.png) [Run](screenshots/109-long-way-round-run.png) [Result](screenshots/109-long-way-round-result.png)

---

## Entry 248 — 2026-12-05 — Integrate Levels and desktop layout into PR #150 (#109)

**Review request**

> Integrate current main and resolve the merge conflicts, preserving the approved header assertions and both audit histories.

**Executed and verified**

- Merged `main` at `d325a23` from the reviewed `f19b520`. Preserved main's audit entries through 244 and moved the three #109 entries to 245–247. The Project state and copy inventory include the in-game count and the landed Levels progression.
- Kept the landed Levels lock check in the two-tab fixture and seeded the other tab's wins before the loss so the in-game refresh remains covered. The two approved layout calls still check Step and active Run. Files outside the three conflicts match Git's automatic merge and produce the same patch against the updated base.
- Passed 209 focused Node tests, 89 Chromium tests, `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` in isolated scratch. All 20 levels solved without warnings. Boot measured **26.13 kB gzip** on phone and desktop and the build occupied **81.19 kB**.
- Reproduced the Long Way Round Step, Run, and Result screenshots at 375 × 812. All three PNGs matched the published images byte for byte. [PR screenshots](https://github.com/leex279/reward-hacker/pull/150#issuecomment-7439545341)

---

## Entry 249 — 2026-12-06 — Keep the board steady when results appear in phone portrait (#121)

**Prompt**

> Keep the board and persistent controls in place when the result appears in portrait. Keep the result actions reachable on the minimum 320 × 568 viewport.

**Executed and verified**

- Started from `576d455`. The new touch test measured a 71.5 px board shift at 375 × 812 before the fix. Top-aligning the shell and reordering the result alone left a 24 px shift because the compact grid still changed rows on Result.
- Top-aligned the shell and replaced the result-only placement with one compact grid. Levels and Mute share a row, and playback sits above the board so the tray can disappear without shifting either control. Kept room for the Run cue and intent bubble, and updated the campaign's light-surface samples for the new positions.
- Installed frozen dependencies and the Chromium headless shell in isolated scratch. All 91 focused Chromium tests passed, including Hello World at both phone sizes, Detour with a disappearing tray, and the nine desktop layout cases. `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size` passed. The solver checked all 20 levels with zero failures or warnings. Boot measured **26.15 kB gzip** on phone and desktop and the build occupied **81.12 kB**.
- Stepped through Hello World in the production build at both sizes. The board and persistent controls had identical bounds before and after the result. Scrolled the 320 × 568 page to the actions and tapped Next level to reach Detour. Captured the [375 × 812 result](screenshots/121-hello-world-result.png), [320 × 568 result actions](screenshots/121-hello-world-result-320.png), and [Levels after the solve](screenshots/121-levels.png).

**Files changed**

- `src/ui/style.css`, the result browser test and its fixture, and the campaign browser fixture
- `docs/spec.md` and the three screenshots linked above

---

## Entry 250 — 2026-12-06 — Keep failed results and portrait focus steady (#121)

**Review requests**

> Keep failed-result transitions steady, including a single Step directly from Edit with Show solution available. Add failed-run coverage to the portrait geometry tests.
>
> Prevent result focus from automatically moving the visible board and persistent controls on short portrait phones. Preserve result focus and the player's ability to scroll to and tap the actions.
>
> Remove the crowding introduced by the compact playback-above-board layout. Restore clearance between top-row target bubbles and playback controls, including when the bonus paragraph is hidden.

**Executed and verified**

- Continued draft PR #165 from `2e3a91b`. Before the fix the new cases caught the direct Flag First loss shrinking the playback row and a Right Angle win scrolling the 320 × 568 viewport by 63 px in Linux Chromium.
- Returned compact playback to the row below the board and placed the changing tray and result after it. The caption and playback row have room for two lines, and clearance above the board belongs to the playfield. Portrait result focus now leaves page scrolling to the player.
- Compared document bounds immediately before the final Step and on Result, then checked viewport scroll and focus independently. Every enabled action passes a touch actionability check after scrolling. The existing walkthroughs still exercise navigation, and the campaign samples two open gaps outside the controls.
- Scratch probes rejected a 12 px shift on failed Result, restored focus-driven scrolling, and a clipped Share replay button. Edit-only spacing passed the paused-to-Result cases. Centering Levels passed the campaign surface check.
- Passed 94 focused Chromium tests and 30 app unit tests. Reran the nine desktop layouts after restoring their heading and playback sizing. Passed `pnpm typecheck`, `pnpm solve`, `pnpm build`, and `pnpm size`. All 20 levels solved without warnings. Boot measured **26.20 kB gzip** on phone and desktop and the build occupied **81.26 kB**.
- In Windows touch Chromium, Hello World and the direct Flag First loss held their bounds and scroll position at both phone sizes. Right Angle and Long Way Round also kept the 320 × 568 viewport steady while Next level took focus. Long-pressing Around the Wall's target left playback paused at both sizes. Scrolled and tapped Next level on Hello World at 320 × 568. Captured the [375 × 812 solve](screenshots/121-hello-world-result.png), [320 × 568 actions after scrolling](screenshots/121-hello-world-result-320.png), and [Flag First's one-step loss](screenshots/121-flag-first-failed.png).

**Files changed**

- Compact layout and result focus in `src/ui/style.css` and `src/ui/main.ts`
- App, campaign, progression, and result tests and fixtures under `src/ui/`
- `docs/spec.md` and the three screenshots linked above
