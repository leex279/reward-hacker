# ADR 0001: Plain TypeScript + DOM instead of a game engine

- **Status:** accepted
- **Date:** 2026-11-30

## Context

KB default D4 is Phaser 4 for a full 2D game, or PixiJS v8 for custom or tiny ones. Reward Hacker is a turn-based grid puzzle: at most 9 × 7 cells and under 100 sprites, with no physics or real-time loop. The KB genre-to-stack map lists "Plain TS/DOM or Phaser" for puzzle games.

## Decision

Use plain TypeScript + Vite:

- The board is a DOM/CSS grid, animated with CSS transforms.
- `<canvas>` is used only for particles and replay capture.
- The simulation stays pure TS, separate from rendering.

## Consequences

- The boot slice stays far below budget (target ≤ 1 MB gzip, against a ~350 KB engine). Text, layout, accessibility and responsiveness come from the browser for free.
- We hand-roll tweens, sprite sheets and audio. These are small for this scope.
- **Revisit when** game-feel work needs many concurrent particles or sprite effects that CSS can't hit at 60 FPS on the min device. The fallback is PixiJS v8 for the board only; the sim is unchanged.
