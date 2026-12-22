// Duel-log JSON export and import: the full log (seed, orders, every bid,
// winner, capacity and score) round-trips through one JSON document.
import { hashDuelLog } from './duel-engine.js';

export function exportDuelLogJSON(log) {
  return JSON.stringify({ ...log, exportedFrom: 'BotArena' }, null, 2);
}

export function importDuelLogJSON(text) {
  let log;
  try { log = JSON.parse(text); } catch { throw new Error('Not valid JSON.'); }
  if (!log || log.format !== 'botarena-duel-log/v1') throw new Error('Not a BotArena duel log (format tag missing).');
  if (!Array.isArray(log.orders) || log.orders.length !== 30) throw new Error('Log must contain exactly 30 orders.');
  if (!Array.isArray(log.rounds) || log.rounds.length !== 60) throw new Error('Log must contain 60 rounds (30 orders x 2 seat orders).');
  const recomputed = hashDuelLog(log);
  if (recomputed !== log.hash) throw new Error(`Hash mismatch: log says ${log.hash}, recomputed ${recomputed}.`);
  return log;
}

export function downloadDuelLogJSON(log) {
  const blob = new Blob([exportDuelLogJSON(log)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `botarena-duel-seed-${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
