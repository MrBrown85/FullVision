// When what waits is sent, and the server asked for what is new: a moment after each change, again and again while there is
// no answer, when the internet is back, when the page is looked at again, and now and then while it is open.
import { note } from '../data-api/news.ts';
import { wasAnswered } from '../layer/change.ts';
import { Late } from '../layer/late.ts';
import type { Trouble } from '../layer/late.ts';
import type { ClassId } from './ids.ts';
import { tellElsewhere } from './changes.ts';
import { layer } from './parts.ts';
import { meet, Refused, savedTeacher } from './session.ts';

/** Long enough for one press's changes to go together. */
const SOON = 50;
/** Nothing that failed is due sooner. */
const SOONEST = 1000;
/** For what was done on another device. */
const LOOK_AGAIN = 60_000;
/** How long it may go on failing before the sync dot says so. */
const SAID_AFTER = 30_000;

/** 'no answer': not for long yet. 'silent': the connection gives none. 'trouble': the server answers, and can't. */
type Line = 'fine' | 'no answer' | 'silent' | 'trouble' | 'signed out';
let line: Line = 'fine';
let isAllowed = false;
let allow = (): void => undefined;
let allowed = new Promise<void>(resolve => (allow = resolve));
let hasMet = false;
/** The class list is asked for at the start, and each time the server is looked at again. */
let isListDue = true;
let hasList = false;
/** What failed that is no class's own and no file's. */
const ours = new Late<'me' | 'classes' | 'list'>(() => Date.now());
let sending: Promise<void> | null = null;
/** Something was asked for since it last went through the classes. */
let isAskedAgain = false;
let uploading: Promise<void> | null = null;
/** 'now': one that failed is tried though it isn't due. */
let filesAsked: 'due' | 'now' | null = null;
/** When every class was last asked for its news. */
let looked = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
/** The timer is a change's, a moment away: nothing puts it off. */
let isSoon = false;

/** The database's own trouble: a lost connection, a change to it under way, only reading for now, two at once, no room, a
    time limit, a restart. The web server's: its schema on the way. */
const PASSES = /^(08|0A000|25|40|53|55|57|58|XX|PGRST00)/;

/** Whether the server answered that what it was sent is at fault, and not that it is in trouble itself. */
function isOwnFault(failure: unknown): boolean {
  if (!wasAnswered(failure)) return false;
  const { code, status }: { code: unknown; status?: unknown } = failure;
  return !(Number(status) >= 500 || status === 408 || status === 429 || PASSES.test(String(code)));
}

/** How the sending stands, by all that has failed and not come right since. */
export const readLine = (): Line => line;

let lastAnswer: string | null = null;
/** When the server last took everything there was to send. */
export const readLastAnswer = (): string | null => lastAnswer;

function setLine(now: Line): void {
  if (line === now) return;
  line = now;
  note({ data: true, saving: true }); // a page says of its class whether it could be checked
}

const troubles = (): readonly Trouble[] => [...ours.troubles(), ...layer().changes.late.troubles()];

/** What the troubles there are now come to. */
function lineNow(): Line {
  const all = [...troubles(), ...layer().files.late.troubles()];
  if (all.some(({ failure }) => failure instanceof Refused)) return 'signed out';
  // What was sent is at fault. It is tried again, in its place, and what the teacher did after it waits behind it.
  if (all.some(({ failure }) => isOwnFault(failure))) return 'trouble';
  const long = all.filter(({ since }) => Date.now() - since >= SAID_AFTER);
  if (long.length) return long.some(({ failure }) => wasAnswered(failure)) ? 'trouble' : 'silent';
  return all.length ? 'no answer' : 'fine';
}

function tell(): void {
  const { changes, files } = layer();
  const now = lineNow();
  if (now === 'fine' && !changes.saving().waiting && !files.left()) lastAnswer = new Date().toISOString();
  setLine(now);
}

/** Sets the next try: when the first of what failed is due, or when it is time to look for news. */
function setNext(): void {
  if (isSoon) return;
  clearTimeout(timer);
  if (!isAllowed || line === 'signed out') return;
  const { changes, files } = layer();
  const waits = [ours.next(), changes.late.next(), uploading ? null : files.late.next()].filter(each => each !== null);
  timer = setTimeout(lookOrTry, Math.max(SOONEST, Math.min(LOOK_AGAIN, looked + LOOK_AGAIN - Date.now(), ...waits)));
}

