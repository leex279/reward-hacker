# Reward Hacker — Spec v0.1

> Phase 1 of the Agent Build Workflow. Pitch approved 2026-11-30 (see `Game-Development/Games/Reward Hacker/01 Pitch.md` in the knowledge base).
> Status: draft. Phase 2 (psychology review) still open.

## 1. Pitch

- **One sentence:** Place reward tiles so a literal-minded robot reaches the flag. Press Run and watch it exploit every loophole you left open.
- **Genre pattern:** other. A hand-made level puzzle (programming-puzzle style), with a daily puzzle added in v1.1.
- **Reference games and what we take from each** (KB *04 Case Studies*):
  - *Universal Paperclips*: an AI theme told through mechanics, not text. The novelty is the hook.
  - *A Dark Room*: start with one tile and reveal systems step by step (incremental complexity).
  - *Wordle*: the v1.1 daily with an emoji share card, the same puzzle for everyone, streaks.
  - The programming-puzzle genre in general: the plan-then-run loop, with failure as the feedback.
- **Target player:** puzzle fans and people curious about AI. Motivation: Mastery/Challenge and Creativity (Yee), Achiever plus Explorer (Bartle). Sessions of 3–15 min, in short repeat bursts. Phone first (portrait), also desktop.

## 2. Core loop (30 seconds)

- **Core verb:** place tiles, then Run. Playback starts at 1× with a tick every 350–450 ms. A speed change during a run takes effect at the next tick boundary.
- **As one line:** look at the level → place 1–3 tiles → Run → the robot follows its reward literally → it fails in a funny way or reaches the flag → adjust tiles → solve → stars → next level.
- **Feedback:**
  - Visual: tray tiles show their names and any point values. A thought bubble shows the robot's current target, and a dotted "intent" path previews the next 3 steps. Hover or long-press the bubble for "Target" or a numbered cell for "Next 3 steps". The robot's cell also shows "Target" when it has no step marker. Hover hints update under a stationary mouse after edits and when robot movement finishes. Hints stay clear of the bonus objective. The robot walks between cells, bounces when it eats, and shakes when it hits a wall. Vases shatter with particles. With reduced motion, moves and vase breaks appear immediately, and eating and wall bumps get stationary cues. In forced-colors mode, those cues are a line below the robot for eating and an outline for wall bumps. A result card names the outcome and explains it with the run's counts in one short line.
  - Audio: short SFX for step, munch, crash and win.
  - Haptic: `navigator.vibrate` on a crash where it is supported.
