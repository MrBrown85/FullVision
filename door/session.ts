// Who is signed in, and what is asked of the new database for them. The sign-in itself is today's until everyone has moved,
// so this is the one file of door/ that touches it (shared/session-calls.ts).
import '../data-api/layer.ts';
import { fieldsOf, listOf, numberOf, textOf } from '../data-api/check.ts';
import type { Answer, ClassRow, Server } from '../layer/change.ts';
import type { Bulletins } from '../layer/bulletins.ts';
import type { FileDoor } from '../layer/files.ts';
import type { ClassId, FileId, PrintedId, StarterId, TeacherId } from '../layer/ids.ts';
import { _isSessionExpiredRpcError } from '../shared/data-server-errors.ts';
import { _teacherCardsRequest } from '../shared/data-student-cards.ts';
import { v2Queue } from '../shared/offline-queue.ts';
import { session } from '../shared/session-calls.ts';

import { inTime } from './timeLimit.ts';

export { session };

/** What answers in the server's place in Demo Mode (demo.ts). */
export interface StandIn {
  readonly teacher: TeacherId;
  /** Answers what the database's function of this name would. */
  ask(name: string, asks: object): Promise<unknown>;
  put(name: string, data: Blob): Promise<void>;
  get(name: string): Promise<Blob>;
  makeCards(classId: ClassId, asks: readonly CardWanted[]): Promise<readonly Readonly<Record<string, unknown>>[]>;
}
let standIn: StandIn | null = null;
export const standFor = (own: StandIn): void => void (standIn = own);

/** From the session this browser has saved, so with no internet too. */
export function savedTeacher(): { readonly id: TeacherId; readonly name: string } | null {
  if (standIn) return { id: standIn.teacher, name: '' };
  const user = fieldsOf(v2Queue.savedUser());
  const id = textOf(user['id']);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a teacher goes by the id of their sign-in
  return id ? { id: id as TeacherId, name: textOf(fieldsOf(user['user_metadata'])['display_name']) } : null;
}

/** The sign-in is over, and nothing is to be asked until there is another. */
export class Refused extends Error {}
/** What the new database's own functions say to a visitor. Its other refusals are of one class or change. */
const NOBODY = 'not signed in';

