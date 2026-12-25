// New Class: the two steps as they are being filled in, and what Your Class shows of them.
import { isSame } from '../../../data-api/same.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from '../../../data-api/check.ts';
import type { GradingStyle } from '../../../data-api/classes.ts';
import type { BankCompetency } from '../../../data-api/curriculum.ts';
import { readBankCompetencies, readCourse } from '../../../data-api/curriculum.ts';
import type { Method } from '../../../data-api/gradingSetup.ts';
import type { NewClass } from '../../../data-api/newClass.ts';
import { startsOnBands, styleOfGrade } from '../../../data-api/newClass.ts';
import type { YearPart } from '../../../data-api/termDates.ts';
import { termsError } from '../../../data-api/termDates.ts';
import { LABELS } from './labels.ts';
import type { TermsDraft } from './termsDraft.ts';
import { chooseYearPart, startTerms } from './termsDraft.ts';

export interface NewClassDraft {
  readonly step: 1 | 2;
  /** The grade picked, '8' to '12'. '' until one is. */
  readonly grade: string;
  readonly courses: readonly string[];
  /** The bank's competencies unticked, by their key. */
  readonly skipped: readonly string[];
  /** Null while it is the one the courses give. */
  readonly name: string | null;
  /** Typed, for a class of the teacher's own. */
  readonly typedGrade: string;
  readonly block: string;
  readonly part: YearPart;
  /** Null until the teacher chooses: it follows the grade. */
  readonly style: GradingStyle | null;
  readonly method: Method;
  readonly newer: number;
  readonly terms: TermsDraft;
}

export const NEW_CLASS: NewClassDraft = {
  step: 1,
  grade: '',
  courses: [],
  skipped: [],
  name: null,
  typedGrade: '',
  block: '',
  part: 'full',
  style: null,
  method: 'average',
  newer: 65,
  terms: startTerms({ saved: [], today: '' }),
};

/** Two courses often taught as one, ticked together, with the name the class then has. */
export interface Pairing {
  readonly name: string;
  readonly grade: string;
  readonly courses: readonly string[];
}
const PAIRINGS: readonly Pairing[] = [{ name: 'Humanities 8', grade: '8', courses: ['ELA8', 'SS8'] }];

export const pairingsFor = (grade: string): readonly Pairing[] =>
  PAIRINGS.filter(pairing => pairing.grade === grade && pairing.courses.every(key => readCourse(key)));
export const hasPairing = ({ courses }: NewClassDraft, pairing: Pairing): boolean =>
  pairing.courses.every(key => courses.includes(key));

export function flipPairing(draft: NewClassDraft, pairing: Pairing): NewClassDraft {
  const others = draft.courses.filter(key => !pairing.courses.includes(key));
  return { ...draft, courses: hasPairing(draft, pairing) ? others : [...pairing.courses, ...others] };
}

/** Another grade is another class: what was ticked and typed for the last one goes. */
export const pickGrade = (draft: NewClassDraft, grade: string): NewClassDraft => ({
  ...draft,
  grade,
  courses: [],
  skipped: [],
  name: null,
  typedGrade: '',
  style: null,
  method: 'average',
});

/** To step two with no courses: a class of the teacher's own. The grade picked stays. */
export const makeOwn = (draft: NewClassDraft): NewClassDraft => ({ ...draft, courses: [], skipped: [], step: 2 });

export const gradeOf = ({ typedGrade, grade }: NewClassDraft): string => typedGrade.trim() || grade;
export const styleOf = (draft: NewClassDraft): GradingStyle => draft.style ?? styleOfGrade(gradeOf(draft));
export const hasBands = (draft: NewClassDraft): boolean => startsOnBands(gradeOf(draft));

/** The pair's own name while only its courses are ticked, else the courses'. */
export function nameOf({ name, courses }: NewClassDraft): string {
  if (name !== null) return name;
  const pairing = PAIRINGS.find(
    each => each.courses.length === courses.length && each.courses.every(key => courses.includes(key)),
  );
  return pairing?.name ?? courses.map(key => readCourse(key)?.name ?? key).join(' / ');
}
export const typeName = (draft: NewClassDraft, name: string): NewClassDraft => ({
  ...draft,
  name: name === nameOf({ ...draft, name: null }) ? null : name,
});

/** This Class Runs. A school's terms, or a layout's, are cut to fit; typed dates stay. */
export const pickPart = (draft: NewClassDraft, part: YearPart, today: string): NewClassDraft => ({
  ...draft,
  part,
  terms: { ...chooseYearPart(draft.terms, part, today), part },
});

export const canCreate = (draft: NewClassDraft): boolean =>
  nameOf(draft).trim() !== '' && !termsError(draft.terms.terms);

export const wantedOf = (draft: NewClassDraft): NewClass => {
  const { block, method, newer, courses, skipped } = draft;
  const [name, grade, style] = [nameOf(draft), gradeOf(draft), styleOf(draft)];
  return { name, block, grade, style, method, newer, courses, skipped, terms: draft.terms.terms };
};

