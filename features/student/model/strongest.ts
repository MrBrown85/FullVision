// The strongest competencies and the ones to focus on next. The Overview names up to three of each and the Competencies tab
// the first, from this one ranking, so the two never disagree.
import type { CompetencyStanding } from '../../../data-api/competencyLevels.ts';

export interface Ranked {
  readonly strongest: readonly CompetencyStanding[];
  readonly next: readonly CompetencyStanding[];
}

const reads = ({ now }: CompetencyStanding) => now.text;

/** Only competencies with scores far enough apart to say how they moved, so none rests on one score. A third of them each
 * way, three at most. A tie goes to the one with more scores, then the first in the class's order. No level, as the class
 * shows it, is on both sides. */
export function ranked(all: readonly CompetencyStanding[]): Ranked {
  const sure = all.filter(({ now, moved }) => moved && now.value > 0);
  const from = (way: 1 | -1) => [...sure].sort((a, b) => way * (a.now.value - b.now.value) || b.scores - a.scores);
  const [down, up] = [from(-1), from(1)];
  const [best, worst] = [down[0], up[0]];
  if (!best || !worst) return { strongest: [], next: [] };
  const most = Math.max(1, Math.min(3, Math.floor(sure.length / 3)));
  const lowest = reads(worst) === reads(best) ? [] : [worst];
  const strongest = down.filter(one => one === best || !lowest.some(low => reads(low) === reads(one))).slice(0, most);
  if (!lowest.length) return { strongest, next: [] };
  const next = up.filter(one => !strongest.some(high => reads(high) === reads(one))).slice(0, most);
  return { strongest, next };
}
