/**
 * Local search after the seed (wave 1 brief section 2.6, step 2).
 * First-improvement hill climbing over two move types, visited in a fixed order:
 *   (a) swap the bags of two unlocked slots,
 *   (b) put another valid bag in one unlocked slot (this also fills an empty slot).
 * Slots in `pinned` (heavy days' best bag, see seed.ts) are never moved.
 * A move is kept only if it raises the total score by more than EPSILON, so the result never
 * scores below the seed. Stops after a full pass with no gain, or after `maxMoves` tries.
 */
import type { PlanContext } from './score';
import { EMPTY, EPSILON, countByBag, fitsSlot, scoreAssignment } from './score';

/** Most moves the search may try [from the brief]. */
export const MAX_MOVES = 2000;

export interface ImproveResult {
  assign: number[];
  score: number;
  movesTried: number;
  movesKept: number;
}

export function improve(
  ctx: PlanContext,
  start: readonly number[],
  maxMoves: number = MAX_MOVES,
  pinned: ReadonlySet<number> = new Set(),
): ImproveResult {
  const assign = [...start];
  const counts = countByBag(ctx, assign);
  let score = scoreAssignment(ctx, assign);
  let tried = 0;
  let kept = 0;
  const free = ctx.slots.filter((s) => !s.locked && !pinned.has(s.index)).map((s) => s.index);

  const tryMove = (): boolean => {
    tried += 1;
    const next = scoreAssignment(ctx, assign);
    if (next > score + EPSILON) {
      score = next;
      kept += 1;
      return true;
    }
    return false;
  };

  let improved = true;
  while (improved && tried < maxMoves) {
    improved = false;

    // (a) swaps
    for (let x = 0; x < free.length && tried < maxMoves; x += 1) {
      for (let y = x + 1; y < free.length && tried < maxMoves; y += 1) {
        const i = free[x] as number;
        const j = free[y] as number;
        const bi = assign[i] ?? EMPTY;
        const bj = assign[j] ?? EMPTY;
        if (bi === EMPTY || bj === EMPTY || bi === bj) continue;
        if (!fitsSlot(ctx, bj, i) || !fitsSlot(ctx, bi, j)) continue;
        assign[i] = bj;
        assign[j] = bi;
        if (tryMove()) improved = true;
        else {
          assign[i] = bi;
          assign[j] = bj;
        }
      }
    }

    // (b) replacements
    for (let x = 0; x < free.length && tried < maxMoves; x += 1) {
      const i = free[x] as number;
      for (let c = 0; c < ctx.bags.length && tried < maxMoves; c += 1) {
        const old = assign[i] ?? EMPTY;
        const bag = ctx.bags[c];
        if (c === old || !bag || !fitsSlot(ctx, c, i)) continue;
        if ((counts[c] ?? 0) >= bag.doses) continue;
        assign[i] = c;
        if (tryMove()) {
          improved = true;
          counts[c] = (counts[c] ?? 0) + 1;
          if (old !== EMPTY) counts[old] = (counts[old] ?? 0) - 1;
        } else {
          assign[i] = old;
        }
      }
    }
  }

  return { assign, score, movesTried: tried, movesKept: kept };
}