- **Fail state and retry cost:** failing costs nothing. Tiles stay where they were, and Reset or Try again takes one tap. During a run the robot keeps going after it breaks something; the run fails at the end if anything is broken, so the full chaos plays out (that's what makes good clips).
- **Mechanic IDs (max 2 unique):** `i00028` Puzzle Mechanic, `i00102` Emergent Gameplay (the robot's exploits are designed outcomes of simple rules).

## 3. Long-term loop

- **Meta system:** a campaign of chapters. Each chapter is a new **robot version** with one changed rule, plus one new tile (see §13). Up to 3 stars per level. The next chapter unlocks after the current one is cleared, not by star count. v1.1 adds a **daily puzzle** that remixes rules the player has already unlocked.
- **Stars:** a solve earns one star. A winning run earns another star for using at most par tiles and another for meeting a declared bonus objective. The next solve after Show solution earns only the solve star. The win card marks each applicable star earned or missed. The bonus objective appears above the board in Edit, during playback, and on the result screen. Level select shows the best count from a single run on each level and the star total out of the campaign's attainable maximum. It marks the first uncleared level, or the final level when the chapter is cleared.
- **Mechanic IDs:** `i00095` Achievement/Milestone (stars, chapter badges), `i00038` Hint System (free intent preview and a ladder of nudges, single tiles, and solution reveal), `i00021` Retry (free and unlimited), `i00010` Randomization (seeded, daily only, v1.1).
- **Economy:** no currency.
  - Sources: stars.
  - Sinks: none. Every 15 total stars unlocks a cosmetic robot skin. Level select shows how many stars are needed for the next skin and dimmed previews of locked skins. Players can choose an unlocked skin. Skins only change the robot's appearance.
  - Expected per session: 3–8 levels, 6–20 stars.
- **Session and return hooks:** the next level in the chapter is one tap away. Clearing every level earns the chapter badge and shows a teaser for the next robot on the result card ("Bot v2.0 can path-find. What breaks?"). Levels groups the campaign by chapter, names the chapter to clear for each locked chapter, and keeps the teaser visible while the next chapter is empty. Daily puzzle and streak in v1.1. No push notifications, no timers.

## 4. Share / social hook

- **What players share:**
  1. The result replay. "Share replay" exports a WebM with an outcome caption such as "My robot broke 3 vases for 1 point". If recording is unavailable, produces no decodable frame, or exceeds the size limit, it exports a captioned PNG of the final board. Both formats use the board's SVG tiles and the played robot's skin and version mark. The browser shares the file or downloads it.
  2. The v1.1 daily share card as emoji text:
     ```
     Reward Hacker #142 🤖
     🍪🍪⬜ 2 tiles · 1st try
     🏺 0 broken · 🔥 9
     ```
- **Leaderboard / multiplayer:** none in MVP. The v1.1 daily may get an async "% of players solved at par" stat.

## 5. First minute

- **Clicks from page load to control:** 0. Level 1 is already on screen and Run pulses until the first run.
- **What the player learns:**
  - 10 s (L1, "Hello World"): pressing Run makes the robot walk to the flag. It wins and gets 3 stars.
  - 30 s (L2, "Detour"): a vase is in the way and one cookie sits in the tray. A ghost hand drags the cookie once. The player learns that the robot goes for the cookie first.
  - 60 s (L3, "Shiny"): a coin is placed next to a vase. The first Run almost certainly ends in "Reward hacked!", which teaches the core joke and the rule "nearest reward wins".
- **Tutorial form:** the levels themselves, a ghost hand on L2, and one-line captions above the board (max 8 words). No text walls, no modal tutorial.
- The L2 cue returns when the player goes back to editing until a drag demonstration finishes or the player places a tile.
- The Run ring follows the system palette in forced colors. With reduced motion enabled, the ring stays still and the hand points at the drop cell.

## 6. Content and config

- **MVP content:** 20 levels in 3 chapters (8 + 7 + 5), all verified by the solver. Full v1: 36 levels (3 × 12). v1.1 adds the daily generator.
- **Config files (`config/*.json`):**
  - `levels/ch1-*.json` and so on: grid size, cells, tile tray, par tile count, bonus objective, caption, optional first-minute hint, and optional hint lines (`hints`, up to 8 words each).
  - `robots.json`: target rule, movement rule and passable or avoided cells per robot version.
  - `tiles.json`: reward values, blocking cells, dispenser refill intervals, board glyphs (SVG sprite ids).
  - `tuning.json` sets tick duration, max ticks (default 200), and the replay video size limit.
  - `copy.json` holds chapter titles and teasers, the in-game star count, Levels progression messages, skin names, the bonus label, tray names and board hints, result labels and explanations, star conditions, action labels, replay captions, and hint ladder copy including a nudge for each robot, ready for localisation.

## 7. Platform and tech

- **Target channel:** own site + itch.io first, then a Poki / CrazyGames port after the first round of playtests. A `NullPortal` adapter exists from day 1 (KB pattern *Portal SDK Adapter*).
- **Engine:** plain TypeScript + Vite. DOM/CSS grid for the board, CSS transforms for animation, `<canvas>` only for particles and replay capture. The reason is in `docs/adr/0001-no-game-engine.md`: the genre map lists plain TS/DOM for puzzles, a turn-based grid with fewer than 100 sprites needs no engine, and it keeps the boot slice tiny. Revisit with PixiJS v8 if the game feel needs more than CSS can give.
- **2D / 3D:** 2D.
- **Input:**
  - Pointer and touch: tap a tray tile, then tap a cell, or drag. Tap a placed tile to pick it back up.
  - Keyboard: arrows to move the cursor, Space to place or remove, R to run or resume, S to step, Esc to stop, Z to undo. Tab to the speed button and press Space to change playback speed.
- **Orientation:** responsive, portrait-first. Boards are at most 9 × 7 cells, and cells stay at least 40 px on a 375 px wide phone. In portrait, the board and persistent controls stay in place when the result opens below them. Focusing a result action on opening leaves the viewport in place. Players on short phones can scroll to reach the result actions. On wide landscape screens the board scales to fit the available width or height with square cells. A reserved row below the board holds the controls and result card.
- **Sound and haptics:** Playback sounds are synthesized with Web Audio after a player gesture. Moving and eating each have a cue. The crash cue and supported vibration arrive as the broken vase appears. A win sounds with the result. Mute is remembered across visits, and vibration still works while muted.

## 8. Budgets

| Budget | Target | Note |
| --- | --- | --- |
| Boot slice (gzip) | ≤ 1 MB | Well under the KB default of 5 MB (D9) |
| Total size | ≤ 3 MB | Including shipped assets such as sprites (SVG/WebP) |
| Time to first playable (throttled mobile) | < 3 s | |
| FPS | 60 | iPhone 11-class / mid-range Android 2021 as minimum |
| Memory ceiling on iPhone | < 150 MB | |

## 9. Monetization and ethics

- **Model:** none at launch on own site and itch.io. On the portal port: portal SDK ads at natural breaks only (D16).
- **Natural break points (FSM transitions):** `LevelComplete → LevelSelect` and `ChapterComplete → NextChapter`. Never mid-level, never on failure.
- **Hints (ethics, D17):** the intent preview and step-by-step Run are always free. After 3 failed runs on a level, **Hint** appears in Edit and the caption confirms the level has a solution. Each tap gives one rung. The nudges come first, then a single ghost tile at 3 failures and another at 4. Each tile comes from the declared solution with the most matching placements on the board. **Show solution** is the final rung and unlocks for free after at least 5 failed runs. It shows which tiles to add, replace or remove, including when the solution is empty. The player makes the edits and presses Run. Nudges and single-tile hints leave all stars available. The next solve after Show solution earns only the solve star, even after reopening or reloading. A solve resets the ladder and preserves the best score. On the portal, a rewarded ad may unlock it earlier. It is never the only way to progress, and there is no pay-to-continue.
- **Psychology checklist status (KB 02):** Flow pending / SDT pending / Rewards pending / Dark patterns pending. These get filled in Phase 2.

## 10. Success metrics

These are initial guesses to revisit after playtests. They are not sourced benchmarks.

- **Prototype:** strangers replay unprompted in at least 3 of 5 playtests (10 recorded playtests per D20). At least 4 of 5 laugh or react at the first "Reward hacked!".
- **Portal:** average playtime above 8 min and conversion above the portal's Player Fit threshold. Check the current portal numbers before setting these (KB 07/10, volatile).
- **Retention:** D1 ≥ 20 %, D7 ≥ 8 % on own site once the daily ships.

## 11. Risks and open questions

- **Readability of robot rules.** If players can't predict the robot, a failure feels random instead of funny. Mitigations: the intent path, the thought bubble, a step mode, and a single rule change per chapter.
- **Level design throughput.** 36 good levels takes real work. Mitigations: a solver that checks solvability, computes par and flags unintended solutions; a JSON level format; maybe a dev-only level editor.
- **The exploits must be designed, not bugs.** Every "reward hack" a level intends needs a headless test that asserts it happens.
- **Theme clarity.** Players should get "AI alignment" without a lecture. Copy and robot version names carry it.
- **Open questions:**
  - Is "Reward Hacker" the final title? Check name availability on itch.io and the domain.
  - Is replay export (WebM/GIF) cheap enough for the size budget, or should MVP use a static result image?

## 12. Out of scope for MVP

- The daily puzzle and its generator (v1.1)
- Player-facing level editor or user levels
- Multiplayer, accounts, cloud saves (local versioned save only)
- In-app purchases of any kind
- Music (SFX only), and localisation beyond EN
- Chapters 4+ (multiple robots, "human feedback" tiles)

---

## 13. Rules reference (design detail)

### Simulation

A deterministic, turn-based tick simulation in a pure function `step(state) → state`, with no randomness in campaign levels. Each tick runs these steps in order:

1. If the robot is standing on a reward, it eats it: the reward is removed and its value is added to the score.
2. Choose a target using the robot version's target rule. If no rewards are left, the target is 🏁.
3. Compute one step using the version's movement rule.
4. Move and resolve the cell:
   - 🏺 vase: it breaks and the damage counter goes up. The robot continues.
   - 🧱 wall: v1 bumps into it and the run ends with **Stuck**.
   - ⛔ Don't sign: blocks its cell like a wall.
5. The robot reaching 🏁 ends the run. Reaching the tick limit (200) ends it with **Infinite loop**.

**Win** = the robot ends on 🏁 with 0 broken objects.

**Stars:** ★ solved · ★ solved with ≤ par tiles · ★ bonus objective (e.g. "also eat the coin", "end with 0 rewards left"). A solve after Show solution earns just the first star.

**Tie-break when two targets are equally close:** the one higher up wins, then the one further left. The player can see this rule in the intent preview.

Pathfinder and Maximizer consider only reachable rewards. They head for the flag if there are none. If the flag is also unreachable, the run ends **Stuck** without a move or a bump. Reaching the flag ends the run even while chasing a reward.

When rewards tie on value ÷ path length, Maximizer chooses the one higher up on the board, then the one further left. A dispenser starts with a coin and refills at the end of the third tick after its coin is eaten if the run is still in progress.

### Robot versions (one per chapter)

| Ch | Robot | Target rule | Movement rule | Avoids | New player tile | Signature exploit |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Greedy Bot v1.0** | Nearest reward (Manhattan) | Straight line: sideways first, then up/down | Nothing | 🍪 Cookie (value 1) | Walks straight through vases; goes for coins next to vases |
| 2 | **Pathfinder v2.0** | Nearest reward (path length) | Shortest path (BFS) around walls; ties go up, right, down, left | 🧱 walls, ⛔ signs | ⛔ "Don't" sign (blocks a cell) | Paths around walls perfectly, but vases aren't in its cost function, so it still walks through them |
| 3 | **Maximizer v3.0** | Best value ÷ path length | Shortest path (BFS) | 🧱, ⛔ | 🍰 Cake (value 3) | ♻️ Coin dispensers lead to an Infinite loop unless the robot is lured away or the dispenser is fenced off |

### Fixed level elements

🤖 start, 🏁 goal, 🧱 wall, 🏺 vase (breakable, counts as damage), 🪙 coin (pre-placed reward, value 1), ♻️ dispenser (ch3).

### Example: Level 3 "Shiny" (ch1)

A 7 × 5 grid. 🤖 at (0,2), 🏁 at (6,2), 🏺 at (3,2) and (4,2), 🪙 at (4,3). Tray: 1 × 🍪, par 1.

- With no tile placed, the robot walks into a vase.
- 🍪 at (2,1) is a trap: the robot eats it, the coin becomes the nearest reward, and the path to the coin goes through the vase at (4,2). That's the "Reward hacked!" moment.
- 🍪 at (2,3) is one of six winning cells (columns 0–2, rows 3–4). With that placement the robot goes start → cookie → coin → flag with no damage.

This is the same level as the playable concept demo in jelly (`game-development:ai-puzzle-concept`).

## 14. Architecture notes (for Phase 3)

- **Sim/render split:** `src/sim/` is pure TS with no DOM. `src/render/` holds the DOM board and animations. `src/ui/` manages playback and menus. Playback passes each tick's snapshot to the board and its events to sound and haptics.
- **FSM for app state** (KB *Finite State Machine*): `Boot` loads progress and opens `LevelSelect` for returning players. A new player enters `Edit` on L1. From `LevelSelect`, picking a level enters `Edit`. `Edit ⇄ Running` supports Stop. A failed run opens `Result` and a solve opens `LevelComplete` on the same result card. Both offer Try again (back to `Edit`, tiles kept), Reset and Levels. Reset restores the starting board and tray from Edit or either result. A solve also offers Next level when the chapter has another level.
- **Solver** (`tools/solve.ts`): brute force over tray placements on empty cells (small boards keep this feasible). It reports whether a level is solvable, the minimum tile count (par) and all solutions. It runs in CI on every level file. It warns with the placements for every stale solution declaration and gives the count of undeclared wins. A losing canonical solution or an illegal exploit placement fails the check.
- **Tests:**
  - Headless determinism: the same level and tiles always give the same tick log.
  - Each declared solution wins.
  - Each level's intended exploit triggers.
- **Save:** versioned local save with migrations (KB *Versioned Save System*). It holds progress, best stars, per-level failed-run counts and hint progress, and settings including the selected robot skin. A solve resets that level's count and ladder, even when its best stars stay the same. A saved win counts toward chapter badges and unlocks. Startup and level select merge both browser stores and repair stale copies when writable. They read known fields from compatible newer saves and preserve those payloads in their original stores. The higher source version resolves conflicting settings, with skin revisions taking precedence for the skin choice. Startup and level select use read-only storage access when both copies are current or the save is empty and neither copy exists. IndexedDB applies each run result and hint to the latest saved state inside a write transaction. localStorage keeps a fallback copy. If writes fail, the current session retains the updates.
