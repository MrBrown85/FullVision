// One student on one competency, beside their marks: a goal, what they say of it, and the level the teacher set over the
// one worked out. And what they say of BC's Core Competencies each term. Each is kept by itself.
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { ClassId, CompetencyId, ProgressId, SelfAssessmentId, StudentId } from './ids.ts';
import { slotId } from './slot.ts';
import { editsOf, fieldsIn } from './things.ts';
import type { Things } from './things.ts';

interface Place {
  readonly student: StudentId;
  readonly competency: CompetencyId;
}
interface TermOf {
  readonly student: StudentId;
  /** 0: the class has no terms. */
  readonly term: number;
}
type On = Omit<Fields<'progress'>, keyof Place>;
type Selves = Omit<Fields<'selfassessment'>, keyof TermOf>;
type Core = keyof Selves;
type Without<T> = Omit<NonNullable<T>, 'at'>;

export interface Progress {
  read(classId: ClassId, place: Place): On;
  /** Null takes it off. `at`: when it was set, for one put back as it was. */
  setGoal(classId: ClassId, place: Place, words: string | null, at?: string): string;
  setSaid(classId: ClassId, place: Place, said: Without<On['said']> | null): string;
  /** Null for the level takes it off, and the one worked out counts again. Null back: it has no reason, and isn't set. */
  setLevel(classId: ClassId, place: Place, level: Without<On['level']> | null): string | null;
  selfOf(classId: ClassId, of: TermOf): Selves;
  setSelf(classId: ClassId, of: TermOf, core: Core, said: Without<Selves[Core]> | null): string;
}

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
  readonly now: () => Date;
}

const NOTHING = { parts: {}, returned: {} };
export const progressIdOf = ({ student, competency }: Place): ProgressId =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for one student on one competency
  slotId('progress', student, competency) as ProgressId;
export const selfIdOf = ({ student, term }: TermOf): SelfAssessmentId =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for one student in one term
  slotId('self', student, term) as SelfAssessmentId;

export function openProgress({ changes, things, now }: Needs): Progress {
  // Whose it is goes with every change: were the first one undone, the rest would go with it.
  const put = (classId: ClassId, place: Place, fields: Partial<On>): string =>
    changes.add(classId, editsOf('progress', progressIdOf(place), { here: true, ...place, ...fields }));
  const at = (): string => now().toISOString();
  return {
    read: (classId, place) => things.read(classId, 'progress', progressIdOf(place)) ?? fieldsIn('progress', NOTHING),
    setGoal: (classId, place, words, when = at()) =>
      put(classId, place, { goal: words?.trim() ? { words: words.trim(), at: when } : null }),
    setSaid: (classId, place, said) => put(classId, place, { said: said && { ...said, at: at() } }),
    setLevel(classId, place, level) {
      if (level && !level.reason.trim()) return null;
      return put(classId, place, { level: level && { ...level, at: at() } });
    },
    selfOf: (classId, of) =>
      things.read(classId, 'selfassessment', selfIdOf(of)) ?? fieldsIn('selfassessment', NOTHING),
    setSelf: (classId, of, core, said) =>
      changes.add(
        classId,
        editsOf('selfassessment', selfIdOf(of), { here: true, ...of, [core]: said && { ...said, at: at() } }),
      ),
  };
}
