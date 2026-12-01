[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Andy74453533/makefun-survival-game-20261130/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Andy74453533/makefun-survival-game-20261130/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

# Bramblewick Vale — a survival game

A 2D top-down survival game built for the [make.fun best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200). You are Wren, a forager stranded in a valley that gets dark, cold and hungry. Gather by day, build a camp before night, and keep the gloomwolves off your fire.

## How to play

- **Move** — WASD or arrow keys (click the ground to walk there too)
- **Swing the hatchet / gather** — click or hold the mouse toward a tree, rock, bush or wolf
- **Build** — B opens the build menu (campfire, spike wall, lean-to), click the vale to place
- **Craft** — C opens the craft menu (pine torch, berry roast, roast meat, herbal wrap); cooking needs a campfire nearby
- **Eat** — click a food in the hotbar, or press Q to eat the selected item
- **Sleep** — E beside a lean-to at night skips to dawn (costs hunger, restores health)
- **Pause / mute / restart** — P, M, R

## Surviving

- **Day and night**: a full day lasts four minutes. Gloomwolves spawn after dark and hunt you until dawn.
- **Health, hunger, warmth**: hunger drains as you work; warmth drains at night unless you stay near a fire, a lean-to or carry a torch. Starving or freezing costs health; being fed and warm slowly restores it.
- **Gather and build**: trees give wood, rocks give stone, grass gives fiber, bushes give berries. A campfire gives light, warmth and a place to cook; spike walls turn wolves aside; a lean-to lets you sleep through the night.
- **Crafting answers danger**: roast meat from a wolf you drove off is the best meal in the vale, and a herbal wrap binds a wound.
- **Win**: survive 5 nights and the vale is yours.

## Run it

No build step, no network requests — every file the game loads sits under `game/`.

```sh
node serve.ts
# open http://localhost:8080
```

Screenshots in `screenshots/` are real renders of the game (see `shots.json` for the staged scenes). `main.ts` hands the entry in: it copies `game/` and `screenshots/` to the output directory and writes `dossier.json`.

## Originality

All art is drawn in code on canvas, all sound is synthesised live with WebAudio, and every name is invented for this game. Nothing is copied from any commercial game.
