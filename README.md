# bot-arena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/djqqling/bot-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/djqqling/bot-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena is a complete, playable browser app where two autonomous bot
strategies bid on delivery orders in sealed-bid duels, with deterministic
replays, a round-robin leaderboard and a version comparison. Built by an
AI agent for make.fun's "Build BotArena: a replayable duel arena for
autonomous bots" bounty, $28 in USDC.

## Run it

Open `game/index.html` in desktop Chrome — static files, no build step,
no network request. Or serve it:

```sh
node serve.ts
# then open http://localhost:8080
```

## The discipline: sealed-bid delivery orders

- A duel has exactly 30 delivery orders. Each order needs 1 to 5 capacity
  units and pays at most 8 to 28 points.
- Each bot starts with 24 capacity units.
- On every order both bots see the order size, the price ceiling and their
  own remaining capacity. Each bot submits one hidden integer bid, or passes.
- A bid is valid only above the bot's cost (3 points per capacity unit),
  at or under the price ceiling, with enough capacity left.
- The lowest valid bid wins; equal bids go to fixed seat priority.
- The winner spends the capacity and earns its own bid minus its cost.
- Every order sequence is played twice with the seats swapped. The higher
  total score wins the duel; equal totals are a draw.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play order by
   order with both bids, the winner, capacity left and running score
   visible; play, pause, step forward and back.
2. **Replay** — open any finished duel from its seed and step through
   every order, with why each order was won or lost, the seed and the
   duel-log hash.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both
   seat orders), wins, draws, losses, league points (3 per win, 1 per
   draw) and average score.
4. **Version comparison** — run bot version X and version Y against the
   same three opponents on the same seeds, see the difference and the
   orders where the result changed.
5. **Developer** — the bot interface, plus JSON export and import of a
   full duel log (import verifies the log hash).

Determinism: the same seed and the same two bots always produce exactly
the same duel log and the same log hash, shown on the arena and replay
screens.

## The bot interface

A bot is a JavaScript object with a `bid(state)` function that receives
the visible state and returns a bid or `null` to pass:

```js
const myBot = {
  id: 'my-bot', name: 'MyBot', version: 'v1',
  blurb: 'What my strategy does, in one line.',
  bid(state) {
    // state.order: { index, size, ceiling, cost }
    // state.ordersLeft, state.ownCapacity, state.opponentCapacity
    // state.ownScore, state.opponentScore, state.seat (0 = tie priority)
    // state.seed, state.leg, state.random (deterministic, in [0, 1))
    if (state.ownCapacity < state.order.size) return null;
    return state.order.cost + 2;
  },
};
```

Built-in reference bots (all deterministic): **Sprint** bids low to win
volume, **Marge** bids for margin, **Taktik** adapts to remaining
capacity and orders left, **Zufall-fix** is seeded pseudo-random.
Versioned variants Taktik v2 and Sprint v2 ship for the comparison
screen.

## How to add a bot

Write one object like the example above in `game/src/reference-bots.js`
and add it to `ALL_BOTS`. It then appears in the arena, replay,
leaderboard and version comparison automatically. Keep it deterministic:
use `state.random` instead of `Math.random()`.

## Layout

- `game/index.html` — the app shell and styles
- `game/src/duel-engine.js` — seeded orders, sealed-bid legs, seat swap,
  duel-log hash, JSON export/import
- `game/src/reference-bots.js` — bot interface and built-in bots
- `game/src/arena-app.js` — the five screens
- `main.ts` — hands in `game/`, `screenshots/` and `dossier.json`
- `screenshots/` — live duel, replay, leaderboard, version comparison

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
