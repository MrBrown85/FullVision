// The comments pinned to a student's writing, as an app shows them: what each press on them does, and the cards as they then
// are. Kept here for each writing, so one half written is still there when the teacher comes back to it. The web page keeps
// its own (web/pane/usePins.ts).
import type { HandInId, PinId } from '../../../data-api/ids.ts';
import { toPinId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { OpenedPins, Pin } from '../../../data-api/pins.ts';
import { openPins } from '../../../data-api/pins.ts';
import { openWriting } from '../../../data-api/writing.ts';
import { hasBank, wholeBank } from './offers.ts';
import type { Passage, PinDraft } from './pins.ts';
import { draftKept, inOrder, passageOf, pinGone, sentenceAt } from './pins.ts';

interface PinCard extends Pin {
  readonly number: number;
  readonly isLit: boolean;
  /** Its words can go in the rubric's bank. */
  readonly canBank: boolean;
}

export interface PinsShown {
  readonly cards: readonly PinCard[];
  /** The one being written, and its words. */
  readonly writing: PinId | null;
  readonly typed: string;
}

interface Session {
  opened: OpenedPins | null;
  words: string;
  draft: PinDraft | null;
  lit: PinId | null;
}

const DOOR = { hasBank, openPins, openWriting, wholeBank };
type PinDoor = typeof DOOR;
/** A new comment's id until it is kept. */
const NEW = toPinId('new');
const sessions = new Map<HandInId, Session>();
let saving: Promise<void> = Promise.resolve();

/** Done once the server has answered the last save. */
export const pinsSaved = (): Promise<void> => saving;

function sessionOf(id: HandInId): Session {
  const had = sessions.get(id);
  if (had) return had;
  const made: Session = { opened: null, words: '', draft: null, lit: null };
  sessions.set(id, made);
  return made;
}

/** Reads the writing's comments. False when they can't be read, or it is gone: it takes none then. */
export async function pinsOpened(cell: Cell, id: HandInId, door: PinDoor = DOOR): Promise<boolean> {
  const session = sessionOf(id);
  const writing = await door.openWriting(cell, id);
  if (!writing) return false;
  session.words = writing.words;
  session.opened = await door.openPins(cell, id, Array.from(writing.words).length);
  return session.opened !== null;
}

export function pinsShown(cell: Cell, id: HandInId, door: PinDoor = DOOR): PinsShown {
  const { opened, draft, lit } = sessionOf(id);
  const pins = opened?.now() ?? [];
  const writing = draft && (draft.id ?? NEW);
  const all = draft && writing ? [...pins.filter(pin => pin.id !== writing), { ...draft, id: writing }] : pins;
  const banked = door.hasBank(cell) ? door.wholeBank(cell).map(({ text }) => text) : null;
  return {
    cards: inOrder(all).map(({ id: own, number, start, end, text }) => {
      const isLit = own === (writing ?? lit);
      return {
        id: own,
        number,
        start,
        end,
        text,
        isLit,
        canBank: isLit && !writing && banked !== null && !banked.includes(text),
      };
    }),
    writing,
    typed: draft?.text ?? '',
  };
}

/** The words selected, or null for none but spaces. */
export const wordsPicked = (id: HandInId, from: number, to: number): Passage | null =>
  passageOf(sessionOf(id).words, from, to);

/** The sentence under the pointer. */
export const sentencePicked = (id: HandInId, at: number): Passage | null => sentenceAt(sessionOf(id).words, at);

/** The one being written is done. `newId`: its own, if it is new. */
export function pinKept(id: HandInId, newId: PinId): void {
  const session = sessionOf(id);
  const { draft, opened } = session;
  if (!draft) return;
  const does = draftKept(draft, newId);
  session.draft = null;
  session.lit = draft.text.trim() ? (draft.id ?? newId) : null;
  if (does && opened) saving = opened.change(does);
}

/** A new one on these words. One half written is kept first. */
export function pinBegun(id: HandInId, start: number, end: number, newId: PinId): void {
  pinKept(id, newId);
  sessionOf(id).draft = { id: null, start, end, text: '' };
}

export function pinEdited(id: HandInId, pinId: PinId): void {
  const session = sessionOf(id);
  const pin = session.opened?.now().find(each => each.id === pinId);
  if (pin) session.draft = pin;
}

export function pinTyped(id: HandInId, text: string): void {
  const session = sessionOf(id);
  if (session.draft) session.draft = { ...session.draft, text };
}

export function pinDropped(id: HandInId): void {
  sessionOf(id).draft = null;
}

export function pinRemoved(id: HandInId, pinId: PinId): void {
  const session = sessionOf(id);
  session.lit = null;
  if (session.opened) saving = session.opened.change(pinGone(pinId));
}

/** Pressed again, neither it nor its words are lit. */
export function pinPressed(id: HandInId, pinId: PinId): void {
  const session = sessionOf(id);
  if (!session.draft) session.lit = session.lit === pinId ? null : pinId;
}
