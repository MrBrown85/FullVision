// What stands round a student's name, in order, and the pages of today's FullVision that open from there.
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Designation, Student } from '../../../data-api/students.ts';
import { LABELS } from './labels.ts';

/** low: a low-incidence designation. */
type StudentTagKind = 'plain' | 'low' | 'iep' | 'modified';

export interface StudentTag {
  readonly kind: StudentTagKind;
  /** "G", in bold before the words. '' for none. */
  readonly code: string;
  readonly words: string;
  /** What it says when pointed at, '' for nothing. */
  readonly tip: string;
}

/** "G — Autism Spectrum Disorder · IEP Required". Its own tag beside it says IEP alone. */
const tipOf = ({ code, name, needsIep, isModified }: Designation): string =>
  [`${code} — ${name}`, needsIep && 'IEP Required', isModified && 'Modified Program'].filter(Boolean).join(' · ');

/** Each designation, then IEP and Modified, once each, when any of them asks for it. */
export function tagsOf(designations: readonly Designation[]): readonly StudentTag[] {
  const tags: StudentTag[] = designations.map(each => ({
    kind: each.isLowIncidence ? 'low' : 'plain',
    code: each.code,
    words: each.name,
    tip: tipOf(each),
  }));
  if (designations.some(({ needsIep }) => needsIep)) tags.push({ kind: 'iep', code: '', words: LABELS.iep, tip: '' });
  if (designations.some(({ isModified }) => isModified))
    tags.push({ kind: 'modified', code: '', words: LABELS.modified, tip: '' });
  return tags;
}

type StudentFactKind = 'pronouns' | 'number' | 'birthday';

export interface StudentFact {
  readonly kind: StudentFactKind;
  readonly text: string;
}

/** The line under the name: those that are set. */
export function factsOf({ pronouns, number }: Student, birthday: string): readonly StudentFact[] {
  const facts: readonly StudentFact[] = [
    { kind: 'pronouns', text: pronouns },
    { kind: 'number', text: number },
    { kind: 'birthday', text: birthday },
  ];
  return facts.filter(({ text }) => text);
}

/** A page of today's FullVision, as a path and query. An ask with nothing in it is left out. */
const addressOf = (path: string, asks: readonly (readonly [string, string])[]): string =>
  `${path}?${asks
    .filter(([, value]) => value)
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
    .join('&')}`;

export const commentsAddress = (classId: ClassId, id: StudentId): string =>
  addressOf('/reports', [
    ['course', classId],
    ['tab', 'questionnaire'],
    ['student', id],
  ]);

/** Their page, at a tab and an observation when they are given. */
export const pageAddress = (classId: ClassId, id: StudentId, tab = '', observation = ''): string =>
  addressOf('/student', [
    ['course', classId],
    ['id', id],
    ['tab', tab],
    ['ob', observation],
  ]);

/** The students either side of one, in the order given. Null at an end. */
export function neighbours(
  students: readonly Student[],
  id: StudentId,
): { readonly before: Student | null; readonly after: Student | null } {
  const at = students.findIndex(student => student.id === id);
  return { before: students[at - 1] ?? null, after: students[at + 1] ?? null };
}
