// A save that stops to ask, for the Mac: the same change offered to other classes, a category to pick, or drafts to return
// before a print. On the web its box waits for the answer in the page. Here the work waits in the app's engine: the Mac takes
// one step at a time, shows what it asks, and answers.
import type { ChangeId } from './ids.ts';

interface TalkTick {
  readonly id: string;
  readonly name: string;
  readonly isOn: boolean;
}

interface TalkChoice {
  readonly id: string;
  readonly name: string;
}

/** Something to pick from a list. */
interface TalkPick {
  readonly label: string;
  readonly choices: readonly TalkChoice[];
  readonly chosen: string;
  /** Said when nothing is picked and something has to be. '' when it needn't be. */
  readonly needed: string;
}

export interface TalkPart {
  readonly id: string;
  readonly name: string;
  /** Its own tick. Null for none. */
  readonly isOn: boolean | null;
  /** It can't be ticked. */
  readonly isOff: boolean;
  readonly lines: readonly string[];
  readonly ticks: readonly TalkTick[];
  readonly pick: TalkPick | null;
  readonly notes: readonly string[];
}

interface TalkButton {
  readonly id: string;
  readonly name: string;
  /** main: what most would press. cancel: Escape too. danger: something is lost. */
  readonly look: 'main' | 'plain' | 'cancel' | 'danger';
}

export interface TalkAsk {
  readonly title: string;
  readonly message: string;
  readonly parts: readonly TalkPart[];
  readonly buttons: readonly TalkButton[];
}

interface TalkTold {
  readonly words: string;
  /** What its Undo takes back. Null for no Undo. */
  readonly change: ChangeId | null;
}

/** One thing at a time: a question, something to say, or the end. */
export interface TalkStep {
  readonly ask: TalkAsk | null;
  readonly told: TalkTold | null;
  /** How it ended. Null while it goes on. */
  readonly end: string | null;
}

export interface TalkAnswer {
  readonly button: string;
  /** The parts and ticks left on, by id. */
  readonly on: readonly string[];
  /** By part: what was picked. */
  readonly picked: Readonly<Record<string, string>>;
}

/** What the work is given to ask and tell with. */
export interface Talk {
  readonly ask: (ask: TalkAsk) => Promise<TalkAnswer>;
  readonly tell: (words: string, change: ChangeId | null) => void;
}

interface Going {
  readonly steps: TalkStep[];
  /** The Mac is waiting for the next step. */
  wake: (() => void) | null;
  answer: ((answer: TalkAnswer) => void) | null;
}

const talks = new Map<string, Going>();
let count = 0;

/** Starts the work, and answers with the talk's name. `run` says how it ended. */
export function startTalk(run: (talk: Talk) => Promise<string>): string {
  count += 1;
  const id = `talk-${count}`;
  const going: Going = { steps: [], wake: null, answer: null };
  talks.set(id, going);
  const push = (step: Partial<TalkStep>) => {
    going.steps.push({ ask: null, told: null, end: null, ...step });
    going.wake?.();
  };
  const ask = async (asked: TalkAsk): Promise<TalkAnswer> => {
    push({ ask: asked });
    return new Promise(answer => {
      going.answer = answer;
    });
  };
  run({ ask, tell: (words, change) => push({ told: { words, change } }) }).then(
    end => push({ end }),
    (error: unknown) => {
      reportError(error);
      push({ end: 'failed' });
    },
  );
  return id;
}

/** The next step, once there is one. A talk that is over, or was never begun, has ended. */
export async function talkStep(id: string): Promise<TalkStep> {
  const going = talks.get(id);
  if (!going) return { ask: null, told: null, end: '' };
  if (!going.steps.length)
    await new Promise<void>(wake => {
      going.wake = wake;
    });
  going.wake = null;
  const [next] = going.steps.splice(0, 1);
  if (next?.end !== null) talks.delete(id);
  return next ?? { ask: null, told: null, end: '' };
}

export function talkAnswered(id: string, answer: TalkAnswer): void {
  const going = talks.get(id);
  const give = going?.answer;
  if (going) going.answer = null;
  give?.(answer);
}

/** A question with its Yes and Cancel. */
export const yesOrCancel = (title: string, message: string, yes: string, isDanger = false): TalkAsk => ({
  title,
  message,
  parts: [],
  buttons: [
    { id: 'cancel', name: 'Cancel', look: 'cancel' },
    { id: 'yes', name: yes, look: isDanger ? 'danger' : 'main' },
  ],
});

/** A part of a box with nothing in it but its name. */
export const talkPart = (id: string, name: string, more: Partial<TalkPart> = {}): TalkPart => ({
  id,
  name,
  isOn: null,
  isOff: false,
  lines: [],
  ticks: [],
  pick: null,
  notes: [],
  ...more,
});
