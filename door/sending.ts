// When what waits is sent, and the server asked for what is new: a moment after each change, again and again while there is
// no answer, when the internet is back, when the page is looked at again, and now and then while it is open.
import { note } from '../data-api/news.ts';
import { wasAnswered } from '../layer/change.ts';
import type { ClassId } from './ids.ts';
import { tellElsewhere } from './changes.ts';
import { layer } from './parts.ts';
import { meet, onSilence, Refused, savedTeacher } from './session.ts';
import { CutOff, makeWay } from './timeLimit.ts';

/** Long enough for one press's changes to go together. */
const SOON = 50;
/** Milliseconds between tries with no answer: each twice the last, up to the longest. */
const FIRST_WAIT = 1000;
const LONGEST_WAIT = 30_000;
/** While nothing is wrong, for what was done on another device. */
const LOOK_AGAIN = 60_000;
/** How long it may go on failing before the sync dot says so. */
const SAID_AFTER = 30_000;

/** 'no answer': not for long yet. 'silent': the connection gives none. 'trouble': the server answers, and can't. */
type Line = 'fine' | 'no answer' | 'silent' | 'trouble' | 'signed out';
let line: Line = 'fine';
let failingSince: number | null = null;
let isAllowed = false;
let allow = (): void => undefined;
let allowed = new Promise<void>(resolve => (allow = resolve));
let hasMet = false;
/** The class list is asked for at the start, and each time the server is looked at again. */
let isListDue = true;
let hasList = false;
let sending: Promise<void> | null = null;
/** Whether the last round got through all it was asked for, though some classes may have failed in it. */
let isRoundWhole = false;
/** Whether the last failure was followed by another try at once. */
let isHurried = false;
type About = readonly ClassId[] | 'every class';
/** What the next round is to ask for news of, beside those with something to send. Null: nobody has asked for a round. */
let asked: About | null = null;
let wait = FIRST_WAIT;
let timer: ReturnType<typeof setTimeout> | undefined;

/** The database's own trouble: a lost connection, a change to it under way, only reading for now, two at once, no room, a
    time limit, a restart. The web server's: its schema on the way. */
const PASSES = /^(08|0A000|25|40|53|55|57|58|XX|PGRST00)/;

/** Whether the server answered that what it was sent is at fault, and not that it is in trouble itself. */
function isOwnFault(failure: unknown): boolean {
  if (!wasAnswered(failure)) return false;
  const { code, status }: { code: unknown; status?: unknown } = failure;
  return !(Number(status) >= 500 || status === 408 || status === 429 || PASSES.test(String(code)));
}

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

function lineAfter(failure: unknown): Line {
  if (failure instanceof Refused) return 'signed out';
  failingSince ??= Date.now() - (failure instanceof CutOff ? failure.took : 0);
  // What was sent is at fault. It is tried again, in its place, and what the teacher did after it waits behind it.
  if (isOwnFault(failure)) return 'trouble';
  if (Date.now() - failingSince < SAID_AFTER) return 'no answer';
  return wasAnswered(failure) ? 'trouble' : 'silent';
}
onSilence(() => line !== 'signed out' && setLine('silent'));

function sendIn(milliseconds: number, go = tryAgain): void {
  clearTimeout(timer);
  timer = setTimeout(go, milliseconds);
}

/** Whether something can go though a class got no good answer: it is another's. */
function canGoNow(): boolean {
  const { changes } = layer();
  const isAsked = asked !== null && asked !== 'every class' && asked.some(id => !changes.hasFailed(id));
  return line !== 'signed out' && (isAsked || changes.canGo());
}
const sendAsked = (): void => void send([]).catch(() => undefined);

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
  isRoundWhole = false;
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
          // One class got no good answer: the list, and the rest of what was asked, still come.
          if (failure instanceof Refused || layer().changes.isOut()) throw failure;
          faults.push(failure);
        });
      if (isListDue) await readList();
    } while (asked);
    isRoundWhole = true;
    if (faults.length) throw faults[0];
    wait = FIRST_WAIT;
    failingSince = null;
    if (!layer().changes.saving().waiting) lastAnswer = new Date().toISOString();
    setLine('fine');
    sendIn(LOOK_AGAIN);
  } catch (failure) {
    const now = lineAfter(failure);
    setLine(now);
    // At once only once in a row, unless classes were got through: what can't even be begun isn't asked over and over.
    isHurried = canGoNow() && (isRoundWhole || !isHurried);
    if (isHurried) sendIn(SOON, sendAsked);
    else if (now !== 'signed out') sendIn(wait);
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
  if (sending && canGoNow()) makeWay();
  sending ??= sendAll();
  return sending;
}

/** Sends now, and takes in what is new, in this class or in every one open. Rejects when there was no answer; it is tried
    again all the same. Asked while it is sending, it goes round once more, so what was just made is in it. */
export const sendNow = (classId?: ClassId): Promise<void> => send(classId ? [classId] : 'every class');

/** Whether the server has all this device did to this class, and this device all it has of it. Another class's stuck save is
    no matter. */
export async function isInStep(classId: ClassId): Promise<boolean> {
  try {
    await sendNow(classId);
    return true;
  } catch {
    return isRoundWhole && !layer().changes.hasFailed(classId);
  }
}

/** After a change, or to hear what is new in a class. While a class gets no answer its next try is already set. */
export function sendSoon(classId?: ClassId): void {
  ask(classId ? [classId] : []);
  if (sending && canGoNow()) makeWay();
  if (isAllowed && !sending && (line === 'fine' || canGoNow())) sendIn(SOON, sendAsked);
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