/** The server was there, and couldn't do it. `status` is the web server's own, for who is at fault. */
class Answered extends Error {
  readonly code: string;
  readonly status: number;
  constructor(message: string, code: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

let renewing: Promise<boolean> | null = null;

/** A new token for the sign-in: a clock an hour slow thinks the old one good. False when the server won't give one. Throws
    when it gave no answer, which says nothing of the sign-in. Everyone who asks at once waits for the same one. */
function renewed(): Promise<boolean> {
  renewing ??= session.renew().finally(() => (renewing = null));
  return renewing;
}

/** As long as the server is given to answer before the connection is called silent. The answer may still come. */
const SILENT_AFTER = 30_000;
let hearSilence = (): void => undefined;
export const onSilence = (hear: () => void): void => void (hearSilence = hear);

/** The check of the sign-in, as FullVision opens. Nothing is asked of the server before it has ended. */
let checked: Promise<unknown> = Promise.resolve();
export const askAfter = (check: Promise<unknown>): void => void (checked = check);

async function ask(name: string, asks: object, cut?: AbortSignal): Promise<unknown> {
  if (standIn) return standIn.ask(name, asks);
  await checked;
  const send = async () => {
    const silence = setTimeout(hearSilence, SILENT_AFTER);
    const asked = session.client()?.rpc(name, asks);
    const answer = await Promise.resolve(cut ? (asked?.abortSignal?.(cut) ?? asked) : asked).finally(() =>
      clearTimeout(silence),
    );
    if (!answer) throw new Error('There is no server to ask.');
    const { error, status = 0 } = answer;
    return { ...answer, status, hasEnded: Boolean(error) && _isSessionExpiredRpcError(error, status) };
  };
  let answer = await send();
  if (answer.hasEnded && (await renewed())) answer = await send();
  const { data, error, status, hasEnded } = answer;
  if (!error) return data;
  const { message } = error;
  const code = textOf(fieldsOf(error)['code']);
  if (hasEnded || message === NOBODY) throw new Refused(message);
  throw code ? new Answered(message, code, status) : error;
}

export const server: Server = {
  exchange: async ({ device, classId, since, changes }) => {
    const asks = { p_device: device, p_class: classId, p_since: since, p_changes: changes };
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- its own functions make this, and its tests hold it to the type
    return (await inTime(classId, cut => ask('exchange', asks, cut))) as Answer;
  },
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- its own functions make this, and its tests hold it to the type
  classes: async () => (await inTime('my_classes', cut => ask('my_classes', {}, cut))) as readonly ClassRow[],
};

/** At every sign-in: a new teacher's row, and the place that holds what is their own. */
export async function meet(name: string): Promise<void> {
  await inTime('me', cut => ask('me', { p_name: name }, cut));
}

export const starterUses = async (): Promise<Readonly<Record<StarterId, number>>> =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- its own functions make this, and its tests hold it to the type
  (await ask('starter_uses', {})) as Readonly<Record<StarterId, number>>;

/** The pages of these reports as they were printed. */
export const printedPages = async (classId: ClassId, ids: readonly PrintedId[]): Promise<Record<PrintedId, string>> =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- its own functions make this, and its tests hold it to the type
  (await ask('printed_pages', { p_class: classId, p_printed: ids })) as Record<PrintedId, string>;

/** Who has seen each of these bulletins, when, and the reaction they left. */
export const bulletinReaders: Bulletins['readers'] = async (classId, ids) =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- its own functions make this, and its tests hold it to the type
  (await ask('bulletin_readers', { p_class: classId, p_bulletins: ids })) as Awaited<ReturnType<Bulletins['readers']>>;

export interface CardWanted {
  readonly enrollment_id: string;
  readonly replaces: string | null;
}
/** A class's printed cards. None of it waits on this device: a card is made, and read, only with the server there. */
export const cards = {
  read: (classId: ClassId) => ask('class_cards', { p_class: classId }),
  printed: (classId: ClassId, ids: readonly string[]) => ask('cards_were_printed', { p_class: classId, p_cards: ids }),
  unlock: (classId: ClassId, ids: readonly string[]) => ask('unlock_cards', { p_class: classId, p_cards: ids }),
  /** Asks the function that draws the codes (supabase/functions/teacher-cards). Null: no answer came. */
  async make(classId: ClassId, asks: readonly CardWanted[]) {
    if (standIn) return standIn.makeCards(classId, asks);
    const { results } = fieldsOf(fieldsOf(await _teacherCardsRequest(classId, [...asks]))['data']);
    return Array.isArray(results) ? results.map(fieldsOf) : null;
  },
};

function bucket() {
  const client = session.client();
  if (!client) throw new Error('There is no server to ask.');
  return client.storage.from('work');
}

/** The storage says why by a number, its own or the web server's. With none, there was no answer. */
function storageFault(error: Error): Error {
  const { status, statusCode } = fieldsOf(error);
  const own = numberOf(status) ?? 0;
  return own ? new Answered(error.message, textOf(statusCode) || String(own), own) : error;
}

export const files: FileDoor = {
  async put(name, data) {
    if (standIn) return standIn.put(name, data);
    // One that came broken goes up again over itself. The server refuses any that it has whole.
    const { error } = await bucket().upload(name, data, { contentType: data.type, upsert: true });
    if (error) throw storageFault(error);
  },
  async get(name) {
    if (standIn) return standIn.get(name);
    await checked;
    const { data, error } = await bucket().download(name);
    if (!data) throw error ?? new Error('The file did not come.');
    return data;
  },
  arrived: async (classId, ids): Promise<readonly FileId[]> => {
    const here = new Set(listOf(await ask('files_arrived', { p_class: classId, p_files: ids })).map(textOf));
    return ids.filter(id => here.has(id));
  },
};
