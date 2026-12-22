// Built-in deterministic bots: Sprint (volume), Marge (margin), Taktik v1/v2
// (adaptive), Zufall-fix (seeded pseudo-random). All use the bot interface.
import { PASS, defineBot } from './bot-interface.js';

function clampBid(state, wanted) {
  const { size, ceiling, cost } = state.order;
  if (size > state.ownCapacity || ceiling <= cost) return PASS;
  const bid = Math.min(ceiling, Math.max(cost + 1, Math.round(wanted)));
  return bid > cost ? bid : PASS;
}

// Sprint: bids just above cost to win volume; burns capacity early.
export const sprintBot = defineBot({
  id: 'sprint', name: 'Sprint', tagline: 'Low bids, wins volume', color: '#ff5d73',
  bid(state) { return clampBid(state, state.order.cost + 2); },
});

// Marge: only plays when the ceiling leaves a healthy margin.
export const margeBot = defineBot({
  id: 'marge', name: 'Marge', tagline: 'Bids for margin, passes thin orders', color: '#ffd166',
  bid(state) {
    const { size, ceiling, cost } = state.order;
    const wanted = cost + Math.max(5, Math.ceil(size * 2.4));
    if (ceiling < wanted - 3) return PASS;
    return clampBid(state, Math.min(wanted, ceiling));
  },
});

// Taktik v1: adapts markup to remaining capacity vs orders left, and skips
// orders whose ceiling leaves little profit per capacity unit.
export const taktikV1Bot = defineBot({
  id: 'taktik-v1', name: 'Taktik v1', tagline: 'Adapts to capacity and orders left', color: '#4cc9f0',
  bid(state) {
    const { size, ceiling, cost } = state.order;
    const perOrder = state.ownCapacity / Math.max(1, state.ordersLeft);
    const valuePerUnit = (ceiling - cost) / size;
    if (state.ordersLeft > 8 && valuePerUnit < 1.4) return PASS;
    let markup = perOrder > 1.6 ? 5 : perOrder > 1.0 ? 6 : 8;
    if (state.ordersLeft <= 6 && state.ownCapacity >= size) markup = Math.min(markup, 4);
    if (ceiling - cost < markup && state.ordersLeft > 8) return PASS;
    return clampBid(state, cost + markup);
  },
});

// Taktik v2: v1's rationing plus opponent modelling from revealed history —
// estimates the rival's typical markup and undercuts it when profitable,
// and saves capacity for high ceiling-per-unit orders.
export const taktikV2Bot = defineBot({
  id: 'taktik-v2', name: 'Taktik v2', tagline: 'v1 + opponent model + capacity saving', color: '#2ee6a8',
  bid(state) {
    const { size, ceiling, cost } = state.order;
    const valuePerUnit = (ceiling - cost) / size;
    const perOrder = state.ownCapacity / Math.max(1, state.ordersLeft);
    // Capacity is the scarce resource: save it for orders that pay well per
    // unit, unless the duel is nearly over and capacity would go to waste.
    if (state.ordersLeft > 7 && valuePerUnit < 1.5 && perOrder < 1.8) return PASS;
    if (state.ordersLeft > 12 && size >= 4 && valuePerUnit < 2.2) return PASS;
    const rivalMarkups = [];
    for (const h of state.history) {
      const rivalBid = h.bids[1 - state.seat];
      if (Number.isInteger(rivalBid)) rivalMarkups.push(rivalBid - h.size * 3);
    }
    let markup;
    if (rivalMarkups.length >= 3) {
      const sorted = [...rivalMarkups].sort((a, b) => a - b);
      const typical = sorted[Math.floor(sorted.length / 2)];
      if (typical <= 2) {
        // Rival bids near cost: do not chase them down. Bid for margin and
        // let them burn capacity on cheap orders; collect the late orders.
        markup = Math.max(6, Math.ceil(size * 2.2));
      } else {
        // Undercut the rival's typical markup by one, with a floor that
        // keeps profit per capacity unit worthwhile.
        markup = Math.max(5, Math.min(9, typical - 1));
      }
    } else {
      markup = Math.max(5, Math.ceil(size * 1.9));
    }
    if (state.ordersLeft <= 5) markup = Math.min(markup, 4);
    if (perOrder < 0.8 && state.ordersLeft > 6) markup += 2;
    return clampBid(state, cost + markup);
  },
});

// Zufall-fix: seeded pseudo-random markup (deterministic per seed).
export const zufallFixBot = defineBot({
  id: 'zufall-fix', name: 'Zufall-fix', tagline: 'Seeded pseudo-random bids', color: '#b388ff',
  bid(state) {
    const { ceiling, cost } = state.order;
    if (state.rng() < 0.1) return PASS;
    const room = ceiling - cost;
    if (room < 2) return PASS;
    return clampBid(state, cost + 2 + Math.floor(state.rng() * (room - 1)));
  },
});

export const BUILT_IN_BOTS = [sprintBot, margeBot, taktikV1Bot, taktikV2Bot, zufallFixBot];
export function botById(id) { return BUILT_IN_BOTS.find((b) => b.id === id) || BUILT_IN_BOTS[0]; }
