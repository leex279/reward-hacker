# Reward Hacker

A browser puzzle game about AI alignment. Place reward tiles so a literal-minded robot reaches the flag, press **Run**, and watch it exploit every loophole you left open.

**Phase 3 · Chapter 1 play loop** includes Greedy Bot v1.0 and three playable levels.

- Spec: [docs/spec.md](docs/spec.md)
- Decisions: [docs/adr/](docs/adr/)

## Run it

Use Node.js 22 LTS (22.12.0 or later) and pnpm 10.

```sh
pnpm install
pnpm dev
```

```sh
pnpm typecheck
pnpm test
pnpm build
```

## Play

Tap a tray tile and then a cell, or drag the tile onto the board. Tap a placed tile to return it to the tray.

Arrow keys focus the board and move the cursor. Use Space on the board to place or remove, R to run, Esc to stop and Z to undo. Use Tab to move between controls and Space to activate the focused button. Choose **Edit** to retry with your tiles in place. A win unlocks **Next level** when another level is available.

## Code and config

`src/sim/` holds the pure TypeScript simulation. Its own `tsconfig.json` enforces the DOM boundary. `src/ui/` manages edits and playback, and `src/render/` draws simulation snapshots as a DOM grid.

`config/levels/` holds the ASCII maps, trays, par counts and captions. Levels can also record a `solution`, `exploits` and a `bonus` of kind `collect_coin` or `no_rewards_left`.

The simulation validates `maxTicks` and `tickMs` in `config/tuning.json`. Playback uses the same tick duration. `config/copy.json` defines result and action labels.
