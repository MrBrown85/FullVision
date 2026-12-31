// The Core Competencies in a student's own words, by reporting term: the step they choose, what they say and their goal.
// It is the student's self-assessment and never a grade. What the teacher enters for them stands over what they sent.
import { CORE_COMPETENCIES } from '../shared/constants.ts';
import { StudentVoice } from '../shared/student-voice.ts';
import { may } from './access.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import { readTerms } from './classes.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { entriesOf } from './voiceEntries.ts';

/** What is chosen and written, without when. */
export interface SelfSaid {
  /** 1 Beginning to 4 Leading, 0 for none. */
  readonly step: number;
  readonly words: string;
  readonly goal: string;
}

export interface SelfAssessment extends SelfSaid {
  readonly at: string;
}

export interface CoreSelf {
  /** "COM". */
  readonly id: string;
  readonly name: string;
  /** "Communication". */
  readonly group: string;
  /** As the teacher entered it. */
  readonly entered: SelfAssessment | null;
  /** As the student sent it. */
  readonly sent: SelfAssessment | null;
  /** The scored assessments tagged with it. */
  readonly tagged: number;
}

export interface CoreTerm {
  readonly number: number;
  readonly name: string;
}

export interface CoreSelves {
  /** The term shown: null in a class with none. */
  readonly term: { readonly number: number; readonly name: string; readonly ends: string } | null;
  readonly terms: readonly CoreTerm[];
  readonly cores: readonly CoreSelf[];
}

type Core = Parameters<ReturnType<typeof layer>['progress']['setSelf']>[2];

const CORES = ['COM', 'COL', 'CT', 'CRT', 'PPI', 'PAR', 'SAR'] as const satisfies readonly Core[];

const orNone = (said: SelfAssessment): SelfAssessment | null => (said.step || said.words || said.goal ? said : null);

/** `chosen`: a term's number, or null for today's. After the last, it is the last. */
function termOf(classId: ClassId, chosen: number | null) {
  const terms = readTerms(classId);
  const today = layer().today(classId);
  return (
    terms.find(({ number }) => number === chosen) ??
    terms.find(({ starts, ends }) => starts <= today && today <= ends) ??
    terms.at(-1) ??
    null
  );
}

/** How many assessments with a score of theirs are tagged with each. */
function taggedBy(classId: ClassId, student: StudentId): (core: string) => number {
  const grades = classGrades(classId, null);
  const scored = (grades?.work ?? []).filter(piece => {
    const { score, levels } = grades?.mark(student, piece) ?? {};
    return Boolean(score) || Boolean(levels?.size);
  });
  const cores = scored.map(({ id }) => layer().work.read(classId, id)?.core ?? []);
  return core => cores.filter(all => all.includes(core)).length;
}

/** `chosen`: a term's number, or '' for today's. */
export const readCoreSelves = kept((classId: ClassId, studentId: StudentId, chosen: string): CoreSelves => {
  const term = termOf(classId, Number(chosen) || null);
  const entered = layer().progress.selfOf(classId, { student: studentId, term: term?.number ?? 0 });
  const sent = term ? StudentVoice.coreSelf(entriesOf(classId, studentId), term.number) : {};
  const tagged = taggedBy(classId, studentId);
  return {
    term: term && { number: term.number, name: term.name || `Term ${term.number}`, ends: term.ends },
    terms: readTerms(classId).map(({ number, name }) => ({ number, name: name || `Term ${number}` })),
    cores: CORES.map(id => {
      const { label = id, group = '' } = CORE_COMPETENCIES.find(core => core.id === id) ?? {};
      const [own, theirs] = [entered[id], sent[id]];
      return {
        id,
        name: label,
        group,
        entered: own && orNone({ ...own, step: own.step ?? 0 }),
        sent: theirs
          ? orNone({ step: theirs.level ?? 0, words: theirs.text, goal: theirs.goal, at: theirs.at ?? '' })
          : null,
        tagged: tagged(id),
      };
    }),
  };
});

/** Saves what the teacher entered for one term, or with null takes it off, and what the student sent stands again. False
    when it can't be. */
export function setSelfAssessment(
  classId: ClassId,
  student: StudentId,
  at: { readonly term: number | null; readonly core: string },
  entered: SelfSaid | null,
): boolean {
  const core = CORES.find(id => id === at.core);
  if (!core || !may(classId, 'edit') || !layer().things.read(classId, 'student', student)) return false;
  const term = termOf(classId, at.term)?.number ?? 0;
  const said = entered && { step: entered.step || null, words: entered.words, goal: entered.goal };
  layer().progress.setSelf(classId, { student, term }, core, said);
  return true;
}
