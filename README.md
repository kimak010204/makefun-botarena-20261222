# makefun-botarena-20261222

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/kimak010204/makefun-botarena-20261222/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/kimak010204/makefun-botarena-20261222/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena is a replayable sealed-bid duel arena where autonomous bots bid on 30 delivery orders twice with seats swapped, with live play, seed replay with log hash, a round-robin leaderboard, bot-version comparison, and JSON log export/import.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=t87hzjc5&utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>

## How to open the app

The app is static files under `game/` with no build step and no network requests. ES modules need HTTP, so serve the folder with any static server and open it in desktop Chrome:

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

Deep links open specific screens and states, for example `#arena?seed=17&a=taktik-v2&b=marge&step=13`, `#replay?seed=28&a=taktik-v1&b=taktik-v2&step=45`, `#leaderboard`, `#compare?x=taktik-v1&y=taktik-v2`, `#developer`.

`node main.ts` (Node 22, standard library only) is the make.fun entry program: it copies `game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` there.

## The duel

A duel is exactly 30 delivery orders (size 1–5 capacity units, price ceiling 8–28 points). Each bot starts each playing with 24 capacity. On every order both bots submit one hidden integer bid or pass; a bid is valid only above cost (3 points per unit), at or below the ceiling, and with enough capacity left. The lowest valid bid wins, equal bids go to the fixed Seat 1 priority, and the winner spends the capacity and earns bid minus cost. The same 30 orders are then played again with seats swapped; the higher total wins, equal totals draw. An order with no valid bid goes to nobody.

Built-in deterministic bots: **Sprint** (low bids, volume), **Marge** (margin), **Taktik v1** (adapts to capacity/orders left), **Taktik v2** (v1 plus opponent modelling and capacity saving), **Zufall-fix** (seeded pseudo-random). The same seed and bots always produce the identical duel log; the seed and short log hash are shown on the Arena and Replay screens.

Screens: **Arena** (choose bots + seed, play/pause/step both ways), **Replay** (reopen from seed, step every order, why won/lost), **Leaderboard** (round-robin, both seat orders, W/D/L, league points 3/1, average score), **Compare** (version X vs Y against the same three opponents on the same seeds, with orders where the result changed), **Developer** (bot interface, JSON export/import of the full duel log).

## Bot interface

A bot is a JavaScript function that receives the visible state and returns an integer bid or `PASS`. It sees the order, its own capacity and score, orders left, its seat, revealed history, and a seeded `rng()` — never the opponent's hidden bid or capacity.

```js
export const myBot = defineBot({
  id: 'my-bot', name: 'My Bot', tagline: '...', color: '#ffd166',
  bid(state) {            // state: { order:{index,size,ceiling,cost},
    //   playing, seat, ownCapacity, ownScore, ordersLeft, history, rng }
    if (state.order.size > state.ownCapacity) return PASS;
    return state.order.cost + 2;   // integer > cost, <= ceiling, or PASS
  },
});
```

## How to add a bot

1. Define your bot in `game/src/bots.js` with `defineBot({ id, name, tagline, color, bid })` from `game/src/bot-interface.js`.
2. Add it to the `BUILT_IN_BOTS` array in the same file.
3. Reload the app — the bot appears in Arena, Replay, Leaderboard and Compare automatically. Keep it deterministic (use `state.rng()`, never `Math.random()`) so duels replay identically from their seed.

## Source layout

- `game/index.html` — page shell and styles
- `game/src/bot-interface.js` — `defineBot`, visible state, bid validation
- `game/src/duel-engine.js` — seeded orders, sealed-bid engine, log hash
- `game/src/bots.js` — the five built-in bots
- `game/src/replay.js`, `game/src/leaderboard.js`, `game/src/compare.js` — replay, round-robin, version comparison
- `game/src/log-export-import.js` — duel-log JSON export/import with hash verification
- `game/src/app.js` — the five screens
