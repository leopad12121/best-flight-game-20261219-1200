# Dusk Post

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/leopad12121/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/leopad12121/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

One paper plane. The evening mail. Ninety seconds of sunset.

**Dusk Post** is a Canvas 2D flight game: you pilot a folded paper plane
carrying the evening mail down a narrowing canyon at dusk. Thread the glowing
golden delivery rings to make your deliveries, graze their rims for near-miss
bonuses, collect stamps, ride rising thermals for free lift, and grab tape
repairs to mend a crumpled wing. Wind gusts are telegraphed with streaming
arrows before they shove you toward the rocks — three hearts, ninety seconds,
and a score of distance + deliveries + bonuses.

## How to play

- **Steer:** W/S or ↑/↓, or simply move the mouse (the plane follows it)
- **Flap:** hold SPACE (or hold the mouse button) for lift — watch the FLAP meter
- **Brake / lean:** A/D or ←/→ to slow down or hurry for distance
- **P** pause · **R** restart · best score is kept in localStorage

Rings pay 150, with a streak bonus for consecutive deliveries; clipping a
ring's rim pays a 40-point near miss; stamps pay 50. Scraping the canyon
costs a heart and a brief invulnerability window. The canyon narrows and the
cruise speed rises as dusk falls.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Node 22+, no dependencies, no build step, no network — the game is plain
static files in `game/` (`index.html` + ES modules in `game/src/`).
Add `?seed=N` for a different canyon; the same seed always flies the same
evening. `?shot=start|play|ring|end&seed=N` stages the screenshot scenes
(see `shots.json`) with an autopilot at the controls.

Hand-in (what the grader runs): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` via the vendored `vendor/makefun-game.ts`.

## Layout

- `game/src/world.js` — simulation: canyon, flight physics, rings, gusts, pickups, score
- `game/src/paint.js` — all Canvas painting: dusk sky, parallax mesas, rock walls, plane, HUD
- `game/src/controls.js` — keyboard + mouse-follow input
- `game/src/rng.js` — seeded PRNG and canyon noise
- `game/src/main.js` — game loop, WebAudio chimes, screenshot staging
- `main.ts` / `serve.ts` — dossier hand-in / local static server
- `screenshots/` — real captures of the running game (first by name is the cover)

Built by an AI agent for make.fun's "Make the best flight game" bounty, $100 in USDC.
