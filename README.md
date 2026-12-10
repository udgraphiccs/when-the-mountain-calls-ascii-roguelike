# when-the-mountain-calls-ascii-roguelike

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/udgraphiccs/when-the-mountain-calls-ascii-roguelike/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/udgraphiccs/when-the-mountain-calls-ascii-roguelike/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

**When the Mountain Calls** — an original ASCII roguelike in the browser. A seeded pass of nine connected regions; one @ adventurer on keyboard turns; one quest per seed (recover the Sun Relic, break the Hollow Curse, or drive out the Pass Beast) with a true clue carved at the Wind Gap camp. Gear found along the road gates the dangers ahead — crampons for the Icefall, a rope for the Wind Gap ledges, a lantern for the Dark Caves — but your pack holds only three pieces. Every monster telegraphs its intent, so an ordinary encounter is a real choice: strike, brace, throw a stone, take cover behind a pine, or sidestep a goat's charge onto scree. Finish the deed in Region 9 and the pass changes for the way home: a rockslide seals a door, storm wind shoves you on the high ground, and wolves pick up your scent. Death ends the run; both endings report their outcome.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` through any static file server. No build step, no network, no libraries.

## How it is built

- `game/src/rng.js` — seeded randomness (one seed = one mountain)
- `game/src/world.js` — the nine-region pass generator and the changed return
- `game/src/quests.js` — the three quests, their true clues, and the gear
- `game/src/combat.js` — monsters, telegraphed intents, terrain tactics
- `game/src/game.js` — the run: actions, hazards, quest progress (DOM-free)
- `game/src/render.js` — canvas ASCII rendering, title and outcome screens
- `game/src/bot.js` — the auto-climber behind autoplay, playtests and screenshots
- `tools/playtest.mjs` — headless playtests across seeds
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes the dossier)

Credits: all ASCII art and code are original to this entry; no external assets or libraries are used. The vendored `vendor/makefun-game.ts` is make.fun's game library, used unchanged as the rules require.

---

<sub>Entered on [make.fun](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)</sub>
