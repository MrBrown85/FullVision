// How a recording is listened to: its keys, the speeds, and going over a stretch of it again and again.
import { SPEEDS } from '../../../data-api/recordings.ts';
import { LABELS } from './labels.ts';

/** Back and Forward 10 Seconds. */
export const JUMP = 10_000;
/** A pin rested on plays from this long before its moment to this long after, once the pointer has stayed. */
export const PREVIEW = { before: 1500, after: 3000, rest: 350 } as const;
/** Stopped this near either end, it starts over the next time. */
export const NEAR_END = 1500;

export const isWorthKeeping = (at: number, length: number): boolean => at > NEAR_END && at < length - NEAR_END;

export interface Loop {
  readonly from: number;
  /** Null until it is set, which starts it. */
  readonly to: number | null;
}

/** L: from here, then to here, then off. An end less than half a second on is a new start. */
export function nextLoop(loop: Loop | null, at: number): Loop | null {
  if (!loop) return { from: at, to: null };
  if (loop.to !== null) return null;
  return at > loop.from + 500 ? { ...loop, to: at } : { from: at, to: null };
}

/** The speed one step slower or faster. */
export function speedBy(speed: number, way: -1 | 1): number {
  const at = Math.max(
    0,
    SPEEDS.findIndex(each => each === speed),
  );
  return SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, at + way))] ?? 1;
}

export type ListeningKey =
  'play' | 'back' | 'forward' | 'comment' | 'loop' | 'slower' | 'faster' | 'keys' | { readonly part: number };

const KEYS: Readonly<Record<string, ListeningKey>> = {
  ' ': 'play',
  ',': 'back',
  '.': 'forward',
  c: 'comment',
  l: 'loop',
  '[': 'slower',
  ']': 'faster',
};

/** What a key does with the recording. Null leaves it to the Grader's own (graderKeyDoes), or to the button it is on. `code`
    is the place on the keyboard: Shift with 1 to 9 writes another character on each. */
export function listeningKeyDoes(
  { key, code }: { readonly key: string; readonly code: string },
  { hasShift, hasOther }: { readonly hasShift: boolean; readonly hasOther: boolean },
  { isTyping, isOnButton }: { readonly isTyping: boolean; readonly isOnButton: boolean },
): ListeningKey | null {
  if (hasOther || isTyping) return null;
  if (key === '?') return 'keys';
  const part = hasShift ? /^Digit([1-9])$/.exec(code)?.[1] : undefined;
  if (part) return { part: Number(part) };
  if (hasShift || (key === ' ' && isOnButton)) return null;
  return KEYS[key.toLowerCase()] ?? null;
}

/** Behind ?. */
export const KEY_LIST: readonly { readonly keys: readonly string[]; readonly does: string }[] = [
  { keys: ['Space'], does: LABELS.keyPlay },
  { keys: [',', '.'], does: LABELS.keyJump },
  { keys: ['C'], does: LABELS.keyComment },
  { keys: ['L'], does: LABELS.keyLoop },
  { keys: ['[', ']'], does: LABELS.keySpeed },
  { keys: ['Shift 1', '9'], does: LABELS.keyPart },
  { keys: ['?'], does: LABELS.keyKeys },
];
