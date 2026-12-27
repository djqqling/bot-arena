// BotArena bot interface and the built-in reference bots.
//
// A bot is a plain object { id, name, version, blurb, bid(state) }.
// bid(state) returns one hidden integer bid, or null to pass. The state
// is everything a bot may see: the order (index, size, ceiling, cost),
// ordersLeft, its own and the opponent's remaining capacity and score,
// its seat (0 holds tie priority), the seed, the leg, and state.random,
// a deterministic value in [0, 1) for this bot on this order. A bid is
// valid only above cost, at or under the ceiling, with capacity to spare.
// To add a bot, write one object like these and add it to ALL_BOTS.

function clampBid(state, bid) {
  const { cost, ceiling, size } = state.order;
  if (state.ownCapacity < size || ceiling <= cost) return null;
  return Math.max(cost + 1, Math.min(ceiling, Math.round(bid)));
}

// Sprint bids the minimum to win volume: cost + 1 on everything it can carry.
const sprintBot = {
  id: 'sprint', name: 'Sprint', version: 'v1',
  blurb: 'Bids cost+1 on every order it can carry. Wins volume, thin profit.',
  bid(state) { return clampBid(state, state.order.cost + 1); },
};

// Marge bids for margin: near the ceiling, happy to lose cheap orders.
const margeBot = {
  id: 'marge', name: 'Marge', version: 'v1',
  blurb: 'Bids close to the ceiling. Few wins, fat profit on each.',
  bid(state) {
    const { cost, ceiling } = state.order;
    return clampBid(state, cost + Math.ceil((ceiling - cost) * 0.78));
  },
};

// Taktik adapts to remaining capacity and orders left: cheap when capacity
// is plentiful, picky when capacity is the scarce resource.
const taktikBot = {
  id: 'taktik', name: 'Taktik', version: 'v1',
  blurb: 'Adapts its margin to remaining capacity versus orders left.',
  bid(state) {
    const { cost, ceiling, size } = state.order;
    const expectedDemand = state.ordersLeft * 3; // average order size is 3
    const abundance = state.ownCapacity / Math.max(1, expectedDemand);
    const marginShare = abundance > 0.45 ? 0.18 : abundance > 0.3 ? 0.38 : 0.62;
    if (size >= 4 && abundance < 0.25 && ceiling - cost < 6) return null;
    return clampBid(state, cost + Math.max(1, Math.ceil((ceiling - cost) * marginShare)));
  },
};

// Zufall-fix is seeded pseudo-random: same seed, same bids, every replay.
const zufallBot = {
  id: 'zufall-fix', name: 'Zufall-fix', version: 'v1',
  blurb: 'Seeded pseudo-random bids. Deterministic, gloriously unprincipled.',
  bid(state) {
    const { cost, ceiling } = state.order;
    if (state.random < 0.12) return null;
    return clampBid(state, cost + 1 + Math.floor(state.random * (ceiling - cost)));
  },
};

// Versioned variants for the version-comparison screen: same bot, tuned.
const taktikV2Bot = {
  id: 'taktik-v2', name: 'Taktik', version: 'v2',
  blurb: 'Taktik v2: bids the ceiling when the opponent cannot carry the order, plus endgame awareness.',
  bid(state) {
    const { cost, ceiling, size } = state.order;
    // Unopposed: the opponent has no capacity for this order, so the
    // ceiling is free profit. v1 never noticed this; v2 always takes it.
    if (state.opponentCapacity < size) return clampBid(state, ceiling);
    const expectedDemand = state.ordersLeft * 3;
    const abundance = state.ownCapacity / Math.max(1, expectedDemand);
    let marginShare = abundance > 0.5 ? 0.12 : abundance > 0.32 ? 0.3 : 0.55;
    if (state.ordersLeft <= 6 && state.ownCapacity >= size * 2) marginShare = 0.08;
    if (state.ownScore > state.opponentScore + 14) marginShare += 0.18;
    if (state.ownScore + 14 < state.opponentScore) marginShare -= 0.1;
    if (size >= 5 && abundance < 0.22 && ceiling - cost < 8) return null;
    return clampBid(state, cost + Math.max(1, Math.ceil((ceiling - cost) * marginShare)));
  },
};

const sprintV2Bot = {
  id: 'sprint-v2', name: 'Sprint', version: 'v2',
  blurb: 'Sprint v2: cost+1 early, cost+2 when capacity runs low.',
  bid(state) {
    const extra = state.ownCapacity <= 8 ? 2 : 1;
    return clampBid(state, state.order.cost + extra);
  },
};

const REFERENCE_BOTS = [sprintBot, margeBot, taktikBot, zufallBot];
const ALL_BOTS = [...REFERENCE_BOTS, taktikV2Bot, sprintV2Bot];

function botById(id) {
  return ALL_BOTS.find((bot) => bot.id === id) || taktikBot;
}

function botLabel(bot) {
  return `${bot.name} ${bot.version}`;
}
