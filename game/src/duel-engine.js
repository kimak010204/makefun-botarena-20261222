// Duel engine: seeded orders, sealed bids, lowest valid bid wins, tie -> Seat 1,
// same 30 orders played twice with seats swapped, 24 capacity per bot per playing.
import { COST_PER_UNIT, ORDERS_PER_PLAYING, START_CAPACITY, makeVisibleState, validateBid } from './bot-interface.js';

export function hashStringToSeed(text) {
  let h = 2166136261 >>> 0;
  for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Deterministic PRNG (mulberry32): same seed -> same stream, on every machine.
export function seededRng(seedText) {
  let a = hashStringToSeed(seedText) || 1;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Exactly 30 orders: size 1-5 capacity units, price ceiling 8-28 points.
export function generateOrders(seed) {
  const rng = seededRng(`orders:${seed}`);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_PLAYING; i++) {
    const size = 1 + Math.floor(rng() * 5);
    const cost = size * COST_PER_UNIT;
    // Ceiling usually leaves room above cost; occasionally it does not, and
    // then no valid bid exists and the order goes to nobody.
    const spread = rng() < 0.08 ? Math.floor(rng() * 3) - 2 : 2 + Math.floor(rng() * 12);
    const ceiling = Math.max(8, Math.min(28, cost + spread));
    orders.push({ index: i + 1, size, ceiling, cost });
  }
  return orders;
}

function playOnce(orders, seatBots, seed, playing) {
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const history = [];
  const rngs = seatBots.map((bot, seat) => seededRng(`bot:${seed}:${playing}:${bot.id}:${seat}`));
  const rounds = [];
  for (const order of orders) {
    const bids = seatBots.map((bot, seat) => {
      const state = makeVisibleState({
        order, playing, seat, ownCapacity: capacity[seat], ownScore: score[seat],
        ordersLeft: ORDERS_PER_PLAYING - order.index + 1, history, rng: rngs[seat],
      });
      let bid = null;
      try { bid = bot.bid(state); } catch { bid = null; }
      return bid === undefined ? null : bid;
    });
    const checks = bids.map((bid, seat) => validateBid(bid, order, capacity[seat]));
    let winnerSeat = null;
    for (let seat = 0; seat < 2; seat++) {
      if (!checks[seat].valid) continue;
      // Strictly lower replaces; equal keeps the earlier seat: fixed Seat 1 priority.
      if (winnerSeat === null || bids[seat] < bids[winnerSeat]) winnerSeat = seat;
    }
    const before = { capacity: [...capacity], score: [...score] };
    let profit = 0;
    if (winnerSeat !== null) {
      profit = bids[winnerSeat] - order.cost;
      capacity[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    const round = {
      playing, orderIndex: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      seatBotIds: seatBots.map((b) => b.id), bids, valid: checks.map((c) => c.valid),
      reasons: checks.map((c) => c.reason), winnerSeat,
      winnerId: winnerSeat === null ? null : seatBots[winnerSeat].id, profit,
      capacityBefore: before.capacity, scoreBefore: before.score,
      capacityAfter: [...capacity], scoreAfter: [...score],
    };
    round.why = explainOrder(round, seatBots);
    rounds.push(round);
    history.push({ orderIndex: order.index, size: order.size, ceiling: order.ceiling, bids: [...bids], winnerSeat });
  }
  return { rounds, score, capacity };
}

// Human-readable reason an order was won or lost (used by Arena and Replay).
export function explainOrder(round, seatBots) {
  const name = (seat) => (seatBots ? seatBots[seat].name : round.seatBotIds[seat]);
  if (round.winnerSeat === null) {
    return `No valid bid (${name(0)}: ${round.reasons[0]}; ${name(1)}: ${round.reasons[1]}) — order goes to nobody.`;
  }
  const w = round.winnerSeat, l = 1 - w;
  const base = `${name(w)} wins at ${round.bids[w]}, earns ${round.bids[w]} − cost ${round.cost} = +${round.profit}, capacity ${round.capacityBefore[w]} → ${round.capacityAfter[w]}.`;
  if (!round.valid[l]) return `${base} ${name(l)} had no valid bid (${round.reasons[l]}).`;
  if (round.bids[l] === round.bids[w]) return `${base} Equal bids ${round.bids[w]} — fixed Seat 1 priority decides.`;
  return `${base} ${round.bids[w]} beats ${name(l)}'s ${round.bids[l]} (lowest valid bid wins).`;
}

// Full duel: playing 1 as seated, playing 2 same orders with seats swapped.
// Higher combined total wins; equal totals are a draw.
export function runDuel(botA, botB, seed) {
  const orders = generateOrders(seed);
  const first = playOnce(orders, [botA, botB], seed, 1);
  const second = playOnce(orders, [botB, botA], seed, 2);
  const totals = {
    [botA.id]: first.score[0] + second.score[1],
    [botB.id]: first.score[1] + second.score[0],
  };
  const winnerId = totals[botA.id] === totals[botB.id] ? null
    : totals[botA.id] > totals[botB.id] ? botA.id : botB.id;
  const log = {
    format: 'botarena-duel-log/v1', seed: String(seed),
    botA: botA.id, botB: botB.id, orders,
    rounds: [...first.rounds, ...second.rounds],
    playingScores: [first.score, second.score], totals, winnerId,
    draw: winnerId === null,
  };
  log.hash = hashDuelLog(log);
  return log;
}

// Short deterministic hash of the canonical duel log (FNV-1a, 8 hex chars).
export function hashDuelLog(log) {
  const canonical = JSON.stringify({
    seed: log.seed, botA: log.botA, botB: log.botB, orders: log.orders,
    rounds: log.rounds.map((r) => [r.playing, r.orderIndex, r.bids, r.winnerSeat, r.profit, r.capacityAfter, r.scoreAfter]),
    totals: log.totals, winnerId: log.winnerId,
  });
  return hashStringToSeed(canonical).toString(16).padStart(8, '0');
}
