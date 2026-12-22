// Replay: reopen any finished duel from its seed and step order by order.
import { runDuel } from './duel-engine.js';

export function openReplayFromSeed(botA, botB, seed) {
  return createReplay(runDuel(botA, botB, seed));
}

export function createReplay(log) {
  return { log, step: 0, totalSteps: log.rounds.length };
}

export function replayStepForward(replay) {
  replay.step = Math.min(replay.totalSteps, replay.step + 1);
  return replay;
}
export function replayStepBack(replay) {
  replay.step = Math.max(0, replay.step - 1);
  return replay;
}
export function replaySeek(replay, step) {
  replay.step = Math.max(0, Math.min(replay.totalSteps, Math.round(step) || 0));
  return replay;
}

// The order currently under the replay cursor (null before the first step),
// with the running capacity/score of both seats at that moment.
export function replayCurrentRound(replay) {
  if (replay.step === 0) return null;
  return replay.log.rounds[replay.step - 1];
}
