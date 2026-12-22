# Lantern Lagoon Kart Cup

An original top-down kart racer that runs in a desktop browser from static
files. Drift the lantern-lit lagoon, grab ember items, risk the pier shortcut
across the water, and cross the finish first over three laps against seven
rival drivers.

## Play

Serve the `game/` folder with any static HTTP server, or run:

    node serve.ts

then open http://localhost:8080. No build step and no network requests: every
script, sound and picture is drawn or synthesised by the game's own code.

## Controls

- W / Up: accelerate
- S / Down: brake and reverse
- A, D / Left, Right: steer (or hold the mouse and point)
- Shift + steer: drift; release Shift to spend the charged mini-turbo
  (Spark, Ember and Moonfire tiers)
- Space / E: use the held item
- P: pause, M: mute, H: item guide
- Mouse: click menus, track cards, kart colours and difficulty

## The race

- Two original circuits: Lantern Lagoon at sunset and Moonmoth Marsh at
  night, each with a narrow pier shortcut that saves time until you swim.
- Eight racers on a starting grid with countdown lights, lap counter, live
  standings, minimap, speedometer and a results table with cup points.
- Rival drivers follow racing lines, brake for hairpins, drift for boost,
  dodge hazards, overtake, use items and rubber-band gently.
- Ember boxes deal position-weighted items: Ember Pepper and Triple Pepper
  boosts, the homing Seeker Firefly, the Tide Bubble shield, Slippery Kelp
  dropped behind you, the Lagoon Gale tailwind and the Moonfire Crown.
  Leaders draw defence; the back of the field draws comebacks.
- Boost pads, off-road slowdown in sand and grass, splashing slowdowns in
  the lagoon, wrong-way warnings, best-lap timing and a saved best finish.
- All sound is synthesised with WebAudio: engine, a marimba and bass loop,
  and effects for items, hits, laps and the finish.

## Layout

- `game/index.html` plus `game/src/` modules split by job: `config.js`
  (tuning, racers, items, tracks), `track.js` (spline circuits), `kart.js`
  (driving and drifting), `ai.js` (rival drivers), `items.js`, `world.js`
  (race state), `render.js` (the lagoon), `hud.js` (menus and race HUD),
  `audio.js`, `input.js`, `shots.js` (screenshot scenes) and `main.js`.
- `main.ts` hands the entry in: it copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the kit's `buildDossier`
  from `vendor/makefun-game.ts`.
- `screenshots/` holds four real renders: the starting grid, mid-race boost
  action, an ember-box item moment, and the winning results table.
  `shots.json` lists the `?shot=` scenes they were taken from.

## Licence

MIT, see `LICENSE`.
