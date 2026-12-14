# Bannerfall Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Siriusbounty/bannerfall-tactics-20261214/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Siriusbounty/bannerfall-tactics-20261214/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game in the browser, built for the make.fun bounty
[Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

Four heroes — Bram the Knight, Sylvi the Archer, Orin the Mage, Mira the Cleric — fight across
three maps with different objectives: eliminate the raiders, survive five rounds holding the
Banner Stone, then escape through the gate past Warlord Vex. Every enemy **telegraphs its intent**
with a dashed arrow and a named target before you commit, so tactics are about reading the board
and out-positioning it: flank (+25%), backstab (+50%), forest cover and evasion, highland range,
river chokepoints, Banner Stone damage, cooldown skills (Shield Bash stun, Arrow Volley,
Frost Nova slow, Radiant Mend), and combo chains that reward focused fire.

## Play

Serve the `game/` folder with any static server and open it in desktop Chrome — no build step,
no network requests, no external assets (sprites and sound are generated in code):

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

Click a hero: blue tiles move, red ⚔ targets attack with a full damage preview
(click twice to confirm). Keys: Tab cycle hero, WASD/arrows + Enter, `1` skill,
Space end turn, `H` help, `M` mute.

## Structure

- `game/src/engine.js` — pure rules: maps, terrain, Dijkstra movement, line of sight,
  damage preview (flank/backstab/combo/cover), skills, telegraphed enemy AI, objectives.
  No DOM, so it is tested headlessly in Node (greedy-bot playthroughs of all three maps).
- `game/src/render.js` — canvas renderer: 2.5D extruded board, class sprites, intent arrows,
  turn-order strip, selected-unit card, damage preview, battle log.
- `game/src/main.js` — input, animation queue, enemy phase, synthesized sound, screenshot scenes.
- `main.ts` — hand-in: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
  with the kit's `vendor/makefun-game.ts`.

MIT licensed. Original names, art and code.

## Verified

Headless greedy-bot playthroughs of the pure engine: Map 1 won in 8 rounds (3 heroes standing),
Map 2 held for 5 rounds, Map 3 escape completed. Screenshots are real renders of the game
(`?shot=1..4` poses mid-battle states of the actual code).
