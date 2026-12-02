# Reward Hacker

A browser puzzle game about AI alignment. Place reward tiles so a literal-minded robot reaches the flag, press **Run**, and watch it exploit every loophole you left open.

**Phase 3 · Chapter 1 play loop** includes Greedy Bot v1.0, three playable levels, and local progress.

- Spec: [docs/spec.md](docs/spec.md)
- Decisions: [docs/adr/](docs/adr/)

## Run it

Use Node.js 22 LTS (22.12.0 or later) and pnpm 10.

```sh
pnpm install
pnpm dev
```

```sh
pnpm exec playwright install --only-shell chromium
pnpm typecheck
pnpm test
pnpm solve
pnpm build
```

`pnpm solve [level-id…]` computes par, lists the shortest wins, and counts larger wins by tile count. `pnpm solve --all-solutions [level-id…]` lists each winning placement on its own line. With no IDs, either command checks every registered level, as CI does.

Unsolvable levels, par mismatches, and losing declared solutions fail the check. For a level with a declared solution, the solver warns about every other win, including wins above par. Drafts with no declared solution are checked for solvability and par.

## Play

Tap a tray tile and then a cell, or drag the tile onto the board. Tap a placed tile to return it to the tray.

Arrow keys focus the board and move the cursor. Use Space on the board to place or remove, R to run, Esc to stop and Z to undo. Use Tab to move between controls and Space to activate the focused button. Choose **Edit** to retry with your tiles in place. After a win, choose **Next level** to continue or **Levels** to see your best stars and pick a level.

A clean solve earns one star. The run can earn one more for staying at or below par and one more for meeting the level's bonus. Levels without a bonus award that star on a solve. Your first visit opens on Hello World. After your first solve, reloads open Chapter 1 level select with your saved stars.

## Code and config

`src/sim/` holds the pure TypeScript simulation. Its own `tsconfig.json` enforces the DOM boundary. `src/ui/` manages edits and playback, and `src/render/` draws simulation snapshots as a DOM grid.

`src/save/` keeps progress, best stars and settings in a versioned save. It tries IndexedDB, then localStorage. If both are unavailable, progress lasts for the current page session.

`config/levels/` holds the ASCII maps, trays, par counts and captions. Register new level files in `src/sim/levels.ts` so the game and solver share the same catalog. Levels can also record a `solution`, `exploits` and a `bonus` of kind `collect_coin` or `no_rewards_left`.

Set a level's `hint` to `run` to highlight the first Run, or `drag` to demonstrate the first placement in its `solution`.

The simulation validates `maxTicks` and `tickMs` in `config/tuning.json`. Playback uses the same tick duration. `config/copy.json` defines result and action labels.
