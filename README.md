# Reward Hacker

A browser puzzle game about AI alignment. Place reward tiles so a literal-minded robot reaches the flag, press **Run**, and watch it exploit every loophole you left open.

**Phase 3 · Chapter 1 simulation** includes Greedy Bot v1.0, three verified levels and an empty board preview.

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

`src/sim/` holds the pure TypeScript simulation. Its own `tsconfig.json` enforces the DOM boundary. `src/ui/` starts the page, and `src/render/` draws the board as a DOM grid.

`config/levels/` holds the ASCII maps, trays, par counts and captions. Levels can also record a `solution`, `exploits` and a `bonus` of kind `collect_coin` or `no_rewards_left`.

The simulation validates `maxTicks` and `tickMs` in the shared `config/tuning.json`, which can also carry animation settings.
