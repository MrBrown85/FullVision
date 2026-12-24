// The one signal that says something changed. React and Swift both listen to it. Everything the data layer saves, loads
// or renames passes here, whoever caused it: this screen, another tab, or the server.
import { fieldsOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { hearData } from '../shared/data-heard.ts';
import { v2Queue } from '../shared/offline-queue.ts';
import { isSame } from './same.ts';

/** A new item's local id is now the server's. A screen that holds the old id takes the new one. */
export interface Moved {
  readonly from: string;
  readonly to: string;
}

export interface News {
  /** Something a screen reads: marks, students, settings. Read again. */
  readonly data: boolean;
  /** Where the saves are, which the sync dot shows. */
  readonly saving: boolean;
  readonly moved: readonly Moved[];
}

const listeners = new Set<(news: News) => void>();
let version = 0;
let classAt = 0; // the latest version that can have changed anyone's marks
const studentAt = new Map<string, number>(); // student → the version of their own latest change since then
let quarterHour = 0; // a day can end on one, and IE turns to F: the first mark in a new one counts for everyone (calc.ts)
let waiting: { data: boolean; saving: boolean; moved: Moved[] } | null = null;

/** Hears of every change until the function it answers with is called. Changes made together are told once. */
export function onChange(listener: (news: News) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Goes up at each change to the data. Two reads at one version give the same answer. */
export const dataVersion = (): number => version;

function markMoved(onlyStudent: string | undefined): void {
  version += 1;
  const now = Math.floor(Date.now() / 900000);
  if (onlyStudent && now === quarterHour) return void studentAt.set(onlyStudent, version);
  if (onlyStudent) quarterHour = now;
  classAt = version;
  studentAt.clear();
}

function note(change: { data?: true; onlyStudent?: string | undefined; saving?: true; moved?: Moved }): void {
  if (change.data) markMoved(change.onlyStudent);
  if (!waiting) {
    waiting = { data: false, saving: false, moved: [] };
    queueMicrotask(tell);
  }
  waiting.data ||= change.data === true;
  waiting.saving ||= change.saving === true;
  if (change.moved) waiting.moved.push(change.moved);
}

function tell(): void {
  const news = waiting;
  waiting = null;
  if (news) for (const listener of listeners) tellOne(listener, news);
}

/** One screen that fails keeps the news from no other. Its failure is raised again on its own, for Sentry. */
function tellOne(listener: (news: News) => void, news: News): void {
  try {
    listener(news);
  } catch (failure) {
    queueMicrotask(() => {
      throw failure;
    });
  }
}

/** For a choice the data layer keeps without saving it, such as the term on screen. */
export const noteChoice = (): void => note({ data: true });

type Ids = readonly (string | readonly string[])[];

/** `sweptAt`: the version since which answers are held; an older one is let go once the next sweep has passed it by.
 * `movedAt`: the latest version that can have changed the answer. */
function keep<A extends Ids, T>(
  read: (...ids: A) => T,
  sweptAt: () => number,
  movedAt: (ids: A) => number,
): (...ids: A) => T {
  let answers = new Map<string, { readonly answer: T; readonly at: number }>();
  let before = answers;
  let at = sweptAt();
  return (...ids) => {
    if (at !== sweptAt()) {
      before = answers;
      answers = new Map();
      at = sweptAt();
    }
    const key = ids.map(String).join('|');
    const had = answers.get(key);
    if (had && had.at >= movedAt(ids)) return had.answer;
    const [now, answer, last] = [version, read(...ids), had ?? before.get(key)];
    const same = last && isSame(last.answer, answer) ? last.answer : answer;
    answers.set(key, { answer: same, at: now });
    return same;
  };
}

/** A read kept until the data changes. A screen gets the same object back for as long as the answer says the same thing,
 * through changes to anything else, so it draws again only for what it shows. */
export const kept = <A extends Ids, T>(read: (...ids: A) => T): ((...ids: A) => T) =>
  keep(read, dataVersion, dataVersion);

/** The same, for a page's read of a class that takes everything the page asks at once, as one plain record. */
export function keptAsked<Asked, T>(
  read: (classId: ClassId, asked: Asked) => T,
): (classId: ClassId, asked: Asked) => T {
  let latest: readonly [Asked] | null = null;
  const now = kept((classId: ClassId, _asked: string): T => {
    if (!latest) throw new Error('Nothing was asked.');
    return read(classId, latest[0]);
  });
  return (classId, asked) => {
    latest = [asked];
    return now(classId, JSON.stringify(asked));
  };
}

/** The same, for a read of one student's own marks and nobody else's: another student's mark leaves it as it is. */
export const keptForStudent = <A extends readonly [ClassId, StudentId, ...string[]], T>(
  read: (...ids: A) => T,
): ((...ids: A) => T) =>
  keep(
    read,
    () => classAt,
    ids => Math.max(classAt, studentAt.get(ids[1]) ?? 0),
  );

const keys = new Map<string, string>();

/** What a list calls its row for this thing: the first id this page knew it by. It stays when the server names a new item,
 * so the row does too, with the cursor and the words being typed in it. Saves take the item's own id. */
export const rowKeyOf = (id: string): string => keys.get(id) ?? id;

hearData((what, onlyStudent) => note(what === 'data' ? { data: true, onlyStudent } : { saving: true }));
v2Queue.subscribe(() => note({ saving: true }));
document.addEventListener('fv:id-rekeyed', event => {
  const detail = fieldsOf('detail' in event ? event.detail : null);
  const [from, to] = [textOf(detail['from']), textOf(detail['to'])];
  keys.set(to, rowKeyOf(from));
  note({ data: true, moved: { from, to } });
});
