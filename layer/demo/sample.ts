// The sample class as its file has it (data-api/sampleClass.json), made to look as though it was last taught yesterday: every
// day moves by as many days as have passed since the file was made, and what happened that same day is as long ago as it was.
import type { Held, Json, ThingRow } from '../change.ts';
import type { AssessmentId, BulletinId, ClassId, StudentId } from '../ids.ts';
import { isFields } from '../reads.ts';
import { copyOf } from '../view.ts';
import { partKey } from '../change.ts';
import type { DemoClass, SampleMark } from './server.ts';

/** `ticks`: the boxes ticked, each a part of its own. */
interface Packed {
  readonly parts: readonly Held[];
  readonly ticks?: readonly string[];
}
interface PackedMark extends Packed {
  readonly student: StudentId;
  readonly work: AssessmentId;
  /** given: true where it is the mark as it stands. */
  readonly returned?: Omit<NonNullable<SampleMark['returned']>, 'given' | 'before'> & {
    readonly given?: true | Packed;
    readonly before?: Packed;
  };
}
export interface SampleFile {
  /** The moment it was made. */
  readonly made: string;
  readonly id: ClassId;
  /** What is the teacher's own, in no class. */
  readonly own: readonly ThingRow[];
  readonly things: readonly ThingRow[];
  readonly marks: readonly PackedMark[];
  /** Who has seen each bulletin, and the reaction they left. */
  readonly seen: Readonly<Record<BulletinId, Readonly<Record<StudentId, string | null>>>>;
  /** Where each stored file is on the site, and its small copy. */
  readonly files: Readonly<Record<string, readonly string[]>>;
}

const DAY = 24 * 3_600_000;
const JUST_NOW = DAY / 2;
const A_DAY = /^\d{4}-\d{2}-\d{2}$/;
const A_MOMENT = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;
const dayAt = (moment: number): string => new Intl.DateTimeFormat('sv-SE').format(moment);
const later = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** The June 30 on or after a day. */
const schoolYearEnd = (day: string): string =>
  `${day.slice(5) > '06-30' ? Number(day.slice(0, 4)) + 1 : day.slice(0, 4)}-06-30`;

/** The same file, with its days moved to when it is opened. */
export function movedTo(file: SampleFile, opened: number): SampleFile {
  const made = Date.parse(file.made);
  const [from, today] = [dayAt(made), dayAt(opened)];
  const days = Math.round((Date.parse(today) - Date.parse(from)) / DAY);
  const moved = (put: string): string => {
    if (A_DAY.test(put)) return later(put, days);
    if (!A_MOMENT.test(put)) return put;
    const since = made - Date.parse(put);
    return new Date(since < JUST_NOW ? opened - Math.max(since, 0) : Date.parse(put) + days * DAY).toISOString();
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the same file, but for its days
  const all = JSON.parse(JSON.stringify(file), (_, put: unknown) =>
    typeof put === 'string' ? moved(put) : put,
  ) as SampleFile;
  // The last term ends with the school year, whatever day it is.
  const things = all.things.map(row => {
    const terms = row.thing === 'class' ? row.fields.terms : null;
    if (!Array.isArray(terms)) return row;
    const ending = terms.map((term: Json, at) =>
      at === terms.length - 1 && isFields(term) ? { ...term, ends: schoolYearEnd(today) } : term,
    );
    return { ...row, fields: { ...row.fields, terms: ending } };
  });
  return { ...all, things };
}

const opened = ({ parts, ticks = [] }: Packed): readonly Held[] => [
  ...parts,
  ...ticks.map(checkbox => ({ part: 'tick' as const, checkbox, put: true })),
];

function markOf({ student, work, returned, ...packed }: PackedMark): SampleMark {
  const parts = opened(packed);
  if (!returned) return { student, work, parts };
  const { given, before, ...when } = returned;
  const asItIs = () => copyOf({ parts: Object.fromEntries(parts.map(held => [partKey(held), held])), returned: {} });
  return {
    student,
    work,
    parts,
    returned: {
      ...when,
      ...(given && { given: given === true ? asItIs() : opened(given) }),
      ...(before && { before: opened(before) }),
    },
  };
}

export const sampleOf = ({ things, marks }: SampleFile): DemoClass => ({ things, marks: marks.map(markOf) });
