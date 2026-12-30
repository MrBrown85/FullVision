// Who is signed in, and what is asked of the new database for them. The sign-in itself is today's until everyone has moved,
// so this is the one file of door/ that touches it (shared/session-calls.ts).
import '../data-api/layer.ts';
import { fieldsOf, listOf, textOf } from '../data-api/check.ts';
import type { Answer, ClassRow, Server } from '../layer/change.ts';
import type { Bulletins } from '../layer/bulletins.ts';
import type { FileDoor } from '../layer/files.ts';
import type { ClassId, FileId, PrintedId, StarterId, TeacherId } from '../layer/ids.ts';
import { _teacherCardsRequest } from '../shared/data-student-cards.ts';
import { v2Queue } from '../shared/offline-queue.ts';
import { session } from '../shared/session-calls.ts';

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

/** Not to be asked again as it is: the server heard, and won't. */
export class Refused extends Error {}
const NOT_ALLOWED = '42501';
/** Of one class alone (database/functions/exchange.sql), so the sign-in is good. */
const NOT_THIS_CLASS = 'not your class';

async function ask(name: string, asks: object): Promise<unknown> {
  if (standIn) return standIn.ask(name, asks);
  const answer = await session.client()?.rpc(name, asks);
  if (!answer) throw new Error('There is no server to ask.');
  if (!answer.error) return answer.data;
  const { message } = answer.error;
  throw fieldsOf(answer.error)['code'] === NOT_ALLOWED && message !== NOT_THIS_CLASS
    ? new Refused(message)
    : answer.error;
}

export const server: Server = {
  exchange: async ({ device, classId, since, changes }) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- its own functions make this, and its tests hold it to the type
    (await ask('exchange', { p_device: device, p_class: classId, p_since: since, p_changes: changes })) as Answer,
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- its own functions make this, and its tests hold it to the type
  classes: async () => (await ask('my_classes', {})) as readonly ClassRow[],
};

/** At every sign-in: a new teacher's row, and the place that holds what is their own. */
export async function meet(name: string): Promise<void> {
  await ask('me', { p_name: name });
}

export const starterUses = async (): Promise<Readonly<Record<StarterId, number>>> =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- its own functions make this, and its tests hold it to the type
  (await ask('starter_uses', {})) as Readonly<Record<StarterId, number>>;

/** The teacher's classes whose students' files will be cleared, long unopened. Demo Mode has none. */
export const photosGoing = (): Promise<unknown> => ask('photos_going', {});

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

export const files: FileDoor = {
  async put(name, data) {
    if (standIn) return standIn.put(name, data);
    // One that came broken goes up again over itself. The server refuses any that it has whole.
    const { error } = await bucket().upload(name, data, { contentType: data.type, upsert: true });
    if (error) throw error;
  },
  async get(name) {
    if (standIn) return standIn.get(name);
    const { data, error } = await bucket().download(name);
    if (!data) throw error ?? new Error('The file did not come.');
    return data;
  },
  arrived: async (classId, ids): Promise<readonly FileId[]> => {
    const here = new Set(listOf(await ask('files_arrived', { p_class: classId, p_files: ids })).map(textOf));
    return ids.filter(id => here.has(id));
  },
};
