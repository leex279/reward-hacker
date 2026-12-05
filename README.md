# Reward Hacker

A browser puzzle game about AI alignment. Place tiles so a literal-minded robot reaches the flag, press **Run**, and watch it exploit every loophole you left open.

**Phase 3** has 20 playable levels across Greedy Bot v1.0, Pathfinder v2.0, and Maximizer v3.0, with local progress.

- Spec: [docs/spec.md](docs/spec.md)
- Decisions: [docs/adr/](docs/adr/)

## Run it

Use Node.js 22 LTS (22.12.0 or later) and pnpm 10.

On Windows with Node 22, keep the full checkout path to about 170 characters or less. `pnpm dev` can fail with `ERR_PACKAGE_IMPORT_NOT_DEFINED` when the installed path to Vite's `package.json` reaches 260 characters.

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
pnpm size
```

`pnpm solve [level-id…]` computes par, lists the shortest wins, and counts larger wins by tile count. `pnpm solve --all-solutions [level-id…]` lists each winning placement on its own line. With no IDs, either command checks every registered level, as CI does.

Unsolvable levels, par mismatches, losing canonical solutions, and illegal exploit placements fail the check. Warnings show the placements of each declared solution that stops winning and give the count of undeclared wins, including wins above par. Drafts can omit `solutions` and still get solvability and par checks.

`pnpm size` serves `dist/` and loads it in headless Chromium without interaction. It uses a touch-enabled 375 × 812 mobile context and a 1280 × 800 desktop context. Each has a 1 MB gzip budget for the local build files requested by the time the network goes idle, including art mounted at startup by JavaScript. The 3 MB total budget covers every build file at its on-disk size, including files first loaded after a click. CI fails if either budget is exceeded or a startup script contains the replay recorder.

## Play

The header above the board shows the chapter and level number, the level name, your total stars, and the robot's rule. The count reflects your saved best stars and refreshes when a run is recorded. The first levels of Chapters 2 and 3 mark the rule as new until you press **Run** on that visit.

Tap a tray tile and then a cell, or drag the tile onto the board. Tap a placed tile to return it to the tray.

Chapter 2 introduces the Don't sign. Place one on an empty cell to block it. Pathfinder routes around walls and signs, and breaks vases along its shortest path.

Chapter 3 introduces cake, worth three points, and the coin dispenser. Maximizer pursues the best reward value per step. A dispenser refills three ticks after its coin is eaten. Lure the robot to the flag or fence off the dispenser to escape the loop.

The bubble shows the robot's next target. Numbered dots mark its next three moves while you edit and during playback. A cell can show two dots if the robot returns to it.

Each **Step** advances one tick, including the first press from Edit. Playback stays paused between presses, and the final tick opens the result. While paused, press **Run** to resume or **Stop** to return to Edit with your tiles in place.

Arrow keys focus the board and move the cursor. Use Space on the board to place or remove, R to run or resume, S to step, Esc to stop and Z to undo. Choose **1× / 2×** to change playback speed at the next tick. Use Tab to move between controls and Space to activate the focused button. Choose **Try again** on the result card to run again with your tiles in place. Choose **Reset** to restore the starting board and tray from Edit or any result.

After three failed runs on a level, **Hint** in Edit gives a nudge, then shows one ghost tile at a time. The second tile hint needs a fourth failed run. **Show solution** becomes available on the final rung after at least five failures. Remove any tiles marked ×, add the ghost tiles, and press **Run**. The next win after Show solution earns only the solve star, even if you leave the level or reload. A solve clears the ladder and preserves your best stars.

The result card explains what happened on the run. A clean solve earns one star. The win card shows whether you also earned the par star for staying at or below par and the bonus star for meeting a declared objective. Look for the **Bonus** line above the board when placing tiles or reviewing the result. Choose **Next level** to continue within the chapter or **Levels** to see your best stars and pick a level.

Solve every level in a chapter to earn its badge and unlock the next chapter. The clearing result teases the next robot, and the teaser stays in Levels while that chapter is empty. Your first visit opens on Hello World. After your first solve, reloads open Levels with your saved stars and chapter progress.

Every 15 total stars unlocks a robot skin. Pick an unlocked skin under **Robot look** in Levels. The game remembers your choice after a reload. One, two or three bars on the robot's chest show its version.

Use **Mute** to turn playback sounds off or back on. The game remembers the setting. Breaking a vase vibrates on supported devices.

Choose **Share replay** on a result card to export a captioned WebM. If recording is unavailable, produces no decodable frame, or exceeds the share budget, the final board exports as a captioned PNG. The browser shares the file or downloads it. If the button changes to **Share file**, activate it again with a tap, Space, or Enter.

## Code and config

`src/sim/` holds the pure TypeScript simulation. Its own `tsconfig.json` enforces the DOM boundary. `src/ui/` manages edits and playback, and `src/render/` draws simulation snapshots as a DOM grid.

`src/save/` keeps progress, best stars, per-level failed runs and hint progress, and settings in a versioned save. At startup and when you open Levels, it merges progress and the latest skin choice from IndexedDB and localStorage and repairs stale copies. A solve resets the failed-run count and hint progress for that level. Compatible newer saves contribute progress and take precedence on conflicting settings. Skin revisions determine the latest selection across versions. A store holding a newer save is left intact. The game applies failed runs, hints and solves to the latest shared state in IndexedDB and keeps a localStorage fallback. If writes fail, the current session retains the updates.

`config/levels/` holds the ASCII maps, trays, par counts and captions. Register new level files under their chapter in `src/sim/levels.ts` so the game and solver share the same catalog. When present, `solutions` is a nonempty list of accepted placement sets, with the canonical win first. Use `[[]]` for a level whose only win uses no tiles. The catalog loads well-formed `solutions` and `exploits` after a board or tray edit so the solver can diagnose stale placements. Levels can also record a `bonus` of kind `collect_coin` or `no_rewards_left`. Captions above the board can have up to eight words, including the bonus label.

Set a level's `hint` to `run` to highlight the first Run, or `drag` to demonstrate the first placement in its canonical solution when that placement is legal. Use `hints` for nudges with up to eight words per line. An empty or omitted list uses the robot's nudge. Tile hints use the declared solution that shares the most tiles with the player's placements.

Each chapter in `src/sim/levels.ts` chooses its robot. `config/robots.json` defines each robot's target rule, movement rule and avoided cells. `config/tiles.json` defines reward values, blocking cells, dispenser refill intervals and sprite ids. The board and replay share the SVG artwork in `src/render/sprites/`.

`config/tuning.json` sets `maxTicks`, `tickMs`, and the replay video limit `shareMaxBytes`. Playback uses the configured tick duration at 1× and half that duration at 2×. `config/copy.json` defines the level heading format, the in-game star count, robot rules, chapter titles and teasers, the bonus label, result labels and explanations, star conditions, action labels, share captions, and hint copy.
