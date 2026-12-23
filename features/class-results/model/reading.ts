// A reading benchmark's windows, whole, for the Mac.
import type { Benchmark } from '../../../data-api/benchmark.ts';
import { windowKey } from './picks.ts';
import { readersWords } from './words.ts';

/** The readers at one level in a window. */
interface ReadingPart {
  readonly key: string;
  readonly level: number;
  readonly count: number;
  readonly words: string;
}

interface WindowShown {
  readonly name: string;
  /** Empty when nobody is tested yet. */
  readonly parts: readonly ReadingPart[];
}

/** How many went each way since the window before. */
interface MovesShown {
  readonly up: number;
  readonly same: number;
  readonly down: number;
}

export interface ReadingShown {
  readonly windows: readonly WindowShown[];
  readonly moves: MovesShown | null;
}

/** Null until someone is tested. */
export function readingShown({ latest, windows, moves }: Benchmark): ReadingShown | null {
  if (!latest) return null;
  return {
    windows: windows.map(({ name, levels }) => ({
      name,
      parts: levels
        .filter(({ readers }) => readers.length)
        .map(({ level, name: word, readers: { length: count } }) => ({
          key: windowKey(name, level),
          level,
          count,
          words: readersWords(count, word, name),
        })),
    })),
    moves: moves && { ...moves, down: moves.down.length },
  };
}
