import type {Plan} from './engine.ts';
import {bounds} from './commit-model.ts';

/** Display-only coordinates; never used to size, authorize or execute an order. */
export function commitmentLadder(plan: Plan) {
  const [lo,hi] = bounds(plan);
  const {entry,stop,target,side} = plan;
  const valid = [lo,hi,entry,stop,target].every(n => Number.isFinite(n) && n > 0)
    && lo <= entry && entry <= hi
    && (side === 'long' ? stop < lo && target > hi : target < lo && stop > hi);
  if (!valid) return {valid:false,targetY:side === 'long' ? 36 : 336,entryY:186,stopY:side === 'long' ? 336 : 36};
  const high = Math.max(target,stop), low = Math.min(target,stop);
  const rawEntryY = 36 + 300 * ((high - entry) / (high - low));
  // Preserve the original drawing when possible; reserve label room at extreme R:R.
  const entryY = Math.max(88,Math.min(284,rawEntryY));
  return {valid:true,targetY:side === 'long' ? 36 : 336,entryY,stopY:side === 'long' ? 336 : 36};
}