/** One of the courses ticked, with how many of its competencies stay: "12 of 13 Competencies". */
export interface NewClassCourse {
  readonly key: string;
  readonly name: string;
  readonly says: string;
}
const countOf = (competencies: readonly BankCompetency[], { skipped }: NewClassDraft) => ({
  on: competencies.filter(({ key }) => !skipped.includes(key)).length,
  all: competencies.length,
});
const counted = ({ on, all }: { readonly on: number; readonly all: number }): string =>
  on === all ? String(all) : `${on} of ${all}`;

export function courseLines(draft: NewClassDraft): readonly NewClassCourse[] {
  return draft.courses.map(key => {
    const count = countOf(readBankCompetencies([key]), draft);
    const says = `${counted(count)} ${count.all === 1 ? 'Competency' : 'Competencies'}`;
    return { key, name: readCourse(key)?.name ?? key, says };
  });
}

/** "All 41 from the BC curriculum" */
export function competenciesSaid(draft: NewClassDraft): string {
  if (!draft.courses.length) return LABELS.noneYetCustom;
  const count = countOf(
    draft.courses.flatMap(key => readBankCompetencies([key])),
    draft,
  );
  return `${count.on === count.all ? 'All ' : ''}${counted(count)} from the BC curriculum`;
}

/** A course's competencies under the Ministry's folders, to untick. */
export interface CompetencyGroup {
  /** '' for those in none. */
  readonly folder: string;
  readonly competencies: readonly BankCompetency[];
}
export function groupsOf(course: string): readonly CompetencyGroup[] {
  const groups: { folder: string; competencies: BankCompetency[] }[] = [];
  for (const each of readBankCompetencies([course])) {
    const last = groups.at(-1);
    if (last?.folder === each.folder) last.competencies.push(each);
    else groups.push({ folder: each.folder, competencies: [each] });
  }
  return groups;
}
export const setSkipped = (draft: NewClassDraft, keys: readonly string[], isSkipped: boolean): NewClassDraft => {
  const others = draft.skipped.filter(key => !keys.includes(key));
  return { ...draft, skipped: isSkipped ? [...others, ...keys] : others };
};

/** How several courses share the overall. */
export function sharesSaid(draft: NewClassDraft): string {
  const names = draft.courses.map(key => readCourse(key)?.name ?? key);
  if (names.length === 2) return `${names.join(' and ')} each make up half of the overall.`;
  if (names.length > 2) return `Each of the ${names.length} courses makes up an equal share of the overall.`;
  if (names.length) return '';
  return draft.step === 2 ? LABELS.noCoursesPicked : LABELS.tickToShow;
}

/** "Grade 8 · Block A · Semester 1" */
export function aboutSaid(draft: NewClassDraft): string {
  const { block, step, part } = draft;
  const grade = gradeOf(draft);
  const runs = { full: LABELS.fullYear, s1: LABELS.semesterOne, s2: LABELS.semesterTwo }[part];
  return [
    grade && `Grade ${grade}`,
    block && (/^[a-z0-9]{1,2}$/i.test(block) ? `Block ${block.toUpperCase()}` : block),
    step === 2 && runs,
  ]
    .filter(Boolean)
    .join(' · ');
}

export const isBegun = (draft: NewClassDraft): boolean => !isSame(draft, NEW_CLASS);

const PARTS = ['full', 's1', 's2'] as const;
const METHODS = ['mostRecent', 'highest', 'decayingAvg', 'average', 'median', 'mode'] as const;

/** One kept on this device, checked: an older FullVision may have kept it. */
export function halfMade(kept: string): NewClassDraft {
  let half: Readonly<Record<string, unknown>> = {};
  try {
    half = fieldsOf(JSON.parse(kept || '{}'));
  } catch {
    return NEW_CLASS;
  }
  const part = oneOf(half['part'], PARTS) ?? 'full';
  const terms = fieldsOf(half['terms']);
  const rows = listOf(terms['terms']).map(row => {
    const { number, name, starts, ends } = fieldsOf(row);
    return { number: numberOf(number), name: textOf(name), starts: textOf(starts), ends: textOf(ends) };
  });
  return {
    step: half['step'] === 2 ? 2 : 1,
    grade: textOf(half['grade']),
    courses: listOf(half['courses']).map(textOf),
    skipped: listOf(half['skipped']).map(textOf),
    name: typeof half['name'] === 'string' ? half['name'] : null,
    typedGrade: textOf(half['typedGrade']),
    block: textOf(half['block']),
    part,
    style: oneOf(half['style'], ['proficiency', 'letter', 'both']),
    method: oneOf(half['method'], METHODS) ?? 'average',
    newer: numberOf(half['newer']) ?? 65,
    terms: { ...NEW_CLASS.terms, part, terms: rows, isOwn: terms['isOwn'] === true, isChanged: rows.length > 0 },
  };
}