function lookOrTry(): void {
  // Either way: the computer's clock can have been set back.
  if (Math.abs(Date.now() - looked) >= LOOK_AGAIN) lookForAll();
  beginRound();
}

function lookForAll(): void {
  looked = Date.now();
  isListDue = true;
  layer().changes.owe(layer().changes.opened());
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

/** Whether it was done. One that failed is left until its next try is due. */
async function tried(what: 'me' | 'classes' | 'list', act: () => Promise<void>): Promise<boolean> {
  if (!ours.isDue(what)) return false;
  const begun = Date.now();
  try {
    await act();
    ours.came(what);
    return true;
  } catch (failure) {
    ours.failed(what, failure, begun);
    return false;
  } finally {
    tell();
  }
}

async function sendClasses(): Promise<void> {
  while (await layer().changes.sendNext()) tell();
}

async function sendAll(): Promise<void> {
  while (isAskedAgain) {
    isAskedAgain = false;
    hasMet ||= await tried('me', () => meet(savedTeacher()?.name ?? ''));
    if (!hasMet) break;
    await tried('classes', sendClasses);
    if (isListDue) await tried('list', readList);
    putFilesUp();
  }
  sending = null; // at once, so nobody joins a round that has ended
  setNext();
}

function goRound(): Promise<void> {
  isAskedAgain = true;
  isSoon = false;
  clearTimeout(timer); // set again as it ends: a class on its way isn't asked for twice
  sending ??= sendAll();
  return sending;
}

const beginRound = (): void => void goRound().catch((error: unknown) => reportError(error));

/** Beside the rest and not in turn with it: a mark doesn't wait for a photo. */
function putFilesUp(): void {
  filesAsked ??= 'due';
  uploading ??= (async () => {
    let hasNews = false;
    while (filesAsked) {
      const isNow = filesAsked === 'now';
      filesAsked = null;
      hasNews =
        (await layer()
          .files.putUp(isNow)
          .catch(() => false)) || hasNews;
    }
    uploading = null;
    tell();
    if (hasNews) sendSoon();
    else if (!sending) setNext();
  })();
}

/** Once every file that can go now has gone up, or failed to. */
export const filesSent = (): Promise<void> => uploading ?? Promise.resolve();

/** Sends now, and takes in what is new, in this class or in every one open. Rejects when that got no good answer; it is
    tried again all the same. Another class's trouble is no matter to one. */
export async function sendNow(classId?: ClassId): Promise<void> {
  await allowed; // nothing is sent until the sign-in is checked
  const { changes } = layer();
  for (const what of ['me', 'classes', 'list'] as const) ours.hurry(what);
  if (!classId) {
    lookForAll();
    filesAsked = 'now';
  }
  changes.owe(classId ? [classId] : changes.opened(), true);
  await goRound();
  const [trouble] = troubles();
  if (!(classId ? changes.isOwed(classId) : trouble)) return;
  throw trouble?.failure instanceof Error ? trouble.failure : new Error('There was no answer.');
}

/** Whether the server has all this device did to this class, and this device all it has of it. */
export const isInStep = (classId: ClassId): Promise<boolean> =>
  sendNow(classId).then(
    () => true,
    () => false,
  );

/** After a change, or to hear what is new in a class. One that failed waits for its next try. */
export function sendSoon(classId?: ClassId): void {
  if (classId) layer().changes.owe([classId]);
  if (sending) isAskedAgain = true;
  else if (isAllowed && line !== 'signed out') {
    clearTimeout(timer);
    timer = setTimeout(beginRound, SOON);
    isSoon = true;
  }
}

/** The sign-in is good, so what waits may go. */
export function startSending(): void {
  isAllowed = true;
  allow();
  lookForAll();
  sendSoon();
}

/** Nothing more goes: the teacher is leaving, or the server has ended the sign-in. */
export function stopSending(): void {
  isAllowed = false;
  allowed = new Promise<void>(resolve => (allow = resolve));
  isSoon = false;
  clearTimeout(timer);
}

function tryAgain(): void {
  if (isAllowed) sendNow().catch(() => undefined); // the sync dot says so
}
window.addEventListener('online', tryAgain);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') tryAgain();
});
