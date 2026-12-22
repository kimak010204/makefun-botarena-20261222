// Version comparison: version X and version Y face the same three opponents
// on the same seeds; report the score difference and every order whose
// result changed between the two versions.
import { runDuel } from './duel-engine.js';

export const COMPARE_SEEDS = ['7', '42', '99'];

function outcomeFor(round, botId) {
  if (round.winnerId === null) return 'nobody';
  return round.winnerId === botId ? 'version' : 'opponent';
}
function bidOf(round, botId) {
  const seat = round.seatBotIds.indexOf(botId);
  return seat === -1 ? null : round.bids[seat];
}

export function compareBotVersions(versionX, versionY, opponents, seeds = COMPARE_SEEDS) {
  const matches = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0;
  for (const opponent of opponents) {
    let scoreX = 0, scoreY = 0, oppVsX = 0, oppVsY = 0;
    for (const seed of seeds) {
      const logX = runDuel(versionX, opponent, seed);
      const logY = runDuel(versionY, opponent, seed);
      scoreX += logX.totals[versionX.id]; oppVsX += logX.totals[opponent.id];
      scoreY += logY.totals[versionY.id]; oppVsY += logY.totals[opponent.id];
      if (logX.winnerId === versionX.id) winsX++;
      if (logY.winnerId === versionY.id) winsY++;
      for (let k = 0; k < logX.rounds.length; k++) {
        const rx = logX.rounds[k], ry = logY.rounds[k];
        const ox = outcomeFor(rx, versionX.id), oy = outcomeFor(ry, versionY.id);
        // A changed result: the order went to a different side (version /
        // opponent / nobody) under Y than under X.
        if (ox !== oy) {
          changedOrders.push({
            opponent: opponent.name, seed, playing: rx.playing, orderIndex: rx.orderIndex,
            size: rx.size, ceiling: rx.ceiling,
            xBid: bidOf(rx, versionX.id), yBid: bidOf(ry, versionY.id),
            xOutcome: ox, yOutcome: oy, xProfit: rx.profit, yProfit: ry.profit,
          });
        }
      }
    }
    totalX += scoreX; totalY += scoreY;
    matches.push({ opponent, scoreX, scoreY, oppVsX, oppVsY, diff: scoreY - scoreX });
  }
  return {
    versionX, versionY, opponents, seeds, matches, changedOrders,
    totalX, totalY, totalDiff: totalY - totalX, winsX, winsY,
    duelCount: opponents.length * seeds.length,
  };
}
