// What a student's page may read of a class that isn't their marks, as the database answers it for Demo Mode
// (database/functions/student-reads.sql), and who has seen each bulletin (functions/bulletin-readers.sql). Observations,
// goals, levels set by hand and notes are the teacher's, and nothing here reads them.
import type { Json, ThingRow } from '../change.ts';
import { FIELDS } from '../fields.ts';
import type { BulletinId, StudentId } from '../ids.ts';
import { finely } from './things.ts';

/** One thing the class holds: its fields, and in milliseconds when it was made. */
interface Row {
  readonly id: string;
  readonly put: (field: string) => Json;
  readonly madeAt: number | null;
}
/** Those of a kind, deleted ones too. */
type Rows = (thing: ThingRow['thing']) => readonly Row[];

interface Reader {
  readonly seenAt: string;
  readonly reaction: string | null;
}

export class DemoReaders {
  readonly #seen = new Map<string, Map<string, Reader>>();

  see(bulletin: BulletinId, student: StudentId, reader: Reader): void {
    this.#seen.set(bulletin, new Map(this.#seen.get(bulletin)).set(student, reader));
  }

  /** Takes a student who is gone for good out of all of them. */
  forget(isHere: (id: string) => boolean): void {
    for (const readers of this.#seen.values())
      for (const student of readers.keys()) if (!isHere(student)) readers.delete(student);
  }

  of = (bulletin: string, student: string): Reader | undefined => this.#seen.get(bulletin)?.get(student);

  all = (bulletins: readonly string[]): Readonly<Record<string, Readonly<Record<string, Reader>>>> =>
    Object.fromEntries(
      bulletins.flatMap(id => {
        const readers = this.#seen.get(id);
        return readers?.size ? [[id, Object.fromEntries(readers)]] : [];
      }),
    );
}

const isHere = ({ put }: Row): boolean => put('here') === true;
const has = (rows: readonly Row[], id: Json): Row | undefined => rows.find(row => row.id === id && isHere(row));
/** These of its fields, each as a page reads it: one never written has its first value. */
const picked = (
  read: Readonly<Record<string, (put: Json) => Json>>,
  { id, put }: Row,
  fields: readonly string[],
): Readonly<Record<string, Json>> => ({
  id,
  ...Object.fromEntries(fields.map(field => [field, read[field]?.(put(field)) ?? null])),
});
const inOrder = (rows: readonly Row[]): readonly Row[] =>
  [...rows].sort(
    (one, other) => Number(one.put('position')) - Number(other.put('position')) || (one.id < other.id ? -1 : 1),
  );

const latest = (moments: readonly string[]): string => moments.reduce((last, each) => (each > last ? each : last), '');

/** When students could first see it. Null: a page of its files isn't stored yet. */
function postedAt(bulletin: Row, files: readonly Row[]): string | null {
  const pages = FIELDS.bulletin.files(bulletin.put('files')).flatMap(paper => paper.pages);
  const came = pages.map(id => {
    const file = has(files, id);
    return file?.put('bulletin') === bulletin.id ? file.put('arrivedAt') : null;
  });
  if (came.some(at => at === null)) return null;
  return latest([bulletin.put('postedAt'), ...came].map(String));
}

function bulletinsFor(student: StudentId, rows: Rows, readers: DemoReaders, today: string): readonly Json[] {
  const [files, works, reminders] = [rows('file'), rows('assessment'), rows('reminder').filter(isHere)];
  const shown = rows('bulletin')
    .filter(isHere)
    .flatMap(row => {
      const posted = postedAt(row, files);
      if (posted === null) return [];
      const seen = readers.of(row.id, student);
      const own = reminders.filter(
        ({ put }) => put('bulletin') === row.id && (put('student') === null || put('student') === student),
      );
      const again = seen ? [] : own.map(({ madeAt }) => finely(madeAt ?? 0));
      const until = FIELDS.bulletin.pinnedUntil(row.put('pinnedUntil'));
      const work = has(works, row.put('work'));
      const put: Json = {
        ...picked(FIELDS.bulletin, row, [
          'kind',
          'words',
          'link',
          'linkTitle',
          'files',
          'reactionsOn',
          'editedAt',
          'pinnedUntil',
        ]),
        isPinned: row.put('isPinned') === true && (until === null || until >= today),
        work: work && work.put('isDraft') !== true ? work.id : null,
        seenAt: seen?.seenAt ?? null,
        reaction: seen?.reaction ?? null,
        postedAt: posted,
      };
      return [{ id: row.id, at: latest([posted, ...again]), put }];
    });
  return shown
    .sort((one, other) => one.at.localeCompare(other.at) || (one.id < other.id ? -1 : 1))
    .map(({ put }) => put);
}

function formsFor(student: StudentId, rows: Rows): readonly Json[] {
  const asked = inOrder(rows('ask').filter(isHere));
  return rows('form')
    .filter(isHere)
    .flatMap(form => {
      const reply = rows('reply').find(({ put }) => put('form') === form.id && put('student') === student);
      if (form.put('isOn') !== true && !reply) return [];
      const questions = asked
        .filter(({ put }) => put('form') === form.id)
        .map(row => picked(FIELDS.ask, row, ['words', 'kind', 'options', 'cores', 'isPrivate', 'translations']));
      const put: Json = {
        ...picked(FIELDS.form, form, ['kind', 'title', 'about', 'parent', 'opens', 'closes', 'isOn']),
        sentAt: reply?.put('sentAt') ?? null,
        answers: reply?.put('answers') ?? null,
        questions,
      };
      return [{ id: form.id, at: form.madeAt ?? 0, put }];
    })
    .sort((one, other) => one.at - other.at || (one.id < other.id ? -1 : 1))
    .map(({ put }) => put);
}

const SAID = ['work', 'makesSense', 'question', 'plan', 'planAt', 'wentWell', 'sentAt', 'answer'];

/** `isTakenBack`: whether the grade on a piece of work is taken back from them. */
export function studentReads(
  student: StudentId,
  {
    rows,
    readers,
    today,
    isTakenBack,
  }: {
    readonly rows: Rows;
    readonly readers: DemoReaders;
    /** Where the class is: YYYY-MM-DD. */
    readonly today: string;
    readonly isTakenBack: (work: string) => boolean;
  },
) {
  // Deleted for good, they have no page.
  if (!rows('student').some(({ id }) => id === student)) return { bulletins: [], forms: [], feedback: [] };
  const works = rows('assessment');
  return {
    bulletins: bulletinsFor(student, rows, readers, today),
    forms: formsFor(student, rows),
    feedback: rows('feedback')
      .filter(({ put }) => {
        const work = put('student') === student ? has(works, put('work')) : undefined;
        return work !== undefined && !isTakenBack(work.id);
      })
      .sort((one, other) => (one.id < other.id ? -1 : 1))
      .map(row => picked(FIELDS.feedback, row, [...SAID, 'makesSenseNow', 'followUp', 'followUpAnswer'])),
  };
}
