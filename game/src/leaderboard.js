// Leaderboard: round-robin of all built-in bots, each pair in both seat
// orders on the same seeds. League points: 3 per win, 1 per draw.
import { runDuel } from './duel-engine.js';

export const LEADERBOARD_SEEDS = ['101', '202', '303'];

export function runRoundRobinLeaderboard(bots, seeds = LEADERBOARD_SEEDS) {
  const table = new Map(bots.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0,
  }]));
  const duels = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        // Both seat orders: A-vs-B and B-vs-A on the same seed.
        for (const [a, b] of [[bots[i], bots[j]], [bots[j], bots[i]]]) {
          const log = runDuel(a, b, seed);
          duels.push(log);
          const ra = table.get(a.id), rb = table.get(b.id);
          ra.played++; rb.played++;
          ra.scoreFor += log.totals[a.id]; ra.scoreAgainst += log.totals[b.id];
          rb.scoreFor += log.totals[b.id]; rb.scoreAgainst += log.totals[a.id];
          if (log.draw) { ra.draws++; rb.draws++; ra.points++; rb.points++; }
          else if (log.winnerId === a.id) { ra.wins++; rb.losses++; ra.points += 3; }
          else { rb.wins++; ra.losses++; rb.points += 3; }
        }
      }
    }
  }
  const rows = [...table.values()].map((r) => ({
    ...r, avgScore: r.played ? r.scoreFor / r.played : 0,
    diff: r.scoreFor - r.scoreAgainst,
  })).sort((x, y) => y.points - x.points || y.diff - x.diff || y.avgScore - x.avgScore);
  return { rows, duels, seeds, duelCount: duels.length };
}
