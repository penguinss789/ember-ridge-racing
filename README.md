# Ember Ridge Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/penguinss789/ember-ridge-racing/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/penguinss789/ember-ridge-racing/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down arcade racer on a fictional mountain circuit. Three laps, six cars,
one hairpin that punishes late braking. Built for the make.fun competition
[best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000).

## The game

Ember Ridge Circuit: a long start/finish straight, a tight hairpin at the east
end, a climbing S-curve across the ridge, and a fast downhill sweeper home.
You drive the ember-orange open-wheeler against five rivals, each with its own
silhouette and handling — Comet the coupe, Orchid the GT, Vine the hatch,
Solar the longtail, Rose the vintage. They follow the racing line and brake
for corners, so the field stays close all race.

Off the asphalt you drag on grass; push past the kerbs and you scrape the
wall in sparks. Hold SPACE through a corner and the tail steps out in tyre
smoke. The countdown lights, lap counter, live position, race timer, best lap,
minimap and speed readout are all on screen.

## Play

Open `game/index.html` in desktop Chrome (or `node serve.ts`, then
http://localhost:8080). No network, no build step.

| Key | Action |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| SPACE | Handbrake (drift) — also starts the race |
| P | Pause |
| M | Mute |
| R | Restart |
| Mouse | Start / Race Again buttons |

## Files

- `game/` — the playable game (plain canvas, no library): `index.html` plus
  `src/` split by job (`config`, `track`, `car`, `race`, `input`, `audio`,
  `render`, `shots`, `main`).
- `screenshots/` — renders of the game itself: mid-race, grid/countdown,
  finish.
- `main.ts` — the entry program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json`.
- `shots.json` — the three screenshot scenes (`?shot=play|start|finish&seed=1`).

## License

MIT — see `LICENSE`.
