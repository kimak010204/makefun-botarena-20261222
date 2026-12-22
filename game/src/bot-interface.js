// Bot interface: a bot is a plain function bid(visibleState) -> integer bid | PASS.
// It sees the order, its own capacity/score, orders left, seat, revealed history
// and a seeded rng() — never the opponent's hidden bid or remaining capacity.
export const PASS = null;
export const COST_PER_UNIT = 3;
export const START_CAPACITY = 24;
export const ORDERS_PER_PLAYING = 30;

export function defineBot({ id, name, tagline, color, bid }) {
  if (!id || typeof bid !== 'function') throw new Error('defineBot needs id and bid(state)');
  return Object.freeze({ id, name, tagline, color, bid });
}

// The exact object handed to every bot on every order.
export function makeVisibleState({ order, playing, seat, ownCapacity, ownScore, ordersLeft, history, rng }) {
  return Object.freeze({
    order: Object.freeze({ index: order.index, size: order.size, ceiling: order.ceiling, cost: order.size * COST_PER_UNIT }),
    playing, seat, ownCapacity, ownScore, ordersLeft,
    history: Object.freeze(history.slice()), rng,
  });
}

// A bid is valid only if: integer, above cost (3/unit), at or below the ceiling,
// and the bot still has enough capacity for the order size.
export function validateBid(bid, order, capacityLeft) {
  const cost = order.size * COST_PER_UNIT;
  if (bid === PASS || bid === undefined) return { valid: false, reason: 'passed' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'bid is not a whole number' };
  if (order.size > capacityLeft) return { valid: false, reason: `needs ${order.size} capacity, only ${capacityLeft} left` };
  if (bid <= cost) return { valid: false, reason: `bid ${bid} is not above cost ${cost}` };
  if (bid > order.ceiling) return { valid: false, reason: `bid ${bid} is above ceiling ${order.ceiling}` };
  return { valid: true, reason: 'valid bid' };
}

export const BOT_INTERFACE_DOC = [
  'export const myBot = defineBot({',
  "  id: 'my-bot', name: 'My Bot', tagline: '...', color: '#ffd166',",
  '  bid(state) {            // state: { order:{index,size,ceiling,cost},',
  '    //   playing, seat, ownCapacity, ownScore, ordersLeft, history, rng }',
  '    if (state.order.size > state.ownCapacity) return PASS;',
  '    return state.order.cost + 2;   // integer > cost, <= ceiling, or PASS',
  '  },',
  '});',
].join('\n');
