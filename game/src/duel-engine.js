// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// A duel is 30 orders played twice with the seats swapped. Same seed and
// same two bots always produce exactly the same duel log and log hash.

const ORDERS_PER_LEG = 30;
const START_CAPACITY = 24;
const COST_PER_UNIT = 3;

function seedToInt(seed) {
  const text = String(seed);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seedInt) {
  let a = seedInt >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One deterministic random value per bot per order, derived only from the
// seed, leg, order index and bot id, so call order can never change a duel.
function botRandom(seed, leg, orderIndex, botId) {
  return mulberry32(seedToInt(`${seed}|${leg}|${orderIndex}|${botId}`))();
}

function generateOrders(seed) {
  const rand = mulberry32(seedToInt(`orders|${seed}`));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_LEG; i++) {
    const size = 1 + Math.floor(rand() * 5); // 1..5 capacity units
    const cost = COST_PER_UNIT * size;
    const low = Math.max(8, cost + 2);
    const ceiling = Math.min(28, low + Math.floor(rand() * (28 - low + 1)));
    orders.push({ index: i, size, ceiling, cost });
  }
  return orders;
}

function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling
    && capacityLeft >= order.size;
}

function explainOrder(order, seatBots, bids, valid, winnerSeat) {
  const [a, b] = seatBots;
  if (winnerSeat === null) {
    return `No valid bid: ${a.name} ${valid[0] ? 'bid ' + bids[0] : 'passed/invalid'}, `
      + `${b.name} ${valid[1] ? 'bid ' + bids[1] : 'passed/invalid'} `
      + `(a bid must beat the cost ${order.cost} and stay at or under the ceiling ${order.ceiling}).`;
  }
  const winner = seatBots[winnerSeat];
  const loserSeat = 1 - winnerSeat;
  if (!valid[loserSeat]) {
    return `${winner.name} wins unopposed at ${bids[winnerSeat]}: `
      + `${seatBots[loserSeat].name} passed or bid invalid, profit ${bids[winnerSeat] - order.cost}.`;
  }
  if (bids[0] === bids[1]) {
    return `Equal bids at ${bids[0]}: fixed seat priority gives the order to `
      + `${winner.name} in seat ${winnerSeat + 1}, profit ${bids[winnerSeat] - order.cost}.`;
  }
  return `${winner.name} wins with the lower bid ${bids[winnerSeat]} against `
    + `${bids[loserSeat]}, profit ${bids[winnerSeat] - order.cost} `
    + `(bid minus cost ${order.cost}), spending ${order.size} capacity.`;
}

// Play one leg: seatBots[0] holds seat priority on tied bids.
function playLeg(seed, leg, orders, seatBots) {
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const rows = [];
  for (const order of orders) {
    const bids = seatBots.map((bot, seat) => {
      const state = {
        seed, leg, seat,
        order: { index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost },
        ordersLeft: ORDERS_PER_LEG - order.index,
        ownCapacity: capacity[seat],
        opponentCapacity: capacity[1 - seat],
        ownScore: score[seat],
        opponentScore: score[1 - seat],
        random: botRandom(seed, leg, order.index, bot.id),
      };
      const bid = bot.bid(state);
      return bid === null || bid === undefined ? null : Math.trunc(bid);
    });
    const valid = bids.map((bid, seat) => isValidBid(bid, order, capacity[seat]));
    let winnerSeat = null;
    if (valid[0] && valid[1]) winnerSeat = bids[0] <= bids[1] ? 0 : 1;
    else if (valid[0]) winnerSeat = 0;
    else if (valid[1]) winnerSeat = 1;
    let profit = 0;
    if (winnerSeat !== null) {
      profit = bids[winnerSeat] - order.cost;
      capacity[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    rows.push({
      leg, index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      seatBots: seatBots.map((bot) => bot.id),
      bids, valid, winnerSeat,
      winnerId: winnerSeat === null ? null : seatBots[winnerSeat].id,
      profit,
      capacityAfter: [...capacity],
      scoreAfter: [...score],
      why: explainOrder(order, seatBots, bids, valid, winnerSeat),
    });
  }
  return { leg, seatBots: seatBots.map((bot) => bot.id), rows, score, capacity };
}

// Full duel: the same 30 orders twice, seats swapped in the second leg,
// so seat priority can never decide the duel on its own.
function runDuel(botA, botB, seed) {
  const orders = generateOrders(seed);
  const legs = [
    playLeg(seed, 1, orders, [botA, botB]),
    playLeg(seed, 2, orders, [botB, botA]),
  ];
  const totals = {
    [botA.id]: legs[0].score[0] + legs[1].score[1],
    [botB.id]: legs[0].score[1] + legs[1].score[0],
  };
  const winnerId = totals[botA.id] === totals[botB.id] ? null
    : (totals[botA.id] > totals[botB.id] ? botA.id : botB.id);
  const log = {
    app: 'BotArena', version: 1, seed: String(seed),
    bots: [botA.id, botB.id], orders, legs, totals, winnerId,
  };
  log.hash = duelLogHash(log);
  return log;
}

function duelLogHash(log) {
  const canonical = JSON.stringify({
    seed: log.seed, bots: log.bots, orders: log.orders,
    legs: log.legs.map((leg) => leg.rows.map((r) => [r.bids, r.winnerSeat, r.profit])),
    totals: log.totals,
  });
  let h1 = 0xdeadbeef ^ seedToInt(canonical.length);
  let h2 = 0x41c6ce57;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

function exportDuelLog(log) {
  return JSON.stringify(log, null, 2);
}

function importDuelLog(text) {
  const log = JSON.parse(text);
  if (log.app !== 'BotArena' || !Array.isArray(log.legs) || log.legs.length !== 2) {
    throw new Error('Not a BotArena duel log');
  }
  const recomputed = duelLogHash(log);
  if (log.hash && log.hash !== recomputed) {
    throw new Error(`Hash mismatch: log says ${log.hash}, recomputed ${recomputed}`);
  }
  log.hash = recomputed;
  return log;
}
