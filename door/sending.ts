// When what waits is sent, and the server asked for what is new: a moment after each change, again and again while there is
// no answer, when the internet is back, when the page is looked at again, and now and then while it is open.
import { note } from '../data-api/news.ts';
import { wasAnswered } from '../layer/change.ts';
import type { ClassId } from './ids.ts';
import { tellElsewhere } from './changes.ts';
import { layer } from './parts.ts';
import { meet, Refused, savedTeacher } from './session.ts';

/** Long enough for one press's changes to go together. */
const SOON = 50;
/** Milliseconds between tries with no answer: each twice the last, up to the longest. */
const FIRST_WAIT = 1000;
const LONGEST_WAIT = 30_000;
/** While nothing is wrong, for what was done on another device. */
const LOOK_AGAIN = 60_000;

type Line = 'fine' | 'no answer' | 'signed out';
let line: Line = 'fine';
let isAllowed = false;
let allow = (): void => undefined;
let allowed = new Promise<void>(resolve => (allow = resolve));
let hasMet = false;
/** The class list is asked for at the start, and each time the server is looked at again. */
let isListDue = true;
let hasList = false;
let sending: Promise<void> | null = null;
type About = readonly ClassId[] | 'every class';
/** What the next round is to ask for news of, beside those with something to send. Null: nobody has asked for a round. */
let asked: About | null = null;
let wait = FIRST_WAIT;
let timer: ReturnType<typeof setTimeout> | undefined;

/** How the last try went. */
export const readLine = (): Line => line;

let lastAnswer: string | null = null;
/** When the server last took everything there was to send. */
export const readLastAnswer = (): string | null => lastAnswer;

function setLine(now: Line): void {
  if (line === now) return;
  line = now;
  note({ data: true, saving: true }); // a page says of its class whether it could be checked
}

function sendIn(milliseconds: number, go = tryAgain): void {
  clearTimeout(timer);
  timer = setTimeout(go, milliseconds);
}

/** Whether the class list has come from the server since FullVision opened. */
export const hasListCome = (): boolean => hasList;

async function readList(): Promise<void> {
  isListDue = false;
  const listed = (): string => JSON.stringify(layer().classes.read());
  const before = listed();
  try {
    await layer().classes.refresh();
  } catch (failure) {
    isListDue = true;
    throw failure;
  }
  hasList = true;
  note({ data: true });
  if (listed() !== before) tellElsewhere(); // a class made on another device
}

async function sendAll(): Promise<void> {
  try {
    if (!hasMet) await meet(savedTeacher()?.name ?? '');
    hasMet = true;
    const faults: unknown[] = [];
    do {
      const about = asked;
      asked = null;
      await layer()
        .files.send(about === 'every class' ? undefined : (about ?? []))
        .catch((failure: unknown) => {
          // One class the server can't do: the list, and the rest of what was asked, still come.
          if (!wasAnswered(failure)) throw failure;
          faults.push(failure);
        });
      if (isListDue) await readList();
    } while (asked);
    if (faults.length) throw faults[0];
    wait = FIRST_WAIT;
    lastAnswer = new Date().toISOString();
    setLine('fine');
    sendIn(LOOK_AGAIN);
  } catch (failure) {
    const isOver = failure instanceof Refused;
    setLine(isOver ? 'signed out' : 'no answer');
    if (!isOver) sendIn(wait);
    wait = Math.min(wait * 2, LONGEST_WAIT);
    throw failure;
  } finally {
    sending = null; // at once, so nobody joins a round that has ended
  }
}

function ask(about: About): void {
  asked = about === 'every class' || asked === 'every class' ? 'every class' : [...(asked ?? []), ...about];
}

async function send(about: About): Promise<void> {
  await allowed; // nothing is sent until the sign-in is checked
  ask(about);
  sending ??= sendAll();
  return sending;
}

/** Sends now, and takes in what is new, in this class or in every one open. Rejects when there was no answer; it is tried
    again all the same. Asked while it is sending, it goes round once more, so what was just made is in it. */
export const sendNow = (classId?: ClassId): Promise<void> => send(classId ? [classId] : 'every class');

/** After a change, or to hear what is new in a class. While there is no answer the next try is already set. */
export function sendSoon(classId?: ClassId): void {
  const about = classId ? [classId] : [];
  if (isAllowed && line === 'fine' && !sending) sendIn(SOON, () => void send(about).catch(() => undefined));
  ask(about);
}

/** The sign-in is good, so what waits may go. */
export function startSending(): void {
  isAllowed = true;
  isListDue = true;
  allow();
  wait = FIRST_WAIT;
  ask('every class');
  sendSoon();
}

/** Nothing more goes: the teacher is leaving, or the server has ended the sign-in. */
export function stopSending(): void {
  isAllowed = false;
  allowed = new Promise<void>(resolve => (allow = resolve));
  clearTimeout(timer);
}

/** Asks for the class list too, as it was asked for a while ago. */
function tryAgain(): void {
  if (!isAllowed) return;
  isListDue = true;
  sendNow().catch(() => undefined); // the sync dot says so
}
window.addEventListener('online', tryAgain);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') tryAgain();
});
